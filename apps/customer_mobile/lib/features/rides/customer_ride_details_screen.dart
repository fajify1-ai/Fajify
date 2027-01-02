import 'dart:async';

import 'package:flutter/material.dart';

import '../../core/customer_api/customer_api.dart';
import '../../core/theme/faji_colors.dart';
import 'customer_rides_repository.dart';
import 'customer_ride_tracking_repository.dart';

/// Owned detail is revalidated before foreground-only timeline polling.
class CustomerRideDetailsScreen extends StatefulWidget {
  const CustomerRideDetailsScreen({
    super.key,
    required this.rideId,
    required this.repository,
    required this.active,
    required this.accountChanges,
    this.clock = DateTime.now,
  });
  final String rideId;
  final CustomerRidesRepository repository;
  final bool Function() active;
  final Listenable accountChanges;
  final DateTime Function() clock;
  @override
  State<CustomerRideDetailsScreen> createState() =>
      _CustomerRideDetailsScreenState();
}

class _CustomerRideDetailsScreenState extends State<CustomerRideDetailsScreen>
    with WidgetsBindingObserver {
  CustomerRideTrackingRepository get _tracking =>
      CustomerRideTrackingRepository(widget.repository.api);
  CustomerRideHistoryItem? _detail;
  final _events = <String, CustomerRideEvent>{};
  CustomerDriverLocation? _location;
  String? _status, _cursor, _error;
  bool _foreground = true,
      _invalidated = false,
      _busy = false,
      _current = false,
      _needsMore = false;
  Timer? _poll, _gpsExpiry;
  int _generation = 0;
  bool get _active =>
      mounted && !_invalidated && _foreground && widget.active();
  bool get _terminal => customerRideTerminalStatuses.contains(_status);
  bool get _canCancel =>
      _detail != null &&
      _current &&
      customerRideCancellableStatuses.contains(_status);
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    widget.accountChanges.addListener(_accountChanged);
    WidgetsBinding.instance.addPostFrameCallback((_) => _refresh());
  }

  void _clearTracking() {
    _poll?.cancel();
    _gpsExpiry?.cancel();
    _location = null;
    _current = false;
  }

  void _accountChanged() {
    if (!widget.active()) {
      _invalidated = true;
      _generation++;
      _clearTracking();
      _detail = null;
      _status = null;
      _events.clear();
      _cursor = null;
      if (mounted) setState(() {});
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) {
      _foreground = false;
      _generation++;
      _clearTracking();
      if (mounted) setState(() {});
    } else {
      if (mounted) setState(() => _foreground = true);
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (_active) _refresh();
      });
    }
  }

  @override
  void dispose() {
    _generation++;
    _clearTracking();
    WidgetsBinding.instance.removeObserver(this);
    widget.accountChanges.removeListener(_accountChanged);
    super.dispose();
  }

  void _schedule() {
    _poll?.cancel();
    if (!_active || _terminal || !_current || _busy) return;
    _poll = Timer(const Duration(seconds: 5), () => _refresh(detail: false));
  }

  void _showLocation(CustomerRideTimeline timeline) {
    _gpsExpiry?.cancel();
    final point = timeline.driverLocation;
    _location = point != null && point.fresh(widget.clock()) ? point : null;
    if (_location != null) {
      final expiry = point!.observedAt
          .add(const Duration(seconds: 30))
          .difference(widget.clock());
      _gpsExpiry = Timer(expiry, () {
        if (_active) setState(() => _location = null);
      });
    }
  }

  Future<void> _refresh({bool detail = true}) async {
    if (!_active || _busy) return;
    final generation = ++_generation;
    _poll?.cancel();
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (detail || _detail == null) {
        final record = await widget.repository.detail(widget.rideId);
        if (!_active || generation != _generation) return;
        setState(() {
          _detail = record;
          _status = record.status;
        });
      }
      final snapshot = await _tracking.timeline(widget.rideId, after: _cursor);
      if (!_active || generation != _generation) return;
      setState(() {
        _status = snapshot.status;
        for (final event in snapshot.events) {
          _events[event.id] = event;
        }
        while (_events.length > 200) {
          _events.remove(_events.keys.first);
        }
        _cursor = snapshot.cursor;
        _needsMore = snapshot.events.length == 100;
        _current = true;
        _showLocation(snapshot);
      });
    } catch (error) {
      if (_active && generation == _generation) {
        setState(() {
          _clearTracking();
          if (error is CustomerApiError &&
              const {
                CustomerApiErrorKind.authenticationRequired,
                CustomerApiErrorKind.accessDenied,
                CustomerApiErrorKind.notFound,
              }.contains(error.kind)) {
            _detail = null;
            _status = null;
            _events.clear();
            _cursor = null;
          }
          _error = 'Tracking could not be updated. Refresh to reconnect.';
        });
      }
    } finally {
      if (mounted && !_invalidated) {
        setState(() => _busy = false);
        if (_active && generation != _generation) {
          _refresh();
        } else {
          _schedule();
        }
      }
    }
  }

  Future<void> _cancel() async {
    if (!_active || _busy || !_canCancel) return;
    final openedGeneration = _generation;
    _poll?.cancel();
    final yes = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Cancel this ride?'),
        content: const Text(
          'This requests cancellation of your ride only. If a verified payment needs refund review, the server may refuse cancellation. Your reservation will not be cancelled.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Keep ride'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Confirm cancellation'),
          ),
        ],
      ),
    );
    if (yes != true ||
        !_active ||
        _busy ||
        !_canCancel ||
        openedGeneration != _generation) {
      _schedule();
      return;
    }
    final generation = ++_generation;
    setState(() {
      _clearTracking();
      _busy = true;
      _error = null;
    });
    try {
      await _tracking.cancel(widget.rideId);
      if (!_active || generation != _generation) return;
      setState(() {
        _status = 'cancelled';
        _current = true;
      });
    } catch (_) {
      if (_active && generation == _generation) {
        setState(
          () => _error = 'Cancellation not confirmed. Refresh the server status before retrying.',
        );
      }
    } finally {
      if (mounted && !_invalidated) {
        setState(() => _busy = false);
        if (_active && (generation != _generation || _status == 'cancelled')) {
          _refresh();
        }
      }
    }
  }

  String _label(String status) => switch (status) {
    'requested' => 'Requested',
    'offered' => 'Awaiting driver acceptance',
    'assigned' => 'Driver assigned',
    'driver_arriving' => 'Driver arriving',
    'driver_arrived' => 'Driver arrived',
    'in_progress' => 'Trip in progress',
    'completed' => 'Completed',
    'cancelled' => 'Cancelled',
    _ => 'Status unavailable',
  };
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(title: const Text('Ride details')),
    body: AnimatedBuilder(
      animation: widget.accountChanges,
      builder: (context, _) {
        if (!_active) {
          return const Center(child: Text('Sign in to view your ride.'));
        }
        final detail = _detail, location = _location;
        final showLocation =
            _current &&
            location != null &&
            location.fresh(widget.clock()) &&
            customerRideLocationStatuses.contains(_status);
        return ListView(
          padding: const EdgeInsets.all(18),
          children: [
            if (_busy) const LinearProgressIndicator(),
            if (_error != null)
              Text(_error!, style: const TextStyle(color: FajiColors.error)),
            TextButton(
              onPressed: _busy ? null : () => _refresh(),
              child: const Text('Refresh ride status'),
            ),
            if (detail != null) ...[
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        _label(_status ?? detail.status),
                        style: const TextStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      Text(
                        _current
                            ? 'Server-confirmed status'
                            : 'Last confirmed status',
                      ),
                      const SizedBox(height: 8),
                      const Text('Ride reference'),
                      SelectableText(detail.id),
                      const SizedBox(height: 8),
                      Text(
                        'Quoted fare: ${detail.currency} ${detail.amountMinor ~/ BigInt.from(100)}.${(detail.amountMinor % BigInt.from(100)).toString().padLeft(2, '0')}',
                      ),
                      const Text('This fare is not a payment receipt.'),
                    ],
                  ),
                ),
              ),
              if (customerRideLocationStatuses.contains(_status))
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'Driver location',
                          style: TextStyle(fontWeight: FontWeight.w800),
                        ),
                        if (showLocation) ...[
                          Text(
                            'Latitude: ${location.latitude.toStringAsFixed(5)}',
                          ),
                          Text(
                            'Longitude: ${location.longitude.toStringAsFixed(5)}',
                          ),
                          Text(
                            'Observed at ${TimeOfDay.fromDateTime(location.observedAt.toLocal()).format(context)}',
                          ),
                          const Text(
                            'Latest consented position from the server. No road ETA available.',
                          ),
                        ] else
                          const Text('Fresh driver location is not available.'),
                      ],
                    ),
                  ),
                ),
              if (_canCancel)
                OutlinedButton(
                  onPressed: _busy ? null : _cancel,
                  child: const Text('Cancel ride'),
                ),
              const SizedBox(height: 12),
              const Text(
                'Trip activity',
                style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
              ),
              if (_events.isEmpty)
                const Text('No trip transitions returned yet.'),
              for (final event in _events.values.toList().reversed)
                ListTile(
                  title: Text(_label(event.to)),
                  subtitle: Text(
                    '${MaterialLocalizations.of(context).formatMediumDate(event.occurredAt.toLocal())} · ${TimeOfDay.fromDateTime(event.occurredAt.toLocal()).format(context)}',
                  ),
                ),
              if (_needsMore)
                TextButton(
                  onPressed: _busy ? null : () => _refresh(detail: false),
                  child: const Text('Load more trip activity'),
                ),
            ],
          ],
        );
      },
    ),
  );
}

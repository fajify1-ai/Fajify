import 'package:flutter/material.dart';

import '../../core/customer_api/customer_api.dart';
import '../../core/theme/faji_colors.dart';
import 'customer_booking_ride_repository.dart';
import 'customer_rides_repository.dart';

/// The selected reservation is already fetched and verified by its live detail
/// screen. Candidate rides and association history come from owned server APIs.
class CustomerBookingRideScreen extends StatefulWidget {
  const CustomerBookingRideScreen({
    super.key,
    required this.reservationId,
    required this.mayLink,
    required this.links,
    required this.rides,
    required this.active,
    required this.accountChanges,
  });
  final String reservationId;
  final bool mayLink;
  final CustomerBookingRideRepository links;
  final CustomerRidesRepository rides;
  final bool Function() active;
  final Listenable accountChanges;

  @override
  State<CustomerBookingRideScreen> createState() =>
      _CustomerBookingRideScreenState();
}

class _CustomerBookingRideScreenState extends State<CustomerBookingRideScreen> {
  final _links = <String, BookingRideLink>{};
  final _rides = <String, CustomerRideHistoryItem>{};
  final _keys = <String, String>{};
  int? _nextLink = 0, _nextRide = 0;
  bool _busy = false, _loaded = false, _invalidated = false;
  String? _error;
  bool get _active => mounted && !_invalidated && widget.active();
  bool get _hasActive => _links.values.any((link) => link.active);
  bool get _canLink =>
      _loaded && _nextLink == null && !_hasActive && widget.mayLink;

  @override
  void initState() {
    super.initState();
    widget.accountChanges.addListener(_accountChanged);
    WidgetsBinding.instance.addPostFrameCallback((_) => _refresh());
  }

  void _accountChanged() {
    if (!widget.active()) {
      _invalidated = true;
      _links.clear();
      _rides.clear();
      _keys.clear();
    }
  }

  @override
  void dispose() {
    widget.accountChanges.removeListener(_accountChanged);
    super.dispose();
  }

  Future<void> _refresh() async {
    if (!_active || _busy) return;
    setState(() {
      _nextLink = 0;
      _nextRide = 0;
      _links.clear();
      _rides.clear();
      _loaded = false;
    });
    await _load();
  }

  Future<void> _load({bool linkPage = true, bool ridePage = true}) async {
    if (!_active || _busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      if (linkPage && _nextLink != null) {
        final page = await widget.links.list(offset: _nextLink!);
        if (!_active) return;
        setState(() {
          for (final link in page.items) {
            if (link.reservationId == widget.reservationId) {
              _links[link.id] = link;
              if (link.active) _keys.remove(link.rideId);
            }
          }
          _nextLink = page.nextOffset;
          _loaded = true;
        });
      }
      if (ridePage && widget.mayLink && _nextRide != null) {
        final page = await widget.rides.history(offset: _nextRide!);
        if (!_active) return;
        setState(() {
          for (final ride in page.items) {
            if (ride.status != 'cancelled') _rides[ride.id] = ride;
          }
          _nextRide = page.nextOffset;
        });
      }
    } catch (_) {
      if (_active) {
        setState(
          () => _error =
              'Could not load your rides or associations. Refresh to retry.',
        );
      }
    } finally {
      if (_active) setState(() => _busy = false);
    }
  }

  Future<bool> _confirm(String title, String content, String action) async =>
      await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text(title),
          content: Text(content),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: Text(action),
            ),
          ],
        ),
      ) ==
      true;

  Future<void> _bind(CustomerRideHistoryItem ride) async {
    if (!_active || _busy || !_canLink || !_rides.containsKey(ride.id)) return;
    if (!await _confirm(
          'Link this existing ride?',
          'I consent to associate this ride with my existing reservation. The server must confirm the destination matches the booking venue. This does not request a new ride or make a payment.',
          'Confirm link',
        ) ||
        !_active ||
        _busy ||
        !_canLink) {
      return;
    }
    final key = _keys.putIfAbsent(ride.id, createRequestKey);
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final result = await widget.links.bind(
        reservationId: widget.reservationId,
        rideId: ride.id,
        requestKey: key,
        consent: true,
      );
      if (!_active) return;
      setState(() {
        _links[result.id] = result;
        _keys.remove(ride.id);
      });
    } catch (error) {
      if (_active) {
        setState(
          () => _error =
              error is CustomerApiError &&
                  error.kind == CustomerApiErrorKind.conflict
              ? 'The server could not link these records. The venue destination, reservation, or ride may be ineligible. Refresh before retrying.'
              : 'Link not confirmed. Refresh or retry the same ride; no new ride or payment was requested.',
        );
      }
    } finally {
      if (_active) setState(() => _busy = false);
    }
  }

  Future<void> _unlink(BookingRideLink link) async {
    if (!_active || _busy || !link.active || !_links.containsKey(link.id)) {
      return;
    }
    if (!await _confirm(
          'Unlink ride?',
          'This removes only the association. Your booking and ride will not be cancelled.',
          'Confirm unlink',
        ) ||
        !_active ||
        _busy) {
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final result = await widget.links.unlink(link);
      if (_active) setState(() => _links[result.id] = result);
    } catch (_) {
      if (_active) {
        setState(() => _error = 'Unlink not confirmed. Refresh or retry.');
      }
    } finally {
      if (_active) setState(() => _busy = false);
    }
  }

  String _reference(String id) => id.substring(0, 8).toUpperCase();

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(title: const Text('Linked ride')),
    body: AnimatedBuilder(
      animation: widget.accountChanges,
      builder: (context, _) {
        if (!_active) {
          return const Center(child: Text('Sign in to view this booking.'));
        }
        return ListView(
          padding: const EdgeInsets.all(18),
          children: [
            const Text(
              'Manage linked ride',
              style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 6),
            const Text(
              'Associate an existing Fajify ride with this reservation. The venue and destination must match. No ride is requested or paid for here.',
            ),
            const SizedBox(height: 12),
            TextButton(
              onPressed: _busy ? null : _refresh,
              child: const Text('Refresh'),
            ),
            if (_busy) const LinearProgressIndicator(),
            if (_error != null)
              Text(_error!, style: const TextStyle(color: FajiColors.error)),
            if (_loaded && _nextLink == null && _links.isEmpty)
              const Text('No ride associations for this booking.'),
            for (final link in _links.values)
              Card(
                child: ListTile(
                  leading: const Icon(Icons.link),
                  title: Text('Ride ${_reference(link.rideId)}'),
                  subtitle: Text(link.active ? 'Linked' : 'Unlinked'),
                  trailing: link.active
                      ? TextButton(
                          onPressed: _busy ? null : () => _unlink(link),
                          child: const Text('Unlink'),
                        )
                      : null,
                ),
              ),
            if (_nextLink != null && _loaded)
              TextButton(
                onPressed: _busy ? null : () => _load(ridePage: false),
                child: const Text('Load more associations'),
              ),
            if (_canLink) ...[
              const SizedBox(height: 16),
              const Text(
                'Choose from your existing rides',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
              ),
              if (_rides.isEmpty && !_busy)
                const Text(
                  'No eligible rides loaded. Request a ride separately if needed.',
                ),
              for (final ride in _rides.values)
                Card(
                  child: ListTile(
                    leading: const Icon(Icons.directions_car_outlined),
                    title: Text('Ride ${_reference(ride.id)}'),
                    subtitle: Text(
                      '${ride.status.replaceAll('_', ' ')} · ${MaterialLocalizations.of(context).formatMediumDate(ride.createdAt.toLocal())}',
                    ),
                    trailing: TextButton(
                      onPressed: _busy ? null : () => _bind(ride),
                      child: const Text('Link ride'),
                    ),
                  ),
                ),
              if (_nextRide != null)
                TextButton(
                  onPressed: _busy ? null : () => _load(linkPage: false),
                  child: const Text('Load more rides'),
                ),
            ],
          ],
        );
      },
    ),
  );
}

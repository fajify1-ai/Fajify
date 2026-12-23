import 'dart:math';

import 'package:flutter/material.dart';

import '../../core/theme/faji_colors.dart';
import 'customer_rides_repository.dart';

class CustomerRideScreen extends StatefulWidget {
  const CustomerRideScreen({super.key, required this.repository,
    required this.subject, required this.currentSubject, required this.accountChanges});
  final CustomerRidesRepository repository;
  final String subject;
  final String? Function() currentSubject;
  final Listenable accountChanges;

  @override
  State<CustomerRideScreen> createState() => _CustomerRideScreenState();
}

class _CustomerRideScreenState extends State<CustomerRideScreen> {
  final _fields = List.generate(4, (_) => TextEditingController());
  final _pickupAnchor = GlobalKey();
  CustomerRideRoute? _route;
  CustomerRideQuote? _quote;
  String? _requestKey, _error, _rideId;
  bool _busy = false, _uncertain = false;
  List<CustomerRideHistoryItem> _rides = const [];
  int? _nextOffset;
  bool get _active => mounted && widget.currentSubject() == widget.subject;

  @override
  void initState() {
    super.initState();
    _history();
  }
  @override
  void dispose() {
    for (final field in _fields) { field.dispose(); }
    super.dispose();
  }

  Future<void> _history({bool more = false}) async {
    final offset = more ? _nextOffset : 0;
    if (!_active || offset == null || _busy) return;
    setState(() { _busy = true; _error = null; });
    try {
      final page = await widget.repository.history(offset: offset);
      if (!_active) return;
      setState(() {
        _rides = <String, CustomerRideHistoryItem>{
          if (more) for (final ride in _rides) ride.id: ride,
          for (final ride in page.items) ride.id: ride,
        }.values.toList(growable: false);
        _nextOffset = page.nextOffset;
      });
    } catch (_) {
      if (_active) setState(() => _error = 'Ride history unavailable. Refresh to try again.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _clearQuote() {
    setState(() { _route = null; _quote = null; _requestKey = null; _rideId = null; _error = null; });
  }

  Future<void> _getQuote() async {
    if (!_active || _busy || _uncertain) return;
    final values = _fields.map((field) => double.tryParse(field.text.trim())).toList();
    if (values.any((value) => value == null)) {
      setState(() => _error = 'Enter latitude and longitude for both locations.');
      return;
    }
    final route = CustomerRideRoute(
      pickup: CustomerRidePoint(values[0]!, values[1]!),
      destination: CustomerRidePoint(values[2]!, values[3]!),
    );
    try { route.toJson(); } on ArgumentError {
      setState(() => _error = 'Choose valid, distinct pickup and destination coordinates.');
      return;
    }
    setState(() { _busy = true; _error = null; _quote = null; _rideId = null; _requestKey = null; });
    try {
      final quote = await widget.repository.quote(route);
      if (!_active) return;
      if (!quote.expiresAt.isAfter(DateTime.now())) throw StateError('Expired quote.');
      final random = Random.secure();
      final key = List.generate(24, (_) => random.nextInt(256).toRadixString(16).padLeft(2, '0')).join();
      setState(() { _quote = quote; _route = route; _requestKey = key; });
    } catch (_) {
      if (_active) setState(() => _error = 'A live fare could not be obtained. Fajify Ride may not be configured.');
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _request() async {
    final quote = _quote, route = _route, key = _requestKey;
    if (!_active || _busy || quote == null || route == null || key == null || _rideId != null) return;
    if (!_uncertain && !quote.expiresAt.isAfter(DateTime.now())) {
      setState(() { _quote = null; _error = 'This fare expired. Get a new quote.'; });
      return;
    }
    setState(() { _busy = true; _error = null; });
    try {
      final id = await widget.repository.create(route, quote, key);
      if (!_active) return;
      setState(() { _rideId = id; _uncertain = false; _busy = false; });
      await _history();
    } catch (_) {
      if (_active) {
        setState(() {
          _uncertain = true;
          _error = 'Ride request not confirmed. Refresh your history or retry the SAME request key to avoid duplicates.';
        });
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String _money(BigInt minor, String currency) =>
    '$currency ${minor ~/ BigInt.from(100)}.${(minor % BigInt.from(100)).toString().padLeft(2, '0')}';

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(
      title: const Column(crossAxisAlignment: CrossAxisAlignment.start, mainAxisSize: MainAxisSize.min, children: [
        Text('Transportation', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
        Text('Book a ride to your venue', style: TextStyle(fontSize: 12, color: FajiColors.textSecondary)),
      ]),
      toolbarHeight: 76, centerTitle: false, titleSpacing: 20, backgroundColor: FajiColors.surface,
      bottom: const PreferredSize(preferredSize: Size.fromHeight(1),
        child: Divider(height: 1, color: FajiColors.border)),
    ),
    body: AnimatedBuilder(animation: widget.accountChanges, builder: (context, _) {
      if (!_active) return const Center(child: Text('Sign in to view your rides.'));
      final quote = _quote;
      return ListView(padding: const EdgeInsets.all(20), children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(20),
          child: Stack(children: [
            Positioned.fill(child: Image.asset(
              'assets/home_images/photo-1494976388531-d1058494cdd8.jpg',
              fit: BoxFit.cover,
            )),
            Positioned.fill(child: ColoredBox(color: const Color(0xff050c1e).withValues(alpha: .82))),
            Padding(
              padding: const EdgeInsets.all(20),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                const Text('ADD-ON', style: TextStyle(color: Colors.white70, fontSize: 11, fontWeight: FontWeight.w700, letterSpacing: 1.2)),
                const SizedBox(height: 8),
                const Text('Need a ride to the venue?', style: TextStyle(color: Colors.white, fontSize: 18, fontWeight: FontWeight.w800)),
                const SizedBox(height: 6),
                const Text('Fajify Ride · Standard. Request a live fare below.', style: TextStyle(color: Colors.white70, fontSize: 12)),
                const SizedBox(height: 14),
                Row(children: [
                  Expanded(child: OutlinedButton(
                    style: OutlinedButton.styleFrom(foregroundColor: Colors.white,
                      minimumSize: const Size(48, 46), shape: const StadiumBorder(),
                      side: const BorderSide(color: Colors.white54)),
                    onPressed: () => Navigator.of(context).maybePop(),
                    child: const Text('No thanks'),
                  )),
                  const SizedBox(width: 12),
                  Expanded(child: FilledButton(
                    style: FilledButton.styleFrom(minimumSize: const Size(48, 46),
                      padding: const EdgeInsets.symmetric(horizontal: 6),
                      shape: const StadiumBorder()),
                    onPressed: _busy || _uncertain ? null : () {
                      final anchor = _pickupAnchor.currentContext;
                      if (anchor != null) {
                        Scrollable.ensureVisible(anchor,
                          duration: const Duration(milliseconds: 250), alignment: .08);
                      }
                    },
                    child: const Text('Yes, get fare', style: TextStyle(fontSize: 13)),
                  )),
                ]),
              ]),
            ),
          ]),
        ),
        const SizedBox(height: 16),
        const Text('Uber, Bolt, third-party booking and road ETA are not connected.',
          style: TextStyle(color: FajiColors.textSecondary, fontSize: 12)),
        const SizedBox(height: 12),
        for (var i = 0; i < _fields.length; i++) ...[
          TextField(key: i == 0 ? _pickupAnchor : null, controller: _fields[i], enabled: !_busy && !_uncertain,
            onChanged: (_) => _clearQuote(),
            keyboardType: const TextInputType.numberWithOptions(decimal: true, signed: true),
            decoration: InputDecoration(labelText: const [
              'Pickup latitude', 'Pickup longitude', 'Destination latitude', 'Destination longitude',
            ][i])),
          const SizedBox(height: 8),
        ],
        FilledButton(onPressed: _busy || _uncertain ? null : _getQuote, child: const Text('Get live fare')),
        if (_busy) const LinearProgressIndicator(),
        if (_error != null) Text(_error!, style: const TextStyle(color: FajiColors.error)),
        if (quote != null) Card(child: Padding(padding: const EdgeInsets.all(16), child: Column(
          crossAxisAlignment: CrossAxisAlignment.start, children: [
            const Text('Server fare estimate'),
            Text(_money(quote.amountMinor, quote.currency), style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 24)),
            const Text('Straight-line estimate, not road distance or a guaranteed arrival time.'),
            Text('Valid until ${TimeOfDay.fromDateTime(quote.expiresAt.toLocal()).format(context)}'),
            FilledButton(onPressed: _busy || _rideId != null ? null : _request,
              child: Text(_uncertain ? 'Retry same ride request' : 'Request ride')),
          ],
        ))),
        if (_rideId != null) const Text('Ride request accepted by server. Check ride history for current status. No payment has been made.'),
        const SizedBox(height: 24),
        Row(children: [
          const Expanded(child: Text('My rides', style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800))),
          TextButton(onPressed: _busy ? null : () => _history(), child: const Text('Refresh')),
        ]),
        if (_rides.isEmpty && !_busy) const Text('No rides in the loaded history.'),
        for (final ride in _rides) Card(child: ListTile(
          leading: const Icon(Icons.directions_car_outlined, color: FajiColors.primary),
          title: Text(ride.status.replaceAll('_', ' ')),
          subtitle: Text(_money(ride.amountMinor, ride.currency)),
          trailing: Text(MaterialLocalizations.of(context).formatMediumDate(ride.createdAt.toLocal())),
        )),
        if (_nextOffset != null) TextButton(onPressed: _busy ? null : () => _history(more: true),
          child: const Text('Load more')),
        TextButton(onPressed: () => Navigator.of(context).maybePop(), child: const Text('Continue without a ride')),
      ]);
    }),
  );
}

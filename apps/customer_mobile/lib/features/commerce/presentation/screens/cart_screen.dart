import 'package:flutter/material.dart';

import '../../../auth/presentation/customer_auth_navigation.dart';

/// Restaurant reservation cart. Kept separate from delivery and global carts.
class CartScreen extends StatefulWidget {
  const CartScreen({
    super.key,
    required this.onBack,
    required this.onCheckout,
    this.onVenueDetails,
  });
  final VoidCallback onBack;
  final ValueChanged<int> onCheckout;
  final VoidCallback? onVenueDetails;
  @override
  State<CartScreen> createState() => _CartScreenState();
}

class _CartScreenState extends State<CartScreen> {
  static const _red = Color(0xfffa3f38);
  final _qty = <String, int>{};
  bool? _transport;
  bool _promoOpen = false;
  String _promoDraft = '';
  final _promoController = TextEditingController();
  static const _addons = [
    ('Romantic Table Setup', 10000, 'photo-1515003197210-e0cd71810b5f.jpg'),
    ('Birthday Surprise', 10000, 'photo-1481349518771-20055b2a7b24.jpg'),
    ('Flower Bouquet', 15000, 'photo-1561181286-d3fee7d55364.jpg'),
    ('Champagne Bottle', 20000, 'photo-1558618666-fcd25c85cd64.jpg'),
  ];
  int get _addonTotal =>
      _addons.fold(0, (s, a) => s + a.$2 * (_qty[a.$1] ?? 0));
  int get _total => 30000 + _addonTotal + (_transport == true ? 8500 : 0);

  @override
  void dispose() {
    _promoController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: const Color(0xfff8f8f8),
    appBar: AppBar(
      leading: IconButton(
        onPressed: widget.onBack,
        icon: const Icon(Icons.chevron_left),
      ),
      title: const Text(
        'Your Cart (1)',
        style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
      ),
    ),
    body: ListView(
      padding: const EdgeInsets.fromLTRB(20, 16, 20, 30),
      children: [
        _panel(
          Row(
            children: [
              Icon(Icons.restaurant, color: _red),
              SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    TextButton(
                      onPressed:
                          widget.onVenueDetails ??
                          () => Navigator.of(context).pushNamed(
                            CustomerDestination.venueDetail,
                            arguments: const CustomerVenueDestination(
                              venueId: 'demo-venue-shiro-lagos',
                              businessId: 'demo-business-shiro-lagos',
                              isPlaceholder: true,
                            ),
                          ),
                      style: TextButton.styleFrom(
                        padding: EdgeInsets.zero,
                        minimumSize: Size.zero,
                        tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                        alignment: Alignment.centerLeft,
                      ),
                      child: const Text(
                        'Shiro Restaurant',
                        style: TextStyle(
                          fontWeight: FontWeight.w800,
                          color: Colors.black,
                        ),
                      ),
                    ),
                    Text(
                      'Reservation · 2 guests · 6:00 PM',
                      style: TextStyle(color: Colors.black54, fontSize: 12),
                    ),
                  ],
                ),
              ),
              Text('₦30,000', style: TextStyle(fontWeight: FontWeight.w800)),
            ],
          ),
        ),
        const SizedBox(height: 18),
        const Text(
          'Special requests & experiences',
          style: TextStyle(fontWeight: FontWeight.w800, fontSize: 16),
        ),
        const SizedBox(height: 10),
        for (final a in _addons)
          _panel(
            Row(
              children: [
                ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: Image.asset(
                    'assets/home_images/${a.$3}',
                    width: 58,
                    height: 58,
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) => const SizedBox(
                      width: 58,
                      height: 58,
                      child: Icon(Icons.card_giftcard),
                    ),
                  ),
                ),
                const SizedBox(width: 12),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        a.$1,
                        style: const TextStyle(fontWeight: FontWeight.w700),
                      ),
                      Text(
                        '₦${a.$2}',
                        style: const TextStyle(
                          color: _red,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ],
                  ),
                ),
                if ((_qty[a.$1] ?? 0) > 0) ...[
                  IconButton(
                    key: ValueKey('reservation-addon-decrement-${a.$1}'),
                    tooltip: 'Remove one ${a.$1}',
                    onPressed: () => setState(() {
                      final next = (_qty[a.$1] ?? 0) - 1;
                      if (next <= 0) {
                        _qty.remove(a.$1);
                      } else {
                        _qty[a.$1] = next;
                      }
                    }),
                    icon: const Icon(Icons.remove_circle_outline, color: _red),
                  ),
                  Text('${_qty[a.$1]}'),
                ],
                IconButton(
                  key: ValueKey('reservation-addon-increment-${a.$1}'),
                  tooltip: 'Add one ${a.$1}',
                  onPressed: () => setState(
                    () => _qty.update(a.$1, (v) => v + 1, ifAbsent: () => 1),
                  ),
                  icon: const Icon(Icons.add_circle_outline, color: _red),
                ),
              ],
            ),
          ),
        const SizedBox(height: 12),
        _panel(
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Need a ride to the venue?',
                style: TextStyle(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 6),
              const Text(
                'Ride request preview · ₦8,500',
                style: TextStyle(color: Colors.black54),
              ),
              Wrap(
                children: [
                  TextButton(
                    onPressed: () => setState(() => _transport = true),
                    child: Text(
                      _transport == true ? 'Added ✓' : 'Add ride',
                      style: const TextStyle(color: _red),
                    ),
                  ),
                  if (_transport == true)
                    TextButton(
                      key: const ValueKey('reservation-cart-remove-transport'),
                      onPressed: () => setState(() => _transport = null),
                      child: const Text('Remove transportation'),
                    )
                  else
                    TextButton(
                      onPressed: () => setState(() => _transport = false),
                      child: const Text('No thanks'),
                    ),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        _panel(
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              TextButton(
                key: const ValueKey('reservation-cart-promo-toggle'),
                onPressed: () => setState(() => _promoOpen = !_promoOpen),
                child: const Text('Have a promo code? Apply ›'),
              ),
              if (_promoOpen) ...[
                TextField(
                  key: const ValueKey('reservation-cart-promo-input'),
                  controller: _promoController,
                  onChanged: (value) => setState(() => _promoDraft = value),
                  decoration: const InputDecoration(
                    labelText: 'Demo code reference',
                  ),
                ),
                Text(
                  _promoDraft.isEmpty
                      ? 'Promotion codes are unavailable in this demonstration.'
                      : 'Code entered for preview only; no discount is applied.',
                  key: const ValueKey('reservation-cart-promo-disclosure'),
                  style: const TextStyle(color: Colors.black54, fontSize: 12),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 12),
        _panel(
          Column(
            children: [
              _row('Reservation', 30000),
              if (_addonTotal > 0) _row('Experiences', _addonTotal),
              if (_transport == true) _row('Transport preview', 8500),
              const Divider(),
              _row('Total', _total, bold: true),
            ],
          ),
        ),
        const SizedBox(height: 12),
        const Text(
          'Demonstration only · no reservation or ride request is submitted.',
          style: TextStyle(color: Colors.black54, fontSize: 12),
        ),
      ],
    ),
    bottomNavigationBar: SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: FilledButton(
          onPressed: () => widget.onCheckout(_total),
          style: FilledButton.styleFrom(
            backgroundColor: _red,
            padding: const EdgeInsets.all(16),
          ),
          child: Text('Continue · ₦$_total'),
        ),
      ),
    ),
  );
  Widget _panel(Widget c) => Container(
    margin: const EdgeInsets.only(bottom: 8),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(16),
      border: Border.all(color: const Color(0xffeeeeee)),
    ),
    child: c,
  );
  Widget _row(String label, int value, {bool bold = false}) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 5),
    child: Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(
          label,
          style: TextStyle(fontWeight: bold ? FontWeight.w800 : null),
        ),
        Text(
          '₦$value',
          style: TextStyle(
            color: bold ? _red : null,
            fontWeight: bold ? FontWeight.w800 : null,
          ),
        ),
      ],
    ),
  );
}

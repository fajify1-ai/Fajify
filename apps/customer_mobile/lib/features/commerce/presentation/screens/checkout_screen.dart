import 'package:flutter/material.dart';

/// Figma checkout presentation. Payment controls are visual only; this widget
/// never collects card details or calls a payment provider.
class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({
    super.key,
    required this.totalNaira,
    required this.onBack,
    required this.onPreviewConfirmation,
  });
  final int totalNaira;
  final VoidCallback onBack;
  final VoidCallback onPreviewConfirmation;
  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  static const _red = Color(0xfffa3f38);
  String _payment = 'card';
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: const Color(0xfff8f8f8),
    appBar: AppBar(
      leading: IconButton(
        onPressed: widget.onBack,
        icon: const Icon(Icons.chevron_left),
      ),
      title: const Text(
        'Book your Reservation',
        style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
      ),
    ),
    body: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(20),
          child: Image.asset(
            'assets/home_images/photo-1559339352-11d035aa65de.jpg',
            height: 180,
            fit: BoxFit.cover,
          ),
        ),
        const SizedBox(height: 12),
        const Row(
          children: [
            Expanded(
              child: Text(
                'Shiro Restaurant',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
              ),
            ),
            Text(
              '★★★★★ 4.8',
              style: TextStyle(color: Color(0xffffc107), fontSize: 12),
            ),
          ],
        ),
        const Text(
          '📍 Victoria Island, Lagos',
          style: TextStyle(color: Colors.black54, fontSize: 12),
        ),
        const SizedBox(height: 14),
        _panel(
          const Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                "What's Included",
                style: TextStyle(fontWeight: FontWeight.w800),
              ),
              SizedBox(height: 12),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceAround,
                children: [
                  Text('🍽️\nDining'),
                  Text('🥂\nExperience'),
                  Text('🎟️\nEntry'),
                ],
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        _panel(
          const Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Booking Details',
                style: TextStyle(fontWeight: FontWeight.w800),
              ),
              SizedBox(height: 12),
              Text('Date                         Sep 9, 2025'),
              Text('Time                         06:00 PM'),
              Text('Guests                               2'),
            ],
          ),
        ),
        const SizedBox(height: 12),
        _panel(
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Price Breakdown',
                style: TextStyle(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 10),
              _line('Package / Reservation', widget.totalNaira),
              const Divider(),
              _line('Total', widget.totalNaira, strong: true),
            ],
          ),
        ),
        const SizedBox(height: 12),
        _panel(
          RadioGroup<String>(
            groupValue: _payment,
            onChanged: (value) => setState(() => _payment = value ?? _payment),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Payment Method',
                  style: TextStyle(fontWeight: FontWeight.w800),
                ),
                for (final option in const [
                  ('card', 'Credit / Debit Card', 'Visa · Mastercard'),
                  ('transfer', 'Bank Transfer', 'Secure bank transfer'),
                  ('wallet', 'Fajify Wallet', 'Balance payment'),
                ])
                  RadioListTile<String>(
                    contentPadding: EdgeInsets.zero,
                    activeColor: _red,
                    value: option.$1,
                    title: Text(option.$2),
                    subtitle: Text(
                      option.$3,
                      style: const TextStyle(fontSize: 12),
                    ),
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 10),
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color: const Color(0xfffff5f5),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: const Color(0xffffd6d4)),
          ),
          child: const Text(
            'Demonstration checkout. Payment is disabled and no reservation or charge will be created.',
            style: TextStyle(fontSize: 12),
          ),
        ),
        const SizedBox(height: 80),
      ],
    ),
    bottomNavigationBar: SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: FilledButton(
          onPressed: widget.onPreviewConfirmation,
          style: FilledButton.styleFrom(
            backgroundColor: _red,
            padding: const EdgeInsets.all(16),
          ),
          child: Text('Preview confirmation · ₦${widget.totalNaira}'),
        ),
      ),
    ),
  );
  Widget _panel(Widget child) => Container(
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      color: Colors.white,
      border: Border.all(color: const Color(0x000ffeee)),
      borderRadius: BorderRadius.circular(18),
    ),
    child: Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(18),
      child: child,
    ),
  );
  Widget _line(String label, int amount, {bool strong = false}) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 5),
    child: Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Expanded(
          child: Text(
            label,
            style: TextStyle(fontWeight: strong ? FontWeight.w800 : null),
          ),
        ),
        Text(
          '₦$amount',
          textAlign: TextAlign.right,
          style: TextStyle(
            color: strong ? _red : null,
            fontWeight: strong ? FontWeight.w800 : null,
          ),
        ),
      ],
    ),
  );
}

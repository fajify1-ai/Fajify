import 'package:flutter/material.dart';

/// Explicitly simulated confirmation. It is not a backend booking/ticket.
class ConfirmationScreen extends StatelessWidget {
  const ConfirmationScreen({
    super.key,
    required this.onHome,
    required this.onTickets,
    required this.onBack,
  });
  final VoidCallback onHome;
  final VoidCallback onTickets;
  final VoidCallback onBack;
  static const _red = Color(0xfffa3f38);
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: const Color(0xfff8f8f8),
    appBar: AppBar(
      leading: IconButton(
        onPressed: onBack,
        icon: const Icon(Icons.chevron_left),
      ),
      title: const Text(
        'Booking Preview',
        style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
      ),
    ),
    body: ListView(
      padding: const EdgeInsets.fromLTRB(20, 28, 20, 24),
      children: [
        Center(
          child: Container(
            width: 96,
            height: 96,
            decoration: const BoxDecoration(
              color: Color(0xffffe8e8),
              shape: BoxShape.circle,
            ),
            child: const Icon(Icons.check, size: 48, color: _red),
          ),
        ),
        const SizedBox(height: 20),
        Container(
          padding: const EdgeInsets.all(20),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(18),
            border: Border.all(color: const Color(0x000ffeee)),
          ),
          child: const Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Reservation Summary',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
              ),
              SizedBox(height: 18),
              _SummaryRow('Restaurant', 'Shiro Restaurant'),
              _SummaryRow('Date & Time', 'Sep 9, 2025 · 06:00 PM'),
              _SummaryRow('Guest', '2 Guest'),
              _SummaryRow('Seating', 'Indoor'),
              Divider(height: 28),
              _SummaryRow('Reference', 'DEMO PREVIEW', emphasized: true),
            ],
          ),
        ),
        const SizedBox(height: 14),
        Container(
          padding: const EdgeInsets.all(14),
          decoration: BoxDecoration(
            color: const Color(0xfffff5f5),
            border: Border.all(color: const Color(0xffffd6d4)),
            borderRadius: BorderRadius.circular(14),
          ),
          child: const Text(
            'This is a local demonstration preview. No payment, booking, or redeemable ticket was created.',
            style: TextStyle(fontSize: 12),
          ),
        ),
        const SizedBox(height: 22),
        const Text(
          "What's Next?",
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 10),
        _action(
          Icons.receipt_long,
          'View My Booking',
          'Demo previews are not redeemable',
          onTickets,
        ),
        const SizedBox(height: 10),
        _action(
          Icons.home_outlined,
          'Back to Home',
          'Continue exploring',
          onHome,
        ),
      ],
    ),
  );
  Widget _action(
    IconData icon,
    String title,
    String subtitle,
    VoidCallback tap,
  ) => InkWell(
    onTap: tap,
    child: Container(
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: Colors.white,
        border: Border.all(color: const Color(0x000ffeee)),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Row(
        children: [
          Icon(icon, color: _red),
          const SizedBox(width: 12),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  title,
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
                Text(
                  subtitle,
                  style: const TextStyle(color: Colors.black54, fontSize: 12),
                ),
              ],
            ),
          ),
          const Icon(Icons.chevron_right),
        ],
      ),
    ),
  );
}

class _SummaryRow extends StatelessWidget {
  const _SummaryRow(this.label, this.value, {this.emphasized = false});
  final String label, value;
  final bool emphasized;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Expanded(
          child: Text(
            label,
            style: const TextStyle(color: Colors.black54, fontSize: 14),
          ),
        ),
        Expanded(
          child: Text(
            value,
            textAlign: TextAlign.right,
            style: TextStyle(
              fontWeight: FontWeight.w700,
              color: emphasized ? const Color(0xfffa3f38) : null,
              fontSize: 14,
            ),
          ),
        ),
      ],
    ),
  );
}

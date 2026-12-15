import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../auth/presentation/customer_auth_navigation.dart';

/// Explicitly simulated confirmation. It is not a backend booking/ticket.
class ConfirmationScreen extends StatelessWidget {
  const ConfirmationScreen({
    super.key,
    required this.onHome,
    required this.onTickets,
    required this.onBack,
    this.onRide,
    this.onShare,
    this.reservationName = 'Shiro Restaurant',
    this.reservationDate,
    this.reservationTime = '06:00 PM',
    this.guests = 2,
    this.demoTicketPreviewEnabled = false,
  });
  final VoidCallback onHome;
  final VoidCallback onTickets;
  final VoidCallback onBack;
  final VoidCallback? onRide;
  final VoidCallback? onShare;
  final String reservationName;
  final DateTime? reservationDate;
  final String reservationTime;
  final int guests;
  final bool demoTicketPreviewEnabled;
  static const _red = Color(0xfffa3f38);
  String get _formattedDate {
    final date = reservationDate;
    if (date == null) return 'Sep 9, 2025';
    const months = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    return '${months[date.month - 1]} ${date.day}, ${date.year}';
  }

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
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Reservation Summary',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
              ),
              SizedBox(height: 18),
              _SummaryRow('Restaurant', reservationName),
              _SummaryRow('Date & Time', '$_formattedDate · $reservationTime'),
              _SummaryRow('Guest', '$guests Guest${guests == 1 ? '' : 's'}'),
              _SummaryRow('Seating', 'Indoor'),
              Divider(height: 28),
              Row(
                children: [
                  const Expanded(
                    child: Text(
                      'Reference',
                      style: TextStyle(color: Colors.black54, fontSize: 13),
                    ),
                  ),
                  const Text(
                    'DEMO PREVIEW',
                    style: TextStyle(color: _red, fontWeight: FontWeight.w900),
                  ),
                  IconButton(
                    key: const ValueKey('demo-reference-copy'),
                    tooltip: 'Copy demo reference',
                    visualDensity: VisualDensity.compact,
                    onPressed: () {
                      Clipboard.setData(
                        const ClipboardData(text: 'DEMO PREVIEW'),
                      );
                      ScaffoldMessenger.of(context)
                        ..hideCurrentSnackBar()
                        ..showSnackBar(
                          const SnackBar(
                            content: Text('Demo reference copied'),
                          ),
                        );
                    },
                    icon: const Icon(Icons.copy_rounded, size: 18),
                  ),
                ],
              ),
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
            'This is a local demonstration preview. No payment, live booking, or redeemable ticket was created.',
            style: TextStyle(fontSize: 12),
          ),
        ),
        const SizedBox(height: 22),
        if (demoTicketPreviewEnabled) ...[
          OutlinedButton.icon(
            key: const ValueKey('demo-ticket-preview-open'),
            onPressed: () => showDialog<void>(
              context: context,
              barrierDismissible: true,
              builder: (_) => _NonRedeemableTicketPreview(
                title: reservationName,
                dateTime: '$_formattedDate · $reservationTime',
                guests: guests,
              ),
            ),
            icon: const Icon(Icons.confirmation_number_outlined),
            label: const Text('Preview ticket overlay · demo only'),
          ),
          const SizedBox(height: 10),
        ],
        const Text(
          "What's Next?",
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 10),
        _action(
          Icons.directions_car_outlined,
          'Book a Ride',
          'Preview transportation options; no ride is requested',
          onRide ??
              () =>
                  Navigator.of(context)
                      .pushNamed(CustomerDestination.transportation),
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
          Icons.share_outlined,
          'Share Reservation',
          'Open the local invitation preview',
          onShare ??
              () =>
                  Navigator.of(context)
                      .pushNamed(CustomerDestination.inviteFriends),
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

class _NonRedeemableTicketPreview extends StatefulWidget {
  const _NonRedeemableTicketPreview({
    required this.title,
    required this.dateTime,
    required this.guests,
  });
  final String title;
  final String dateTime;
  final int guests;

  @override
  State<_NonRedeemableTicketPreview> createState() =>
      _NonRedeemableTicketPreviewState();
}

class _NonRedeemableTicketPreviewState
    extends State<_NonRedeemableTicketPreview> {
  String _car = 'Comfort';

  @override
  Widget build(BuildContext context) => AlertDialog(
    key: const ValueKey('non-redeemable-ticket-preview'),
    title: Row(
      children: [
        const Expanded(child: Text('Ticket preview')),
        IconButton(
          key: const ValueKey('demo-ticket-preview-close'),
          tooltip: 'Close ticket preview',
          onPressed: () => Navigator.of(context).pop(),
          icon: const Icon(Icons.close),
        ),
      ],
    ),
    content: SingleChildScrollView(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Container(
            width: double.infinity,
            padding: const EdgeInsets.all(14),
            decoration: BoxDecoration(
              color: const Color(0xfffff5f5),
              border: Border.all(color: const Color(0xffffd6d4)),
              borderRadius: BorderRadius.circular(14),
            ),
            child: const Text(
              'DEMONSTRATION FIXTURE · NOT REDEEMABLE',
              key: ValueKey('demo-ticket-nonredeemable-label'),
              textAlign: TextAlign.center,
              style: TextStyle(
                color: Color(0xfffa3f38),
                fontSize: 12,
                fontWeight: FontWeight.w900,
              ),
            ),
          ),
          const SizedBox(height: 12),
          Text(
            widget.title,
            style: const TextStyle(fontWeight: FontWeight.w800),
          ),
          Text(widget.dateTime),
          Text('${widget.guests} guests'),
          const SizedBox(height: 14),
          const Text(
            'Transport choice preview',
            style: TextStyle(fontWeight: FontWeight.w800),
          ),
          const Text('Illustrative only. No trip is requested or added.'),
          const SizedBox(height: 8),
          Wrap(
            spacing: 8,
            children: [
              for (final car in const ['Economy', 'Comfort', 'Premium'])
                ChoiceChip(
                  key: ValueKey('demo-ticket-car-$car'),
                  label: Text(car),
                  selected: _car == car,
                  onSelected: (_) => setState(() => _car = car),
                ),
            ],
          ),
          Text(
            'Selected: $_car',
            key: const ValueKey('demo-ticket-car-selected'),
          ),
          const SizedBox(height: 8),
          const Text('No payment or server-issued ticket exists.'),
        ],
      ),
    ),
    actions: [
      TextButton(
        key: const ValueKey('demo-ticket-preview-done'),
        onPressed: () => Navigator.of(context).pop(),
        child: const Text('Close preview'),
      ),
    ],
  );
}

class _SummaryRow extends StatelessWidget {
  const _SummaryRow(this.label, this.value);
  final String label, value;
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
              fontSize: 14,
            ),
          ),
        ),
      ],
    ),
  );
}

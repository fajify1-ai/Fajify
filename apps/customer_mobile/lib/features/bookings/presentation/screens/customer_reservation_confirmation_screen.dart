import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../data/models/customer_reservation.dart';

/// Figma Make ConfirmationScreen layout, filled only with the confirmed
/// backend reservation. No sample booking ID, seating, ticket or payment.
class CustomerReservationConfirmationScreen extends StatelessWidget {
  const CustomerReservationConfirmationScreen({
    required this.record,
    required this.venueName,
    required this.selectedTime,
    required this.onBookings,
    required this.onHome,
    this.onRide,
    super.key,
  });

  final ReservationRecord record;
  final String venueName, selectedTime;
  final VoidCallback onBookings, onHome;
  final VoidCallback? onRide;

  static const _pink = Color(0xffffe8e8);
  static const _info = Color(0xfffff5f5);
  static const _border = Color(0xffeeeeee);

  Widget _summaryRow(String label, String value) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Expanded(child: Text(label, style: const TextStyle(fontSize: 14, color: FajiColors.textSecondary))),
      const SizedBox(width: 12),
      Expanded(child: Text(value, textAlign: TextAlign.end,
        style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700))),
    ]),
  );

  Widget _next(IconData icon, String title, String subtitle, VoidCallback action) =>
    Material(
      color: FajiColors.surface,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16), side: const BorderSide(color: _border)),
      child: InkWell(
        borderRadius: BorderRadius.circular(16),
        onTap: action,
        child: Padding(
          padding: const EdgeInsets.all(16),
          child: Row(children: [
            Container(
              width: 44, height: 44,
              decoration: BoxDecoration(color: _info, borderRadius: BorderRadius.circular(12)),
              child: Icon(icon, size: 22, color: FajiColors.primary),
            ),
            const SizedBox(width: 16),
            Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              Text(title, style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
              Text(subtitle, style: const TextStyle(fontSize: 12, color: FajiColors.textSecondary)),
            ])),
            const Icon(Icons.chevron_right, size: 18, color: FajiColors.textSecondary),
          ]),
        ),
      ),
    );

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(
      backgroundColor: FajiColors.surface,
      title: record.isConfirmed ? const Text('Reservation confirmed!', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)) : null,
      centerTitle: true,
      leading: IconButton(onPressed: onHome, tooltip: 'Return home', icon: const Icon(Icons.chevron_left)),
    ),
    body: !record.isConfirmed
        ? const Center(child: Text('Reservation is not confirmed.'))
        : ListView(
            padding: const EdgeInsets.fromLTRB(20, 32, 20, 40),
            children: [
              Center(
                child: Container(
                  width: 106, height: 106,
                  decoration: BoxDecoration(color: _pink.withValues(alpha: .4), shape: BoxShape.circle),
                  alignment: Alignment.center,
                  child: Container(
                    width: 96, height: 96,
                    decoration: const BoxDecoration(color: _pink, shape: BoxShape.circle),
                    child: const Icon(Icons.check, color: FajiColors.primary, size: 48),
                  ),
                ),
              ),
              const SizedBox(height: 24),
              Container(
                decoration: BoxDecoration(
                  color: FajiColors.surface,
                  borderRadius: BorderRadius.circular(18),
                  border: Border.all(color: _border),
                ),
                padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 16),
                child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  const Text('Reservation Summary', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 16),
                  _summaryRow('Restaurant', venueName),
                  _summaryRow('Date & Time', selectedTime),
                  _summaryRow('Guests', '${record.guests}'),
                  const Divider(color: _border),
                  const SizedBox(height: 8),
                  const Text('Booking ID', style: TextStyle(fontSize: 14, fontWeight: FontWeight.w700)),
                  Row(children: [
                    Expanded(child: SelectableText(record.id, style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700, color: FajiColors.primary))),
                    IconButton(
                      tooltip: 'Copy booking ID',
                      onPressed: () async {
                        await Clipboard.setData(ClipboardData(text: record.id));
                        if (context.mounted) ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Booking ID copied')));
                      },
                      icon: const Icon(Icons.copy_outlined, size: 18, color: FajiColors.textSecondary),
                    ),
                  ]),
                ]),
              ),
              const SizedBox(height: 16),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
                decoration: BoxDecoration(
                  color: _info, borderRadius: BorderRadius.circular(14),
                  border: Border.all(color: const Color(0xffffd6d4)),
                ),
                child: const Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Icon(Icons.info_outline, color: FajiColors.primary, size: 20),
                  SizedBox(width: 12),
                  Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text('Save this information', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
                    SizedBox(height: 4),
                    Text('No payment or ticket was issued.', style: TextStyle(fontSize: 12, color: FajiColors.textSecondary)),
                  ])),
                ]),
              ),
              const SizedBox(height: 24),
              const Text("What's Next?", style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
              const SizedBox(height: 12),
              if (onRide != null) ...[
                _next(Icons.local_taxi_outlined, 'Arrange transportation', 'Get a ride to $venueName', onRide!),
                const SizedBox(height: 12),
              ],
              _next(Icons.event_available_outlined, 'View my bookings', 'See your confirmed reservation', onBookings),
              const SizedBox(height: 24),
              FilledButton(onPressed: onHome, style: FilledButton.styleFrom(
                minimumSize: const Size.fromHeight(52),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
              ), child: const Text('Back to Home')),
            ],
          ),
  );
}

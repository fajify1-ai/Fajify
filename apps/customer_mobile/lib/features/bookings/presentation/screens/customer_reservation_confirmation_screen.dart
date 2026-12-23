import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../data/models/customer_reservation.dart';

/// Presents only a confirmed backend free-service reservation. It does not
/// invent a payment, a ticket, or a venue reservation reference.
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

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(),
    body: !record.isConfirmed
        ? const Center(child: Text('Reservation is not confirmed.'))
        : ListView(
            padding: const EdgeInsets.all(24),
            children: [
              const SizedBox(height: 35),
              const Icon(Icons.check_circle, color: Color(0xff16a34a), size: 76),
              const SizedBox(height: 20),
              const Text('Reservation confirmed!',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontWeight: FontWeight.w800, fontSize: 26)),
              const SizedBox(height: 10),
              const Text('Your free service reservation is confirmed by the server.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: FajiColors.textSecondary)),
              const SizedBox(height: 24),
              Card(
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
                child: Padding(
                  padding: const EdgeInsets.all(18),
                  child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                    Text(venueName, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                    const SizedBox(height: 12),
                    Text('Selected time: $selectedTime'),
                    Text('Guests: ${record.guests}'),
                    const SizedBox(height: 12),
                    const Text('Reservation reference', style: TextStyle(color: FajiColors.textSecondary)),
                    SelectableText(record.id),
                    const SizedBox(height: 10),
                    const Text('No payment or ticket was issued.'),
                  ]),
                ),
              ),
              const SizedBox(height: 22),
              FilledButton(onPressed: onBookings, child: const Text('View my bookings')),
              if (onRide != null) OutlinedButton(onPressed: onRide, child: const Text('Arrange transportation')),
              OutlinedButton(onPressed: onHome, child: const Text('Back to Home')),
            ],
          ),
  );
}

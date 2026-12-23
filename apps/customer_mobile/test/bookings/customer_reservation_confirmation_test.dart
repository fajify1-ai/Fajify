import 'package:faji_app/features/bookings/data/models/customer_reservation.dart';
import 'package:faji_app/features/bookings/presentation/screens/customer_reservation_confirmation_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

ReservationRecord _record(ReservationStatus status) => ReservationRecord(
  id: '11111111-1111-4111-8111-111111111111',
  businessId: '22222222-2222-4222-8222-222222222222',
  branchId: '33333333-3333-4333-8333-333333333333',
  availabilityId: '44444444-4444-4444-8444-444444444444',
  guests: 3, guestName: 'QA guest', status: status,
  createdAt: DateTime.utc(2026, 12, 23),
);

void main() {
  testWidgets('confirmed reservation shows the server reference and guests', (tester) async {
    var bookings = 0, home = 0, rides = 0;
    await tester.pumpWidget(MaterialApp(home: CustomerReservationConfirmationScreen(
      record: _record(ReservationStatus.confirmed), venueName: 'QA Venue',
      selectedTime: '1/1/2099 · 6:00 PM',
      onBookings: () => bookings++, onHome: () => home++, onRide: () => rides++,
    )));
    await tester.pumpAndSettle();
    expect(find.text('Reservation confirmed!'), findsOneWidget);
    expect(find.text('3'), findsOneWidget);
    expect(find.text('11111111-1111-4111-8111-111111111111'), findsOneWidget);
    expect(find.text('No payment or ticket was issued.'), findsOneWidget);
    // In the source layout the next actions sit below the summary.
    final scrollable = find.byType(Scrollable).first;
    await tester.scrollUntilVisible(find.text('Arrange transportation'), 150, scrollable: scrollable);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Arrange transportation'));
    await tester.scrollUntilVisible(find.text('View my bookings'), 150, scrollable: scrollable);
    await tester.pumpAndSettle();
    await tester.tap(find.text('View my bookings'));
    await tester.scrollUntilVisible(find.text('Back to Home'), 150, scrollable: scrollable);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Back to Home'));
    expect(bookings, 1);
    expect(rides, 1);
    expect(home, 1);
  });

  testWidgets('unconfirmed reservation never renders a success screen', (tester) async {
    await tester.pumpWidget(MaterialApp(home: CustomerReservationConfirmationScreen(
      record: _record(ReservationStatus.cancelled), venueName: 'QA Venue',
      selectedTime: '1/1/2099 · 6:00 PM',
      onBookings: () {}, onHome: () {},
    )));
    await tester.pumpAndSettle();
    expect(find.text('Reservation is not confirmed.'), findsOneWidget);
    expect(find.text('Reservation confirmed!'), findsNothing);
    expect(find.text('11111111-1111-4111-8111-111111111111'), findsNothing);
  });
}

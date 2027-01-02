import 'package:faji_app/core/customer_api/customer_api.dart';
import 'package:faji_app/features/bookings/application/reservation_controller.dart';
import 'package:faji_app/features/bookings/data/models/customer_reservation.dart';
import 'package:faji_app/features/bookings/data/repositories/customer_reservation_repository.dart';
import 'package:faji_app/features/bookings/presentation/screens/customer_booking_history.dart';
import 'package:faji_app/features/customer_app_services.dart';
import 'package:faji_app/features/events/customer_hosted_events.dart';
import 'package:faji_app/features/orders/application/orders_controller.dart';
import 'package:faji_app/features/orders/data/order_models.dart';
import 'package:faji_app/features/orders/data/orders_repository.dart';
import 'package:faji_app/features/tickets/data/customer_ticket.dart';
import 'package:faji_app/features/tickets/data/customer_tickets_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets(
    'live account history includes existing reservations, hosted events, tickets and orders',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final services = _FakeServices();
      addTearDown(services.dispose);
      await tester.pumpWidget(
        CustomerServicesScope(
          services: services,
          child: MaterialApp(
            home: Scaffold(body: CustomerBookingHistory(onExplore: () {})),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Reservation 11111111'), findsOneWidget);
      expect(find.text('Hosted birthday'), findsOneWidget);
      expect(find.text('Event ticket 22222222'), findsOneWidget);
      await tester.tap(find.text('Reservation 11111111'));
      await tester.pumpAndSettle();
      expect(find.text('Client One'), findsOneWidget);
      expect(
        find.text('Not supplied by the reservation service'),
        findsOneWidget,
      );
      await tester.pageBack();
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('bookings-tab-Orders')));
      await tester.pumpAndSettle();
      expect(find.text('Order 33333333'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('bookings-tab-Upcoming')));
      await tester.pumpAndSettle();
      services.subject = null;
      services.reservation.setAccount(null);
      services.hostedEvents.switchAccount(null);
      await tester.pumpAndSettle();
      expect(find.text('Hosted birthday'), findsNothing);
      expect(find.text('Reservation 11111111'), findsNothing);
      expect(find.text('Event ticket 22222222'), findsNothing);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );
}

class _FakeServices implements CustomerAppServices {
  @override
  String? subject = 'owner';
  @override
  final reservation = ReservationController(_Reservations())
    ..setAccount('owner');
  @override
  final hostedEvents = CustomerHostedEventsController(_Events())
    ..switchAccount('owner');
  @override
  final orders = OrdersController(_Orders());
  @override
  final tickets = _Tickets();
  @override
  void dispose() {
    reservation.dispose();
    hostedEvents.dispose();
    orders.dispose();
  }

  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Reservations implements CustomerReservationRepository {
  final record = ReservationRecord(
    id: '11111111-1111-4111-8111-111111111111',
    businessId: 'business',
    branchId: 'branch',
    availabilityId: 'availability',
    guests: 2,
    guestName: 'Client One',
    status: ReservationStatus.confirmed,
    createdAt: DateTime.now(),
  );
  @override
  Future<ReservationPage> history({
    required String subject,
    int limit = 20,
    int offset = 0,
  }) async => ReservationPage(items: [record], nextOffset: null);
  @override
  Future<ReservationRecord> detail({
    required String subject,
    required String id,
  }) async => record;
  @override
  void clearAccount(String subject) {}
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Events implements CustomerHostedEventsRepository {
  final event = CustomerHostedEvent(
    id: 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',
    name: 'Hosted birthday',
    description: 'Birthday plan',
    location: 'Lagos',
    startsAt: DateTime.now().add(const Duration(days: 1)),
    endsAt: DateTime.now().add(const Duration(days: 1, hours: 3)),
    capacity: 8,
    isOwner: true,
  );
  @override
  Future<CustomerPage<CustomerHostedEvent>> list({int offset = 0}) async =>
      CustomerPage(items: [event], nextOffset: null);
  @override
  Future<CustomerHostedEvent> detail(String id) async => event;
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Orders implements CustomerOrdersRepository {
  @override
  Future<CustomerOrderPage> history(
    String subject, {
    int limit = 20,
    int offset = 0,
  }) async => CustomerOrderPage(
    items: [
      CustomerOrder(
        id: '33333333-3333-4333-8333-333333333333',
        businessId: 'business',
        branchId: 'branch',
        status: CustomerOrderStatus.placed,
        totalMinor: '150000',
        currency: 'NGN',
        createdAt: DateTime.now(),
      ),
    ],
    nextOffset: null,
  );
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Tickets implements CustomerTicketsRepository {
  @override
  Future<CustomerTicketPage> list({int limit = 20, int offset = 0}) async =>
      CustomerTicketPage(
        items: [
          CustomerTicket.fromJson({
            'id': '22222222-2222-4222-8222-222222222222',
            'holdId': '44444444-4444-4444-8444-444444444444',
            'eventId': '55555555-5555-4555-8555-555555555555',
            'status': 'issued',
            'startsAt': DateTime.now()
                .toUtc()
                .add(const Duration(days: 1))
                .toIso8601String(),
            'endsAt': DateTime.now()
                .toUtc()
                .add(const Duration(days: 1, hours: 3))
                .toIso8601String(),
            'redeemedAt': null,
          }),
        ],
        nextOffset: null,
      );
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

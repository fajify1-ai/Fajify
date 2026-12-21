import 'package:faji_business/app/business_app.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/core/models.dart';
import 'package:faji_business/core/services.dart';
import 'package:faji_business/features/reservations.dart';
import 'package:faji_business/shared/business_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

class _LiveDetailController extends BusinessController {
  _LiveDetailController(Reservation reservation)
    : super(repository: MockBusinessRepository(delay: Duration.zero)) {
    data = BusinessSnapshot(
      reservations: [reservation],
      orders: [],
      menu: [],
      services: [],
    );
  }

  @override
  bool get isSample => false;

  final edits = <(String, String, bool)>[];

  @override
  Future<bool> setReservationStatus(
    String id,
    String status, {
    bool fullSimulatedRefund = false,
  }) async {
    edits.add((id, status, fullSimulatedRefund));
    return true;
  }
}

Reservation _confirmedReservation({int guests = 1}) => Reservation(
  'booking-screen-reference-2026',
  'Ari Eko',
  DateTime(2027, 1, 8),
  '9:00 AM',
  guests,
  startsAt: DateTime.now().add(const Duration(days: 1)),
  endsAt: DateTime.now().add(const Duration(days: 1, hours: 2)),
  paid: true,
  canCancelWithSimulatedRefund: true,
  payment: (
    paid: 500000,
    platformPenalty: null,
    businessPenalty: null,
    cancellationRefund: null,
    refunded: 0,
  ),
);

Future<void> _viewport(WidgetTester tester, Size size) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

void main() {
  for (final dark in [false, true]) {
    testWidgets('reservation detail fits 320dp and large text, dark=$dark', (
      tester,
    ) async {
      await _viewport(tester, const Size(320, 720));
      final reservation = _confirmedReservation();
      final controller = _LiveDetailController(reservation);
      addTearDown(controller.dispose);
      await tester.pumpWidget(
        MaterialApp(
          theme: businessTheme(darkMode: dark),
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context).copyWith(
              textScaler: const TextScaler.linear(1.5),
            ),
            child: child!,
          ),
          home: Scaffold(
            body: ReservationDetailPage(
              controller: controller,
              id: reservation.id,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Reservation details'), findsOneWidget);
      expect(find.text('Ari Eko'), findsOneWidget);
      expect(find.text('Confirmed'), findsOneWidget);
      expect(find.text('1 guest'), findsOneWidget);
      expect(find.text('1 guests'), findsNothing);
      expect(find.text('Payment confirmed'), findsOneWidget);
      expect(find.text('₦5,000'), findsOneWidget);
      final checkIn = find.text('Check in');
      await tester.ensureVisible(checkIn);
      await tester.tap(checkIn);
      await tester.pumpAndSettle();
      expect(controller.edits, [(reservation.id, 'checked_in', false)]);
      final cancel = find.widgetWithText(TextButton, 'Cancel');
      await tester.ensureVisible(cancel);
      await tester.tap(cancel);
      await tester.pumpAndSettle();
      expect(controller.edits, hasLength(1));
      await tester.tap(find.text('Confirm'));
      await tester.pumpAndSettle();
      expect(controller.edits.last, (reservation.id, 'cancelled', true));
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('floating navigation respects gesture insets and routes tabs', (
    tester,
  ) async {
    await _viewport(tester, const Size(320, 800));
    tester.view.padding = const FakeViewPadding(bottom: 24);
    addTearDown(tester.view.resetPadding);
    final controller = BusinessController(
      repository: MockBusinessRepository(delay: Duration.zero),
    );
    addTearDown(controller.dispose);
    await tester.runAsync(controller.enterDemo);
    await tester.pumpWidget(
      BusinessApp(
        controller: controller,
        initialLocation: '/dashboard',
        config: const BusinessConfig(),
      ),
    );
    await tester.pumpAndSettle();
    final floating = find.byKey(const ValueKey('business-floating-navigation'));
    expect(floating, findsOneWidget);
    final bounds = tester.getRect(floating);
    expect(bounds.left, greaterThan(0));
    expect(bounds.right, lessThan(320));
    expect(bounds.bottom, lessThan(776));
    expect(find.byType(NavigationDestination), findsNWidgets(5));
    final shape = (tester.widget<Material>(floating).shape
        as RoundedRectangleBorder);
    expect(shape.borderRadius.resolve(TextDirection.ltr).topLeft.x, greaterThan(0));
    await tester.tap(
      find.descendant(of: floating, matching: find.text('Orders')),
    );
    await tester.pumpAndSettle();
    expect(find.text('Track every order from new to completed'), findsOneWidget);
    expect(tester.widget<NavigationBar>(find.byType(NavigationBar)).selectedIndex, 2);
    expect(tester.takeException(), isNull);
  });
}

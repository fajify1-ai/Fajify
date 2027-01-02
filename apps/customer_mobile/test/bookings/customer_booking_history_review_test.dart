import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/commerce/data/customer_demo_commerce_state.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../auth/fake_auth_repository.dart';

void main() {
  final state = CustomerDemoCommerceState.instance;
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    state.clear();
  });

  testWidgets(
    'signed-in Bookings route shows saved bookings and personal events with correct statuses',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final repo = FakeAuthRepository()
        ..session = AuthSession(
          subject: 'booking-qa-owner',
          provider: IdentityProvider.betterAuth,
          expiresAt: DateTime.now().add(const Duration(hours: 1)),
          emailVerified: true,
          customerAccess: true,
        );
      final auth = AuthController(repo);
      var disposed = false;
      addTearDown(() {
        if (!disposed) auth.dispose();
      });
      addTearDown(repo.changes.close);
      await tester.pumpWidget(FajiApp(authController: auth));
      await tester.pump(const Duration(seconds: 4));
      await tester.pumpAndSettle();

      final today = DateUtils.dateOnly(DateTime.now());
      state.recordReservation(
        title: 'Shiro Lagos',
        date: today,
        time: '7:00 PM',
        guests: 2,
        location: 'Shiro Lagos',
      );
      state.recordReservation(
        title: 'Birthday hangout',
        date: today.add(const Duration(days: 3)),
        time: '4:00 PM',
        guests: 7,
        location: 'Private venue',
      );
      state.recordReservation(
        title: 'Older outing',
        date: today.subtract(const Duration(days: 2)),
        time: '4:00 PM',
        guests: 2,
        location: 'Lagos',
      );
      state.recordReservation(
        title: 'Cancelled outing',
        date: today.subtract(const Duration(days: 5)),
        time: '6:00 PM',
        guests: 2,
        location: 'Lagos',
      );
      state.cancelReservation(state.reservations.first.id);
      await state.flushPersistence();

      navigatorKey.currentState!.pushNamed(FajiRoutes.customerBookings);
      await tester.pumpAndSettle();
      expect(find.text('Bookings'), findsWidgets);
      expect(find.text('Shiro Lagos'), findsOneWidget);
      expect(find.text('Birthday hangout'), findsOneWidget);
      expect(find.text('Older outing'), findsNothing);
      expect(find.text('Cancelled outing'), findsNothing);
      await tester.tap(find.text('Birthday hangout'));
      await tester.pumpAndSettle();
      expect(find.text('Booking details'), findsOneWidget);
      expect(find.text('Private venue'), findsOneWidget);
      expect(find.text('7'), findsOneWidget);
      expect(find.textContaining('DEMONSTRATION ONLY'), findsOneWidget);
      await tester.pageBack();
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('bookings-tab-Completed')));
      await tester.pumpAndSettle();
      expect(find.text('Older outing'), findsOneWidget);
      expect(find.text('Cancelled outing'), findsNothing);
      await tester.tap(find.byKey(const ValueKey('bookings-tab-Cancelled')));
      await tester.pumpAndSettle();
      expect(find.text('Cancelled outing'), findsOneWidget);
      expect(find.text('Older outing'), findsNothing);
      await tester.tap(find.byKey(const ValueKey('bookings-tab-Upcoming')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Birthday hangout'));
      await tester.pumpAndSettle();
      state.bindAccount('other-account', enabled: true);
      await tester.pumpAndSettle();
      expect(find.text('Birthday hangout'), findsNothing);
      expect(find.text('Private venue'), findsNothing);
      await tester.pumpWidget(const SizedBox.shrink());
      auth.dispose();
      disposed = true;
      state.clear();
      expect(tester.takeException(), isNull);
    },
    skip: !DiscoveryDemoConfiguration.development.isEnabled,
  );

  test(
    'recording a new booking after restore preserves the original IDs',
    () async {
      state.bindAccount('booking-qa-owner', enabled: true);
      state.recordReservation(
        title: 'First reservation',
        date: DateTime.now(),
        time: '7:00 PM',
        guests: 2,
        location: 'Lagos',
      );
      await state.flushPersistence();
      final originalId = state.reservations.single.id;
      state.clear();
      state.bindAccount('booking-qa-owner', enabled: true);
      await state.flushPersistence();
      state.recordReservation(
        title: 'Second reservation',
        date: DateTime.now(),
        time: '7:00 PM',
        guests: 2,
        location: 'Lagos',
      );
      await state.flushPersistence();
      expect(state.reservations.map((b) => b.id).toSet(), hasLength(2));
      expect(state.reservations.any((b) => b.id == originalId), isTrue);
      state.clear();
      state.bindAccount('booking-qa-owner', enabled: true);
      await state.flushPersistence();
      expect(
        state.reservations.map((b) => b.title),
        containsAll(['First reservation', 'Second reservation']),
      );
      state.clear();
    },
  );
}

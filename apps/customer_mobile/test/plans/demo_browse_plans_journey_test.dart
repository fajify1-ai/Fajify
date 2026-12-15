import 'package:faji_app/features/bookings/data/models/booking_draft.dart';
import 'package:faji_app/features/bookings/presentation/screens/booking_reservation_screen.dart';
import 'package:faji_app/features/commerce/data/customer_demo_commerce_state.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/plans/presentation/screens/demo_browse_plans_section.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  testWidgets('Browse Plans budget and guest alternatives update locally', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final plan = DiscoveryDemoPlaceholders.browsePlans.first;
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(child: DemoBrowsePlansSection()),
        ),
      ),
    );
    await tester.pumpAndSettle();

    for (final budget in [
      'Under ₦100k',
      'Under ₦500k',
      'Under ₦50k',
      'Under ₦1M',
      'All Plans',
    ]) {
      final key = ValueKey('demo-browse-budget-$budget');
      await tester.ensureVisible(find.byKey(key));
      await tester.tap(find.byKey(key));
      await tester.pumpAndSettle();
      expect(tester.widget<ChoiceChip>(find.byKey(key)).selected, isTrue);
    }

    final guestKey = ValueKey('demo-browse-guests-${plan.id}');
    for (final guests in [
      '1 person',
      '2 people',
      '3–4 people',
      '5–6 people',
      '7–10 people',
      '10+ people',
    ]) {
      await tester.ensureVisible(find.byKey(guestKey));
      await tester.tap(find.byKey(guestKey));
      await tester.pumpAndSettle();
      await tester.tap(find.text(guests).last);
      await tester.pumpAndSettle();
      expect(
        tester.widget<DropdownButton<String>>(find.byKey(guestKey)).value,
        guests,
      );
    }
    expect(tester.takeException(), isNull);
  }, skip: !DiscoveryDemoConfiguration.development.isEnabled);

  testWidgets('Browse Plans date picker can close without losing its package', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final plan = DiscoveryDemoPlaceholders.browsePlans.first;
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(child: DemoBrowsePlansSection()),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final bookButton = find.byKey(ValueKey('demo-browse-book-${plan.id}'));
    await tester.ensureVisible(bookButton);
    await tester.tap(bookButton);
    await tester.pumpAndSettle();
    expect(find.text('Pick a Date'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.close).last);
    await tester.pumpAndSettle();
    expect(find.text(plan.name), findsOneWidget);
    expect(tester.takeException(), isNull);
  }, skip: !DiscoveryDemoConfiguration.development.isEnabled);

  testWidgets('all Browse Plans packages book without narrow-width overflow', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final demoState = CustomerDemoCommerceState.instance;
    Future<void> bookPlan({
      required DemoBrowsePlanPresentation plan,
      required double width,
      required int expectedCount,
    }) async {
      tester.view.physicalSize = Size(width, 844);
      tester.view.devicePixelRatio = 1;
      await tester.pumpWidget(
        MaterialApp(
          key: ValueKey('browse-${plan.id}-$width'),
          home: Scaffold(
            body: const SingleChildScrollView(child: DemoBrowsePlansSection()),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text(plan.name), findsOneWidget);
      expect(
        tester.takeException(),
        isNull,
        reason: '${plan.name} at $width px',
      );
      final guestSelector = find.byKey(
        ValueKey('demo-browse-guests-${plan.id}'),
      );
      await tester.ensureVisible(guestSelector);
      await tester.tap(guestSelector);
      await tester.pumpAndSettle();
      await tester.tap(find.text('1 person').last);
      await tester.pumpAndSettle();
      final bookButton = find.byKey(ValueKey('demo-browse-book-${plan.id}'));
      await tester.ensureVisible(bookButton);
      await tester.tap(bookButton);
      await tester.pumpAndSettle();
      expect(find.text('Pick a Date'), findsOneWidget);
      final tomorrow = DateTime.now().add(const Duration(days: 1));
      await tester.tap(find.text('${tomorrow.day}').last);
      await tester.pumpAndSettle();
      await tester.tap(find.textContaining('Continue with').last);
      await tester.pumpAndSettle();
      expect(find.text('Choose a time of day'), findsOneWidget);
      final timePeriod = BookingTimePeriod.values.first;
      await tester.tap(find.text(timePeriod.label).first);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue').last);
      await tester.pumpAndSettle();
      expect(find.byType(BookingReservationScreen), findsOneWidget);
      expect(
        tester.takeException(),
        isNull,
        reason: 'booking details at $width px for ${plan.name}',
      );
      await tester.ensureVisible(find.textContaining('Book Reservation'));
      await tester.tap(find.textContaining('Book Reservation').last);
      await tester.pumpAndSettle();
      expect(find.text('Plan confirmation'), findsOneWidget);
      expect(find.textContaining('DEMONSTRATION ONLY'), findsOneWidget);
      expect(demoState.reservations, hasLength(expectedCount));
      expect(demoState.reservations.first.title, plan.name);
      expect(demoState.reservations.first.guests, 1);
      expect(
        tester.takeException(),
        isNull,
        reason: 'confirmation at $width px for ${plan.name}',
      );
    }

    for (final width in [320.0, 360.0, 390.0, 430.0]) {
      demoState
        ..clear()
        ..bindAccount('customer-$width', enabled: true);
      final plan = DiscoveryDemoPlaceholders.browsePlans.first;
      await bookPlan(plan: plan, width: width, expectedCount: 1);
      if (width == 390) {
        for (final additionalPlan in DiscoveryDemoPlaceholders.browsePlans.skip(
          1,
        )) {
          await bookPlan(
            plan: additionalPlan,
            width: width,
            expectedCount:
                2 +
                DiscoveryDemoPlaceholders.browsePlans
                    .skip(1)
                    .toList()
                    .indexOf(additionalPlan),
          );
        }
      }
    }
    demoState.clear();
    await (await SharedPreferences.getInstance()).clear();
  }, skip: !DiscoveryDemoConfiguration.development.isEnabled);
}

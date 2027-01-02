import 'package:faji_app/features/bookings/presentation/screens/booking_reservation_screen.dart';
import 'package:faji_app/features/plans/data/data_sources/placeholder_plan_data.dart';
import 'package:faji_app/features/bookings/data/models/booking_draft.dart';
import 'package:faji_app/features/commerce/data/customer_demo_commerce_state.dart';
import 'package:faji_app/features/home/presentation/screens/plan_for_me_step_one_screen.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/plans/presentation/screens/plan_results_screen.dart';
import 'package:faji_app/features/wishlist/data/repositories/wishlist_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  testWidgets(
    'Plan for Me exercises every questionnaire option, back state, recommendation, and demo booking',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      SharedPreferences.setMockInitialValues({});
      final wishlist = WishlistRepository.instance
        ..clearAccount()
        ..bindDemoAccount('plan-for-me-acceptance-customer', enabled: true);
      await wishlist.flushDemoPersistence();
      final demoState = CustomerDemoCommerceState.instance
        ..clear()
        ..bindAccount('plan-for-me-acceptance-customer', enabled: true);

      await tester.pumpWidget(
        MaterialApp(
          home: Builder(
            builder: (context) => Scaffold(
              body: Center(
                child: FilledButton(
                  key: const ValueKey('test-open-plan-for-me'),
                  onPressed: () => Navigator.of(context).push<void>(
                    MaterialPageRoute<void>(
                      builder: (_) => const PlanForMeStepOneScreen(),
                    ),
                  ),
                  child: const Text('Open Plan for Me'),
                ),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.byKey(const ValueKey('test-open-plan-for-me')));
      await tester.pumpAndSettle();

      Future<void> tapVisible(Finder finder) async {
        expect(finder, findsOneWidget);
        await tester.ensureVisible(finder);
        await tester.pumpAndSettle();
        await tester.tap(finder);
        await tester.pumpAndSettle();
        final exception = tester.takeException();
        if (exception != null) fail('Tap failed for $finder: $exception');
      }

      // Every occasion alternative is selected in turn.
      for (final occasion in PlanType.values) {
        await tapVisible(find.text(occasion.label));
        expect(find.byIcon(Icons.check_circle), findsOneWidget);
      }
      await tapVisible(find.text(PlanType.birthday.label));
      await tester.tap(find.text('Continue').last);
      await tester.pumpAndSettle();
      var flow = tester
          .widget<PlanForMeStepTwoPlaceholderScreen>(
            find.byType(PlanForMeStepTwoPlaceholderScreen),
          )
          .flowState;

      // The exported source has compact wrapping range chips, not five
      // full-width rows. Confirm the first two share the same horizontal row.
      final oneToTwo = tester.getCenter(find.text(PeopleRange.oneToTwo.label));
      final threeToFive = tester.getCenter(find.text(PeopleRange.threeToFive.label));
      expect((oneToTwo.dy - threeToFive.dy).abs(), lessThan(2));
      expect(threeToFive.dx, greaterThan(oneToTwo.dx));

      // All ranges and the exact-count controls update the same questionnaire state.
      for (final range in PeopleRange.values) {
        await tapVisible(find.text(range.label));
        expect(flow.peopleRange, range);
        expect(flow.exactPeopleCount, isNull);
      }
      await tester.tap(find.byIcon(Icons.add));
      await tester.pumpAndSettle();
      expect(flow.peopleRange, isNull);
      expect(flow.exactPeopleCount, 7);
      await tester.tap(find.byIcon(Icons.remove));
      await tester.pumpAndSettle();
      expect(flow.exactPeopleCount, 6);

      // Return to the previous step and verify the occasion remains selected.
      await tapVisible(find.byIcon(Icons.arrow_back_ios_new_rounded).first);
      expect(find.byIcon(Icons.check_circle), findsOneWidget);
      await tapVisible(find.byIcon(Icons.arrow_back_ios_new_rounded).first);
      expect(
        find.byKey(const ValueKey('test-open-plan-for-me')),
        findsOneWidget,
      );
      await tester.tap(find.byKey(const ValueKey('test-open-plan-for-me')));
      await tester.pumpAndSettle();
      await tapVisible(find.text(PlanType.birthday.label));
      await tester.tap(find.text('Continue').last);
      await tester.pumpAndSettle();
      await tapVisible(find.text(PeopleRange.sixToTen.label));
      flow = tester
          .widget<PlanForMeStepTwoPlaceholderScreen>(
            find.byType(PlanForMeStepTwoPlaceholderScreen),
          )
          .flowState;
      await tester.tap(find.text('Continue').last);
      await tester.pumpAndSettle();

      // Every predefined location and the custom-location sheet are exercised.
      for (final location in const [
        'Lekki',
        'Victoria Island',
        'Ikeja',
        'Yaba',
        'Surulere',
      ]) {
        await tapVisible(find.text(location));
        expect(flow.selectedLocation, location);
      }
      for (final location in const [
        'Ajah',
        'Ikoyi',
        'Apapa',
        'Gbagada',
        'Ojodu',
        'Magodo',
        'Maryland',
        'Oshodi',
        'Agege',
        'Isale Eko',
        'Badagry',
        'Epe',
      ]) {
        await tapVisible(find.text('Choose another location'));
        if (location == 'Ajah') {
          await tester.enterText(find.byType(TextField), 'epe');
          await tester.pumpAndSettle();
          expect(
            find.byKey(const ValueKey('plan-location-suggestion-Epe')),
            findsOneWidget,
          );
          expect(
            find.byKey(const ValueKey('plan-location-suggestion-Ajah')),
            findsNothing,
          );
          await tester.enterText(find.byType(TextField), '');
          await tester.pumpAndSettle();
        }
        await tapVisible(
          find.byKey(ValueKey('plan-location-suggestion-$location')),
        );
        expect(flow.selectedLocation, location);
      }
      await tapVisible(find.text('Choose another location'));
      await tester.enterText(find.byType(TextField), 'Ikoyi');
      await tester.tap(find.text('Use Location'));
      await tester.pumpAndSettle();
      expect(flow.selectedLocation, 'Ikoyi');
      await tester.tap(find.text('Continue').last);
      await tester.pumpAndSettle();

      // Every budget is selectable; select a range containing the birthday package.
      for (final budget in PlanBudget.values) {
        await tapVisible(find.text(budget.label));
        expect(flow.selectedBudget, budget);
      }
      await tapVisible(find.text(PlanBudget.fiftyTo100k.label));
      await tester.tap(find.text('Continue').last);
      await tester.pumpAndSettle();

      // Today, tomorrow, weekend and custom date alternatives; every time choice.
      await tapVisible(find.text('Today'));
      expect(flow.selectedDateOption, PlanDateOption.today);
      final now = DateTime.now();
      for (final time in PlanTimeOfDay.values) {
        final before = flow.selectedTimeOfDay;
        await tapVisible(find.text(time.label));
        final enabled = planTimeWindow(flow.selectedDate!, time, now) != null;
        expect(
          flow.selectedTimeOfDay,
          enabled ? time : before,
          reason: 'Today availability for ${time.label}',
        );
      }
      await tapVisible(find.text('Tomorrow'));
      expect(flow.selectedDateOption, PlanDateOption.tomorrow);
      await tapVisible(find.text('This Weekend'));
      expect(flow.selectedDateOption, PlanDateOption.weekend);
      // Select a future date before the calendar test even on a Sunday night.
      await tapVisible(find.text('Tomorrow'));
      await tapVisible(find.textContaining('Choose a date'));
      expect(find.byType(CalendarDatePicker), findsOneWidget);
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
      expect(flow.selectedDateOption, PlanDateOption.tomorrow);
      await tapVisible(find.textContaining('Choose a date'));
      expect(find.byType(CalendarDatePicker), findsOneWidget);
      final date = flow.selectedDate!;
      var friday = date;
      while (friday.weekday != DateTime.friday) {
        friday = DateTime(friday.year, friday.month, friday.day + 1);
      }
      if (friday.month != date.month) {
        await tester.tap(find.byTooltip('Next month'));
        await tester.pumpAndSettle();
      }
      await tester.tap(find.text('${friday.day}').last);
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      expect(flow.selectedDateOption, PlanDateOption.custom);
      expect(flow.selectedDate, isNotNull);
      for (final time in PlanTimeOfDay.values) {
        await tapVisible(find.text(time.label));
        expect(flow.selectedTimeOfDay, time);
      }
      await tapVisible(find.text(PlanTimeOfDay.evening.label));

      // Step five to four back navigation must leave the budget answer intact.
      await tapVisible(find.byIcon(Icons.arrow_back_ios_new_rounded).first);
      expect(flow.selectedBudget, PlanBudget.fiftyTo100k);
      await tester.tap(find.text('Continue').last);
      await tester.pumpAndSettle();

      await tester.tap(find.text('Continue').last);
      await tester.pumpAndSettle();
      for (final vibe in PlanVibe.values) {
        await tapVisible(find.text(vibe.label));
        expect(flow.selectedVibes, contains(vibe));
      }
      for (final vibe in PlanVibe.values) {
        await tapVisible(find.text(vibe.label));
        expect(flow.selectedVibes, isNot(contains(vibe)));
      }
      await tapVisible(find.text(PlanVibe.fun.label));
      expect(flow.selectedVibes, {PlanVibe.fun});
      await tapVisible(find.byIcon(Icons.arrow_back_ios_new_rounded).first);
      expect(flow.selectedDateOption, PlanDateOption.custom);
      expect(flow.selectedDate, isNotNull);
      expect(flow.selectedTimeOfDay, PlanTimeOfDay.evening);
      await tester.tap(find.text('Continue').last);
      await tester.pumpAndSettle();
      expect(flow.selectedVibes, {PlanVibe.fun});
      await tester.tap(find.text('← Go back'));
      await tester.pumpAndSettle();
      expect(flow.selectedDate, isNotNull);
      expect(flow.selectedTimeOfDay, PlanTimeOfDay.evening);
      await tester.tap(find.text('Continue').last);
      await tester.pumpAndSettle();
      expect(flow.selectedVibes, {PlanVibe.fun});

      await tester.tap(find.text('Show My Plans →'));
      await tester.pumpAndSettle();
      expect(find.byType(PlanResultsScreen), findsOneWidget);
      expect(
        find.textContaining('Sample recommendations only'),
        findsOneWidget,
      );
      expect(find.text('Birthday Bash Package'), findsOneWidget);
      expect(find.text('Ikoyi'), findsWidgets);
      expect(find.text('Preview only'), findsWidgets);
      await tester.tap(find.byIcon(Icons.favorite_border).first);
      await tester.pumpAndSettle();
      expect(wishlist.savedIds, contains('birthday-bash-package'));
      await tester.tap(find.byIcon(Icons.favorite).first);
      await tester.pumpAndSettle();
      expect(wishlist.savedIds, isNot(contains('birthday-bash-package')));

      // Results back returns to the completed questionnaire with answers intact.
      await tester.tap(find.byIcon(Icons.chevron_left).first);
      await tester.pumpAndSettle();
      expect(flow.selectedVibes, {PlanVibe.fun});
      await tester.tap(find.text('Show My Plans →'));
      await tester.pumpAndSettle();
      await tester.drag(find.byType(ListView).first, const Offset(0, -360));
      await tester.pumpAndSettle();
      final preview = find.text('Preview only').first;
      await tester.ensureVisible(preview);
      await tester.tap(preview);
      await tester.pumpAndSettle();
      expect(find.text('Pick a Date'), findsOneWidget);
      await tester.tap(find.byIcon(Icons.close).last);
      await tester.pumpAndSettle();
      expect(find.byType(PlanResultsScreen), findsOneWidget);
      final reopenedPreview = find.text('Preview only').first;
      await tester.ensureVisible(reopenedPreview);
      await tester.tap(reopenedPreview);
      await tester.pumpAndSettle();
      expect(find.text('Pick a Date'), findsOneWidget);
      var reservationDate = DateTime.now();
      while (!placeholderPlans
          .firstWhere((plan) => plan.title == 'Birthday Bash Package')
          .availableWeekdays
          .contains(reservationDate.weekday)) {
        reservationDate = reservationDate.add(const Duration(days: 1));
      }
      if (reservationDate.month != DateTime.now().month) {
        await tester.tap(find.byIcon(Icons.chevron_right).last);
        await tester.pumpAndSettle();
      }
      await tester.tap(find.text(reservationDate.day.toString()).last);
      await tester.pumpAndSettle();
      await tester.tap(find.textContaining('Continue with'));
      await tester.pumpAndSettle();
      expect(find.text('Pick a Time'), findsOneWidget);
      await tester.tap(find.text(BookingTimePeriod.evening.label));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue').last);
      await tester.pumpAndSettle();
      expect(find.byType(BookingReservationScreen), findsOneWidget);
      final disclosure = find.textContaining('DEMONSTRATION ONLY');
      await tester.scrollUntilVisible(
        disclosure,
        240,
        scrollable: find.byType(Scrollable).last,
      );
      await tester.pumpAndSettle();
      expect(find.textContaining('DEMONSTRATION ONLY'), findsOneWidget);
      await tester.ensureVisible(find.text('▢  Book Reservation'));
      await tester.tap(find.text('▢  Book Reservation'));
      await tester.pumpAndSettle();
      expect(find.byType(DemoPlanConfirmationScreen), findsOneWidget);
      expect(demoState.reservations, hasLength(1));
      expect(demoState.reservations.single.title, 'Birthday Bash Package');
      expect(demoState.reservations.single.time, contains('PM'));
      expect(find.textContaining('No real reservation'), findsOneWidget);
      expect(tester.takeException(), isNull);
      demoState.clear();
      await wishlist.flushDemoPersistence();
      wishlist.clearAccount();
      await (await SharedPreferences.getInstance()).clear();
    },
    skip: !DiscoveryDemoConfiguration.development.isEnabled,
  );
}

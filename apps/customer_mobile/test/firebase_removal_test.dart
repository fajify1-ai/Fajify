import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_flutter_api_client/faji_flutter_api_client.dart';
import 'package:faji_app/core/data/service_unavailable.dart';
import 'package:faji_app/features/auth/presentation/screens/user_home_screen.dart';
import 'package:faji_app/features/bookings/data/models/booking_draft.dart';
import 'package:faji_app/features/bookings/data/repositories/booking_repository.dart';
import 'package:faji_app/features/bookings/presentation/screens/booking_reservation_screen.dart';
import 'package:faji_app/features/bookings/presentation/screens/booking_confirmation_screen.dart';
import 'package:faji_app/features/commerce/data/customer_demo_commerce_state.dart';
import 'package:faji_app/features/home/data/repositories/home_business_repository.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/presentation/screens/plan_for_me_step_one_screen.dart';
import 'package:faji_app/features/home/presentation/screens/temporary_home_destinations.dart';
import 'package:faji_app/features/plans/data/repositories/plan_repository.dart';
import 'package:faji_app/features/plans/data/data_sources/placeholder_plan_data.dart';
import 'package:faji_app/features/plans/presentation/screens/plan_results_screen.dart';
import 'package:faji_app/features/wishlist/data/models/wishlist_item.dart';
import 'package:faji_app/features/wishlist/data/repositories/wishlist_repository.dart';

void main() {
  testWidgets('placeholder booking details fit supported phone widths', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    for (final width in [320.0, 360.0, 390.0, 430.0]) {
      tester.view.physicalSize = Size(width, 844);
      await tester.pumpWidget(
        MaterialApp(
          home: BookingReservationScreen(
            draft: BookingDraft(
              plan: placeholderPlans.first,
              flowState: PlanForMeFlowState(),
              bookingDate: DateTime.now().add(const Duration(days: 1)),
              bookingTimePeriod: BookingTimePeriod.evening,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull, reason: 'width $width');
    }
  });

  test(
    'missing discovery and plan APIs are failures, never sample data',
    () async {
      await expectLater(
        HomeBusinessRepository(baseUrl: '').loadHomeBusinesses(),
        throwsA(
          isA<ApiFailure>().having(
            (failure) => failure.kind,
            'kind',
            ApiFailureKind.configuration,
          ),
        ),
      );
      await expectLater(
        PlanRepository().loadAvailablePlans(),
        throwsA(isA<ServiceUnavailable>()),
      );
    },
  );

  test('wishlist cannot claim a save or retain customer data', () async {
    final repository = WishlistRepository.instance;
    final fixture = WishlistItem.fromPlan(placeholderPlans.first);
    await repository.loadForCurrentUser();
    await expectLater(repository.add(fixture), throwsArgumentError);
    // Removing an absent preview item is a local no-op and must never create a
    // live wishlist request with its non-UUID demo identifier.
    await repository.remove(fixture.id);
    expect(repository.items, isEmpty);
    expect(repository.savedIds, isEmpty);
    expect(repository.loadError, contains('unavailable'));
  });

  testWidgets('discovery unavailability retains customer navigation', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: UserHomeScreen(
          repository: HomeBusinessRepository(baseUrl: ''),
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: false,
          ),
        ),
      ),
    );
    await tester.pump(const Duration(milliseconds: 100));
    expect(
      find.textContaining('Discovery is not configured yet'),
      findsOneWidget,
    );
    expect(find.text('Wishlist'), findsOneWidget);
    await tester.tap(find.text('Wishlist'));
    await tester.pumpAndSettle();
    expect(find.byType(WishlistScreen), findsOneWidget);
    expect(find.textContaining('Wishlist is unavailable'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('plans show unavailable instead of spinning forever', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: PlanResultsScreen(
          flowState: PlanForMeFlowState(),
          repository: PlanRepository(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('Plans is unavailable'), findsOneWidget);
    expect(find.byType(CircularProgressIndicator), findsNothing);
  });

  testWidgets('reservation never creates a local ticket or payment success', (
    tester,
  ) async {
    final demoState = CustomerDemoCommerceState.instance..clear();
    await tester.pumpWidget(
      MaterialApp(
        home: BookingReservationScreen(
          draft: BookingDraft(
            plan: placeholderPlans.first,
            flowState: PlanForMeFlowState(),
            bookingDate: DateTime(2027, 1, 1),
            bookingTimePeriod: BookingTimePeriod.evening,
            paymentMethod: PaymentMethodType.bankTransfer,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.textContaining('Book Reservation'));
    await tester.pumpAndSettle();
    expect(find.byType(DemoPlanConfirmationScreen), findsNothing);
    expect(find.byType(BookingConfirmationScreen), findsNothing);
    expect(BookingRepository.instance.bookings, isEmpty);
    expect(demoState.reservations, isEmpty);
    demoState.clear();
    expect(tester.takeException(), isNull);
  });
}

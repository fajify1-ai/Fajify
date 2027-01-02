import 'dart:io';
import 'dart:ui' as ui;

import 'package:faji_app/core/customer_api/customer_api.dart';
import 'package:faji_app/core/theme/faji_theme.dart';
import 'package:faji_app/features/profile/presentation/customer_live_account_screens.dart';
import 'package:faji_app/features/home/presentation/screens/temporary_home_destinations.dart' show ProfileScreen, WishlistScreen;
import 'package:faji_app/features/home/presentation/screens/venue_detail_screen.dart';
import 'package:faji_app/features/home/presentation/screens/offering_detail_screen.dart';
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/wishlist/data/repositories/wishlist_repository.dart';
import 'package:faji_app/features/onboarding/presentation/screens/onboarding_screen.dart';
import 'package:faji_app/features/onboarding/presentation/screens/role_selection_screen.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/auth/presentation/auth_scope.dart';
import 'package:faji_app/features/bookings/data/models/customer_reservation.dart';
import 'package:faji_app/features/bookings/presentation/screens/customer_reservation_confirmation_screen.dart';
import 'package:faji_app/features/cart/application/cart_controller.dart';
import 'package:faji_app/features/tickets/data/customer_tickets_repository.dart';
import 'package:faji_app/features/tickets/presentation/customer_live_tickets_screen.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:faji_app/features/cart/data/cart_models.dart';
import 'package:faji_app/features/cart/data/cart_repository.dart';
import 'package:faji_app/features/orders/application/orders_controller.dart';
import 'package:faji_app/features/plans/application/plans_controller.dart';
import 'package:faji_app/features/plans/data/repositories/planning_repository.dart';
import 'package:faji_app/features/plans/presentation/screens/customer_recommendation_card.dart';
import 'package:faji_app/features/plans/presentation/screens/customer_saved_plans_list.dart';
import 'package:faji_app/features/home/presentation/screens/plan_for_me_step_one_screen.dart';
import 'package:faji_app/features/plans/data/models/package_models.dart';
import 'package:faji_app/features/plans/data/repositories/package_discovery_repository.dart';
import 'package:faji_app/features/plans/presentation/screens/customer_package_quote_screen.dart';
import 'package:faji_app/features/payments/application/payment_controller.dart';
import 'package:faji_app/features/payments/data/customer_payments_repository.dart' show CustomerPaymentsRepository;
import 'package:faji_app/features/payments/presentation/customer_live_checkout_screen.dart';
import 'package:faji_app/features/orders/data/order_models.dart';
import 'package:faji_app/features/orders/data/orders_repository.dart';
import 'package:faji_app/features/orders/presentation/customer_order_tracking_screen.dart';
import 'package:faji_app/features/events/customer_hosted_events.dart';
import 'package:faji_app/features/events/customer_hosted_events_screens.dart';
import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/presentation/screens/user_auth_screen.dart';
import 'package:faji_app/features/auth/presentation/screens/user_home_screen.dart';
import 'package:faji_app/features/customer_activity_screens.dart';
import 'package:faji_app/features/support/application/customer_support_controller.dart';
import 'package:faji_app/features/support/data/repositories/customer_support_repository.dart';
import 'package:faji_app/features/rides/customer_ride_screen.dart';
import 'package:faji_app/features/rides/customer_rides_repository.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/data/models/discovery_presentations.dart'
    hide PackagePricingModel, PackageAddon, PackageComponent;
import 'package:faji_app/features/home/data/models/home_discovery_query.dart';
import 'package:faji_app/features/home/data/repositories/customer_profile_repository.dart';
import 'package:faji_app/features/home/data/repositories/home_business_repository.dart';
import 'package:faji_app/features/notifications/application/customer_notifications_controller.dart';
import 'package:faji_app/features/notifications/data/repositories/customer_notifications_repository.dart';
import 'package:faji_app/features/offers/application/customer_promotions_controller.dart';
import 'package:faji_app/features/offers/data/repositories/customer_promotions_repository.dart';
import 'package:faji_app/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../auth/fake_auth_repository.dart';

const captureEnabled = bool.fromEnvironment('FAJIFY_CAPTURE_QA');

void phoneViewport(WidgetTester tester) {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
}

Future<void> saveScreen(WidgetTester tester, GlobalKey key, String name) async {
  final boundary = key.currentContext!.findRenderObject()! as RenderRepaintBoundary;
  final path = await tester.runAsync(() async {
    final image = await boundary.toImage(pixelRatio: 1);
    try {
      final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
      if (bytes == null) throw StateError('Unable to encode screenshot.');
      final dir = await Directory('build/qa-screenshots').create(recursive: true);
      final file = File('${dir.path}/$name.png');
      await file.writeAsBytes(bytes.buffer.asUint8List(), flush: true);
      return file.path;
    } finally {
      image.dispose();
    }
  });
  expect(path, isNotNull);
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    if (!captureEnabled) return;
    final body = FontLoader('Montserrat')
      ..addFont(rootBundle.load('assets/fonts/Montserrat-Regular.ttf'))
      ..addFont(rootBundle.load('assets/fonts/Montserrat-Medium.ttf'))
      ..addFont(rootBundle.load('assets/fonts/Montserrat-SemiBold.ttf'))
      ..addFont(rootBundle.load('assets/fonts/Montserrat-Bold.ttf'));
    final heading = FontLoader('MontserratAlternates')
      ..addFont(rootBundle.load('assets/fonts/MontserratAlternates-Bold.ttf'));
    await body.load();
    await heading.load();
    final icons = FontLoader('MaterialIcons')
      ..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'));
    await icons.load();
  });

  testWidgets('capture Customer sign-in widget evidence', (tester) async {
    phoneViewport(tester);
    final repository = FakeAuthRepository();
    final controller = AuthController(repository);
    addTearDown(controller.dispose);
    addTearDown(repository.changes.close);
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(key: key, child: FajiApp(authController: controller)));
    await tester.pumpAndSettle();
    navigatorKey.currentState!.pushNamed(FajiRoutes.userLogin);
    await tester.pumpAndSettle();
    expect(find.byType(UserAuthScreen), findsOneWidget);
    await saveScreen(tester, key, '01-customer-sign-in-widget-fixture');
    await tester.tap(find.text('Register'));
    await tester.pumpAndSettle();
    expect(find.text('Create your account'), findsOneWidget);
    await saveScreen(tester, key, '40-customer-register-widget-fixture');
    await tester.tap(find.text('Sign In'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Forgot password?'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Password recovery is temporarily unavailable'), findsOneWidget);
    await saveScreen(tester, key, '41-customer-password-recovery-gate-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture Home demo widget evidence', (tester) async {
    phoneViewport(tester);
    SharedPreferences.setMockInitialValues({});
    final key = GlobalKey();
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: SizedBox.shrink())));
    final preloadContext = tester.element(find.byType(Scaffold));
    final imagePaths = <String>{
      'assets/home_images/photo-1534528741775-53994a69daeb.jpg',
      ...DiscoveryDemoPlaceholders.figmaHomePromotions.map((promo) => promo.imagePath),
      ...DiscoveryDemoPlaceholders.whatsOn.map((event) => event.image),
      DiscoveryDemoPlaceholders.venues.first.presentation.imageAsset,
    };
    await tester.runAsync(() async {
      for (final path in imagePaths.where((path) => path.startsWith('assets/'))) {
        await precacheImage(AssetImage(path), preloadContext);
      }
    });
    await tester.pumpWidget(RepaintBoundary(
      key: key,
      child: MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: FajiTheme.light,
        home: UserHomeScreen(
          repository: _EmptyDiscovery(),
          profileRepository: const _QaProfile(),
          demoConfiguration: const DiscoveryDemoConfiguration(requestedEnabled: true, requestedFigmaHomeReview: true),
        ),
      ),
    ));
    await tester.pumpAndSettle();
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('home-search-field')), findsOneWidget);
    expect(find.text('QA Customer'), findsOneWidget);
    expect(find.text('Alex Johnson'), findsNothing);
    expect(find.text('Get 20% off your\nnext reservation'), findsOneWidget);
    await saveScreen(tester, key, '02-customer-home-demo-widget-fixture');
    await tester.pumpWidget(const SizedBox.shrink());
  }, skip: !captureEnabled);

  testWidgets('capture Home no-result search notice', (tester) async {
    phoneViewport(tester);
    SharedPreferences.setMockInitialValues({});
    final key = GlobalKey();
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: SizedBox.shrink())));
    final context = tester.element(find.byType(Scaffold));
    await tester.runAsync(() async {
      for (final path in <String>{
        'assets/home_images/photo-1534528741775-53994a69daeb.jpg',
        ...DiscoveryDemoPlaceholders.figmaHomePromotions.map((promo) => promo.imagePath),
        ...DiscoveryDemoPlaceholders.whatsOn.map((event) => event.image),
        DiscoveryDemoPlaceholders.venues.first.presentation.imageAsset,
      }) {
        await precacheImage(AssetImage(path), context);
      }
    });
    await tester.pumpWidget(RepaintBoundary(
      key: key,
      child: MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: FajiTheme.light,
        home: UserHomeScreen(
          repository: _EmptyDiscovery(),
          demoConfiguration: const DiscoveryDemoConfiguration(requestedEnabled: true, requestedFigmaHomeReview: true),
        ),
      ),
    ));
    await tester.pumpAndSettle();
    await tester.pump(const Duration(seconds: 5));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const ValueKey('home-search-field')), 'Example Restaurant');
    await tester.testTextInput.receiveAction(TextInputAction.search);
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('home-no-results-notice')), findsOneWidget);
    await saveScreen(tester, key, '48-customer-home-no-results-widget-fixture');
    await tester.pumpWidget(const SizedBox.shrink());
  }, skip: !captureEnabled);

  testWidgets('capture Home backend-contract fixture', (tester) async {
    phoneViewport(tester);
    SharedPreferences.setMockInitialValues({});
    final key = GlobalKey();
    final controller = CustomerPromotionsController(CustomerPromotionsRepository(_QaPromotions()))
      ..switchAccount('qa-customer');
    addTearDown(controller.dispose);
    await controller.load();
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: SizedBox.shrink())));
    final context = tester.element(find.byType(Scaffold));
    await tester.runAsync(() async {
      for (final path in [
        'assets/home_images/photo-1559339352-11d035aa65de.jpg',
        'assets/home_images/photo-1470225620780-dba8ba36b745.jpg',
        'assets/home_images/photo-1477959858617-67f85cf4f1df.jpg',
      ]) {
        await precacheImage(AssetImage(path), context);
      }
    });
    await tester.pumpWidget(RepaintBoundary(
      key: key,
      child: MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: FajiTheme.light,
        home: UserHomeScreen(
          repository: _QaHomeDiscovery(),
          profileRepository: const _QaProfile(),
          promotionsController: controller,
          demoConfiguration: const DiscoveryDemoConfiguration(requestedEnabled: false),
        ),
      ),
    ));
    await tester.pumpAndSettle();
    expect(find.text('QA weekend offer'), findsOneWidget);
    expect(find.text('QA published concert'), findsOneWidget);
    await saveScreen(tester, key, '47-customer-home-backend-contract-widget-fixture');
    await tester.pumpWidget(const SizedBox.shrink());
  }, skip: !captureEnabled);

  testWidgets('capture Notifications backend-contract fixture', (tester) async {
    phoneViewport(tester);
    final controller = CustomerNotificationsController(CustomerNotificationsRepository(_QaNotifications()))
      ..switchAccount('qa-customer');
    addTearDown(controller.dispose);
    await controller.load();
    await controller.refreshUnread();
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(key: key, child: MaterialApp(
      debugShowCheckedModeBanner: false,
      theme: FajiTheme.light,
      home: CustomerNotificationsScreen(controller: controller),
    )));
    await tester.pumpAndSettle();
    expect(find.text('QA reservation confirmed'), findsOneWidget);
    await saveScreen(tester, key, '03-customer-notifications-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture Offers backend-contract fixture', (tester) async {
    phoneViewport(tester);
    final controller = CustomerPromotionsController(
      CustomerPromotionsRepository(_QaPromotions()),
    )..switchAccount('qa-customer');
    addTearDown(controller.dispose);
    await controller.load();
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(
      key: key,
      child: MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: FajiTheme.light,
        home: CustomerPromotionsScreen(controller: controller),
      ),
    ));
    await tester.pumpAndSettle();
    expect(find.text('QA weekend offer'), findsOneWidget);
    await saveScreen(tester, key, '04-customer-offers-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture published event catalogue Home fixture', (tester) async {
    phoneViewport(tester);
    SharedPreferences.setMockInitialValues({});
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(
      key: key,
      child: MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: FajiTheme.light,
        home: UserHomeScreen(
          repository: _QaEventDiscovery(),
          profileRepository: const _QaProfile(),
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: false,
          ),
        ),
      ),
    ));
    await tester.pumpAndSettle();
    expect(find.text('QA published concert'), findsOneWidget);
    await saveScreen(tester, key, '05-customer-home-events-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture live cart grouped server-contract fixture', (tester) async {
    phoneViewport(tester);
    final controller = CartController(_QaCartRepository());
    addTearDown(controller.dispose);
    await controller.load('qa-customer');
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(
      key: key,
      child: MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: FajiTheme.light,
        home: CustomerCartScreen(controller: controller, onReviewBranch: (_) {}, onExplore: () {}),
      ),
    ));
    await tester.pumpAndSettle();
    expect(find.text('QA Central'), findsOneWidget);
    expect(find.text('QA West'), findsOneWidget);
    await saveScreen(tester, key, '06-customer-cart-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture hosted events and My Space fixture', (tester) async {
    phoneViewport(tester);
    final controller = CustomerHostedEventsController(
      CustomerHostedEventsRepository(_QaHostedEvents()),
    )..switchAccount('qa-customer');
    addTearDown(controller.dispose);
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(
      key: key,
      child: MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: FajiTheme.light,
        home: CustomerHostedEventsScreen(controller: controller),
      ),
    ));
    await tester.pumpAndSettle();
    expect(find.text('QA hosted hangout'), findsOneWidget);
    await saveScreen(tester, key, '07-customer-my-space-widget-fixture');
    await tester.tap(find.text('New'));
    await tester.pumpAndSettle();
    expect(find.text('Plan a\nHangout'), findsOneWidget);
    await saveScreen(tester, key, '08-customer-create-event-widget-fixture');
    await tester.scrollUntilVisible(find.text('Create hangout'), 300,
      scrollable: find.byType(Scrollable).first);
    await tester.pumpAndSettle();
    await saveScreen(tester, key, '09-customer-create-event-date-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture real order status widget fixture', (tester) async {
    phoneViewport(tester);
    final controller = OrdersController(_QaOrdersRepository());
    addTearDown(controller.dispose);
    await controller.loadHistory('qa-customer');
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(
      key: key,
      child: MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: FajiTheme.light,
        home: CustomerOrderTrackingScreen(
          controller: controller, subject: 'qa-customer', orderId: _QaOrdersRepository.id,
        ),
      ),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Current server status: Preparing'), findsOneWidget);
    await saveScreen(tester, key, '10-customer-order-tracking-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture confirmed free reservation server fixture', (tester) async {
    phoneViewport(tester);
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(
      key: key,
      child: MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: FajiTheme.light,
        home: CustomerReservationConfirmationScreen(
          record: ReservationRecord(
            id: '11111111-1111-4111-8111-111111111111',
            businessId: '22222222-2222-4222-8222-222222222222',
            branchId: '33333333-3333-4333-8333-333333333333',
            availabilityId: '44444444-4444-4444-8444-444444444444',
            guests: 3, guestName: 'QA Guest',
            status: ReservationStatus.confirmed, createdAt: DateTime.utc(2026, 12, 23),
          ),
          venueName: 'QA Venue', selectedTime: '1/1/2099 · 6:00 PM',
          onBookings: () {}, onHome: () {}, onRide: () {},
        ),
      ),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Reservation confirmed!'), findsOneWidget);
    await saveScreen(tester, key, '11-customer-reservation-confirmation-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture live checkout review server fixture', (tester) async {
    phoneViewport(tester);
    final cart = CartController(_QaCartRepository());
    final orders = OrdersController(_QaOrdersRepository());
    final payments = PaymentController(CustomerPaymentsRepository(
      request: _NoCheckoutPaymentTransport().request,
      accountIdentity: () async => 'qa-customer',
    ));
    addTearDown(cart.dispose);
    addTearDown(orders.dispose);
    addTearDown(payments.dispose);
    await cart.load('qa-customer');
    await orders.loadHistory('qa-customer');
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(
      key: key,
      child: MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: FajiTheme.light,
        home: CustomerLiveCheckoutScreen(
          cart: cart, orders: orders, payments: payments,
          subject: 'qa-customer',
          branchId: '33333333-3333-4333-8333-333333333333',
        ),
      ),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Checkout'), findsOneWidget);
    expect(find.text('QA Central'), findsOneWidget);
    expect(find.text('QA West'), findsNothing);
    await saveScreen(tester, key, '12-customer-checkout-widget-fixture');
    await tester.scrollUntilVisible(find.text('Delivery'), 200, scrollable: find.byType(Scrollable).first);
    await tester.ensureVisible(find.text('Delivery'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Delivery'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('Complete delivery address'), 160, scrollable: find.byType(Scrollable).first);
    await tester.pumpAndSettle();
    await saveScreen(tester, key, '33-customer-delivery-checkout-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture actual package quote screen fixture', (tester) async {
    phoneViewport(tester);
    final repo = _QaPackageRepository();
    final details = repo.fixture;
    final selection = PackageSelectionController(repo)
      ..selectPackage(details.package, addons: details.addOns);
    addTearDown(selection.dispose);
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(
      key: key,
      child: MaterialApp(
        debugShowCheckedModeBanner: false,
        theme: FajiTheme.light,
        home: CustomerPackageQuoteScreen(details: details, selection: selection),
      ),
    ));
    await tester.pumpAndSettle();
    expect(find.text('QA package'), findsOneWidget);
    await saveScreen(tester, key, '13-customer-package-details-widget-fixture');
    await tester.scrollUntilVisible(find.text('Update estimate'), 300,
      scrollable: find.byType(Scrollable).first);
    await tester.pumpAndSettle();
    await saveScreen(tester, key, '14-customer-package-quote-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture all six Plan For Me questionnaire screens', (tester) async {
    phoneViewport(tester);
    final flow = PlanForMeFlowState(planType: PlanType.birthday, exactPeopleCount: 4)
      ..selectedLocation = 'Lekki'
      ..selectedBudget = PlanBudget.fiftyTo100k
      ..selectedDateOption = PlanDateOption.tomorrow
      ..selectedDate = DateTime.now().add(const Duration(days: 1))
      ..selectedTimeOfDay = PlanTimeOfDay.evening
      ..selectedTimeRange = PlanTimeOfDay.evening.range
      ..selectedVibes = {PlanVibe.fun, PlanVibe.chill};
    final screens = <Widget>[
      const PlanForMeStepOneScreen(),
      PlanForMeStepTwoPlaceholderScreen(flowState: flow),
      PlanForMeStepThreeScreen(flowState: flow),
      PlanForMeStepFourScreen(flowState: flow),
      PlanForMeStepFiveScreen(flowState: flow),
      PlanForMeStepSixScreen(flowState: flow),
    ];
    for (var i = 0; i < screens.length; i++) {
      final key = GlobalKey();
      await tester.pumpWidget(RepaintBoundary(
        key: key,
        child: MaterialApp(
          debugShowCheckedModeBanner: false, theme: FajiTheme.light,
          home: screens[i],
        ),
      ));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await saveScreen(tester, key, '${15+i}-customer-plan-step-${i+1}-widget-fixture');
    }
  }, skip: !captureEnabled);

  testWidgets('capture server recommendation result widget fixture', (tester) async {
    phoneViewport(tester);
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(
      key: key,
      child: MaterialApp(
        debugShowCheckedModeBanner: false, theme: FajiTheme.light,
        home: Scaffold(
          appBar: AppBar(title: const Text('Your Faji Plans')),
          body: CustomerPlanResultsBody(
            preferences: PlanningPreferences(occasion: 'Hangout', guests: 4,
              location: 'Lekki', budgetMinor: BigInt.from(10000000), currency: 'NGN',
              startsAfter: DateTime.utc(2099, 1, 1, 18),
              startsBefore: DateTime.utc(2099, 1, 2)),
            onSavedPlans: () {},
            page: PlanRecommendationPage([ PlanRecommendation(
              id: '11111111-1111-4111-8111-111111111111',
              businessId: '22222222-2222-4222-8222-222222222222',
              branchId: '33333333-3333-4333-8333-333333333333',
              availabilityId: '44444444-4444-4444-8444-444444444444',
              name: 'QA recommended hangout', category: 'service',
              startsAt: DateTime.utc(2099, 1, 1, 18), totalMinor: BigInt.from(200000),
              currency: 'NGN', score: 85, reasons: const ['Matches your chosen time', 'Within selected budget'],
              bookingStatus: 'revalidation_required', bookingMethod: 'paid_hold',
            )], DateTime.utc(2099, 1, 1), const []),
          ),
        ),
      ),
    ));
    await tester.pumpAndSettle();
    expect(find.text('We found some plans for you!'), findsOneWidget);
    expect(find.text('View experience'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await saveScreen(tester, key, '21-customer-plan-recommendation-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture server-format ticket list and QA-only QR code', (tester) async {
    phoneViewport(tester);
    final owner = ValueNotifier<String?>('qa-customer');
    addTearDown(owner.dispose);
    final repository = CustomerTicketsRepository(
      request: _QaTicketApi().request, accountIdentity: () async => owner.value,
    );
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(
      key: key,
      child: MaterialApp(
        debugShowCheckedModeBanner: false, theme: FajiTheme.light,
        home: CustomerLiveTicketsScreen(
          repository: repository, subject: 'qa-customer',
          currentSubject: () => owner.value, accountChanges: owner,
        ),
      ),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Ticket 11111111'), findsOneWidget);
    await saveScreen(tester, key, '22-customer-tickets-widget-fixture');
    // The title is informational; only the View ticket button opens the
    // server-revalidated detail. Scroll to the QR before saving the evidence.
    await tester.tap(find.widgetWithText(TextButton, 'View ticket'));
    await tester.pumpAndSettle();
    expect(find.byType(CustomerIssuedTicketDetailScreen), findsOneWidget);
    await tester.scrollUntilVisible(
      find.byType(ServerIssuedQr),
      160,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.pumpAndSettle();
    expect(find.byType(QrImageView), findsOneWidget);
    expect(tester.widget<ServerIssuedQr>(find.byType(ServerIssuedQr)).credential, 'QA_ONLY_NOT_REDEEMABLE');
    await saveScreen(tester, key, '23-customer-ticket-qa-only-qr-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture real profile and account surfaces', (tester) async {
    phoneViewport(tester);
    final repository = FakeAuthRepository()
      ..session = AuthSession(
        subject: 'qa-profile', provider: IdentityProvider.betterAuth,
        expiresAt: DateTime.now().add(const Duration(hours: 2)),
        emailVerified: true, customerAccess: true,
      );
    final auth = AuthController(repository);
    addTearDown(repository.changes.close);
    try {
    await auth.restore();
    final screens = <Widget>[
      AuthScope(controller: auth, child: const ProfileScreen()),
      const CustomerLiveSettingsScreen(),
      const CustomerLiveInviteFriendsScreen(),
    ];
    final names = ['24-customer-profile', '25-customer-settings', '26-customer-invite'];
    for (var i = 0; i < screens.length; i++) {
      final key = GlobalKey();
      await tester.pumpWidget(RepaintBoundary(key: key, child: MaterialApp(
        theme: FajiTheme.light, debugShowCheckedModeBanner: false,
        home: screens[i],
      )));
      if (i == 2) {
        final context = tester.element(find.byType(CustomerLiveInviteFriendsScreen));
        await tester.runAsync(() async {
          for (final asset in [
            'photo-1529156069898-49953e39b3ac.jpg',
            'photo-1543269865-cbf427effbad.jpg',
          ]) {
            await precacheImage(AssetImage('assets/home_images/$asset'), context);
          }
        });
      }
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await saveScreen(tester, key, '${names[i]}-widget-fixture');
    }
    } finally {
      await tester.pumpWidget(const SizedBox.shrink());
      auth.dispose();
    }
  }, skip: !captureEnabled);

  testWidgets('capture saved plans list widget fixture', (tester) async {
    phoneViewport(tester);
    final key = GlobalKey();
    final owner = ValueNotifier<String?>('qa-customer');
    addTearDown(owner.dispose);
    await tester.pumpWidget(RepaintBoundary(key: key, child: MaterialApp(
      theme: FajiTheme.light, debugShowCheckedModeBanner: false,
      home: CustomerSavedPlansList(
        repository: CustomerPlanningRepository(_QaSavedPlans()),
        subject: 'qa-customer', currentSubject: () => owner.value,
        accountChanges: owner, onRecommendations: (_) {},
      ),
    )));
    await tester.pumpAndSettle();
    expect(find.text('QA Birthday'), findsOneWidget);
    await saveScreen(tester, key, '27-customer-saved-plans-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture hosted invitation maker and join preview', (tester) async {
    phoneViewport(tester);
    final controller = CustomerHostedEventsController(
      CustomerHostedEventsRepository(_QaHostedEvents()),
    )..switchAccount('qa-customer');
    addTearDown(controller.dispose);
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(key: key, child: MaterialApp(
      theme: FajiTheme.light, debugShowCheckedModeBanner: false,
      home: CustomerHostedEventsScreen(controller: controller),
    )));
    await tester.pumpAndSettle();
    await tester.tap(find.text('QA hosted hangout'));
    await tester.pumpAndSettle();
    expect(find.text('Create invitation link'), findsOneWidget);
    await tester.tap(find.text('Create invitation link'));
    await tester.pumpAndSettle();
    expect(find.text('Copy private invitation'), findsOneWidget);
    await saveScreen(tester, key, '28-customer-event-invite-widget-fixture');
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    await tester.tap(find.text('Join with invitation'));
    await tester.pumpAndSettle();
    await saveScreen(tester, key, '29-customer-event-join-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture support help topics and actual request list', (tester) async {
    phoneViewport(tester);
    final controller = CustomerSupportController(CustomerSupportRepository(_QaSupport()))
      ..switchAccount('qa-customer');
    addTearDown(controller.dispose);
    await controller.loadCases();
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(key: key, child: MaterialApp(
      theme: FajiTheme.light, debugShowCheckedModeBanner: false,
      home: CustomerSupportScreen(controller: controller),
    )));
    await tester.pumpAndSettle();
    await saveScreen(tester, key, '30-customer-help-topics-widget-fixture');
    await tester.scrollUntilVisible(find.text('QA support request'), 250,
      scrollable: find.byType(Scrollable).first);
    await tester.pumpAndSettle();
    await saveScreen(tester, key, '31-customer-help-requests-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture first-party ride quote fixture without requesting ride', (tester) async {
    phoneViewport(tester);
    final key = GlobalKey();
    final owner = ValueNotifier<String?>('qa-customer');
    addTearDown(owner.dispose);
    await tester.pumpWidget(RepaintBoundary(key: key, child: MaterialApp(
      theme: FajiTheme.light, debugShowCheckedModeBanner: false,
      home: CustomerRideScreen(repository: CustomerRidesRepository(_QaRideApi()),
        subject: 'qa-customer', currentSubject: () => owner.value, accountChanges: owner),
    )));
    await tester.pumpAndSettle();
    // The initial reference is the unscrolled offer state, not the later quote.
    // Load the actual bundled hero image before saving the first viewport.
    await tester.runAsync(() => precacheImage(
      const AssetImage('assets/home_images/photo-1494976388531-d1058494cdd8.jpg'),
      tester.element(find.byType(CustomerRideScreen))));
    await tester.pumpAndSettle();
    expect(find.text('Need a ride to the venue?'), findsOneWidget);
    expect(find.text('Yes, get fare'), findsOneWidget);
    await saveScreen(tester, key, '46-customer-ride-offer-widget-fixture');
    for (var i = 0; i < 4; i++) {
      await tester.enterText(find.byType(TextField).at(i), ['6.50', '3.38', '6.51', '3.39'][i]);
    }
    await tester.ensureVisible(find.text('Get live fare'));
    await tester.tap(find.text('Get live fare'));
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('Server fare estimate'), 160,
      scrollable: find.byType(Scrollable).first);
    await tester.pumpAndSettle();
    await saveScreen(tester, key, '32-customer-ride-estimate-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture verified event and venue detail fixture screens', (tester) async {
    phoneViewport(tester);
    final discovery = _QaDetails();
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: SizedBox.shrink())));
    final preload = tester.element(find.byType(Scaffold));
    await tester.runAsync(() async {
      for (final media in [_QaDetails.eventMedia, _QaDetails.venueMedia]) {
        await precacheImage(AssetImage(media.assetPath!), preload);
      }
    });
    final screens = <Widget>[
      OfferingDetailScreen(
        destination: const CustomerOfferingDestination(
          offeringId: _QaDetails.eventId, branchId: _QaDetails.branch,
          businessId: _QaDetails.business, type: DiscoverySelectionType.event),
        repository: discovery,
      ),
      VenueDetailScreen(destination: const CustomerVenueDestination(
        venueId: _QaDetails.branch, businessId: _QaDetails.business, isPlaceholder: false),
        repository: discovery),
    ];
    final names = ['34-customer-event-detail', '35-customer-venue-detail'];
    for (var i = 0; i < screens.length; i++) {
      final key = GlobalKey();
      await tester.pumpWidget(RepaintBoundary(key: key, child: MaterialApp(
        theme: FajiTheme.light, debugShowCheckedModeBanner: false, home: screens[i],
      )));
      await tester.pumpAndSettle();
      expect(find.text(i == 0 ? 'QA live event' : 'QA restaurant'), findsWidgets);
      await saveScreen(tester, key, '${names[i]}-widget-fixture');
      if (i == 1) {
        await tester.scrollUntilVisible(find.text('QA menu item'), 300,
          scrollable: find.byType(Scrollable).first);
        await tester.pumpAndSettle();
        await saveScreen(tester, key, '39-customer-venue-menu-widget-fixture');
      }
    }
  }, skip: !captureEnabled);

  testWidgets('capture saved catalogue wishlist fixture', (tester) async {
    phoneViewport(tester);
    final repo = WishlistRepository.instance;
    repo.clearAccount();
    repo.bind(api: _QaWishlistApi(), subject: 'qa-wishlist');
    addTearDown(repo.clearAccount);
    await repo.loadForCurrentUser();
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(key: key, child: MaterialApp(
      theme: FajiTheme.light, debugShowCheckedModeBanner: false, home: const WishlistScreen(),
    )));
    await tester.pumpAndSettle();
    expect(find.text('QA saved event'), findsOneWidget);
    expect(find.text('₦2,500.00'), findsOneWidget);
    expect(find.textContaining('could not refresh'), findsNothing);
    await saveScreen(tester, key, '36-customer-wishlist-widget-fixture');
    await tester.pumpWidget(const SizedBox.shrink());
  }, skip: !captureEnabled);

  testWidgets('capture onboarding and role choice fixture screens', (tester) async {
    phoneViewport(tester);
    final repository = FakeAuthRepository();
    final auth = AuthController(repository);
    addTearDown(auth.dispose);
    addTearDown(repository.changes.close);
    await auth.restore();
    await tester.pumpWidget(const MaterialApp(home: Scaffold(body: SizedBox.shrink())));
    final preload = tester.element(find.byType(Scaffold));
    await tester.runAsync(() => precacheImage(const AssetImage('assets/home_images/photo-1529156069898-49953e39b3ac.jpg'), preload));
    final screens = <Widget>[
      const OnboardingScreen(),
      AuthScope(controller: auth, child: const RoleSelectionScreen()),
    ];
    final names = ['37-customer-onboarding', '38-customer-role-choice'];
    for (var i = 0; i < screens.length; i++) {
      final key = GlobalKey();
      await tester.pumpWidget(RepaintBoundary(key: key, child: MaterialApp(
        theme: FajiTheme.light, debugShowCheckedModeBanner: false, home: screens[i],
      )));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await saveScreen(tester, key, '${names[i]}-widget-fixture');
    }
  }, skip: !captureEnabled);


  testWidgets('capture actual browse list with a server catalogue fixture', (tester) async {
    phoneViewport(tester);
    final controller = BrowsePlansController(_QaPackageRepository());
    addTearDown(controller.dispose);
    await controller.search(const PlanSearchFilters());
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(key: key, child: MaterialApp(
      theme: FajiTheme.light, debugShowCheckedModeBanner: false,
      home: CustomerBrowsePlansScreen(controller: controller),
    )));
    await tester.pumpAndSettle();
    expect(find.text('QA package'), findsOneWidget);
    expect(find.text('View plan'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await saveScreen(tester, key, '42-customer-browse-plans-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture server backed reservation availability calendar', (tester) async {
    phoneViewport(tester);
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(key: key, child: MaterialApp(
      theme: FajiTheme.light, debugShowCheckedModeBanner: false,
      home: OfferingDetailScreen(
        destination: const CustomerOfferingDestination(
          offeringId: _QaServiceDetails.serviceId, branchId: _QaDetails.branch,
          businessId: _QaDetails.business, type: DiscoverySelectionType.service),
        repository: _QaServiceDetails(),
      ),
    )));
    await tester.pumpAndSettle();
    expect(find.text('QA available service'), findsWidgets);
    final prepare = find.byKey(const ValueKey('offering-selection-prepare'));
    await tester.scrollUntilVisible(prepare, 200, scrollable: find.byType(Scrollable).first);
    await tester.pumpAndSettle();
    await tester.tap(prepare);
    await tester.pumpAndSettle();
    expect(find.text('Pick a Date'), findsOneWidget);
    final day = DateTime.now().add(const Duration(days: 2));
    await tester.tap(find.byKey(ValueKey('availability-date-${day.year}-${day.month}-${day.day}')));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await saveScreen(tester, key, '43-customer-availability-calendar-widget-fixture');
    await tester.tap(find.byKey(const ValueKey('availability-calendar-continue-time')));
    await tester.pumpAndSettle();
    expect(find.text('Choose a time'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('availability-time-slot-66666666-6666-4666-8666-666666666666')));
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    await saveScreen(tester, key, '45-customer-availability-time-widget-fixture');
  }, skip: !captureEnabled);

  testWidgets('capture confirmed empty server cart', (tester) async {
    phoneViewport(tester);
    final controller = CartController(_QaEmptyCartRepository());
    addTearDown(controller.dispose);
    await controller.load('qa-empty-cart');
    final key = GlobalKey();
    await tester.pumpWidget(RepaintBoundary(key: key, child: MaterialApp(
      theme: FajiTheme.light, debugShowCheckedModeBanner: false,
      home: CustomerCartScreen(controller: controller, onReviewBranch: (_) {}, onExplore: () {}),
    )));
    await tester.pumpAndSettle();
    expect(find.text('Your cart is empty.'), findsOneWidget);
    expect(tester.takeException(), isNull);
    await saveScreen(tester, key, '44-customer-empty-cart-widget-fixture');
  }, skip: !captureEnabled);

}

class _EmptyDiscovery extends CustomerDiscoveryRepository {
  @override
  Future<List<VenueSummary>> loadHomeBusinesses({HomeDiscoveryQuery query = const HomeDiscoveryQuery()}) async => const [];
}

class _QaProfile implements CustomerProfileRepository {
  const _QaProfile();
  @override
  Future<CustomerProfile> loadCurrentProfile() async => const CustomerProfile(fullName: 'QA Customer');
}

class _QaNotifications implements AuthenticatedCustomerTransport {
  @override
  Future<T> request<T>(String method, List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    if (method == 'GET' && pathSegments.last == 'unread-count') return decode({'unread': 1});
    if (method != 'GET' || pathSegments.last != 'notifications') throw StateError('Unexpected QA request');
    return decode({'nextOffset': null, 'items': [
      {
        'id': '11111111-1111-4111-8111-111111111111',
        'resourceType': 'reservation',
        'resourceId': '22222222-2222-4222-8222-222222222222',
        'status': 'confirmed',
        'title': 'QA reservation confirmed',
        'createdAt': DateTime.now().toUtc().toIso8601String(),
        'readAt': null,
      },
    ]});
  }
}

class _QaPromotions implements AuthenticatedCustomerTransport {
  @override
  Future<T> request<T>(String method, List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    if (method != 'GET' || pathSegments.join('/') != 'customer/promotions') {
      throw StateError('Unexpected QA request');
    }
    return decode({
      'nextOffset': null,
      'items': [
        {
          'id': 'qa-offer',
          'business_id': 'qa-business',
          'title': 'QA weekend offer',
          'description': 'Sample backend-authored information. No coupon or redemption action.',
          'expires_at': '2099-01-01T00:00:00Z',
        },
      ],
    });
  }
}

class _QaHomeDiscovery extends _QaEventDiscovery {
  @override
  Future<List<VenueSummary>> loadHomeBusinesses({HomeDiscoveryQuery query = const HomeDiscoveryQuery()}) async => const [
    VenueSummary(
      id: '22222222-2222-4222-8222-222222222222',
      businessId: '33333333-3333-4333-8333-333333333333',
      businessName: 'QA Business',
      name: 'QA Venue',
      address: 'Victoria Island',
      timezone: 'Africa/Lagos',
      summary: 'Backend-contract fixture',
      city: 'Lagos',
      publicPhone: null,
      latitude: null,
      longitude: null,
      distanceKm: null,
      rating: '4.5',
      reviewCount: 2,
    ),
  ];
}

class _QaEventDiscovery extends _EmptyDiscovery {
  @override
  Future<DiscoveryPage<OfferingSummary>> loadOfferings({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
    OfferingKind? category,
    String? branchId,
    int offset = 0,
    int limit = 20,
  }) async => const DiscoveryPage(
    items: [
      OfferingSummary(
        id: '11111111-1111-4111-8111-111111111111',
        businessId: '22222222-2222-4222-8222-222222222222',
        branchId: '33333333-3333-4333-8333-333333333333',
        businessName: 'QA Business',
        branchName: 'QA Venue',
        address: null,
        name: 'QA published concert',
        description: null,
        kind: OfferingKind.event,
        priceMinor: '100000',
        currency: 'NGN',
      ),
    ],
    nextOffset: null,
  );
}

class _QaCartRepository implements CustomerCartRepository {
  @override
  Future<CustomerCart> load(String subject) async => const CustomerCart(
    revision: 1,
    items: [
      CartLine(catalogueId: '11111111-1111-4111-8111-111111111111', quantity: 2),
      CartLine(catalogueId: '22222222-2222-4222-8222-222222222222', quantity: 1),
    ],
    quotes: [
      CartQuote(
        catalogueId: '11111111-1111-4111-8111-111111111111',
        name: 'QA Meal', branchId: '33333333-3333-4333-8333-333333333333',
        branchName: 'QA Central', businessName: 'QA Business',
        media: [], currency: 'NGN', priceMinor: '250000', merchantDelivery: true,
      ),
      CartQuote(
        catalogueId: '22222222-2222-4222-8222-222222222222',
        name: 'QA Coffee', branchId: '44444444-4444-4444-8444-444444444444',
        branchName: 'QA West', businessName: 'QA Business',
        media: [], currency: 'NGN', priceMinor: '100000',
      ),
    ],
    checkoutEnabled: true,
  );

  @override
  Future<CustomerCart> save(String subject, {
    required int revision,
    required List<CartLine> items,
  }) => throw StateError('Screenshot fixture does not modify cart');
}

class _QaHostedEvents implements AuthenticatedCustomerTransport {
  @override
  Future<T> request<T>(String method, List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    final event = {
      'id': '11111111-1111-4111-8111-111111111111',
      'name': 'QA hosted hangout', 'description': 'Sample private event',
      'location': 'QA Venue', 'starts_at': '2099-01-01T18:00:00Z',
      'ends_at': '2099-01-01T20:00:00Z', 'capacity': 4, 'is_owner': true,
    };
    if (method == 'GET' && pathSegments.length == 2) {
      return decode({'nextOffset': null, 'items': [event]});
    }
    if (method == 'GET' && pathSegments.length == 3) return decode(event);
    if (method == 'POST' && pathSegments.last == 'invitations') {
      return decode({
        'id': '22222222-2222-4222-8222-222222222222',
        'token': 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa',
        'expires_at': '2099-01-01T18:00:00Z', 'delivery': 'share_link',
        'grants': 'event_attendance_only',
      });
    }
    throw StateError('Screen capture does not create an actual event.');
  }
}

class _QaOrdersRepository implements CustomerOrdersRepository {
  static const id = '11111111-1111-4111-8111-111111111111';
  @override
  Future<CustomerOrderPage> history(String subject, {int limit = 20, int offset = 0}) async =>
      const CustomerOrderPage(items: [], nextOffset: null);
  @override
  Future<CustomerOrderDetail> detail(String subject, String orderId) async => CustomerOrderDetail(
    order: CustomerOrder(
      id: id, businessId: '22222222-2222-4222-8222-222222222222',
      branchId: '33333333-3333-4333-8333-333333333333',
      status: CustomerOrderStatus.preparing, totalMinor: '500000',
      currency: 'NGN', createdAt: DateTime.utc(2026, 12, 23),
    ),
    items: const [
      CustomerOrderItem(
        catalogueId: '44444444-4444-4444-8444-444444444444',
        quantity: 2, unitPriceMinor: '250000',
      ),
    ],
  );
  @override
  Future<CustomerOrderDetail> create(String subject, CreateOrderRequest request) =>
      throw StateError('Screenshot fixture does not submit orders');
  @override
  Future<CustomerOrderDetail> cancel(String subject, String orderId) =>
      throw StateError('Screenshot fixture does not cancel orders');
}

class _NoCheckoutPaymentTransport implements AuthenticatedCustomerTransport {
  @override
  Future<T> request<T>(String method, List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) => throw StateError('Checkout screenshot does not send payments');
}

class _QaPackageRepository implements PackageDiscoveryRepository {
  static const id = '11111111-1111-4111-8111-111111111111';
  final fixture = PackageDetails(
    package: PlanPackage(
      id: id, businessId: id, branchId: id, businessName: 'QA Merchant',
      branchName: 'QA Branch', address: null, name: 'QA package',
      description: 'Sample published package', priceMinor: BigInt.from(1000000),
      currency: 'NGN', pricingModel: PackagePricingModel.perGroup,
      minGuests: 2, maxGuests: 6, groupTotalMinor: BigInt.from(1000000),
    ),
    components: const [PackageComponent(
      catalogueId: id, name: 'QA experience', category: 'service', quantity: 1,
    )],
    addOns: [PackageAddon(catalogueId: id, name: 'QA add-on', category: 'product',
      maxQuantity: 2, priceMinor: BigInt.from(10000), currency: 'NGN')],
  );
  @override
  Future<PackagePage> search(PlanSearchFilters filters) async => PackagePage([fixture.package], null);
  @override
  Future<PackageDetails> details(String packageId) async => fixture;
  @override
  Future<PackageQuote> quote(String packageId, PackageQuoteRequest request, {
    required PlanPackage package, required List<PackageAddon> availableAddons,
  }) async => PackageQuote(
    catalogueId: id, currency: 'NGN', guests: request.guests,
    baseMinor: BigInt.from(1000000), totalMinor: BigInt.from(1000000), addOns: const [],
    capacityHeld: false, checkoutEnabled: false,
  );
}

class _QaTicketApi implements AuthenticatedCustomerTransport {
  @override
  Future<T> request<T>(String method, List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    if (method != 'GET' || pathSegments.join('/') != 'customer/tickets') {
      throw StateError('Ticket screenshot does not submit transactions.');
    }
    return decode({
      'nextOffset': null,
      'items': [
        {
          'id': '11111111-1111-4111-8111-111111111111',
          'holdId': '22222222-2222-4222-8222-222222222222',
          'eventId': '33333333-3333-4333-8333-333333333333',
          'status': 'issued',
          'startsAt': '2099-01-01T18:00:00Z',
          'endsAt': '2099-01-01T20:00:00Z',
          'redeemedAt': null,
          'qrToken': 'QA_ONLY_NOT_REDEEMABLE',
        },
      ],
    });
  }
}


class _QaSavedPlans implements AuthenticatedCustomerTransport {
  @override
  Future<T> request<T>(String method, List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async => decode({
    'items': [
      {
        'id': '11111111-1111-4111-8111-111111111111', 'revision': 4,
        'status': 'draft', 'occasion': 'QA Birthday', 'budgetMinor': '5000000',
        'currency': 'NGN', 'guests': 4, 'startsAfter': '2099-01-01T18:00:00Z',
        'startsBefore': '2099-01-01T21:00:00Z', 'location': 'Lekki',
        'categories': ['service'], 'attributes': ['fun'],
      },
    ], 'nextOffset': null,
  });
}


class _QaSupport implements AuthenticatedCustomerTransport {
  @override
  Future<T> request<T>(String method, List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async => decode({'nextOffset': null, 'items': [{
    'id': '123e4567-e89b-42d3-a456-426614174005',
    'category': 'account', 'resourceId': null, 'subject': 'QA support request',
    'status': 'open', 'createdAt': '2026-01-01T10:00:00Z', 'updatedAt': '2026-01-01T10:00:00Z',
  }]});
}


class _QaRideApi implements AuthenticatedCustomerTransport {
  @override
  Future<T> request<T>(String method, List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    if (pathSegments.last == 'quotes') {
      return decode({
        'id': '11111111-1111-4111-8111-111111111111',
        'amountMinor': '450000', 'currency': 'NGN', 'distanceBasis': 'straight_line_estimate',
        'category': 'standard', 'expiresAt': '2099-01-01T18:00:00Z',
      });
    }
    if (method == 'GET') return decode({'items': [], 'nextOffset': null});
    throw StateError('Visual fixture must not request a ride.');
  }
}


class _QaDetails extends _EmptyDiscovery {
  static const eventId = '11111111-1111-4111-8111-111111111111';
  static const branch = '22222222-2222-4222-8222-222222222222';
  static const business = '33333333-3333-4333-8333-333333333333';
  static const eventMedia = DiscoveryMedia(id: eventId, url: '', alt: 'QA illustration',
    position: 0, assetPath: 'assets/home_images/photo-1529156069898-49953e39b3ac.jpg');
  static const venueMedia = DiscoveryMedia(id: branch, url: '', alt: 'QA illustration',
    position: 0, assetPath: 'assets/home_images/photo-1513104890138-7c749659a591.jpg');
  @override
  Future<OfferingDetail> loadOffering(String id) async => OfferingDetail(
    id: eventId, businessId: business, branchId: branch,
    businessName: 'QA Business', branchName: 'QA restaurant', address: 'QA location',
    name: 'QA live event', description: 'Sample published event', kind: OfferingKind.event,
    priceMinor: '250000', currency: 'NGN', media: const [eventMedia],
    event: EventOfferingDetails(startsAt: DateTime.utc(2099, 1, 1, 18),
      endsAt: DateTime.utc(2099, 1, 1, 20), maxGuests: 20,
      startsAtRaw: '2099-01-01T18:00:00Z', endsAtRaw: '2099-01-01T20:00:00Z'),
    package: null, customerReservationEnabled: false, customerOrderEnabled: false,
  );
  @override
  Future<EventAvailability> loadEventAvailability(String id) async {
    if (id != eventId) throw StateError('Unexpected event catalogue identifier');
    return EventAvailability(capacity: 20, issued: 3, held: 1, remaining: 16,
      startsAt: DateTime.utc(2099, 1, 1, 18), endsAt: DateTime.utc(2099, 1, 1, 20));
  }
  @override
  Future<VenueDetail> loadVenue(String id) async => const VenueDetail(
    id: branch, businessId: business, businessName: 'QA Business', name: 'QA restaurant',
    address: 'QA location', timezone: 'Africa/Lagos', summary: 'Sample published restaurant',
    city: 'Lagos', publicPhone: null, latitude: null, longitude: null, distanceKm: null,
    rating: '4.5', reviewCount: 1, cover: venueMedia, media: [venueMedia], hours: [],
  );
  @override
  Future<DiscoveryPage<VenueReview>> loadVenueReviews(String id, {int offset = 0, int limit = 20}) async =>
    const DiscoveryPage(items: [VenueReview(id: 'qa-review', rating: 4,
      body: 'QA review', createdAt: '2026-12-01T10:00:00Z', author: 'QA Customer')], nextOffset: null);
  @override
  Future<DiscoveryPage<OfferingSummary>> loadOfferings({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(), OfferingKind? category,
    String? branchId, int offset = 0, int limit = 20,
  }) async => const DiscoveryPage(items: [OfferingSummary(
      id: '44444444-4444-4444-8444-444444444444', businessId: business, branchId: branch,
      businessName: 'QA Business', branchName: 'QA restaurant', address: 'QA location',
      name: 'QA menu item', description: 'Sample product', kind: OfferingKind.product,
      priceMinor: '250000', currency: 'NGN',
    )], nextOffset: null);
}

class _QaWishlistApi implements AuthenticatedCustomerTransport {
  @override
  Future<T> request<T>(String method, List<String> pathSegments, {
    Map<String, String> queryParameters = const {}, Map<String, dynamic>? body,
    String? requestKey, required CustomerJsonDecoder<T> decode,
  }) async {
    if (method != 'GET') throw StateError('Screenshot fixture never writes saved items.');
    return decode({'items': [{
      'id': _QaDetails.eventId, 'businessId': _QaDetails.business, 'branchId': _QaDetails.branch,
      'businessName': 'QA Business', 'branchName': 'QA restaurant', 'address': 'QA location',
      'name': 'QA saved event', 'description': 'Sample saved event', 'category': 'event',
      'priceMinor': '250000', 'currency': 'NGN', 'media': [], 'savedAt': '2026-12-01T10:00:00Z',
    }], 'nextOffset': null});
  }
}


class _QaEmptyCartRepository extends _QaCartRepository {
  @override
  Future<CustomerCart> load(String subject) async => const CustomerCart(
    revision: 1, items: [], quotes: [], checkoutEnabled: false,
  );
}

class _QaServiceDetails extends _QaDetails {
  static const serviceId = '55555555-5555-4555-8555-555555555555';
  @override
  Future<OfferingDetail> loadOffering(String id) async {
    if (id != serviceId) throw StateError('Unexpected service identifier');
    return const OfferingDetail(
      id: serviceId, businessId: _QaDetails.business, branchId: _QaDetails.branch,
      businessName: 'QA Business', branchName: 'QA restaurant', address: 'QA location',
      name: 'QA available service', description: 'Sample published service',
      kind: OfferingKind.service, priceMinor: '0', currency: 'NGN',
      media: [_QaDetails.venueMedia], event: null, package: null,
      customerReservationEnabled: true, customerOrderEnabled: false,
    );
  }

  @override
  Future<DiscoveryPage<OfferingAvailability>> loadOfferingAvailability(
    String id, {
    int offset = 0,
    int limit = 20,
  }) async {
    if (id != serviceId) throw StateError('Unexpected service identifier');
    final future = DateTime.now().add(const Duration(days: 2));
    final start = DateTime(future.year, future.month, future.day, 18).toUtc();
    return DiscoveryPage(items: [OfferingAvailability(
      id: '66666666-6666-4666-8666-666666666666', catalogueId: serviceId,
      startsAt: start, endsAt: start.add(const Duration(hours: 2)), remaining: 4,
    )], nextOffset: null);
  }
}

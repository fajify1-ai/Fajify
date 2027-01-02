import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/bookings/presentation/screens/my_tickets_screen.dart';
import 'package:faji_app/features/bookings/presentation/screens/reservation_screen.dart';
import 'package:faji_app/features/commerce/data/customer_demo_commerce_state.dart';
import 'package:faji_app/features/commerce/presentation/screens/cart_screen.dart';
import 'package:faji_app/features/commerce/presentation/screens/checkout_screen.dart';
import 'package:faji_app/features/commerce/presentation/screens/confirmation_screen.dart';
import 'package:faji_app/features/commerce/presentation/screens/delivery_cart_screen.dart';
import 'package:faji_app/features/commerce/presentation/screens/delivery_restaurant_screen.dart';
import 'package:faji_app/features/commerce/presentation/screens/global_cart_screen.dart';
import 'package:faji_app/features/commerce/presentation/screens/order_tracking_screen.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/presentation/screens/temporary_home_destinations.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  const venue = CustomerVenueDestination(
    venueId: 'demo-venue-dominos-pizza',
    businessId: 'demo-business-dominos-pizza',
    isPlaceholder: true,
  );

  setUp(() => CustomerDemoCommerceState.instance.clear());

  void usePhoneViewport(WidgetTester tester) {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(390, 844);
  }

  Finder verticalScrollView() => find
      .byWidgetPredicate(
        (widget) =>
            widget is Scrollable && widget.axisDirection == AxisDirection.down,
      )
      .first;

  testWidgets(
    'Delivery Restaurant adds a local line then opens Delivery Cart',
    (tester) async {
      usePhoneViewport(tester);
      var openedCart = false;
      await tester.pumpWidget(
        MaterialApp(
          home: DeliveryRestaurantScreen(
            destination: venue,
            demoConfiguration: const DiscoveryDemoConfiguration(
              requestedEnabled: true,
            ),
            onOpenCart: () => openedCart = true,
          ),
        ),
      );
      await tester.scrollUntilVisible(
        find.text('PEPPERONI'),
        300,
        scrollable: verticalScrollView(),
      );
      await tester.pumpAndSettle();
      await tester.tap(
        find.byKey(const ValueKey('delivery-add-demo-delivery-pepperoni')),
      );
      await tester.pump();
      expect(CustomerDemoCommerceState.instance.itemCount, 1);
      await tester.ensureVisible(find.text('View Cart (1)'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('View Cart (1)').first);
      expect(openedCart, isTrue);
    },
  );

  testWidgets(
    'Delivery Cart quantity controls update subtotal and checkout callback',
    (tester) async {
      usePhoneViewport(tester);
      CustomerDemoCommerceState.instance.increment('demo-delivery-pepperoni');
      var checkout = false;
      var back = false;
      await tester.pumpWidget(
        MaterialApp(
          home: DeliveryCartScreen(
            onBack: () => back = true,
            onCheckout: () => checkout = true,
          ),
        ),
      );
      expect(find.text('Your Cart (1)'), findsOneWidget);
      await tester.tap(
        find.byKey(
          const ValueKey('delivery-cart-increment-demo-delivery-pepperoni'),
        ),
      );
      await tester.pump();
      expect(CustomerDemoCommerceState.instance.itemCount, 2);
      await tester.tap(find.text('Proceed to Checkout'));
      expect(checkout, isTrue);
      await tester.tap(find.byIcon(Icons.chevron_left).first);
      expect(back, isTrue);
    },
  );

  testWidgets('disabled demo mode hides the delivery demonstration', (
    tester,
  ) async {
    usePhoneViewport(tester);
    await tester.pumpWidget(
      MaterialApp(
        home: DeliveryRestaurantScreen(
          destination: venue,
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: false,
          ),
          onOpenCart: () {},
        ),
      ),
    );
    expect(
      find.text('This delivery menu is not available in the current app flow.'),
      findsOneWidget,
    );
    expect(CustomerDemoCommerceState.instance.itemCount, 0);
  });

  testWidgets(
    'Global Cart actions are local and combined checkout stays disabled',
    (tester) async {
      usePhoneViewport(tester);
      final state = CustomerDemoCommerceState.instance
        ..clear()
        ..bindAccount('global-cart-customer', enabled: true)
        ..increment('demo-delivery-pepperoni')
        ..increment('demo-delivery-pepperoni');
      var backCalls = 0;
      var venueCalls = 0;
      await tester.pumpWidget(
        MaterialApp(
          home: GlobalCartScreen(
            onBack: () => backCalls++,
            onOpenRestaurant: () => venueCalls++,
          ),
        ),
      );

      await tester.tap(find.byKey(const ValueKey('global-cart-back')));
      expect(backCalls, 1);
      await tester.tap(
        find.descendant(
          of: find.byKey(const ValueKey('global-cart-venue')),
          matching: find.text("Domino's Pizza"),
        ),
      );
      expect(venueCalls, 1);
      await tester.tap(find.byKey(const ValueKey('global-cart-add-more')));
      expect(backCalls, 2);

      final itemId = 'demo-delivery-pepperoni';
      await tester.tap(find.byKey(ValueKey('global-cart-decrement-$itemId')));
      expect(state.quantityFor(itemId), 1);
      await tester.tap(find.byKey(ValueKey('global-cart-increment-$itemId')));
      expect(state.quantityFor(itemId), 2);

      await tester.ensureVisible(
        find.byKey(const ValueKey('global-cart-promo-toggle')),
      );
      await tester.tap(find.byKey(const ValueKey('global-cart-promo-toggle')));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byKey(const ValueKey('global-cart-promo-input')),
        'PREVIEW10',
      );
      final cardPayment = find.byKey(
        const ValueKey('global-cart-payment-card'),
      );
      await tester.ensureVisible(cardPayment);
      await tester.tap(cardPayment);
      await tester.pump();
      expect(tester.widget<ChoiceChip>(cardPayment).selected, isTrue);
      final transferPayment = find.byKey(
        const ValueKey('global-cart-payment-transfer'),
      );
      await tester.ensureVisible(transferPayment);
      await tester.tap(transferPayment);
      await tester.pump();
      expect(tester.widget<ChoiceChip>(transferPayment).selected, isTrue);
      final checkout = tester.widget<FilledButton>(
        find.widgetWithText(FilledButton, 'Combined checkout unavailable'),
      );
      expect(checkout.onPressed, isNull);

      await tester.drag(verticalScrollView(), const Offset(0, 2000));
      await tester.pumpAndSettle();
      expect(
        find.byKey(ValueKey('global-cart-remove-$itemId')),
        findsOneWidget,
      );
      await tester.tap(find.byKey(ValueKey('global-cart-remove-$itemId')));
      await tester.pump();
      expect(state.itemCount, 0);
      expect(find.text('Your cart is empty'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('global-cart-explore')));
      expect(backCalls, 3);

      state
        ..increment(itemId)
        ..increment(itemId);
      await tester.pump();
      await tester.tap(find.byKey(const ValueKey('global-cart-clear-venue')));
      await tester.pump();
      expect(state.itemCount, 0);
      state.clear();
    },
    skip: !DiscoveryDemoConfiguration.development.isEnabled,
  );

  testWidgets(
    'Delivery Cart supports decrement, suggestions, address, promo and remove',
    (tester) async {
      usePhoneViewport(tester);
      final state = CustomerDemoCommerceState.instance
        ..clear()
        ..bindAccount('delivery-A', enabled: true)
        ..increment('demo-delivery-pepperoni')
        ..increment('demo-delivery-pepperoni');
      await tester.pumpWidget(
        MaterialApp(
          home: DeliveryCartScreen(onBack: () {}, onCheckout: () {}),
        ),
      );
      expect(find.text('Your Cart (2)'), findsOneWidget);
      await tester.tap(
        find.byKey(
          const ValueKey('delivery-cart-decrement-demo-delivery-pepperoni'),
        ),
      );
      await tester.pump();
      expect(state.itemCount, 1);
      expect(find.text('₦20500'), findsWidgets);

      await tester.tap(find.text('Edit'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).first, 'New demo address');
      await tester.tap(find.text('Save'));
      await tester.pump();
      expect(find.text('New demo address'), findsOneWidget);

      await tester.ensureVisible(
        find.byKey(const ValueKey('delivery-suggestion-s1')),
      );
      await tester.tap(find.byKey(const ValueKey('delivery-suggestion-s1')));
      await tester.pump();
      expect(find.text('Your Cart (2)'), findsOneWidget);
      expect(find.text('Subtotal (2 items)'), findsOneWidget);
      expect(find.text('₦22500'), findsNWidgets(2));
      await tester.tap(find.byKey(const ValueKey('delivery-suggestion-s1')));
      await tester.pump();
      expect(find.text('Your Cart (1)'), findsOneWidget);

      await tester.scrollUntilVisible(
        find.text('Apply ›'),
        200,
        scrollable: verticalScrollView(),
      );
      await tester.tap(find.text('Apply ›'));
      await tester.pump();
      expect(find.text('Enter promo code'), findsOneWidget);
      await tester.enterText(find.byType(TextField).first, 'PREVIEW10');
      expect(find.text('₦20500'), findsWidgets);

      await tester.drag(verticalScrollView(), const Offset(0, 1200));
      await tester.pumpAndSettle();
      await tester.tap(
        find.byKey(
          const ValueKey('delivery-cart-remove-demo-delivery-pepperoni'),
        ),
      );
      await tester.pump();
      expect(find.text('Your delivery cart is empty'), findsOneWidget);
      state.clear();
    },
  );

  test(
    'demo reservations persist per account and cancellation stays local',
    () async {
      SharedPreferences.setMockInitialValues({});
      final state = CustomerDemoCommerceState.instance;
      state.clear();
      state.bindAccount('customer-A', enabled: true);
      final saved = state.recordReservation(
        title: 'Demo Dinner',
        date: DateTime.now().add(const Duration(days: 2)),
        time: '06:00 PM',
        guests: 3,
        location: 'Lagos',
      );
      expect(saved, isTrue);
      final booking = state.reservations.single;
      state.cancelReservation(booking.id);
      await state.flushPersistence();
      expect(state.reservations.single.status, 'cancelled');
      state.clear();
      state.bindAccount('customer-A', enabled: true);
      await state.flushPersistence();
      expect(state.reservations.single.id, booking.id);
      expect(state.reservations.single.status, 'cancelled');
      state.bindAccount('customer-B', enabled: true);
      expect(state.reservations, isEmpty);
      state.clear();
      await (await SharedPreferences.getInstance()).clear();
    },
  );

  testWidgets('Bookings shows and cancels a persisted demo reservation', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final state = CustomerDemoCommerceState.instance
      ..clear()
      ..bindAccount('customer-A', enabled: true);
    state.recordReservation(
      title: 'Demo Dinner',
      date: DateTime.now().add(const Duration(days: 2)),
      time: '06:00 PM',
      guests: 3,
      location: 'Lagos',
    );
    await state.flushPersistence();
    await tester.pumpWidget(const MaterialApp(home: BookingsScreen()));
    await tester.pumpAndSettle();
    expect(find.text('Demo Dinner'), findsOneWidget);
    expect(find.text('Demo'), findsOneWidget);
    await tester.tap(find.text('Demo Dinner'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancel booking'));
    await tester.pumpAndSettle();
    expect(find.text('Cancel demonstration booking?'), findsOneWidget);
    await tester.tap(find.text('Cancel booking').last);
    await tester.pumpAndSettle();
    expect(state.reservations.single.status, 'cancelled');
    await tester.pageBack();
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('bookings-tab-Cancelled')));
    await tester.pumpAndSettle();
    expect(find.text('Demo Dinner'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('bookings-tab-Upcoming')));
    await tester.pumpAndSettle();
    expect(find.text('Demo Dinner'), findsNothing);
    await tester.tap(find.byKey(const ValueKey('bookings-tab-Orders')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('bookings-tab-Orders')), findsOneWidget);
    expect(
      find.text('Local preview orders'),
      findsOneWidget,
    );
    state.clear();
  }, skip: !DiscoveryDemoConfiguration.development.isEnabled);

  testWidgets('Reservation keeps date, time and guest selection local', (
    tester,
  ) async {
    usePhoneViewport(tester);
    ({DateTime date, int day, String time, int guests})? selected;
    await tester.pumpWidget(
      MaterialApp(
        home: ReservationScreen(
          onBack: () {},
          onContinue: (value) => selected = value,
        ),
      ),
    );
    await tester.tap(find.byType(DropdownButton<int>).first);
    await tester.pumpAndSettle();
    await tester.tap(find.text('3 people').last);
    await tester.pumpAndSettle();
    await tester.tap(find.text('10').first);
    await tester.scrollUntilVisible(
      find.text('Book Reservation- ₦ 40,000  »'),
      250,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.text('Book Reservation- ₦ 40,000  »'));
    expect(selected?.guests, 3);
    expect(selected?.day, 10);
    expect(selected?.date, DateTime(2025, 9, 10));
    expect(selected?.time, '06:00 PM');
  });

  testWidgets('reservation calendar changes month and preserves full date', (
    tester,
  ) async {
    usePhoneViewport(tester);
    ({DateTime date, int day, String time, int guests})? selected;
    await tester.pumpWidget(
      MaterialApp(
        home: ReservationScreen(
          onBack: () {},
          onContinue: (value) => selected = value,
        ),
      ),
    );
    await tester.tap(find.byTooltip('Next month'));
    await tester.pumpAndSettle();
    expect(find.text('October'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Book Reservation- ₦ 40,000  »'),
      250,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.text('Book Reservation- ₦ 40,000  »'));
    expect(selected?.date, DateTime(2025, 10, 9));
  });

  testWidgets(
    'reservation alternatives preserve guest, month, day, time and back choice',
    (tester) async {
      usePhoneViewport(tester);
      ({DateTime date, int day, String time, int guests})? selected;
      await tester.pumpWidget(
        MaterialApp(
          home: ReservationScreen(
            onBack: () {},
            onContinue: (value) => selected = value,
          ),
        ),
      );

      final guestDropdown = find.byType(DropdownButton<int>).first;
      for (final guests in [2, 3, 4, 6]) {
        await tester.tap(guestDropdown);
        await tester.pumpAndSettle();
        await tester.tap(find.text('$guests people').last);
        await tester.pumpAndSettle();
        expect(tester.widget<DropdownButton<int>>(guestDropdown).value, guests);
      }

      // Exercise all selectable time options and assert the disabled options
      // remain disabled rather than silently changing the selected time.
      for (final time in [
        '11:00 AM',
        '11:30 AM',
        '12:00 PM',
        '12:30 PM',
        '01:00 PM',
        '01:30 PM',
        '02:00 PM',
        '02:30 PM',
        '03:00 PM',
        '03:30 PM',
        '04:00 PM',
        '04:30 PM',
        '05:00 PM',
        '05:30 PM',
        '06:00 PM',
        '06:30 PM',
        '07:00 PM',
        '07:30 PM',
        '08:00 PM',
        '08:30 PM',
        '09:00 PM',
        '09:30 PM',
        '10:00 PM',
      ]) {
        await tester.ensureVisible(find.text(time).first);
        final button = tester.widget<TextButton>(
          find.ancestor(
            of: find.text(time).first,
            matching: find.byType(TextButton),
          ),
        );
        final unavailable = [
          '05:00 PM',
          '07:00 PM',
          '08:00 PM',
          '09:00 PM',
        ].contains(time);
        expect(button.onPressed == null, unavailable, reason: time);
        if (!unavailable) {
          await tester.tap(find.text(time).first);
          await tester.pump();
          await tester.ensureVisible(
            find.text('Book Reservation- ₦ 40,000  »'),
          );
          await tester.tap(find.text('Book Reservation- ₦ 40,000  »'));
          expect(selected?.time, time);
          selected = null;
          await tester.pump();
        }
      }

      // Exercise both calendar directions and preserve the chosen guest/time
      // while changing back and forward across month boundaries.
      await tester.drag(verticalScrollView(), const Offset(0, 1600));
      await tester.pumpAndSettle();
      final nextMonth = find.byTooltip('Next month');
      final previousMonth = find.byTooltip('Previous month');
      await tester.ensureVisible(nextMonth);
      await tester.tap(nextMonth);
      await tester.pumpAndSettle();
      expect(find.text('October'), findsOneWidget);
      await tester.tap(previousMonth);
      await tester.pumpAndSettle();
      expect(find.text('September'), findsOneWidget);
      await tester.tap(nextMonth);
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('15').first);
      await tester.tap(find.text('15').first);
      await tester.pump();
      await tester.ensureVisible(find.text('Book Reservation- ₦ 40,000  »'));
      await tester.tap(find.text('Book Reservation- ₦ 40,000  »'));
      expect(selected?.date, DateTime(2025, 10, 15));
      expect(selected?.guests, 6);
    },
  );

  testWidgets('reservation cart and global cart remain distinct screens', (
    tester,
  ) async {
    usePhoneViewport(tester);
    var venueOpened = false;
    await tester.pumpWidget(
      MaterialApp(
        home: CartScreen(
          onBack: () {},
          onCheckout: (_) {},
          onVenueDetails: () => venueOpened = true,
        ),
      ),
    );
    expect(find.text('Special requests & experiences'), findsOneWidget);
    await tester.tap(find.text('Shiro Restaurant'));
    expect(venueOpened, isTrue);
    await tester.pumpWidget(MaterialApp(home: GlobalCartScreen(onBack: () {})));
    expect(find.text('Your cart is empty'), findsOneWidget);
  });

  testWidgets(
    'Order Tracking routes home and My Orders without live tracking',
    (tester) async {
      usePhoneViewport(tester);
      var back = false;
      var home = false;
      var orders = false;
      await tester.pumpWidget(
        MaterialApp(
          home: OrderTrackingScreen(
            onBack: () => back = true,
            onHome: () => home = true,
            onMyOrders: () => orders = true,
          ),
        ),
      );
      expect(find.text('Map preview · not live courier data'), findsOneWidget);
      await tester.scrollUntilVisible(
        find.byKey(const ValueKey('order-tracking-home')),
        200,
        scrollable: verticalScrollView(),
      );
      await tester.tap(find.byKey(const ValueKey('order-tracking-home')));
      expect(home, isTrue);
      await tester.tap(find.byKey(const ValueKey('order-tracking-my-orders')));
      expect(orders, isTrue);
      await tester.tap(find.byIcon(Icons.chevron_left));
      expect(back, isTrue);
    },
  );

  testWidgets('reservation cart add-ons and ride choice update demo totals', (
    tester,
  ) async {
    usePhoneViewport(tester);
    int? checkoutTotal;
    await tester.pumpWidget(
      MaterialApp(
        home: CartScreen(
          onBack: () {},
          onCheckout: (total) => checkoutTotal = total,
        ),
      ),
    );
    expect(find.text('Continue · ₦30000'), findsOneWidget);
    await tester.tap(
      find.byKey(
        const ValueKey('reservation-addon-increment-Romantic Table Setup'),
      ),
    );
    await tester.pump();
    await tester.tap(
      find.byKey(
        const ValueKey('reservation-addon-decrement-Romantic Table Setup'),
      ),
    );
    await tester.pump();
    expect(find.text('Experiences'), findsNothing);
    expect(find.text('Continue · ₦30000'), findsOneWidget);
    await tester.tap(
      find.byKey(
        const ValueKey('reservation-addon-increment-Romantic Table Setup'),
      ),
    );
    await tester.pump();
    expect(find.text('Continue · ₦40000'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Experiences'),
      200,
      scrollable: verticalScrollView(),
    );
    expect(find.text('Experiences'), findsOneWidget);
    expect(find.text('₦40000'), findsWidgets);
    await tester.ensureVisible(find.text('Add ride'));
    await tester.tap(find.text('Add ride'));
    await tester.pump();
    expect(find.text('Transport preview'), findsOneWidget);
    expect(find.text('Continue · ₦48500'), findsOneWidget);
    await tester.ensureVisible(
      find.byKey(const ValueKey('reservation-cart-remove-transport')),
    );
    await tester.tap(
      find.byKey(const ValueKey('reservation-cart-remove-transport')),
    );
    await tester.pump();
    expect(find.text('Transport preview'), findsNothing);
    expect(find.text('Continue · ₦40000'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('reservation-cart-promo-toggle')),
      180,
      scrollable: verticalScrollView(),
    );
    await tester.tap(
      find.byKey(const ValueKey('reservation-cart-promo-toggle')),
    );
    await tester.pump();
    await tester.enterText(
      find.byKey(const ValueKey('reservation-cart-promo-input')),
      'PREVIEW10',
    );
    await tester.ensureVisible(
      find.byKey(const ValueKey('reservation-cart-promo-disclosure')),
    );
    expect(
      find.byKey(const ValueKey('reservation-cart-promo-disclosure')),
      findsOneWidget,
    );
    expect(find.text('₦40000'), findsWidgets);
    await tester.tap(find.text('Continue · ₦40000'));
    expect(checkoutTotal, 40000);
  });

  testWidgets(
    'Checkout confirmation, ticket and tracking surfaces disclose preview state',
    (tester) async {
      usePhoneViewport(tester);
      var backCalled = false;
      var previewCalled = false;
      await tester.pumpWidget(
        MaterialApp(
          home: CheckoutScreen(
            totalNaira: 40000,
            bookingDate: DateTime(2025, 10, 10),
            bookingTime: '07:30 PM',
            guests: 3,
            onBack: () => backCalled = true,
            onPreviewConfirmation: (_) => previewCalled = true,
          ),
        ),
      );
      await tester.scrollUntilVisible(
        find.textContaining('Oct 10, 2025'),
        180,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.textContaining('Oct 10, 2025'), findsOneWidget);
      expect(find.textContaining('07:30 PM'), findsOneWidget);
      expect(find.textContaining('3'), findsWidgets);
      await tester.scrollUntilVisible(
        find.textContaining('Payment is disabled'),
        250,
      );
      expect(find.textContaining('Payment is disabled'), findsOneWidget);
      for (final option in [
        ('Credit / Debit Card', 'card'),
        ('Bank Transfer', 'transfer'),
        ('Fajify Wallet', 'wallet'),
      ]) {
        await tester.ensureVisible(find.text(option.$1));
        await tester.tap(find.text(option.$1));
        await tester.pumpAndSettle();
        final group = tester.widget<RadioGroup<String>>(
          find.ancestor(
            of: find.text(option.$1),
            matching: find.byType(RadioGroup<String>),
          ),
        );
        expect(group.groupValue, option.$2);
      }
      await tester.ensureVisible(find.text('Preview confirmation · ₦40000'));
      await tester.tap(find.text('Preview confirmation · ₦40000'));
      expect(previewCalled, isTrue);
      await tester.tap(find.byIcon(Icons.chevron_left));
      expect(backCalled, isTrue);

      var homeCalled = false;
      var ticketsCalled = false;
      var confirmationBackCalled = false;
      await tester.pumpWidget(
        MaterialApp(
          home: ConfirmationScreen(
            onHome: () => homeCalled = true,
            onTickets: () => ticketsCalled = true,
            onBack: () => confirmationBackCalled = true,
          ),
        ),
      );
      expect(
        find.textContaining(
          'No payment, live booking, or redeemable ticket was created.',
        ),
        findsOneWidget,
      );
      await tester.scrollUntilVisible(
        find.text('View My Booking'),
        180,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(find.text('View My Booking'));
      expect(ticketsCalled, isTrue);
      await tester.scrollUntilVisible(
        find.text('Back to Home'),
        180,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(find.text('Back to Home'));
      expect(homeCalled, isTrue);
      await tester.tap(find.byIcon(Icons.chevron_left));
      expect(confirmationBackCalled, isTrue);
      await tester.pumpWidget(
        MaterialApp(
          home: MyTicketsScreen(onBack: () {}, onTrack: () {}),
        ),
      );
      expect(find.text('Not a redeemable ticket'), findsOneWidget);
      await tester.pumpWidget(
        MaterialApp(home: OrderTrackingScreen(onBack: () {})),
      );
      expect(find.text('Map preview · not live courier data'), findsOneWidget);
    },
  );

  testWidgets('reservation cart checkout and confirmation work end to end', (
    tester,
  ) async {
    usePhoneViewport(tester);
    int total = 30000;
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => CartScreen(
            onBack: () => Navigator.pop(context),
            onCheckout: (value) {
              total = value;
              Navigator.push<void>(
                context,
                MaterialPageRoute<void>(
                  builder: (checkoutContext) => CheckoutScreen(
                    totalNaira: value,
                    bookingDate: DateTime(2025, 10, 10),
                    bookingTime: '07:30 PM',
                    guests: 3,
                    onBack: () => Navigator.pop(checkoutContext),
                    onPreviewConfirmation: (_) => Navigator.push<void>(
                      checkoutContext,
                      MaterialPageRoute<void>(
                        builder: (confirmationContext) => ConfirmationScreen(
                          onHome: () => Navigator.popUntil(
                            confirmationContext,
                            (route) => route.isFirst,
                          ),
                          onTickets: () {},
                          onBack: () => Navigator.pop(confirmationContext),
                        ),
                      ),
                    ),
                  ),
                ),
              );
            },
          ),
        ),
      ),
    );
    await tester.tap(
      find.byKey(
        const ValueKey('reservation-addon-increment-Birthday Surprise'),
      ),
    );
    await tester.pump();
    expect(find.text('Continue · ₦40000'), findsOneWidget);
    await tester.tap(find.text('Continue · ₦40000'));
    await tester.pumpAndSettle();
    expect(find.text('Book your Reservation'), findsOneWidget);
    expect(find.textContaining('Oct 10, 2025'), findsOneWidget);
    await tester.tap(find.text('Preview confirmation · ₦40000'));
    await tester.pumpAndSettle();
    expect(find.textContaining('No payment, live booking'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.chevron_left));
    await tester.pumpAndSettle();
    expect(find.text('Book your Reservation'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.chevron_left));
    await tester.pumpAndSettle();
    expect(find.text('Continue · ₦40000'), findsOneWidget);
    expect(total, 40000);
  });
}

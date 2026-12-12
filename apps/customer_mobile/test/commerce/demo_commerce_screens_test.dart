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
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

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
        scrollable: find.byType(Scrollable).first,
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
      await tester.pumpWidget(
        MaterialApp(
          home: DeliveryCartScreen(
            onBack: () {},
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

  testWidgets('Reservation keeps date, time and guest selection local', (
    tester,
  ) async {
    usePhoneViewport(tester);
    ({int day, String time, int guests})? selected;
    await tester.pumpWidget(
      MaterialApp(
        home: ReservationScreen(
          onBack: () {},
          onContinue: (value) => selected = value,
        ),
      ),
    );
    await tester.tap(find.byType(DropdownButton<int>));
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
    expect(selected?.time, '06:00 PM');
  });

  testWidgets('reservation cart and global cart remain distinct screens', (
    tester,
  ) async {
    usePhoneViewport(tester);
    await tester.pumpWidget(
      MaterialApp(
        home: CartScreen(onBack: () {}, onCheckout: (_) {}),
      ),
    );
    expect(find.text('Special requests & experiences'), findsOneWidget);
    await tester.pumpWidget(MaterialApp(home: GlobalCartScreen(onBack: () {})));
    expect(find.text('Your cart is empty'), findsOneWidget);
  });

  testWidgets(
    'Checkout confirmation, ticket and tracking surfaces disclose preview state',
    (tester) async {
      usePhoneViewport(tester);
      await tester.pumpWidget(
        MaterialApp(
          home: CheckoutScreen(
            totalNaira: 40000,
            onBack: () {},
            onPreviewConfirmation: () {},
          ),
        ),
      );
      await tester.scrollUntilVisible(
        find.textContaining('Payment is disabled'),
        250,
      );
      expect(find.textContaining('Payment is disabled'), findsOneWidget);
      await tester.pumpWidget(
        MaterialApp(
          home: ConfirmationScreen(
            onHome: () {},
            onTickets: () {},
            onBack: () {},
          ),
        ),
      );
      expect(
        find.textContaining(
          'No payment, booking, or redeemable ticket was created.',
        ),
        findsOneWidget,
      );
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
}

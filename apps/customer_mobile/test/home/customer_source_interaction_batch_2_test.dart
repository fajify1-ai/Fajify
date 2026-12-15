import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/commerce/data/customer_demo_commerce_state.dart';
import 'package:faji_app/features/commerce/presentation/screens/delivery_restaurant_screen.dart';
import 'package:faji_app/features/commerce/presentation/screens/confirmation_screen.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/presentation/screens/customer_prototype_screens.dart';
import 'package:faji_app/features/home/presentation/screens/venue_detail_screen.dart';
import 'package:faji_app/features/home/presentation/widgets/home_filter_sheet.dart';
import 'package:faji_app/features/wishlist/data/repositories/wishlist_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  setUp(() {
    SharedPreferences.setMockInitialValues({});
    CustomerDemoCommerceState.instance.clear();
  });

  tearDown(() {
    CustomerDemoCommerceState.instance.clear();
    WishlistRepository.instance.clearAccount();
  });

  testWidgets('filter close control dismisses without applying draft state', (
    tester,
  ) async {
    String? applied = 'unchanged';
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () => showModalBottomSheet<void>(
                context: context,
                builder: (_) => HomeFilterSheet(
                  demoMode: true,
                  onApply: (value) => applied = value,
                ),
              ),
              child: const Text('Open filters'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Open filters'));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('home-filter-location')),
      'Lekki',
    );
    await tester.tap(find.byTooltip('Close filters'));
    await tester.pumpAndSettle();
    expect(find.text('Filter'), findsNothing);
    expect(applied, 'unchanged');
  });

  testWidgets('demo venue categories and reservation path respond', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(390, 844);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      const MaterialApp(
        home: VenueDetailScreen(
          destination: CustomerVenueDestination(
            venueId: 'demo-venue-shiro-lagos',
            businessId: 'demo-business-shiro-lagos',
            isPlaceholder: true,
          ),
          demoConfiguration: DiscoveryDemoConfiguration(requestedEnabled: true),
        ),
      ),
    );
    await tester.pumpAndSettle();

    for (final category in ['All', 'Mains', 'Events']) {
      final chip = find.text(category).first;
      await tester.scrollUntilVisible(
        chip,
        160,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(chip);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull, reason: category);
      if (category == 'Mains') {
        expect(find.text('Wagyu Beef Tenderloin'), findsOneWidget);
      }
      if (category == 'Events') {
        expect(find.text('Jazz & Dinner Evening'), findsOneWidget);
      }
    }
    await tester.drag(find.byType(Scrollable).first, const Offset(0, 1800));
    await tester.pumpAndSettle();
    await tester.ensureVisible(
      find.byKey(const ValueKey('venue-reservation-selection')),
    );
    await tester.tap(find.byKey(const ValueKey('venue-reservation-selection')));
    await tester.pumpAndSettle();
    expect(find.text('Book Your\nReservation here'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(
      find.byKey(const ValueKey('venue-reservation-selection')),
      findsOneWidget,
    );
    await tester.drag(find.byType(Scrollable).first, const Offset(0, 1800));
    await tester.pumpAndSettle();
    await tester.tap(
      find.descendant(
        of: find.byKey(const ValueKey('venue-demo-promotion')),
        matching: find.text('Book Now'),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Book Your\nReservation here'), findsOneWidget);
  });

  testWidgets(
    'delivery restaurant back, menu search, quantities and cart are interactive',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(390, 844);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      WishlistRepository.instance
        ..clearAccount()
        ..bindDemoAccount('source-batch-two-customer', enabled: true);
      var cartOpened = false;
      await tester.pumpWidget(
        MaterialApp(
          home: Builder(
            builder: (context) => Scaffold(
              body: TextButton(
                onPressed: () => Navigator.of(context).push<void>(
                  MaterialPageRoute<void>(
                    builder: (_) => DeliveryRestaurantScreen(
                      destination: const CustomerVenueDestination(
                        venueId: 'demo-venue-dominos-pizza',
                        businessId: 'demo-business-dominos-pizza',
                        isPlaceholder: true,
                      ),
                      demoConfiguration: const DiscoveryDemoConfiguration(
                        requestedEnabled: true,
                      ),
                      onOpenCart: () => cartOpened = true,
                    ),
                  ),
                ),
                child: const Text('Open delivery restaurant'),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Open delivery restaurant'));
      await tester.pumpAndSettle();
      expect(find.text("Domino's Pizza (Surulere)"), findsOneWidget);
      await tester.tap(find.byTooltip('Save restaurant'));
      await tester.pumpAndSettle();
      expect(
        WishlistRepository.instance.isSaved('demo-venue-dominos-pizza'),
        isTrue,
      );
      await tester.tap(find.byTooltip('Remove from wishlist'));
      await tester.pumpAndSettle();
      expect(
        WishlistRepository.instance.isSaved('demo-venue-dominos-pizza'),
        isFalse,
      );
      await tester.ensureVisible(find.text('Order Now'));
      await tester.tap(find.text('Order Now'));
      expect(cartOpened, isTrue, reason: 'weekend offer opens the cart');
      cartOpened = false;
      for (final category in CustomerDemoDeliveryMenu.categories) {
        final categoryKey = ValueKey('delivery-category-$category');
        await tester.ensureVisible(find.byKey(categoryKey));
        await tester.tap(find.byKey(categoryKey));
        await tester.pumpAndSettle();
        expect(
          tester.widget<ChoiceChip>(find.byKey(categoryKey)).selected,
          isTrue,
          reason: category,
        );
      }
      await tester.drag(find.byType(Scrollable).first, const Offset(0, 1500));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Back'));
      await tester.pumpAndSettle();
      expect(find.text('Open delivery restaurant'), findsOneWidget);
      await tester.tap(find.text('Open delivery restaurant'));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Search menu'));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byKey(const ValueKey('delivery-menu-search')),
        'no matching food',
      );
      await tester.pumpAndSettle();
      expect(find.text('No menu items match.'), findsOneWidget);
      await tester.tap(find.byIcon(Icons.close).last);
      await tester.pumpAndSettle();
      expect(find.text('No menu items match.'), findsNothing);

      // Re-enter to prove the unfiltered initial menu still exposes the same
      // local item controls after closing a search with no matches.
      await tester.tap(find.byTooltip('Back'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Open delivery restaurant'));
      await tester.pumpAndSettle();
      expect(find.text('PEPPERONI'), findsOneWidget);

      for (final item in CustomerDemoDeliveryMenu.items) {
        final heart = find.byKey(ValueKey('delivery-menu-save-${item.id}'));
        await tester.scrollUntilVisible(
          heart,
          280,
          scrollable: find
              .byWidgetPredicate(
                (widget) =>
                    widget is Scrollable &&
                    widget.axisDirection == AxisDirection.down,
              )
              .first,
        );
        await tester.tap(heart);
        await tester.pumpAndSettle();
        expect(WishlistRepository.instance.isSaved(item.id), isTrue);
        await tester.tap(heart);
        await tester.pumpAndSettle();
        expect(WishlistRepository.instance.isSaved(item.id), isFalse);
      }

      await tester.scrollUntilVisible(
        find.text('PEPPERONI'),
        300,
        scrollable: find
            .byWidgetPredicate(
              (widget) =>
                  widget is Scrollable &&
                  widget.axisDirection == AxisDirection.down,
            )
            .first,
      );
      await tester.pumpAndSettle();
      final add = find.byKey(
        const ValueKey('delivery-add-demo-delivery-pepperoni'),
      );
      await tester.tap(add);
      await tester.pumpAndSettle();
      expect(CustomerDemoCommerceState.instance.itemCount, 1);
      await tester.tap(
        find.byKey(const ValueKey('delivery-inc-demo-delivery-pepperoni')),
      );
      await tester.pumpAndSettle();
      expect(CustomerDemoCommerceState.instance.itemCount, 2);
      await tester.tap(
        find.byKey(const ValueKey('delivery-dec-demo-delivery-pepperoni')),
      );
      await tester.pumpAndSettle();
      expect(CustomerDemoCommerceState.instance.itemCount, 1);
      await tester.tap(
        find.byKey(const ValueKey('delivery-dec-demo-delivery-pepperoni')),
      );
      await tester.pumpAndSettle();
      expect(CustomerDemoCommerceState.instance.itemCount, 0);
      await tester.tap(add);
      await tester.pumpAndSettle();
      await tester.tap(
        find.byKey(const ValueKey('delivery-inc-demo-delivery-pepperoni')),
      );
      await tester.pumpAndSettle();
      expect(CustomerDemoCommerceState.instance.itemCount, 2);
      await tester.ensureVisible(find.text('View Cart (2)'));
      await tester.tap(find.text('View Cart (2)').first);
      expect(cartOpened, isTrue);
    },
  );

  testWidgets('confirmation exposes only truthful local reference actions', (
    tester,
  ) async {
    var rideOpened = false;
    var bookingOpened = false;
    var shareOpened = false;
    var homeOpened = false;
    var backOpened = false;
    await tester.pumpWidget(
      MaterialApp(
        home: ConfirmationScreen(
          onBack: () => backOpened = true,
          onRide: () => rideOpened = true,
          onTickets: () => bookingOpened = true,
          onShare: () => shareOpened = true,
          onHome: () => homeOpened = true,
        ),
      ),
    );
    expect(find.text('DEMO PREVIEW'), findsOneWidget);
    expect(
      find.textContaining(
        'No payment, live booking, or redeemable ticket was created.',
      ),
      findsOneWidget,
    );
    await tester.tap(find.byIcon(Icons.chevron_left));
    expect(backOpened, isTrue);
    await tester.tap(find.byKey(const ValueKey('demo-reference-copy')));
    await tester.pumpAndSettle();
    expect(find.text('Demo reference copied'), findsOneWidget);
    for (final control in [
      'Book a Ride',
      'View My Booking',
      'Share Reservation',
      'Back to Home',
    ]) {
      await tester.scrollUntilVisible(
        find.text(control),
        160,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(find.text(control));
      await tester.pump();
      expect(
        switch (control) {
          'Book a Ride' => rideOpened,
          'View My Booking' => bookingOpened,
          'Share Reservation' => shareOpened,
          _ => homeOpened,
        },
        isTrue,
        reason: control,
      );
    }
  });

  testWidgets('event detail back returns to its originating customer screen', (
    tester,
  ) async {
    final item = DiscoveryDemoPlaceholders.whatsOn.firstWhere(
      (candidate) => candidate.id == 'demo-whats-on-festival',
    );
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () => Navigator.of(context).push<void>(
                MaterialPageRoute<void>(
                  builder: (_) => CustomerDemoEventDetailScreen(
                    item: item,
                    demoConfiguration: const DiscoveryDemoConfiguration(
                      requestedEnabled: true,
                    ),
                  ),
                ),
              ),
              child: const Text('Open event'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Open event'));
    await tester.pumpAndSettle();
    expect(find.text(item.title), findsOneWidget);
    await tester.tap(find.byIcon(Icons.arrow_back).first);
    await tester.pumpAndSettle();
    expect(find.text('Open event'), findsOneWidget);
  });
}

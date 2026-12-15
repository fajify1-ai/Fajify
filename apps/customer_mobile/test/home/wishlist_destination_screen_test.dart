import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/home/presentation/screens/customer_prototype_screens.dart';
import 'package:faji_app/features/home/presentation/screens/temporary_home_destinations.dart';
import 'package:faji_app/features/bookings/presentation/widgets/booking_date_sheet.dart';
import 'package:faji_app/features/plans/data/data_sources/placeholder_plan_data.dart';
import 'package:faji_app/features/wishlist/data/models/wishlist_item.dart';
import 'package:faji_app/features/wishlist/data/repositories/wishlist_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('Wishlist opens the saved event and heart removes it', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final repository = WishlistRepository.instance;
    repository.clearAccount();
    repository.bindDemoAccount('wishlist-screen-customer', enabled: true);
    final event = DiscoveryDemoPlaceholders.whatsOn.firstWhere(
      (item) =>
          item.category.toLowerCase() == 'event' &&
          item.isDevelopmentDemo &&
          item.eventBranchId != null &&
          item.ticketPriceMinor != null,
    );
    await repository.toggle(WishlistItem.fromWhatsOn(event));
    await repository.flushDemoPersistence();
    final savedItemId = repository.items.single.id;

    await tester.pumpWidget(const MaterialApp(home: WishlistScreen()));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text(event.title), findsOneWidget);
    expect(find.text('1 saved place'), findsOneWidget);

    await tester.tap(find.text('View Event'));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.byType(CustomerDemoEventDetailScreen), findsOneWidget);
    expect(find.text(event.title), findsOneWidget);
    await tester.tap(find.byIcon(Icons.arrow_back).first);
    await tester.pumpAndSettle();
    expect(find.text(event.title), findsOneWidget);

    await tester.tap(find.byKey(ValueKey('wishlist-remove-$savedItemId')));
    await tester.pumpAndSettle();
    expect(repository.items, isEmpty);
    await tester.drag(find.byType(ListView).first, const Offset(0, 900));
    await tester.pumpAndSettle();
    expect(find.text('Nothing saved yet'), findsOneWidget);
    expect(find.text('0 saved places'), findsOneWidget);

    repository.clearAccount();
    await (await SharedPreferences.getInstance()).clear();
  }, skip: !DiscoveryDemoConfiguration.development.isEnabled);

  testWidgets('empty Wishlist Explore places replaces the tab with Home', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    SharedPreferences.setMockInitialValues({});
    final repository = WishlistRepository.instance
      ..clearAccount()
      ..bindDemoAccount('wishlist-empty-customer', enabled: true);
    await tester.pumpWidget(
      MaterialApp(
        home: WishlistScreen(
          homeScreenBuilder: () => const Scaffold(body: Text('Home fixture')),
        ),
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(find.text('Nothing saved yet'), findsOneWidget);
    final explore = find.ancestor(
      of: find.text('Explore places'),
      matching: find.byType(FilledButton),
    );
    await tester.ensureVisible(explore);
    expect(tester.widget<FilledButton>(explore).onPressed, isNotNull);
    await tester.tap(explore);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Home fixture'), findsOneWidget);
    expect(tester.takeException(), isNull);
    repository.clearAccount();
    await (await SharedPreferences.getInstance()).clear();
  });

  testWidgets('saved plan Book Now opens its date-selection sheet locally', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final repository = WishlistRepository.instance
      ..clearAccount()
      ..bindDemoAccount('wishlist-plan-customer', enabled: true);
    await repository.toggle(WishlistItem.fromPlan(placeholderPlans.first));
    await tester.pumpWidget(const MaterialApp(home: WishlistScreen()));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Book Now →'));
    await tester.tap(find.text('Book Now →'));
    await tester.pumpAndSettle();
    expect(find.byType(BookingDateSheet), findsOneWidget);
    await tester.tap(find.byIcon(Icons.close).last);
    await tester.pumpAndSettle();
    expect(find.text('Book Now →'), findsOneWidget);
    expect(repository.items, hasLength(1));
    repository.clearAccount();
    await (await SharedPreferences.getInstance()).clear();
  }, skip: !DiscoveryDemoConfiguration.development.isEnabled);

  testWidgets('saved delivery menu item opens its placeholder venue safely', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final repository = WishlistRepository.instance
      ..clearAccount()
      ..bindDemoAccount('wishlist-menu-customer', enabled: true);
    await repository.toggle(
      WishlistItem(
        id: 'menu_demo-delivery-pepperoni',
        sourceId: 'demo-delivery-pepperoni',
        sourceType: WishlistSourceType.menuItem,
        businessId: 'demo-business-dominos-pizza',
        branchId: 'demo-venue-dominos-pizza',
        title: 'PEPPERONI',
        imageUrl: 'assets/home_images/photo-1534308983496-4fabb1a015ee.jpg',
        category: 'Pizza',
        location: 'Lagos',
        price: 20000,
        rating: 4.8,
        isPlaceholder: true,
        createdAt: DateTime.now(),
      ),
    );
    await tester.pumpWidget(
      MaterialApp(
        home: const WishlistScreen(),
        routes: {
          CustomerDestination.venueDetail: (context) {
            final destination =
                ModalRoute.of(context)!.settings.arguments!
                    as CustomerVenueDestination;
            return Scaffold(body: Text('Venue ${destination.venueId}'));
          },
        },
      ),
    );
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.tap(find.text('View / Book'));
    await tester.pumpAndSettle();
    expect(find.text('Venue demo-venue-dominos-pizza'), findsOneWidget);
    expect(tester.takeException(), isNull);
    repository.clearAccount();
    await (await SharedPreferences.getInstance()).clear();
  }, skip: !DiscoveryDemoConfiguration.development.isEnabled);
}

import 'dart:io';
import 'dart:ui' as ui;

import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/commerce/presentation/screens/checkout_screen.dart';
import 'package:faji_app/features/commerce/presentation/screens/nok_review_cart_screen.dart';
import 'package:faji_app/features/commerce/presentation/screens/cinema_ticket_review_screen.dart';
import 'package:faji_app/features/commerce/data/customer_demo_commerce_state.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/presentation/screens/venue_detail_screen.dart';
import 'package:faji_app/features/home/presentation/widgets/cinema_booking_sheet.dart';
import 'package:faji_app/features/home/presentation/widgets/discovery_media_image.dart';
import 'package:faji_app/features/wishlist/data/repositories/wishlist_repository.dart';
import 'package:faji_app/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../auth/fake_auth_repository.dart';

const capture = bool.fromEnvironment('FAJIFY_CAPTURE_QA');

Future<void> saveScreen(
  WidgetTester tester,
  GlobalKey boundaryKey,
  String name,
) async {
  if (!capture) return;
  await tester.runAsync(() async {
    final boundary =
        boundaryKey.currentContext!.findRenderObject()!
            as RenderRepaintBoundary;
    final image = await boundary.toImage(pixelRatio: 1);
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    final directory = Directory('build/qa-screenshots')
      ..createSync(recursive: true);
    await File('${directory.path}/$name.png')
        .writeAsBytes(bytes!.buffer.asUint8List());
    image.dispose();
  });
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    await (FontLoader('Montserrat')
          ..addFont(rootBundle.load('assets/fonts/Montserrat-Regular.ttf'))
          ..addFont(rootBundle.load('assets/fonts/Montserrat-Medium.ttf'))
          ..addFont(rootBundle.load('assets/fonts/Montserrat-SemiBold.ttf'))
          ..addFont(rootBundle.load('assets/fonts/Montserrat-Bold.ttf')))
        .load();
    await (FontLoader('MontserratAlternates')..addFont(
          rootBundle.load('assets/fonts/MontserratAlternates-Bold.ttf'),
        ))
        .load();
    await (FontLoader(
      'MaterialIcons',
    )..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'))).load();
  });

  testWidgets(
    "What's On Sky Bar Reserve a Spot reaches correct rooftop, menu, order and reservation",
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      SharedPreferences.setMockInitialValues({});
      final repository = FakeAuthRepository()
        ..session = AuthSession(
          subject: 'sky-review',
          provider: IdentityProvider.betterAuth,
          expiresAt: DateTime.now().add(const Duration(hours: 1)),
          emailVerified: true,
          customerAccess: true,
        );
      final auth = AuthController(repository);
      var disposed = false;
      addTearDown(() {
        if (!disposed) auth.dispose();
      });
      addTearDown(repository.changes.close);
      final clipboard = <String>[];
      TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(SystemChannels.platform, (call) async {
            if (call.method == 'Clipboard.setData') {
              clipboard.add((call.arguments as Map)['text'] as String);
            }
            return null;
          });
      addTearDown(
        () => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
            .setMockMethodCallHandler(SystemChannels.platform, null),
      );
      final key = GlobalKey();
      await tester.pumpWidget(
        RepaintBoundary(
          key: key,
          child: FajiApp(authController: auth),
        ),
      );
      await tester.pump(const Duration(seconds: 4));
      await tester.pumpAndSettle();
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();

      final carousel = find.byKey(
        const PageStorageKey<String>('whats-on-scroll'),
      );
      await tester.ensureVisible(carousel);
      await tester.pumpAndSettle();
      final horizontal = find
          .descendant(of: carousel, matching: find.byType(Scrollable))
          .first;
      final cta = find.byKey(
        const ValueKey('whats-on-cta-demo-whats-on-sky-bar'),
      );
      await tester.scrollUntilVisible(cta, 220, scrollable: horizontal);
      await tester.ensureVisible(cta);
      await tester.pumpAndSettle();
      await tester.tap(cta);
      await tester.pumpAndSettle();
      expect(find.byType(VenueDetailScreen), findsOneWidget);
      expect(find.text('Sky Bar Lagos (Victoria Island)'), findsOneWidget);
      expect(find.text('Open till 02:00 am'), findsOneWidget);
      expect(find.text('₦20k'), findsOneWidget);
      expect(find.text('360° skyline'), findsOneWidget);
      expect(find.text('Table from'), findsOneWidget);
      expect(find.text('Views'), findsOneWidget);
      expect(find.text('Book Rooftop Spot'), findsOneWidget);
      expect(find.text('Sunset Hour 6–8pm'), findsOneWidget);
      final sky = DiscoveryDemoPlaceholders.offerings
          .where((o) => o.summary.branchId == 'demo-venue-sky-bar')
          .toList();
      expect(sky, hasLength(4));
      expect(
        sky.map((o) => o.detail.media.first.assetPath),
        containsAll([
          'assets/home_images/photo-1535268647677-300dbf3d78d1.jpg',
          'assets/home_images/photo-1523438885200-e635ba2c371e.jpg',
          'assets/home_images/photo-1558618666-fcd25c85cd64.jpg',
          'assets/home_images/photo-1541014741259-de529411b96a.jpg',
        ]),
      );
      final store = CustomerDemoCommerceState.instance;
      if (capture) {
        final context = tester.element(find.byType(VenueDetailScreen));
        await tester.runAsync(() async {
          for (final path in [
            skyVenueImage,
            ...sky.expand((o) => o.detail.media.map((m) => m.assetPath!)),
            'assets/home_images/photo-1514362545857-3bc16c4c7d1b.jpg',
            'assets/home_images/photo-1565680018434-b513d5e5fd47.jpg',
            'assets/home_images/photo-1565299507177-b0ac66763828.jpg',
            'assets/home_images/photo-1494976388531-d1058494cdd8.jpg',
          ]) {
            await precacheImage(AssetImage(path), context);
          }
        });
        await tester.pumpAndSettle();
      }
      await saveScreen(tester, key, '71-sky-venue');
      await tester.tap(find.byTooltip('Save venue'));
      await tester.pumpAndSettle();
      expect(WishlistRepository.instance.isSaved('demo-venue-sky-bar'), isTrue);
      await tester.tap(find.text('Share'));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('cinema-copy-details')));
      await tester.pumpAndSettle();
      expect(clipboard.single, contains('Sky Bar Lagos · Victoria Island'));
      Future<void> visit(Finder f, {double delta = 180}) async {
        if (f.evaluate().isEmpty) {
          await tester.scrollUntilVisible(
            f,
            delta,
            scrollable: find.byType(Scrollable).first,
          );
        }
        await tester.ensureVisible(f);
        await tester.pumpAndSettle();
        await tester.tap(f);
        await tester.pumpAndSettle();
      }

      await visit(find.text('Book Now'));
      expect(
        tester.widget<CinemaBookingSheet>(find.byType(CinemaBookingSheet)).bar,
        isTrue,
      );
      await tester.tap(find.byKey(const ValueKey('cinema-sheet-close')));
      await tester.pumpAndSettle();
      final scroll = find.byKey(const ValueKey('venue-detail-scroll'));
      final outer = find
          .descendant(of: scroll, matching: find.byType(Scrollable))
          .first;
      tester.state<ScrollableState>(outer).position.jumpTo(590);
      await tester.pumpAndSettle();
      expect(find.text('SIGNATURE SKY COCKTAIL'), findsOneWidget);
      expect(find.text('ROOFTOP TABLE (4 PAX)'), findsOneWidget);
      expect(
        find.byWidgetPredicate(
          (w) =>
              w is DiscoveryMediaImage &&
              (w.media?.assetPath?.contains('1535268647677-300dbf3d78d1') ??
                  false),
        ),
        findsOneWidget,
      );
      await tester.pump(const Duration(seconds: 4));
      await tester.pumpAndSettle();
      await saveScreen(tester, key, '72-sky-menu');
      // The Figma chip list includes empty Events as well as populated categories.
      await visit(find.text('Cocktails'));
      expect(find.text('SIGNATURE SKY COCKTAIL'), findsOneWidget);
      expect(find.text('TAPAS PLATTER'), findsNothing);
      final chips = find
          .descendant(
            of: scroll,
            matching: find.byWidgetPredicate(
              (w) => w is Scrollable && w.axisDirection == AxisDirection.right,
            ),
          )
          .first;
      await tester.scrollUntilVisible(
        find.text('Events'),
        140,
        scrollable: chips,
      );
      await tester.ensureVisible(find.text('Events'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Events'));
      await tester.pumpAndSettle();
      expect(
        find.text('No offerings are published for this selection yet.'),
        findsOneWidget,
      );
      await visit(find.text('Show all'));
      expect(find.text('TAPAS PLATTER'), findsOneWidget);

      final addCocktail = find.byKey(
        const ValueKey('nok-add-demo-offering-sky-cocktail'),
      );
      await visit(addCocktail);
      await visit(addCocktail);
      expect(store.skyLines.single.quantity, 2);
      await visit(
        find.byKey(const ValueKey('nok-remove-demo-offering-sky-cocktail')),
      );
      expect(store.skyLines.single.quantity, 1);
      expect(store.nokLines, isEmpty);
      await visit(
        find.byKey(const ValueKey('offering-save-demo-offering-sky-cocktail')),
      );
      expect(
        WishlistRepository.instance.isSaved('demo-offering-sky-cocktail'),
        isTrue,
      );
      await visit(find.byKey(const ValueKey('sky-view-cart')));
      expect(find.byType(NokReviewCartScreen), findsOneWidget);
      expect(find.text('Sky Bar Lagos'), findsWidgets);
      expect(find.text('₦12,600'), findsWidgets);
      await saveScreen(tester, key, '73-sky-cart');
      await visit(find.byKey(const ValueKey('nok-cart-pay-visa')));
      await visit(find.byKey(const ValueKey('nok-cart-place-preview')));
      expect(find.byType(NokReviewOrderTracking), findsOneWidget);
      expect(store.skyLines, isEmpty);
      expect(store.nokOrders.single.sky, isTrue);
      expect(store.nokOrders.single.totalNaira, 12600);
      expect(find.text('Sky Bar Lagos'), findsWidgets);
      await saveScreen(tester, key, '74-sky-order-tracking');
      await visit(find.byKey(const ValueKey('order-tracking-my-orders')));
      expect(find.text('1 × SIGNATURE SKY COCKTAIL'), findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.byType(VenueDetailScreen), findsOneWidget);
      await visit(
        find.byKey(const ValueKey('nok-add-demo-offering-sky-tapas')),
      );
      tester.state<ScrollableState>(outer).position.jumpTo(0);
      await tester.pumpAndSettle();
      await visit(find.byKey(const ValueKey('venue-reservation-selection')));
      final now = DateTime.now();
      await tester.tap(
        find.byKey(ValueKey('cinema-date-${now.year}-${now.month}-${now.day}')),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('cinema-sheet-continue')));
      await tester.pumpAndSettle();
      expect(find.text('Choose a time of day'), findsOneWidget);
      expect(find.text('5:00pm – 9:00pm'), findsOneWidget);
      expect(find.text('Morning'), findsNothing);
      await tester.tap(find.byKey(const ValueKey('cinema-showtime-Evening')));
      await tester.pumpAndSettle();
      await saveScreen(tester, key, '75-sky-time');
      await tester.tap(find.byKey(const ValueKey('cinema-sheet-continue')));
      await tester.pumpAndSettle();
      final checkout = tester.widget<CheckoutScreen>(
        find.byType(CheckoutScreen),
      );
      expect(checkout.merchantName, 'Sky Bar Lagos');
      expect(checkout.skyReview, isTrue);
      expect(checkout.bookingTime, 'Evening');
      expect(checkout.initialMenuQuantities['TAPAS PLATTER'], 1);
      expect(find.textContaining('47,000'), findsWidgets);
      await saveScreen(tester, key, '76-sky-checkout');
      await visit(
        find.byKey(const ValueKey('checkout-item-add-Welcome Cocktail')),
      );
      expect(find.textContaining('55,500'), findsWidgets);
      await visit(find.byKey(const ValueKey('checkout-ride-no-thanks')));
      await visit(find.byKey(const ValueKey('cinema-pay-visa')));
      await saveScreen(tester, key, '77-sky-payment');
      await tester.tap(find.textContaining('Preview confirmation · ₦55,500'));
      await tester.pumpAndSettle();
      expect(find.text('DEMONSTRATION ONLY'), findsOneWidget);
      expect(store.reservations.single.title, 'Sky Bar Lagos');
      expect(store.reservations.single.totalNaira, 55500);
      expect(store.reservations.single.menuQuantities, {
        'Welcome Cocktail': 1,
        'TAPAS PLATTER': 1,
      });
      expect(store.skyLines, isEmpty);
      await saveScreen(tester, key, '78-sky-ticket');
      await tester.tap(find.byTooltip('Close ticket preview'));
      await tester.pumpAndSettle();
      expect(find.byType(CinemaReviewTicketsScreen), findsOneWidget);
      expect(find.text('Sky Bar Lagos'), findsOneWidget);
      await saveScreen(tester, key, '79-sky-my-tickets');
      await visit(find.text('Orders'));
      expect(find.text('1 × SIGNATURE SKY COCKTAIL'), findsOneWidget);
      await visit(find.text('Upcoming'));
      await visit(find.text('View ticket'));
      expect(find.text('Not scannable or redeemable'), findsOneWidget);
      await tester.tap(find.byTooltip('Close ticket preview'));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
      auth.dispose();
      disposed = true;
    },
    skip: !DiscoveryDemoConfiguration.development.isFigmaHomeReview,
  );
}

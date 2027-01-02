import 'dart:io';
import 'dart:ui' as ui;

import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/commerce/presentation/screens/checkout_screen.dart';
import 'package:faji_app/features/commerce/presentation/screens/delivery_restaurant_screen.dart';
import 'package:faji_app/features/commerce/presentation/screens/delivery_cart_screen.dart';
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

  for (final kind in ['ilashe', 'club', 'dominos']) {
    testWidgets('$kind full Home journey', (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      SharedPreferences.setMockInitialValues({});
      final repository = FakeAuthRepository()
        ..session = AuthSession(
          subject: '$kind-review',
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

      final ilashe = kind == 'ilashe', domino = kind == 'dominos';
      final venueId = ilashe
          ? 'demo-venue-ilashe-resort'
          : domino
          ? 'demo-venue-dominos-pizza'
          : 'demo-venue-island-club';
      final venueName = ilashe
          ? 'Ilashe Beach Resort'
          : domino
          ? "Domino's Pizza"
          : 'The Island Club';
      final image = ilashe
          ? landmarkVenueImage
          : domino
          ? 'assets/home_images/photo-1513104890138-7c749659a591.jpg'
          : 'assets/home_images/photo-1566417713940-fe7c737a9ef2.jpg';
      final book = find.byKey(ValueKey('venue-view-details-$venueId'));
      final homeScroll = find.byKey(const ValueKey('customer-home-scroll'));
      if (book.evaluate().isEmpty) {
        await tester.scrollUntilVisible(
          book,
          200,
          scrollable: find
              .descendant(of: homeScroll, matching: find.byType(Scrollable))
              .first,
        );
      }
      await tester.ensureVisible(book);
      await tester.pumpAndSettle();
      await tester.tap(book);
      await tester.pumpAndSettle();
      final store = CustomerDemoCommerceState.instance;
      Future<void> visit(Finder f) async {
        if (f.evaluate().isEmpty) {
          await tester.scrollUntilVisible(
            f,
            180,
            scrollable: find.byType(Scrollable).first,
          );
        }
        await tester.ensureVisible(f);
        await tester.pumpAndSettle();
        await tester.tap(f);
        await tester.pumpAndSettle();
      }

      if (domino) {
        expect(find.byType(DeliveryRestaurantScreen), findsOneWidget);
        expect(find.text("Domino's Pizza (Surulere)"), findsOneWidget);
        if (capture) {
          final context = tester.element(find.byType(DeliveryRestaurantScreen));
          await tester.runAsync(() async {
            for (final path in [
              image,
              'assets/home_images/photo-1567620905732-2d1ec7ab7445.jpg',
              'assets/home_images/photo-1574071318508-1cdbab80d002.jpg',
              'assets/home_images/photo-1519984388953-d2406bc725e1.jpg',
              ...CustomerDemoDeliveryMenu.items
                  .map((i) => i.imageAsset)
                  .where((a) => a.isNotEmpty),
            ]) {
              await precacheImage(AssetImage(path), context);
            }
          });
          await tester.pumpAndSettle();
        }
        await saveScreen(tester, key, 'dominos-01-venue');
        await tester.tap(find.byTooltip('Save restaurant'));
        await tester.pumpAndSettle();
        expect(WishlistRepository.instance.isSaved(venueId), isTrue);
        await tester.tap(find.text('Share'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Copy restaurant details'));
        await tester.pumpAndSettle();
        expect(clipboard.single, contains("Domino's Pizza"));
        await visit(
          find.byKey(const ValueKey('delivery-add-demo-delivery-pepperoni')),
        );
        await saveScreen(tester, key, 'dominos-02-menu');
        expect(store.itemCount, 1);
        await visit(find.text('Order Now'));
        expect(find.byType(DeliveryCartScreen), findsOneWidget);
        expect(store.deliveryOfferActive, isTrue);
        await visit(find.byKey(const ValueKey('delivery-suggestion-s1')));
        expect(find.text('Your Cart (2)'), findsOneWidget);
        await saveScreen(tester, key, 'dominos-03-cart');
        await visit(find.text('Proceed to Checkout'));
        final checkout = tester.widget<CheckoutScreen>(
          find.byType(CheckoutScreen),
        );
        expect(checkout.deliveryReview, isTrue);
        expect(checkout.totalNaira, 22000);
        expect(checkout.deliveryFeeNaira, 0);
        expect(checkout.deliveryLines['PEPPERONI'], 1);
        expect(checkout.deliveryLines['Jollof Rice'], 1);
        expect(checkout.imageAsset, image);
        expect(find.text('Delivery Checkout'), findsOneWidget);
        await saveScreen(tester, key, 'dominos-05-checkout');
        await visit(find.byKey(const ValueKey('cinema-pay-visa')));
        await tester.tap(find.text('Preview order · ₦22,000'));
        await tester.pumpAndSettle();
        expect(find.byType(NokReviewOrderTracking), findsOneWidget);
        expect(store.nokOrders.single.delivery, isTrue);
        expect(store.nokOrders.single.totalNaira, 22000);
        expect(store.itemCount, 0);
        await saveScreen(tester, key, 'dominos-06-tracking');
        await visit(find.byKey(const ValueKey('order-tracking-my-orders')));
        expect(find.byType(NokReviewOrdersScreen), findsOneWidget);
        expect(find.text('1 × PEPPERONI'), findsOneWidget);
        expect(find.text('1 × Jollof Rice'), findsOneWidget);
        await saveScreen(tester, key, 'dominos-07-orders');
      } else {
        expect(find.byType(VenueDetailScreen), findsOneWidget);
        expect(
          find.text(
            ilashe
                ? 'Ilashe Beach Resort (Lagos Island)'
                : 'The Island Club (Ikoyi)',
          ),
          findsOneWidget,
        );
        expect(
          find.text(ilashe ? 'Open till 09:00 pm' : 'Opens at 09:00 pm'),
          findsOneWidget,
        );
        expect(
          find.text(ilashe ? '(1.4k Reviews)' : '(1.2k Reviews)'),
          findsOneWidget,
        );
        expect(
          find.text(ilashe ? 'Book Ilashe Package' : 'Reserve Table'),
          findsOneWidget,
        );
        expect(
          find.text(
            ilashe ? 'Weekend Escape Package' : 'Exclusive Members Night',
          ),
          findsOneWidget,
        );
        final rows = DiscoveryDemoPlaceholders.offerings
            .where(
              (o) =>
                  o.summary.branchId == venueId &&
                  o.summary.id.startsWith('demo-offering-$kind-'),
            )
            .toList();
        expect(rows, hasLength(ilashe ? 4 : 3));
        expect(
          find.byWidgetPredicate(
            (w) => w is DiscoveryMediaImage && w.media?.assetPath == image,
          ),
          findsWidgets,
        );
        if (capture) {
          final context = tester.element(find.byType(VenueDetailScreen));
          await tester.runAsync(() async {
            for (final path in [
              image,
              ...rows
                  .expand((o) => o.detail.media)
                  .map((m) => m.assetPath)
                  .whereType<String>(),
              if (ilashe)
                'assets/home_images/photo-1542314831-068cd1dbfeeb.jpg',
              if (!ilashe)
                'assets/home_images/photo-1533777324565-a040eb52facd.jpg',
              if (!ilashe)
                'assets/home_images/photo-1559056199-641a0ac8b55e.jpg',
            ]) {
              await precacheImage(AssetImage(path), context);
            }
          });
          await tester.pumpAndSettle();
        }
        await saveScreen(tester, key, '$kind-01-venue');
        await tester.tap(find.byTooltip('Save venue'));
        await tester.pumpAndSettle();
        expect(WishlistRepository.instance.isSaved(venueId), isTrue);
        await tester.tap(find.text('Share'));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const ValueKey('cinema-copy-details')));
        await tester.pumpAndSettle();
        expect(clipboard.single, contains(venueName));
        await visit(find.text('Book Now'));
        expect(find.byType(CinemaBookingSheet), findsOneWidget);
        await tester.tap(find.byKey(const ValueKey('cinema-sheet-close')));
        await tester.pumpAndSettle();
        final outer = find
            .descendant(
              of: find.byKey(const ValueKey('venue-detail-scroll')),
              matching: find.byType(Scrollable),
            )
            .first;
        tester.state<ScrollableState>(outer).position.jumpTo(590);
        await tester.pumpAndSettle();
        expect(
          find.text(ilashe ? 'DAY TRIP ACCESS' : 'STANDARD TABLE'),
          findsOneWidget,
        );
        await tester.pump(const Duration(seconds: 4));
        await tester.pumpAndSettle();
        await saveScreen(tester, key, '$kind-02-menu');
        await visit(
          find.byKey(ValueKey('offering-calendar-demo-offering-$kind-2')),
        );
        expect(find.byType(CinemaBookingSheet), findsOneWidget);
        await tester.tap(find.byKey(const ValueKey('cinema-sheet-close')));
        await tester.pumpAndSettle();
        tester.state<ScrollableState>(outer).position.jumpTo(0);
        await tester.pumpAndSettle();
        await visit(find.byKey(const ValueKey('venue-reservation-selection')));
        final now = DateTime.now();
        await tester.tap(
          find.byKey(
            ValueKey('cinema-date-${now.year}-${now.month}-${now.day}'),
          ),
        );
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const ValueKey('cinema-sheet-continue')));
        await tester.pumpAndSettle();
        final time = ilashe ? 'Full Day' : 'Night';
        await tester.tap(find.byKey(ValueKey('cinema-showtime-$time')));
        await tester.pumpAndSettle();
        await saveScreen(tester, key, '$kind-04-time');
        await tester.tap(find.byKey(const ValueKey('cinema-sheet-continue')));
        await tester.pumpAndSettle();
        final checkout = tester.widget<CheckoutScreen>(
          find.byType(CheckoutScreen),
        );
        expect(checkout.merchantName, venueName);
        expect(checkout.imageAsset, image);
        expect(checkout.bookingTime, time);
        expect(checkout.ilasheReview, ilashe);
        expect(checkout.clubReview, !ilashe);
        expect(find.textContaining(ilashe ? '95,000' : '80,000'), findsWidgets);
        await saveScreen(tester, key, '$kind-05-checkout');
        if (!ilashe) {
          await visit(
            find.byKey(const ValueKey('checkout-item-add-Champagne (Moët)')),
          );
          expect(find.textContaining('155,000'), findsWidgets);
        }
        await visit(find.byKey(const ValueKey('checkout-ride-no-thanks')));
        await visit(find.byKey(const ValueKey('cinema-pay-visa')));
        await tester.tap(
          find.textContaining(
            'Preview confirmation · ₦${ilashe ? '95,000' : '155,000'}',
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('DEMONSTRATION ONLY'), findsOneWidget);
        expect(store.reservations.single.title, venueName);
        expect(store.reservations.single.totalNaira, ilashe ? 95000 : 155000);
        await saveScreen(tester, key, '$kind-06-ticket');
        await tester.tap(find.byTooltip('Close ticket preview'));
        await tester.pumpAndSettle();
        expect(find.byType(CinemaReviewTicketsScreen), findsOneWidget);
        await visit(find.text('View ticket'));
        expect(find.text('Not scannable or redeemable'), findsOneWidget);
        await tester.tap(find.byTooltip('Close ticket preview'));
        await tester.pumpAndSettle();
      }
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
      auth.dispose();
      disposed = true;
    }, skip: !DiscoveryDemoConfiguration.development.isFigmaHomeReview);
  }
}

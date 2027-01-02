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

  for (final kind in ['park', 'hardrock', 'silver']) {
    testWidgets('$kind full Home Book journey', (tester) async {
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

      final park = kind == 'park', hardRock = kind == 'hardrock';
      final venueId = park
          ? 'demo-venue-muri-okunola-park'
          : hardRock
          ? 'demo-venue-hard-rock-cafe'
          : 'demo-venue-silverbird';
      final venueName = park
          ? 'Muri Okunola Park'
          : hardRock
          ? 'Hard Rock Cafe'
          : 'Silverbird Cinemas';
      final image = park
          ? parkVenueImage
          : hardRock
          ? hardRockVenueImage
          : silverbirdVenueImage;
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
      expect(find.byType(VenueDetailScreen), findsOneWidget);
      expect(
        find.text(
          park
              ? 'Muri Okunola Park (V/I)'
              : hardRock
              ? 'Hard Rock Cafe (Oniru)'
              : 'Silverbird Cinemas (Ikeja)',
        ),
        findsOneWidget,
      );
      expect(
        find.text(
          park
              ? 'Open till 07:00 pm'
              : hardRock
              ? 'Opens at 05:00 pm'
              : 'Open till 11:00 pm',
        ),
        findsOneWidget,
      );
      expect(
        find.text(
          park
              ? '(890 Reviews)'
              : hardRock
              ? '(2.8k Reviews)'
              : '(7.2k Reviews)',
        ),
        findsOneWidget,
      );
      expect(
        find.descendant(
          of: find.byKey(const ValueKey('venue-detail-statistics')),
          matching: find.text(park ? '500+' : hardRock ? '₦15k' : '₦3,000'),
        ),
        findsOneWidget,
      );
      expect(
        find.text(
          park
              ? 'Reserve Picnic Spot'
              : hardRock
              ? 'Reserve a Table'
              : 'Buy Tickets',
        ),
        findsOneWidget,
      );
      expect(
        find.text(
          park
              ? 'Weekend Events'
              : hardRock
              ? 'Happy Hour 5–7pm'
              : 'Family Sunday',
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
      expect(rows, hasLength(park || hardRock ? 4 : 3));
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
            if (kind == 'silver')
              'assets/home_images/photo-1595769816263-9b910be24d5f.jpg',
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

      await visit(find.text('Book Now'));
      expect(find.byType(CinemaBookingSheet), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('cinema-sheet-close')));
      await tester.pumpAndSettle();
      final scroll = find.byKey(const ValueKey('venue-detail-scroll'));
      final outer = find
          .descendant(of: scroll, matching: find.byType(Scrollable))
          .first;
      tester.state<ScrollableState>(outer).position.jumpTo(590);
      await tester.pumpAndSettle();
      expect(
        find.text(
          park
              ? 'PREMIUM PICNIC SPOT'
              : hardRock
              ? 'LEGENDARY BURGER'
              : 'STANDARD TICKET',
        ),
        findsOneWidget,
      );
      await tester.pump(const Duration(seconds: 3));
      await tester.pumpAndSettle();
      await saveScreen(tester, key, '$kind-02-menu');
      final store = CustomerDemoCommerceState.instance;
      if (hardRock) {
        await visit(
          find.byKey(const ValueKey('nok-add-demo-offering-hardrock-1')),
        );
        expect(store.hardRockLines.single.quantity, 1);
        expect(store.nokLines, isEmpty);
        expect(store.shiroLines, isEmpty);
        expect(store.skyLines, isEmpty);
        await visit(find.byKey(const ValueKey('hardrock-view-cart')));
        expect(find.text('Hard Rock Cafe'), findsWidgets);
        expect(find.text('₦18,900'), findsWidgets);
        await saveScreen(tester, key, '$kind-03-cart');
        await visit(find.byKey(const ValueKey('nok-cart-pay-visa')));
        await visit(find.byKey(const ValueKey('nok-cart-place-preview')));
        expect(find.byType(NokReviewOrderTracking), findsOneWidget);
        expect(store.nokOrders.single.hardRock, isTrue);
        expect(store.nokOrders.single.totalNaira, 18900);
        expect(store.hardRockLines, isEmpty);
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        await visit(
          find.byKey(const ValueKey('nok-add-demo-offering-hardrock-2')),
        );
      } else {
        await visit(
          find.byKey(ValueKey('offering-calendar-demo-offering-$kind-2')),
        );
        expect(find.byType(CinemaBookingSheet), findsOneWidget);
        await tester.tap(find.byKey(const ValueKey('cinema-sheet-close')));
        await tester.pumpAndSettle();
      }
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
      final time = park
          ? 'Full Day'
          : hardRock
          ? 'Evening'
          : '10:00 AM';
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
      expect(checkout.parkReview, park);
      expect(checkout.hardRockReview, hardRock);
      expect(checkout.silverbirdReview, !park && !hardRock);
      expect(
        find.textContaining(
          park
              ? '8,000'
              : hardRock
              ? '45,000'
              : '12,000',
        ),
        findsWidgets,
      );
      if (hardRock) {
        expect(checkout.initialMenuQuantities['NASHVILLE HOT WINGS'], 1);
      }
      await saveScreen(tester, key, '$kind-05-checkout');
      if (hardRock) {
        await visit(
          find.byKey(const ValueKey('checkout-item-add-Classic Cheeseburger')),
        );
        expect(find.textContaining('54,500'), findsWidgets);
      }
      await visit(find.byKey(const ValueKey('checkout-ride-no-thanks')));
      await visit(find.byKey(const ValueKey('cinema-pay-visa')));
      await tester.tap(
        find.textContaining(
          'Preview confirmation · ₦${park
              ? '8,000'
              : hardRock
              ? '54,500'
              : '12,000'}',
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('DEMONSTRATION ONLY'), findsOneWidget);
      expect(store.reservations.single.title, contains(venueName));
      expect(
        store.reservations.single.totalNaira,
        park
            ? 8000
            : hardRock
            ? 54500
            : 12000,
      );
      expect(store.reservations.single.time, time);
      expect(store.hardRockLines, isEmpty);
      await saveScreen(tester, key, '$kind-06-ticket');
      await tester.tap(find.byTooltip('Close ticket preview'));
      await tester.pumpAndSettle();
      expect(find.byType(CinemaReviewTicketsScreen), findsOneWidget);
      await visit(find.text('View ticket'));
      expect(find.text('Not scannable or redeemable'), findsOneWidget);
      await tester.tap(find.byTooltip('Close ticket preview'));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
      auth.dispose();
      disposed = true;
    }, skip: !DiscoveryDemoConfiguration.development.isFigmaHomeReview);
  }
}

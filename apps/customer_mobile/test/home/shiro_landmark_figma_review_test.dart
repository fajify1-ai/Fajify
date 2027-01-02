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

  for (final shiro in [true, false]) {
    testWidgets(
      shiro
          ? "Shiro Book reaches full original gallery, menu, cart and reservation"
          : "Landmark Book reaches beach details, experiences and reservation",
      (tester) async {
        tester.view.physicalSize = const Size(390, 844);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        SharedPreferences.setMockInitialValues({});
        final repository = FakeAuthRepository()
          ..session = AuthSession(
            subject: shiro ? 'shiro-review' : 'landmark-review',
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
          () => TestDefaultBinaryMessengerBinding
              .instance
              .defaultBinaryMessenger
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

        final venueId = shiro
            ? 'demo-venue-shiro-lagos'
            : 'demo-venue-landmark-beach';
        final venueName = shiro ? 'Shiro Lagos' : 'Landmark Beach';
        final image = shiro ? shiroVenueImage : landmarkVenueImage;
        final book = find.byKey(ValueKey('venue-view-details-$venueId'));
        final homeScroll = find.byKey(const ValueKey('customer-home-scroll'));
        if (book.evaluate().isEmpty) {
          final vertical = find
              .descendant(of: homeScroll, matching: find.byType(Scrollable))
              .first;
          await tester.scrollUntilVisible(book, 200, scrollable: vertical);
        }
        await tester.ensureVisible(book);
        await tester.pumpAndSettle();
        await tester.tap(book);
        await tester.pumpAndSettle();
        expect(find.byType(VenueDetailScreen), findsOneWidget);
        expect(
          find.text(
            shiro
                ? 'Shiro Restaurant (Victoria Island)'
                : 'Landmark Beach (Lekki)',
          ),
          findsOneWidget,
        );
        expect(
          find.text(shiro ? 'Open till 09:00 pm' : 'Open till 08:00 pm'),
          findsOneWidget,
        );
        expect(
          find.text(shiro ? '(2.4k Reviews)' : '(1.8k Reviews)'),
          findsOneWidget,
        );
        expect(find.text(shiro ? '₦25k' : '12+'), findsOneWidget);
        expect(
          find.text(shiro ? 'Book a Reservation' : 'Book Beach Access'),
          findsOneWidget,
        );
        expect(
          find.text(shiro ? 'Date Night Special' : 'Weekend Package'),
          findsOneWidget,
        );
        final rows = DiscoveryDemoPlaceholders.offerings
            .where(
              (o) =>
                  o.summary.branchId == venueId &&
                  o.summary.id.startsWith(
                    shiro ? 'demo-offering-shiro-' : 'demo-offering-landmark-',
                  ),
            )
            .toList();
        expect(rows, hasLength(6));
        final store = CustomerDemoCommerceState.instance;
        if (capture) {
          final context = tester.element(find.byType(VenueDetailScreen));
          await tester.runAsync(() async {
            for (final path in [
              image,
              ...rows
                  .expand((o) => o.detail.media)
                  .map((m) => m.assetPath)
                  .whereType<String>(),
              ...DiscoveryDemoPlaceholders.shiroReviewGallery
                  .map((m) => m.assetPath!)
                  .where((_) => shiro),
              if (shiro)
                'assets/home_images/photo-1742134516273-03ec7c4eb0c7.jpg',
              if (!shiro)
                'assets/home_images/photo-1541014741259-de529411b96a.jpg',
              if (!shiro)
                'assets/home_images/photo-1529193591184-b1d58069ecdd.jpg',
              'assets/home_images/photo-1514362545857-3bc16c4c7d1b.jpg',
            ]) {
              await precacheImage(AssetImage(path), context);
            }
          });
          await tester.pumpAndSettle();
        }
        if (shiro) {
          expect(find.bySemanticsLabel('Show photo 5'), findsOneWidget);
          await tester.tap(find.bySemanticsLabel('Show photo 5'));
          await tester.pump(const Duration(milliseconds: 850));
          expect(find.bySemanticsLabel('Photo 5 of 5'), findsOneWidget);
          await tester.tap(find.bySemanticsLabel('Show photo 1'));
          await tester.pump(const Duration(milliseconds: 850));
          expect(find.bySemanticsLabel('Photo 1 of 5'), findsOneWidget);
        }
        await saveScreen(
          tester,
          key,
          shiro ? '80-shiro-venue' : '86-landmark-venue',
        );
        await tester.tap(find.byTooltip('Save venue'));
        await tester.pumpAndSettle();
        expect(WishlistRepository.instance.isSaved(venueId), isTrue);
        await tester.tap(find.text('Share'));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const ValueKey('cinema-copy-details')));
        await tester.pumpAndSettle();
        expect(
          clipboard.single,
          contains(
            shiro
                ? 'Shiro Lagos · Victoria Island'
                : 'Landmark Beach · Lekki Waterfront',
          ),
        );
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
          tester
              .widget<CinemaBookingSheet>(find.byType(CinemaBookingSheet))
              .beach,
          !shiro,
        );
        await tester.tap(find.byKey(const ValueKey('cinema-sheet-close')));
        await tester.pumpAndSettle();
        final scroll = find.byKey(const ValueKey('venue-detail-scroll'));
        final outer = find
            .descendant(of: scroll, matching: find.byType(Scrollable))
            .first;
        tester.state<ScrollableState>(outer).position.jumpTo(590);
        await tester.pumpAndSettle();
        expect(
          find.text(shiro ? 'WAGYU BEEF TENDERLOIN' : 'FULL DAY BEACH ACCESS'),
          findsOneWidget,
        );
        expect(
          find.byWidgetPredicate(
            (w) =>
                w is DiscoveryMediaImage &&
                (w.media?.assetPath?.contains(
                      shiro
                          ? '1558030006-450675393462'
                          : '1507525428034-b723cf961d3e',
                    ) ??
                    false),
          ),
          findsWidgets,
        );
        await tester.pump(const Duration(seconds: 4));
        await tester.pumpAndSettle();
        await saveScreen(
          tester,
          key,
          shiro ? '81-shiro-menu' : '87-landmark-menu',
        );
        if (shiro) {
          await visit(
            find.byKey(const ValueKey('nok-add-demo-offering-shiro-wagyu')),
          );
          expect(store.shiroLines.single.quantity, 1);
          expect(store.nokLines, isEmpty);
          expect(store.skyLines, isEmpty);
          await visit(find.byKey(const ValueKey('shiro-view-cart')));
          expect(find.text('Shiro Lagos'), findsWidgets);
          expect(find.text('₦36,750'), findsWidgets);
          await saveScreen(tester, key, '82-shiro-cart');
          await visit(find.byKey(const ValueKey('nok-cart-pay-visa')));
          await visit(find.byKey(const ValueKey('nok-cart-place-preview')));
          expect(find.byType(NokReviewOrderTracking), findsOneWidget);
          expect(store.nokOrders.single.shiro, isTrue);
          expect(store.nokOrders.single.totalNaira, 36750);
          expect(store.shiroLines, isEmpty);
          await tester.binding.handlePopRoute();
          await tester.pumpAndSettle();
          await visit(
            find.byKey(const ValueKey('nok-add-demo-offering-shiro-lobster')),
          );
        } else {
          // Calendar button on a particular experience must open the beach time sheet.
          await visit(
            find.byKey(
              const ValueKey('offering-calendar-demo-offering-landmark-ski'),
            ),
          );
          expect(
            tester
                .widget<CinemaBookingSheet>(find.byType(CinemaBookingSheet))
                .beach,
            isTrue,
          );
          await tester.tap(find.byKey(const ValueKey('cinema-sheet-close')));
          await tester.pumpAndSettle();
        }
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
        expect(find.text('Choose a time of day'), findsOneWidget);
        await tester.tap(
          find.byKey(
            ValueKey('cinema-showtime-${shiro ? 'Evening' : 'Full Day'}'),
          ),
        );
        await tester.pumpAndSettle();
        await saveScreen(
          tester,
          key,
          shiro ? '83-shiro-time' : '88-landmark-time',
        );
        await tester.tap(find.byKey(const ValueKey('cinema-sheet-continue')));
        await tester.pumpAndSettle();
        final checkout = tester.widget<CheckoutScreen>(
          find.byType(CheckoutScreen),
        );
        expect(checkout.merchantName, venueName);
        expect(checkout.bookingTime, shiro ? 'Evening' : 'Full Day');
        expect(checkout.shiroReview, shiro);
        expect(checkout.landmarkReview, !shiro);
        expect(find.textContaining(shiro ? '89,500' : '40,000'), findsWidgets);
        if (shiro) expect(checkout.initialMenuQuantities['Grilled Lobster'], 1);
        await saveScreen(
          tester,
          key,
          shiro ? '84-shiro-checkout' : '89-landmark-checkout',
        );
        await visit(
          find.byKey(
            ValueKey(
              'checkout-item-add-${shiro ? 'Truffle Pasta' : 'Tropical Cocktail'}',
            ),
          ),
        );
        expect(find.textContaining(shiro ? '117,500' : '47,500'), findsWidgets);
        await visit(find.byKey(const ValueKey('checkout-ride-no-thanks')));
        await visit(find.byKey(const ValueKey('cinema-pay-visa')));
        await tester.tap(
          find.textContaining(
            shiro
                ? 'Preview confirmation · ₦117,500'
                : 'Preview confirmation · ₦47,500',
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('DEMONSTRATION ONLY'), findsOneWidget);
        expect(store.reservations.single.title, venueName);
        expect(store.reservations.single.totalNaira, shiro ? 117500 : 47500);
        expect(store.reservations.single.time, shiro ? 'Evening' : 'Full Day');
        expect(store.shiroLines, isEmpty);
        await saveScreen(
          tester,
          key,
          shiro ? '85-shiro-ticket' : '90-landmark-ticket',
        );
        await tester.tap(find.byTooltip('Close ticket preview'));
        await tester.pumpAndSettle();
        expect(find.byType(CinemaReviewTicketsScreen), findsOneWidget);
        expect(find.text(venueName), findsOneWidget);
        await saveScreen(
          tester,
          key,
          shiro ? '91-shiro-my-tickets' : '92-landmark-my-tickets',
        );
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
}

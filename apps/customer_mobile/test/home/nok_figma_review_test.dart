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
    "What's On Nok Claim Offer reaches correct restaurant, order and reservation journeys",
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      SharedPreferences.setMockInitialValues({});
      final repository = FakeAuthRepository()
        ..session = AuthSession(
          subject: 'nok-review',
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
        const ValueKey('whats-on-cta-demo-whats-on-dinner'),
      );
      await tester.scrollUntilVisible(cta, 220, scrollable: horizontal);
      await tester.ensureVisible(cta);
      await tester.pumpAndSettle();
      await tester.tap(cta);
      await tester.pumpAndSettle();
      expect(find.byType(VenueDetailScreen), findsOneWidget);
      expect(find.text('Nok by Alara (Ikoyi)'), findsOneWidget);
      expect(find.text('Open till 10:00 pm'), findsOneWidget);
      expect(find.text('1-2 days'), findsOneWidget);
      expect(find.text('₦30k'), findsOneWidget);
      expect(find.text('Book Rooftop Table'), findsOneWidget);
      expect(find.text('Sunset Dinner Experience'), findsOneWidget);
      expect(find.text('Sky Bar Lagos'), findsNothing);
      final nok = DiscoveryDemoPlaceholders.offerings
          .where((o) => o.summary.branchId == 'demo-venue-nok-by-alara')
          .toList();
      expect(nok, hasLength(4));
      final store = CustomerDemoCommerceState.instance;
      if (capture) {
        final context = tester.element(find.byType(VenueDetailScreen));
        await tester.runAsync(() async {
          for (final path in [
            nokVenueImage,
            ...nok.expand((o) => o.detail.media.map((m) => m.assetPath!)),
            'assets/home_images/photo-1567620905732-2d1ec7ab7445.jpg',
            'assets/home_images/photo-1547592180-85f173990554.jpg',
            'assets/home_images/photo-1494976388531-d1058494cdd8.jpg',
          ]) {
            await precacheImage(AssetImage(path), context);
          }
        });
        await tester.pumpAndSettle();
      }
      await saveScreen(tester, key, '61-nok-venue');
      await tester.tap(find.byTooltip('Save venue'));
      await tester.pumpAndSettle();
      expect(
        WishlistRepository.instance.isSaved('demo-venue-nok-by-alara'),
        isTrue,
      );
      await tester.tap(find.text('Share'));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('cinema-copy-details')));
      await tester.pumpAndSettle();
      expect(clipboard.single, contains('Nok by Alara · Ikoyi'));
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

      final promo = find.text('Book Now');
      await visit(promo);
      expect(
        tester
            .widget<CinemaBookingSheet>(find.byType(CinemaBookingSheet))
            .restaurant,
        isTrue,
      );
      await tester.tap(find.byKey(const ValueKey('cinema-sheet-close')));
      await tester.pumpAndSettle();
      final scroll = find.byKey(const ValueKey('venue-detail-scroll'));
      await tester.drag(scroll, const Offset(0, -520));
      await tester.pumpAndSettle();
      expect(find.text('SUYA PLATTER'), findsOneWidget);
      expect(find.text('EGUSI SOUP DELUXE'), findsOneWidget);
      expect(
        find.byWidgetPredicate(
          (w) =>
              w is DiscoveryMediaImage &&
              (w.media?.assetPath?.contains('1555939594-58d7cb561ad1') ??
                  false),
        ),
        findsOneWidget,
      );
      await saveScreen(tester, key, '62-nok-menu');
      final addSuya = find.byKey(
        const ValueKey('nok-add-demo-offering-nok-suya'),
      );
      await visit(addSuya);
      await visit(addSuya);
      expect(store.nokLines.single.quantity, 2);
      await visit(
        find.byKey(const ValueKey('nok-remove-demo-offering-nok-suya')),
      );
      expect(store.nokLines.single.quantity, 1);
      await visit(
        find.byKey(const ValueKey('offering-save-demo-offering-nok-suya')),
      );
      expect(
        WishlistRepository.instance.isSaved('demo-offering-nok-suya'),
        isTrue,
      );
      await visit(find.byKey(const ValueKey('nok-view-cart')));
      expect(find.byType(NokReviewCartScreen), findsOneWidget);
      expect(find.text('₦23,100'), findsWidgets);
      await saveScreen(tester, key, '63-nok-cart');
      await visit(find.text('Have a promo code?'));
      await tester.enterText(find.byType(TextField), 'FAJIFY50');
      await visit(find.widgetWithText(FilledButton, 'Apply'));
      expect(find.textContaining('demo reservation offer'), findsOneWidget);
      await visit(find.byKey(const ValueKey('nok-cart-pay-visa')));
      await visit(find.byKey(const ValueKey('nok-cart-place-preview')));
      expect(find.byType(NokReviewOrderTracking), findsOneWidget);
      expect(store.nokLines, isEmpty);
      expect(store.nokOrders.single.totalNaira, 23100);
      expect(find.text('Nok by Alara'), findsWidgets);
      expect(find.text('₦23,100'), findsOneWidget);
      await saveScreen(tester, key, '64-nok-order-tracking');
      await visit(find.byKey(const ValueKey('order-tracking-my-orders')));
      expect(find.byType(NokReviewOrdersScreen), findsOneWidget);
      expect(find.text('1 × SUYA PLATTER'), findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.byType(VenueDetailScreen), findsOneWidget);
      await visit(
        find.byKey(const ValueKey('nok-add-demo-offering-nok-egusi')),
      );
      final outer = find
          .descendant(of: scroll, matching: find.byType(Scrollable))
          .first;
      tester.state<ScrollableState>(outer).position.jumpTo(0);
      await tester.pumpAndSettle();
      await visit(find.byKey(const ValueKey('venue-reservation-selection')));
      final now = DateTime.now();
      await tester.tap(
        find.byKey(ValueKey('cinema-date-${now.year}-${now.month}-${now.day}')),
      );
      await tester.pumpAndSettle();
      await saveScreen(tester, key, '65-nok-date');
      await tester.tap(find.byKey(const ValueKey('cinema-sheet-continue')));
      await tester.pumpAndSettle();
      expect(find.text('Choose a time of day'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('cinema-showtime-Evening')));
      await tester.pumpAndSettle();
      await saveScreen(tester, key, '66-nok-time');
      await tester.tap(find.byKey(const ValueKey('cinema-sheet-continue')));
      await tester.pumpAndSettle();
      final checkout = tester.widget<CheckoutScreen>(
        find.byType(CheckoutScreen),
      );
      expect(checkout.merchantName, 'Nok by Alara');
      expect(checkout.bookingTime, 'Evening');
      expect(checkout.initialMenuQuantities['EGUSI SOUP DELUXE'], 1);
      expect(find.textContaining('83,000'), findsWidgets);
      await saveScreen(tester, key, '67-nok-checkout');
      await visit(
        find.byKey(const ValueKey('checkout-item-add-Jollof Rice (Premium)')),
      );
      expect(find.textContaining('95,000'), findsWidgets);
      await visit(find.byKey(const ValueKey('nok-apply-offer')));
      expect(find.textContaining('62,500'), findsWidgets);
      await visit(find.byKey(const ValueKey('checkout-ride-no-thanks')));
      await visit(find.byKey(const ValueKey('cinema-pay-visa')));
      await saveScreen(tester, key, '68-nok-payment');
      await tester.tap(find.textContaining('Preview confirmation · ₦62,500'));
      await tester.pumpAndSettle();
      expect(find.text('DEMONSTRATION ONLY'), findsOneWidget);
      expect(store.reservations.single.title, 'Nok by Alara');
      expect(store.reservations.single.totalNaira, 62500);
      expect(store.reservations.single.time, 'Evening');
      expect(store.reservations.single.menuQuantities, {
        'Jollof Rice (Premium)': 1,
        'EGUSI SOUP DELUXE': 1,
      });
      expect(store.nokLines, isEmpty);
      await saveScreen(tester, key, '69-nok-ticket');
      await tester.tap(find.byTooltip('Close ticket preview'));
      await tester.pumpAndSettle();
      expect(find.byType(CinemaReviewTicketsScreen), findsOneWidget);
      expect(find.text('Nok by Alara'), findsOneWidget);
      await saveScreen(tester, key, '70-nok-my-tickets');
      await visit(find.text('Orders'));
      expect(find.text('1 × SUYA PLATTER'), findsOneWidget);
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

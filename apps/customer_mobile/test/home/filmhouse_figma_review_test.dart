import 'dart:io';
import 'dart:ui' as ui;

import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/commerce/presentation/screens/checkout_screen.dart';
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
    'first Whats On Book Tickets reaches Figma Filmhouse, all controls work',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      SharedPreferences.setMockInitialValues({});
      final repository = FakeAuthRepository()
        ..session = AuthSession(
          subject: 'cinema-review',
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
      final cta = find.byKey(
        const ValueKey('whats-on-cta-demo-whats-on-cinema-premiere'),
      );
      await tester.ensureVisible(cta);
      await tester.tap(cta);
      await tester.pumpAndSettle();
      expect(find.byType(VenueDetailScreen), findsOneWidget);
      expect(find.text('Filmhouse Cinemas'), findsOneWidget);
      expect(find.text('Filmhouse Cinemas (Lekki Phase 1)'), findsOneWidget);
      expect(find.text('Open till 11:00 pm'), findsOneWidget);
      expect(find.text('Every 2hrs'), findsOneWidget);
      expect(find.text('₦3,500'), findsOneWidget);
      expect(find.text('Book Seats'), findsOneWidget);
      expect(find.text('Tuesday Deal'), findsOneWidget);

      // Original bundled image, not a remote fetch or a missing-media placeholder.
      final allCinema = DiscoveryDemoPlaceholders.offerings
          .where((o) => o.summary.branchId == 'demo-venue-filmhouse-lekki')
          .toList();
      expect(allCinema, hasLength(6));
      if (capture) {
        final context = tester.element(find.byType(VenueDetailScreen));
        await tester.runAsync(() async {
          for (final path in [
            'assets/home_images/photo-1489599849927-2ee91cede3ba.jpg',
            ...allCinema.expand((o) => o.detail.media.map((m) => m.assetPath!)),
          ]) {
            await precacheImage(AssetImage(path), context);
          }
        });
        await tester.pumpAndSettle();
      }
      await saveScreen(tester, key, '53-filmhouse-review');

      await tester.tap(find.byTooltip('Save venue'));
      await tester.pumpAndSettle();
      expect(
        WishlistRepository.instance.isSaved('demo-venue-filmhouse-lekki'),
        isTrue,
      );
      await tester.tap(find.byTooltip('Remove from wishlist').first);
      await tester.pumpAndSettle();
      expect(
        WishlistRepository.instance.isSaved('demo-venue-filmhouse-lekki'),
        isFalse,
      );
      await tester.tap(find.text('Share'));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('cinema-copy-details')));
      await tester.pumpAndSettle();
      expect(clipboard.single, contains('Filmhouse Cinemas'));
      expect(clipboard.single, contains('preview'));

      // Both main reservation actions open the two-step date/showtime sheet.
      for (final button in [
        find.byKey(const ValueKey('venue-reservation-selection')),
        find.text('Book Now'),
      ]) {
        await tester.ensureVisible(button);
        await tester.tap(button);
        await tester.pumpAndSettle();
        expect(find.byType(CinemaBookingSheet), findsOneWidget);
        await tester.tap(find.byKey(const ValueKey('cinema-sheet-close')));
        await tester.pumpAndSettle();
        expect(find.byType(VenueDetailScreen), findsOneWidget);
      }
      final scroll = find.byKey(const ValueKey('venue-detail-scroll'));
      await tester.drag(scroll, const Offset(0, -520));
      await tester.pumpAndSettle();
      expect(find.text('MOANA 2'), findsOneWidget);
      expect(find.text('KARATE KID: LEGENDS'), findsOneWidget);
      expect(
        find.byWidgetPredicate(
          (w) =>
              w is DiscoveryMediaImage &&
              w.media?.assetPath?.contains('1440404653325-ab127d49abc1') ==
                  true,
        ),
        findsOneWidget,
      );
      await tester.pump(const Duration(seconds: 4));
      await tester.pumpAndSettle();
      await saveScreen(tester, key, '54-filmhouse-menu');

      final outer = find
          .descendant(of: scroll, matching: find.byType(Scrollable))
          .first;
      tester.state<ScrollableState>(outer).position.jumpTo(0);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Coming Soon'));
      await tester.pumpAndSettle();
      expect(find.text('No upcoming movies are listed yet.'), findsOneWidget);
      await tester.tap(find.text('Show all'));
      await tester.pumpAndSettle();
      final item = find.text('MOANA 2');
      await tester.ensureVisible(item);
      await tester.tap(
        find.byKey(
          const ValueKey('offering-save-demo-offering-filmhouse-moana'),
        ),
      );
      await tester.pumpAndSettle();
      expect(
        WishlistRepository.instance.isSaved('demo-offering-filmhouse-moana'),
        isTrue,
      );
      await tester.tap(
        find.byKey(
          const ValueKey('offering-save-demo-offering-filmhouse-moana'),
        ),
      );
      await tester.pumpAndSettle();
      expect(
        WishlistRepository.instance.isSaved('demo-offering-filmhouse-moana'),
        isFalse,
      );

      final calendar = find.byKey(
        const ValueKey('offering-calendar-demo-offering-filmhouse-moana'),
      );
      await tester.ensureVisible(calendar);
      await tester.tap(calendar);
      await tester.pumpAndSettle();
      expect(find.text('Pick a Date'), findsOneWidget);
      await tester.tap(find.byTooltip('Next month'));
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Previous month'));
      await tester.pumpAndSettle();
      final today = DateTime.now();
      final day = find.byKey(
        ValueKey('cinema-date-${today.year}-${today.month}-${today.day}'),
      );
      await tester.tap(day);
      await tester.pumpAndSettle();
      await saveScreen(tester, key, '55-filmhouse-date');
      await tester.tap(find.byKey(const ValueKey('cinema-sheet-continue')));
      await tester.pumpAndSettle();
      expect(find.text('Pick a Time'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('cinema-showtime-5:30 PM')));
      await tester.pumpAndSettle();
      await saveScreen(tester, key, '56-filmhouse-showtime');
      await tester.tap(find.byKey(const ValueKey('cinema-sheet-continue')));
      await tester.pumpAndSettle();
      final checkout = tester.widget<CheckoutScreen>(
        find.byType(CheckoutScreen),
      );
      expect(checkout.bookingItemLabel, 'MOANA 2');
      expect(checkout.bookingTime, '5:30 PM');
      expect(checkout.perGuestNaira, 6000);
      expect(checkout.guests, 1);
      if (capture) {
        final context = tester.element(find.byType(CheckoutScreen));
        await tester.runAsync(() async {
          for (final path in [
            'assets/home_images/photo-1489599849927-2ee91cede3ba.jpg',
            'assets/home_images/photo-1585647347483-22b66260dfff.jpg',
            'assets/home_images/photo-1600891964599-f61ba0e24092.jpg',
            'assets/home_images/photo-1494976388531-d1058494cdd8.jpg',
          ]) {
            await precacheImage(AssetImage(path), context);
          }
        });
        await tester.pumpAndSettle();
      }
      await saveScreen(tester, key, '57-filmhouse-checkout');
      Future<void> visit(Finder f, {double delta = 180}) async {
        final scroll = find.byType(Scrollable).first;
        if (f.evaluate().isEmpty) {
          await tester.scrollUntilVisible(f, delta, scrollable: scroll);
        }
        await tester.ensureVisible(f);
        await tester.pumpAndSettle();
        await tester.tap(f);
        await tester.pumpAndSettle();
      }

      await visit(
        find.byKey(const ValueKey('checkout-item-add-Large Popcorn')),
      );
      expect(find.textContaining('9,500'), findsWidgets);
      await visit(
        find.byKey(const ValueKey('checkout-item-remove-Large Popcorn')),
      );
      expect(find.textContaining('6,000'), findsWidgets);
      await visit(find.byTooltip('Increase guests'));
      expect(find.textContaining('12,000'), findsWidgets);
      await visit(find.byKey(const ValueKey('checkout-edit-date-time')));
      expect(find.byType(CinemaBookingSheet), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('cinema-sheet-close')));
      await tester.pumpAndSettle();
      await visit(find.byKey(const ValueKey('checkout-ride-yes')));
      await visit(find.byKey(const ValueKey('checkout-car-Economy')));
      await visit(find.byKey(const ValueKey('checkout-ride-local-preview')));
      expect(find.textContaining('18,500'), findsWidgets);
      await visit(find.byKey(const ValueKey('cinema-pay-transfer')));
      await visit(find.byKey(const ValueKey('cinema-pay-visa')));
      await saveScreen(tester, key, '58-filmhouse-payment');
      await tester.tap(find.textContaining('Preview confirmation · ₦18,500'));
      await tester.pumpAndSettle();
      expect(find.text('DEMONSTRATION ONLY'), findsOneWidget);
      expect(
        CustomerDemoCommerceState.instance.reservations.single.totalNaira,
        18500,
      );
      await saveScreen(tester, key, '59-filmhouse-ticket');
      await tester.tap(find.byTooltip('Close ticket preview'));
      await tester.pumpAndSettle();
      expect(find.byType(CinemaReviewTicketsScreen), findsOneWidget);
      expect(find.text('MOANA 2 · Filmhouse Cinemas'), findsOneWidget);
      await saveScreen(tester, key, '60-filmhouse-my-tickets');
      await visit(find.text('View ticket'));
      expect(find.text('Not scannable or redeemable'), findsOneWidget);
      await tester.tap(find.byTooltip('Close ticket preview'));
      await tester.pumpAndSettle();
      await visit(find.text('Orders'));
      expect(find.textContaining('No cinema orders'), findsOneWidget);
      await visit(find.text('Upcoming'));
      await visit(find.text('Cancel'));
      await tester.tap(find.text('Keep'));
      await tester.pumpAndSettle();
      expect(find.text('View ticket'), findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.byType(CinemaReviewConfirmation), findsOneWidget);
      await visit(find.byKey(const ValueKey('cinema-return-home')));
      expect(
        find.byKey(const ValueKey('customer-home-scroll')),
        findsOneWidget,
      );
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
      auth.dispose();
      disposed = true;
    },
    skip: !DiscoveryDemoConfiguration.development.isFigmaHomeReview,
  );
}

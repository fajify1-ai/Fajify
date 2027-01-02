import 'dart:io';
import 'dart:ui' as ui;

import 'package:faji_app/core/customer_api/customer_api.dart';
import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/customer_activity_screens.dart';
import 'package:faji_app/features/customer_app_services.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/presentation/screens/plan_for_me_step_one_screen.dart';
import 'package:faji_app/features/home/presentation/screens/venue_detail_screen.dart';
import 'package:faji_app/features/home/presentation/widgets/promo_banner_carousel.dart';
import 'package:faji_app/features/offers/application/customer_promotions_controller.dart';
import 'package:faji_app/features/offers/data/repositories/customer_promotions_repository.dart';
import 'package:faji_app/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../auth/fake_auth_repository.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    if (!const bool.fromEnvironment('FAJIFY_CAPTURE_QA')) return;
    final body = FontLoader('Montserrat')
      ..addFont(rootBundle.load('assets/fonts/Montserrat-Regular.ttf'))
      ..addFont(rootBundle.load('assets/fonts/Montserrat-Medium.ttf'))
      ..addFont(rootBundle.load('assets/fonts/Montserrat-SemiBold.ttf'))
      ..addFont(rootBundle.load('assets/fonts/Montserrat-Bold.ttf'));
    final heading = FontLoader('MontserratAlternates')
      ..addFont(rootBundle.load('assets/fonts/MontserratAlternates-Bold.ttf'));
    await body.load();
    await heading.load();
    await (FontLoader(
      'MaterialIcons',
    )..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'))).load();
  });
  testWidgets(
    'tapping a visible slide during a transition opens that slide, not the next one',
    (tester) async {
      final selected = <String>[];
      await tester.pumpWidget(
        MaterialApp(
          home: Scaffold(
            body: PromoBannerCarousel(
              items: DiscoveryDemoPlaceholders.figmaHomePromotions,
              autoplay: false,
              onCtaPressed: (promo) => selected.add(promo.id),
            ),
          ),
        ),
      );
      await tester.tap(find.bySemanticsLabel('Show promotion 2'));
      await tester.pump(const Duration(milliseconds: 100));
      await tester.tap(
        find.byKey(const ValueKey('promo-cta-demo-promo-offer')),
      );
      await tester.pumpAndSettle();
      expect(selected, ['demo-promo-offer']);
      expect(
        find.byKey(const ValueKey('promo-cta-demo-promo-offer')),
        findsOneWidget,
      );
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'Figma review Offers uses prototype cards even with a live scope',
    (tester) async {
      final transport = _OffersTransport();
      final controller = CustomerPromotionsController(
        CustomerPromotionsRepository(transport),
      )..switchAccount('customer-review');
      addTearDown(controller.dispose);
      await controller.load();
      final services = _OffersServices(controller);

      await tester.pumpWidget(
        CustomerServicesScope(
          services: services,
          child: const MaterialApp(
            home: CustomerPromotionsScreen(
              demoConfiguration: DiscoveryDemoConfiguration(
                requestedEnabled: true,
                requestedFigmaHomeReview: true,
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Offers & Promos'), findsOneWidget);
      expect(find.text('Get 10% Off on Date Bookings'), findsOneWidget);
      expect(find.text('Verified live offer'), findsNothing);
      expect(
        find.text(
          'Book any restaurant or venue for a date and get 10% off your total bill. Valid on all venues.',
        ),
        findsOneWidget,
      );
      expect(transport.calls, 1);
      await tester.pumpWidget(
        CustomerServicesScope(
          services: services,
          child: MaterialApp(
            home: CustomerPromotionsScreen(
              controller: controller,
              demoConfiguration: const DiscoveryDemoConfiguration(
                requestedEnabled: true,
                requestedFigmaHomeReview: true,
              ),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Verified live offer'), findsOneWidget);
      expect(find.text('DATE10'), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'all four carousel buttons open the actual protected pages and return Home',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      SharedPreferences.setMockInitialValues({});
      final repository = FakeAuthRepository()
        ..session = AuthSession(
          subject: 'customer-review',
          provider: IdentityProvider.betterAuth,
          expiresAt: DateTime.now().add(const Duration(hours: 1)),
          emailVerified: true,
          customerAccess: true,
        );
      final auth = AuthController(repository);
      var authDisposed = false;
      addTearDown(() {
        if (!authDisposed) auth.dispose();
      });
      addTearDown(repository.changes.close);
      final captureKey = GlobalKey();
      await tester.pumpWidget(
        RepaintBoundary(
          key: captureKey,
          child: FajiApp(authController: auth),
        ),
      );
      await tester.pump(const Duration(seconds: 4));
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('home-search-field')), findsOneWidget);
      // Allow the development-only welcome disclosure to disappear.
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();

      const actions = [
        (
          'demo-promo-offer',
          'Offers & Promos',
          CustomerDestination.offers,
          '49-carousel-offers',
        ),
        (
          'demo-promo-rooftop',
          'Shiro Lagos',
          CustomerDestination.venueDetail,
          '50-carousel-shiro',
        ),
        (
          'demo-promo-beach',
          'Landmark Beach',
          CustomerDestination.venueDetail,
          '51-carousel-landmark',
        ),
        (
          'demo-promo-city',
          'Step 1 of 6',
          CustomerDestination.planForMe,
          '52-carousel-plan-for-me',
        ),
      ];
      for (var i = 0; i < actions.length; i++) {
        final action = actions[i];
        final indicator = find.bySemanticsLabel('Show promotion ${i + 1}');
        await tester.tap(indicator);
        await tester.pump(const Duration(milliseconds: 350));
        await tester.pumpAndSettle();
        final button = find.byKey(ValueKey('promo-cta-${action.$1}'));
        expect(button, findsOneWidget, reason: action.$1);
        await tester.tap(button);
        await tester.pumpAndSettle();
        expect(find.text(action.$2), findsWidgets, reason: action.$1);
        if (i == 0) {
          expect(
            find.byKey(const ValueKey('figma-offers-list')),
            findsOneWidget,
          );
          expect(
            find.text('DEMONSTRATION ONLY · NOT REDEEMABLE'),
            findsWidgets,
          );
        } else if (i == 1 || i == 2) {
          final venue = tester.widget<VenueDetailScreen>(
            find.byType(VenueDetailScreen),
          );
          expect(venue.destination.isPlaceholder, isTrue);
          expect(
            venue.destination.venueId,
            i == 1 ? 'demo-venue-shiro-lagos' : 'demo-venue-landmark-beach',
          );
        } else {
          expect(find.byType(PlanForMeStepOneScreen), findsOneWidget);
        }
        if (const bool.fromEnvironment('FAJIFY_CAPTURE_QA')) {
          // Render the real routed widget, not a mock destination.
          await tester.runAsync(() async {
            final boundary =
                captureKey.currentContext!.findRenderObject()!
                    as RenderRepaintBoundary;
            final shot = await boundary.toImage(pixelRatio: 1);
            final bytes = await shot.toByteData(format: ui.ImageByteFormat.png);
            final directory = Directory('build/qa-screenshots')
              ..createSync(recursive: true);
            await File('${directory.path}/${action.$4}.png')
                .writeAsBytes(bytes!.buffer.asUint8List());
            shot.dispose();
          });
        }
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        expect(find.byKey(const ValueKey('home-search-field')), findsOneWidget);
        expect(tester.takeException(), isNull);
      }
      await tester.pumpWidget(const SizedBox.shrink());
      auth.dispose();
      authDisposed = true;
    },
    skip: !DiscoveryDemoConfiguration.development.isFigmaHomeReview,
  );
}

class _OffersServices implements CustomerAppServices {
  _OffersServices(this.promotions);
  @override
  final CustomerPromotionsController promotions;
  @override
  String? get subject => 'customer-review';
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _OffersTransport implements AuthenticatedCustomerTransport {
  int calls = 0;

  @override
  Future<T> request<T>(
    String method,
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    calls++;
    expect(method, 'GET');
    expect(pathSegments, ['customer', 'promotions']);
    return decode({
      'items': [
        {
          'id': 'live-offer',
          'business_id': 'live-business',
          'title': 'Verified live offer',
          'description': 'Real server-backed content',
          'expires_at': '2099-01-01T00:00:00Z',
        },
      ],
      'nextOffset': null,
    });
  }
}

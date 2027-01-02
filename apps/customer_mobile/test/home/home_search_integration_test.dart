import 'dart:async';
import 'dart:convert';

import 'package:faji_app/core/theme/faji_theme.dart';
import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/auth/presentation/auth_scope.dart';
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/auth/presentation/screens/user_home_screen.dart';
import 'package:faji_app/features/home/data/models/discovery_presentations.dart';
import 'package:faji_app/features/home/data/models/home_discovery_query.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/data/repositories/home_business_repository.dart';
import 'package:faji_app/features/home/presentation/screens/venue_detail_screen.dart';
import 'package:faji_app/features/home/presentation/widgets/promo_banner_carousel.dart';
import 'package:faji_app/features/home/presentation/widgets/whats_on_section.dart';
import 'package:flutter/material.dart';

import 'dart:ui' show Tristate;

import 'package:flutter_test/flutter_test.dart';
import 'package:faji_flutter_api_client/faji_flutter_api_client.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

import '../auth/fake_auth_repository.dart';

void main() {
  testWidgets(
    'production discovery repository renders decoded venues and pages deduplicated IDs',
    (tester) async {
      final requests = <http.Request>[];
      final repository = HomeBusinessRepository(
        baseUrl: 'https://api.fajify.com',
        client: PublicApiClient(
          baseUrl: 'https://api.fajify.com',
          client: MockClient((request) async {
            requests.add(request);
            if (request.url.path == '/api/v1/discovery/offerings') {
              expect(request.url.queryParameters, {
                'category': 'event',
                'limit': '8',
                'offset': '0',
              });
              return http.Response(
                jsonEncode({'items': [], 'nextOffset': null}),
                200,
                headers: {'content-type': 'application/json'},
              );
            }
            final offset = request.url.queryParameters['offset'];
            final items = offset == '0'
                ? [_venueResponse('venue-one', 'Venue One')]
                : [
                    _venueResponse('venue-one', 'Venue One duplicate'),
                    _venueResponse('venue-two', 'Venue Two'),
                  ];
            return http.Response(
              jsonEncode({
                'items': items,
                'nextOffset': offset == '0' ? 20 : null,
              }),
              200,
              headers: {'content-type': 'application/json'},
            );
          }),
        ),
      );
      await tester.pumpWidget(
        MaterialApp(
          theme: FajiTheme.light,
          home: UserHomeScreen(repository: repository, demoConfiguration: const DiscoveryDemoConfiguration(requestedEnabled: false)),
        ),
      );
      await tester.pumpAndSettle();
      await tester.drag(
        find.byKey(const ValueKey('customer-home-scroll')),
        const Offset(0, -900),
      );
      await tester.pumpAndSettle();

      expect(requests, hasLength(3));
      expect(requests.every((request) => request.method == 'GET'), isTrue);
      final venueRequests = requests.where(
        (request) => request.url.path == '/api/v1/discovery/venues',
      );
      final eventRequests = requests.where(
        (request) => request.url.path == '/api/v1/discovery/offerings',
      );
      expect(venueRequests, hasLength(2));
      expect(eventRequests, hasLength(1));
      expect(eventRequests.single.url.queryParameters['category'], 'event');
      expect(
        venueRequests.map((request) => request.url.queryParameters['offset']),
        ['0', '20'],
      );
      expect(find.text('Venue One'), findsOneWidget);
      expect(find.text('Venue Two'), findsOneWidget);
      expect(find.text('Venue One duplicate'), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('Home debounces normalized q and sends only approved criteria', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final repository = _QueuedDiscoveryRepository();
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: UserHomeScreen(
          repository: repository,
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: false,
          ),
        ),
      ),
    );
    expect(repository.requests, hasLength(1));
    repository.complete(0, const []);
    await tester.pumpAndSettle();

    await tester.enterText(
      find.byKey(const ValueKey('home-search-field')),
      '  Dinner   near me ',
    );
    await tester.pump(const Duration(milliseconds: 299));
    expect(repository.requests, hasLength(1));
    await tester.pump(const Duration(milliseconds: 1));
    expect(repository.requests, hasLength(2));
    expect(repository.requests.last.toQueryParameters(), {
      'q': 'Dinner near me',
    });

    repository.complete(1, const []);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('home-filter-open')));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('home-filter-location')),
      '  Victoria Island  ',
    );
    await tester.tap(find.byKey(const ValueKey('home-filter-apply')));
    await tester.pump();
    expect(repository.requests.last.toQueryParameters(), {
      'q': 'Dinner near me',
      'location': 'Victoria Island',
    });
    expect(
      repository.requests.last.toQueryParameters().keys,
      isNot(
        contains(
          anyOf('category', 'budget', 'rating', 'latitude', 'longitude'),
        ),
      ),
    );
    repository.complete(2, const []);
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const ValueKey('home-no-results-dismiss')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('home-category-Products')));
    await tester.pump();
    expect(repository.requests, hasLength(4));
    expect(repository.requests.last.toQueryParameters(), {
      'q': 'Dinner near me',
      'location': 'Victoria Island',
      'category': 'product',
    });
    repository.complete(3, const []);
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('home-no-results-notice')), findsOneWidget);
  });

  testWidgets('no-match message appears once for current search, not for old results or network errors', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final repository = _QueuedDiscoveryRepository();
    await tester.pumpWidget(MaterialApp(
      theme: FajiTheme.light,
      home: UserHomeScreen(repository: repository, demoConfiguration: const DiscoveryDemoConfiguration(requestedEnabled: false)),
    ));
    repository.complete(0, [_realVenue('Existing restaurant')]);
    await tester.pumpAndSettle();
    final search = find.byKey(const ValueKey('home-search-field'));
    final notice = find.byKey(const ValueKey('home-no-results-notice'));
    await tester.enterText(search, 'Unavailable Restaurant');
    await tester.pump(const Duration(milliseconds: 300));
    expect(notice, findsNothing);
    repository.complete(1, []);
    await tester.pumpAndSettle();
    expect(notice, findsOneWidget);
    expect(find.text('No matching places found'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('home-no-results-search-again')));
    await tester.pump();
    expect(tester.widget<TextField>(search).focusNode!.hasFocus, isTrue);
    await tester.enterText(search, 'Different Restaurant');
    await tester.pump(const Duration(milliseconds: 300));
    expect(notice, findsNothing);
    repository.fail(2, const ApiFailure(ApiFailureKind.network, message: 'offline'));
    await tester.pumpAndSettle();
    expect(notice, findsNothing);
    await tester.enterText(search, 'Existing restaurant');
    await tester.pump(const Duration(milliseconds: 300));
    repository.complete(3, [_realVenue('Existing restaurant')]);
    await tester.pumpAndSettle();
    expect(notice, findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('live rating filter uses verified reviews without a new backend query', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final repository = _QueuedDiscoveryRepository();
    await tester.pumpWidget(MaterialApp(
      theme: FajiTheme.light,
      home: UserHomeScreen(repository: repository, demoConfiguration: const DiscoveryDemoConfiguration(requestedEnabled: false)),
    ));
    repository.complete(0, [
      _venue('Rated 4.2'),
      _venue('Rated 4.8', rating: '4.8'),
      _venue('Unverified 5', rating: '5', reviewCount: 0),
    ]);
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('home-filter-open')));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('4.5+'));
    await tester.tap(find.text('4.5+'));
    await tester.ensureVisible(find.byKey(const ValueKey('home-filter-apply')));
    await tester.tap(find.byKey(const ValueKey('home-filter-apply')));
    await tester.pumpAndSettle();
    await tester.drag(find.byKey(const ValueKey('customer-home-scroll')), const Offset(0, -450));
    await tester.pumpAndSettle();
    expect(find.text('Rated 4.8'), findsOneWidget);
    expect(find.text('Rated 4.2'), findsNothing);
    expect(find.text('Unverified 5'), findsNothing);
    expect(repository.requests, hasLength(1));
    expect(tester.takeException(), isNull);
  });

  testWidgets('Figma search and category combine and reset without live lookups', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final repository = _QueuedDiscoveryRepository();
    await tester.pumpWidget(MaterialApp(
      theme: FajiTheme.light,
      home: UserHomeScreen(repository: repository, demoConfiguration: const DiscoveryDemoConfiguration(requestedEnabled: true, requestedFigmaHomeReview: true)),
    ));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('home-category-Restaurant')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const ValueKey('home-search-field')), 'Landmark');
    await tester.pump(const Duration(milliseconds: 300));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('home-no-results-notice')), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('home-no-results-clear')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('home-no-results-notice')), findsNothing);
    expect(tester.widget<TextField>(find.byKey(const ValueKey('home-search-field'))).controller!.text, isEmpty);
    expect(repository.requests, isEmpty);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'venue card opens its protected detail route and preserves Home',
    (tester) async {
      final identity = FakeAuthRepository()..session = _session('customer-one');
      final auth = AuthController(identity);
      await auth.restore();
      final discovery = _QueuedDiscoveryRepository();
      await tester.pumpWidget(
        AuthScope(
          controller: auth,
          child: MaterialApp(
            theme: FajiTheme.light,
            home: UserHomeScreen(repository: discovery, demoConfiguration: const DiscoveryDemoConfiguration(requestedEnabled: false)),
            onGenerateRoute: (settings) {
              if (settings.name != CustomerDestination.venueDetail ||
                  !CustomerDestination.validateArguments(
                    settings.name,
                    settings.arguments,
                  )) {
                return null;
              }
              final destination =
                  settings.arguments as CustomerVenueDestination;
              return MaterialPageRoute<void>(
                settings: settings,
                builder: (_) => Scaffold(
                  appBar: AppBar(),
                  body: Text(
                    '${destination.venueId}|${destination.businessId}',
                  ),
                ),
              );
            },
          ),
        ),
      );
      discovery.complete(0, [_realVenue('Initial venue')]);
      await tester.pumpAndSettle();

      final search = find.byKey(const ValueKey('home-search-field'));
      await tester.enterText(search, 'Coffee');
      await tester.pump(const Duration(milliseconds: 300));
      discovery.complete(1, [_realVenue('Coffee place')]);
      await tester.pumpAndSettle();
      await tester.drag(
        find.byKey(const ValueKey('customer-home-scroll')),
        const Offset(0, -500),
      );
      await tester.pumpAndSettle();
      await tester.ensureVisible(
        find.byKey(
          const ValueKey(
            'venue-view-details-11111111-1111-4111-8111-111111111111',
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(
        find.byKey(
          const ValueKey(
            'venue-view-details-11111111-1111-4111-8111-111111111111',
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(
        find.text(
          '11111111-1111-4111-8111-111111111111|22222222-2222-4222-8222-222222222222',
        ),
        findsOneWidget,
      );
      await tester.pageBack();
      await tester.pumpAndSettle();
      await tester.drag(
        find.byKey(const ValueKey('customer-home-scroll')),
        const Offset(0, 1400),
      );
      await tester.pumpAndSettle();
      expect(tester.widget<TextField>(search).controller!.text, 'Coffee');
      expect(find.text('Coffee place'), findsOneWidget);

      await tester.pumpWidget(const SizedBox.shrink());
      auth.dispose();
      await identity.changes.close();
    },
  );

  testWidgets('older discovery responses cannot replace the newest query', (
    tester,
  ) async {
    final repository = _QueuedDiscoveryRepository();
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: UserHomeScreen(
          repository: repository,
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: false,
          ),
        ),
      ),
    );
    repository.complete(0, const []);
    await tester.pumpAndSettle();

    final search = find.byKey(const ValueKey('home-search-field'));
    await tester.enterText(search, 'first');
    await tester.pump(const Duration(milliseconds: 300));
    expect(repository.requests.last.q, 'first');
    await tester.enterText(search, 'second');
    await tester.pump(const Duration(milliseconds: 300));
    expect(repository.requests.last.q, 'second');

    repository.complete(2, [_venue('newest result')]);
    await tester.pumpAndSettle();
    expect(find.text('newest result'), findsOneWidget);
    repository.complete(1, [_venue('stale result')]);
    await tester.pumpAndSettle();
    expect(find.text('newest result'), findsOneWidget);
    expect(find.text('stale result'), findsNothing);
  });

  testWidgets(
    'enabled demo feed opens local detail without calling live detail APIs',
    (tester) async {
      final identity = FakeAuthRepository()
        ..session = _session('demo-customer');
      final auth = AuthController(identity);
      await auth.restore();
      final discovery = _QueuedDiscoveryRepository();
      const demo = DiscoveryDemoConfiguration(requestedEnabled: true);
      await tester.pumpWidget(
        AuthScope(
          controller: auth,
          child: MaterialApp(
            theme: FajiTheme.light,
            home: UserHomeScreen(
              repository: discovery,
              demoConfiguration: demo,
            ),
            onGenerateRoute: (settings) {
              if (settings.name != CustomerDestination.venueDetail ||
                  !CustomerDestination.validateArguments(
                    settings.name,
                    settings.arguments,
                  )) {
                return null;
              }
              final destination =
                  settings.arguments as CustomerVenueDestination;
              return MaterialPageRoute<void>(
                settings: settings,
                builder: (_) => VenueDetailScreen(
                  destination: destination,
                  repository: discovery,
                  demoConfiguration: demo,
                ),
              );
            },
          ),
        ),
      );
      discovery.complete(0, const []);
      await tester.pumpAndSettle();
      expect(find.text('LIMITED SPOTS TONIGHT'), findsOneWidget);
      await tester.drag(
        find.byKey(const ValueKey('customer-home-scroll')),
        const Offset(0, -560),
      );
      await tester.pumpAndSettle();
      expect(find.text('DEMO ONLY'), findsNothing);
      expect(
        find.bySemanticsLabel(
          RegExp('Demo only. Illustrative merchant details.'),
        ),
        findsWidgets,
      );
      await tester.ensureVisible(
        find.byKey(const ValueKey('venue-view-details-demo-venue-shiro-lagos')),
      );
      await tester.ensureVisible(
        find.byKey(const ValueKey('venue-view-details-demo-venue-shiro-lagos')),
      );
      await tester.tap(
        find.byKey(const ValueKey('venue-view-details-demo-venue-shiro-lagos')),
      );
      await tester.pumpAndSettle();

      expect(
        find.byKey(const ValueKey('venue-detail-demo-notice')),
        findsNothing,
      );
      expect(find.text('Shiro Restaurant'), findsWidgets);
      await tester.drag(
        find.byKey(const ValueKey('venue-detail-scroll')),
        const Offset(0, -1300),
      );
      await tester.pumpAndSettle();
      expect(
        find.text('A welcoming atmosphere and a memorable meal.'),
        findsNothing,
      );
      expect(discovery.detailRequests, isEmpty);
      expect(discovery.reviewRequests, isEmpty);

      await tester.drag(
        find.byKey(const ValueKey('venue-detail-scroll')),
        const Offset(0, 1600),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Back'));
      await tester.pumpAndSettle();
      await tester.drag(
        find.byKey(const ValueKey('customer-home-scroll')),
        const Offset(0, 1400),
      );
      await tester.pumpAndSettle();
      expect(find.text('LIMITED SPOTS TONIGHT'), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
      auth.dispose();
      await identity.changes.close();
    },
  );

  testWidgets('venue searches leave promotions and Whats On state in place', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    const demo = DiscoveryDemoConfiguration(requestedEnabled: true);
    final repository = _QueuedDiscoveryRepository();

    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: UserHomeScreen(repository: repository, demoConfiguration: demo),
      ),
    );
    expect(find.byKey(const ValueKey('home-promo-loading')), findsOneWidget);
    repository.complete(0, const []);
    await tester.pumpAndSettle();

    expect(find.byType(PromoBannerCarousel), findsOneWidget);
    expect(find.byType(WhatsOnSection), findsOneWidget);
    await tester.tap(find.bySemanticsLabel('Show promotion 2'));
    await tester.pump(const Duration(milliseconds: 320));
    await tester.pumpAndSettle();
    expect(
      tester
          .getSemantics(find.bySemanticsLabel('Show promotion 2'))
          .flagsCollection
          .isSelected,
      Tristate.isTrue,
    );

    await tester.enterText(
      find.byKey(const ValueKey('home-search-field')),
      'no matching place',
    );
    await tester.pump(const Duration(milliseconds: 300));
    expect(repository.requests.last.q, 'no matching place');
    repository.complete(1, const []);
    await tester.pumpAndSettle();

    expect(find.byType(PromoBannerCarousel), findsOneWidget);
    expect(find.byType(WhatsOnSection), findsOneWidget);
    expect(
      tester
          .getSemantics(find.bySemanticsLabel('Show promotion 2'))
          .flagsCollection
          .isSelected,
      Tristate.isTrue,
    );
    expect(find.text('Shiro Lagos'), findsNothing);
    await tester.drag(
      find.byKey(const ValueKey('customer-home-scroll')),
      const Offset(0, 900),
    );
    await tester.pumpAndSettle();
    await tester.drag(
      find.byKey(const ValueKey('customer-home-scroll')),
      const Offset(0, -700),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Clear filters'));
    expect(
      find.text('No places found for “no matching place”'),
      findsOneWidget,
    );
    await tester.scrollUntilVisible(
      find.byKey(const PageStorageKey<String>('whats-on-scroll')),
      180,
      scrollable: find
          .descendant(
            of: find.byKey(const ValueKey('customer-home-scroll')),
            matching: find.byType(Scrollable),
          )
          .first,
    );
    await tester.pumpAndSettle();
    final whatsOnViewport = find.byKey(
      const PageStorageKey<String>('whats-on-scroll'),
    );
    final whatsOnScrollable = find
        .descendant(of: whatsOnViewport, matching: find.byType(Scrollable))
        .first;
    await tester.drag(whatsOnViewport, const Offset(-260, 0));
    await tester.pumpAndSettle();
    final whatsOnOffset = tester
        .state<ScrollableState>(whatsOnScrollable)
        .position
        .pixels;
    expect(whatsOnOffset, greaterThan(0));

    await tester.drag(
      find.byKey(const ValueKey('customer-home-scroll')),
      const Offset(0, 900),
    );
    await tester.pumpAndSettle();
    final dismissNotice = find.byKey(const ValueKey('home-no-results-dismiss'));
    if (dismissNotice.evaluate().isNotEmpty) {
      await tester.tap(dismissNotice);
      await tester.pumpAndSettle();
    }
    await tester.tap(find.byKey(const ValueKey('home-category-Beach')));
    await tester.pumpAndSettle();
    expect(repository.requests, hasLength(2));
    await tester.drag(
      find.byKey(const ValueKey('customer-home-scroll')),
      const Offset(0, -900),
    );
    await tester.pumpAndSettle();
    final currentWhatsOnScrollable = find
        .descendant(of: whatsOnViewport, matching: find.byType(Scrollable))
        .first;
    expect(
      tester.state<ScrollableState>(currentWhatsOnScrollable).position.pixels,
      closeTo(whatsOnOffset, 1),
    );
    expect(tester.takeException(), isNull);
  });

  testWidgets('category and demo filters show an empty venue state and clear', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    const demo = DiscoveryDemoConfiguration(requestedEnabled: true);
    final repository = _QueuedDiscoveryRepository();
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: UserHomeScreen(repository: repository, demoConfiguration: demo),
      ),
    );
    repository.complete(0, const []);
    await tester.pumpAndSettle();

    await tester.tap(find.byKey(const ValueKey('home-category-Beach')));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('home-filter-open')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('₦60k–₦100k'));
    await tester.tap(find.text('4.5+'));
    await tester.ensureVisible(find.byKey(const ValueKey('home-filter-apply')));
    await tester.tap(find.byKey(const ValueKey('home-filter-apply')));
    await tester.pumpAndSettle();

    expect(repository.requests, hasLength(1));
    expect(find.byType(PromoBannerCarousel), findsOneWidget);
    expect(find.byType(WhatsOnSection), findsOneWidget);
    await tester.drag(
      find.byKey(const ValueKey('customer-home-scroll')),
      const Offset(0, -700),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Clear filters'));
    expect(
      find.text('No places available in this category yet.'),
      findsOneWidget,
    );
    await tester.tap(find.text('Clear filters'));
    await tester.pumpAndSettle();
    expect(repository.requests, hasLength(1));
    expect(find.text('Landmark Beach'), findsOneWidget);
    expect(find.text('Shiro Lagos'), findsWidgets);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'location empty and error states do not replace demo home sections',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      const demo = DiscoveryDemoConfiguration(requestedEnabled: true);
      final repository = _QueuedDiscoveryRepository();
      await tester.pumpWidget(
        MaterialApp(
          theme: FajiTheme.light,
          home: UserHomeScreen(repository: repository, demoConfiguration: demo),
        ),
      );
      repository.complete(0, const []);
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const ValueKey('home-filter-open')));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byKey(const ValueKey('home-filter-location')),
        'Atlantis',
      );
      await tester.ensureVisible(
        find.byKey(const ValueKey('home-filter-apply')),
      );
      await tester.tap(find.byKey(const ValueKey('home-filter-apply')));
      await tester.pump();
      expect(repository.requests, hasLength(2));
      expect(find.byType(PromoBannerCarousel), findsOneWidget);
      expect(find.byType(WhatsOnSection), findsOneWidget);
      repository.complete(1, const []);
      await tester.pumpAndSettle();

      expect(find.text('Shiro Lagos'), findsNothing);
      expect(find.byType(PromoBannerCarousel), findsOneWidget);
      expect(find.byType(WhatsOnSection), findsOneWidget);
      await tester.drag(
        find.byKey(const ValueKey('customer-home-scroll')),
        const Offset(0, -700),
      );
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Clear filters'));
      expect(
        find.text('No places match your search and filters.'),
        findsOneWidget,
      );

      await tester.drag(
        find.byKey(const ValueKey('customer-home-scroll')),
        const Offset(0, 900),
      );
      await tester.pumpAndSettle();
      final dismiss = find.byKey(const ValueKey('home-no-results-dismiss'));
      if (dismiss.evaluate().isNotEmpty) {
        await tester.tap(dismiss);
        await tester.pumpAndSettle();
      }
      final beachChip = find.descendant(
        of: find.byKey(const ValueKey('home-category-Beach')),
        matching: find.text('Beach'),
      );
      await tester.tap(beachChip);
      await tester.pumpAndSettle();
      expect(repository.requests, hasLength(2));
      expect(find.byType(PromoBannerCarousel), findsOneWidget);
      expect(find.byType(WhatsOnSection), findsOneWidget);

      await tester.drag(
        find.byKey(const ValueKey('customer-home-scroll')),
        const Offset(0, -700),
      );
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Clear filters'));
      await tester.tap(find.text('Clear filters'));
      await tester.pump();
      expect(repository.requests, hasLength(3));
      repository.complete(2, const []);
      await tester.pumpAndSettle();
      expect(find.text('Shiro Lagos'), findsWidgets);
      await tester.drag(
        find.byKey(const ValueKey('customer-home-scroll')),
        const Offset(0, 900),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(const ValueKey('home-filter-open')));
      await tester.pumpAndSettle();
      await tester.enterText(
        find.byKey(const ValueKey('home-filter-location')),
        'Atlantis',
      );
      await tester.ensureVisible(
        find.byKey(const ValueKey('home-filter-apply')),
      );
      await tester.tap(find.byKey(const ValueKey('home-filter-apply')));
      await tester.pump();
      expect(repository.requests, hasLength(4));
      repository.fail(3, Exception('filtered request failed'));
      await tester.pumpAndSettle();
      expect(find.text('Shiro Lagos'), findsNothing);
      expect(find.textContaining('temporarily unavailable'), findsOneWidget);
      expect(find.byType(PromoBannerCarousel), findsOneWidget);
      expect(find.byType(WhatsOnSection), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('demo feed content is isolated from real and filtered venues', (
    tester,
  ) async {
    const demo = DiscoveryDemoConfiguration(requestedEnabled: true);
    final realRepository = _QueuedDiscoveryRepository();
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: UserHomeScreen(
          repository: realRepository,
          demoConfiguration: demo,
        ),
      ),
    );
    realRepository.complete(0, [_realVenue('Live venue')]);
    await tester.pumpAndSettle();
    expect(find.text('Live venue'), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    final filteredRepository = _QueuedDiscoveryRepository();
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: UserHomeScreen(
          repository: filteredRepository,
          demoConfiguration: demo,
        ),
      ),
    );
    filteredRepository.complete(0, const []);
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('home-search-field')),
      'coffee',
    );
    await tester.pump(const Duration(milliseconds: 300));
    filteredRepository.complete(1, const []);
    await tester.pumpAndSettle();
    expect(find.text('Shiro Restaurant'), findsNothing);
    expect(find.byType(PromoBannerCarousel), findsOneWidget);
    expect(find.byType(WhatsOnSection), findsOneWidget);
    expect(find.text('LIMITED SPOTS TONIGHT'), findsOneWidget);
    await tester.drag(
      find.byKey(const ValueKey('customer-home-scroll')),
      const Offset(0, -700),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Clear filters'));
    expect(find.text('No places found for “coffee”'), findsOneWidget);
    await tester.tap(find.text('Clear filters'));
    await tester.pump();
    expect(filteredRepository.requests, hasLength(3));
    filteredRepository.complete(2, const []);
    await tester.pumpAndSettle();
    expect(find.text('Shiro Lagos'), findsWidgets);
    await tester.drag(
      find.byKey(const ValueKey('customer-home-scroll')),
      const Offset(0, 900),
    );
    await tester.pumpAndSettle();
    expect(find.byType(PromoBannerCarousel), findsOneWidget);
    expect(find.byType(WhatsOnSection), findsOneWidget);

    await tester.pumpWidget(const SizedBox.shrink());
    final failedRepository = _QueuedDiscoveryRepository();
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: UserHomeScreen(
          repository: failedRepository,
          demoConfiguration: demo,
        ),
      ),
    );
    failedRepository.fail(0, Exception('fixture transport failure'));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('home-promotions-unavailable')), findsOneWidget);
    expect(find.text('LIMITED SPOTS TONIGHT'), findsNothing);
    expect(find.byType(WhatsOnSection), findsNothing);
    await tester.drag(
      find.byKey(const ValueKey('customer-home-scroll')),
      const Offset(0, -600),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('temporarily unavailable'), findsOneWidget);
  });

  testWidgets('account changes clear Home search and location state', (
    tester,
  ) async {
    final identity = FakeAuthRepository()..session = _session('customer-one');
    final auth = AuthController(identity);
    await auth.restore();
    final discovery = _QueuedDiscoveryRepository();
    await tester.pumpWidget(
      AuthScope(
        controller: auth,
        child: MaterialApp(
          theme: FajiTheme.light,
          home: UserHomeScreen(repository: discovery, demoConfiguration: const DiscoveryDemoConfiguration(requestedEnabled: false)),
        ),
      ),
    );
    discovery.complete(0, const []);
    await tester.pumpAndSettle();

    await tester.enterText(
      find.byKey(const ValueKey('home-search-field')),
      'late dinner',
    );
    await tester.pump(const Duration(milliseconds: 300));
    discovery.complete(1, const []);
    await tester.pumpAndSettle();
    expect(discovery.requests[1].q, 'late dinner');

    await tester.tap(find.byKey(const ValueKey('home-filter-open')));
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('home-filter-location')),
      'Ikoyi',
    );
    await tester.tap(find.byKey(const ValueKey('home-filter-apply')));
    await tester.pump();
    expect(discovery.requests[2].location, 'Ikoyi');

    identity.session = _session('customer-two');
    identity.changes.add(identity.session);
    await tester.pump();
    expect(
      tester
          .widget<TextField>(find.byKey(const ValueKey('home-search-field')))
          .controller!
          .text,
      isEmpty,
    );
    expect(discovery.requests.last.toQueryParameters(), isEmpty);

    await tester.pumpWidget(const SizedBox.shrink());
    auth.dispose();
    await identity.changes.close();
  });
}

AuthSession _session(String subject) => AuthSession(
  subject: subject,
  provider: IdentityProvider.betterAuth,
  expiresAt: DateTime.now().add(const Duration(hours: 1)),
  emailVerified: true,
  customerAccess: true,
);

VenueSummary _venue(String name, {String rating = '4.2', int reviewCount = 3}) => VenueSummary(
  id: name,
  businessId: 'business-$name',
  businessName: name,
  name: name,
  address: 'Lagos',
  timezone: 'Africa/Lagos',
  summary: '',
  city: 'Lagos',
  publicPhone: null,
  latitude: null,
  longitude: null,
  distanceKm: null,
  rating: rating,
  reviewCount: reviewCount,
);

VenueSummary _realVenue(String name) => VenueSummary(
  id: '11111111-1111-4111-8111-111111111111',
  businessId: '22222222-2222-4222-8222-222222222222',
  businessName: 'Business $name',
  name: name,
  address: 'Lagos',
  timezone: 'Africa/Lagos',
  summary: '',
  city: 'Lagos',
  publicPhone: null,
  latitude: null,
  longitude: null,
  distanceKm: null,
  rating: '0',
  reviewCount: 0,
);

class _QueuedDiscoveryRepository extends CustomerDiscoveryRepository {
  final requests = <HomeDiscoveryQuery>[];
  final responses = <Completer<List<VenueSummary>>>[];
  final detailRequests = <String>[];
  final reviewRequests = <String>[];

  @override
  Future<List<VenueSummary>> loadBusinesses() => loadHomeBusinesses();

  @override
  Future<List<VenueSummary>> loadHomeBusinesses({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
  }) {
    requests.add(query);
    final response = Completer<List<VenueSummary>>();
    responses.add(response);
    return response.future;
  }

  void complete(int index, List<VenueSummary> values) =>
      responses[index].complete(values);

  void fail(int index, Object error) => responses[index].completeError(error);

  @override
  Future<VenueDetail> loadVenue(String id) async {
    detailRequests.add(id);
    throw StateError('Live detail must not be requested by this test.');
  }

  @override
  Future<DiscoveryPage<VenueReview>> loadVenueReviews(
    String id, {
    int offset = 0,
    int limit = 20,
  }) async {
    reviewRequests.add(id);
    throw StateError('Live reviews must not be requested by this test.');
  }
}

Map<String, Object?> _venueResponse(String id, String name) => {
  'id': id,
  'businessId': 'business-$id',
  'businessName': '$name Merchant',
  'name': name,
  'address': 'Victoria Island',
  'timezone': 'Africa/Lagos',
  'summary': 'Real public venue response',
  'city': 'Lagos',
  'publicPhone': null,
  'latitude': null,
  'longitude': null,
  'distanceKm': null,
  'rating': '0',
  'reviewCount': 0,
};

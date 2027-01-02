import 'dart:async';
import 'dart:convert';

import 'package:faji_app/core/theme/faji_theme.dart';
import 'package:faji_app/core/customer_api/customer_api.dart';
import 'package:faji_app/features/offers/application/customer_promotions_controller.dart';
import 'package:faji_app/features/offers/data/repositories/customer_promotions_repository.dart';
import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/auth/presentation/auth_scope.dart';
import 'package:faji_app/features/auth/presentation/customer_access_gate.dart';
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/auth/presentation/screens/user_home_screen.dart';
import 'package:faji_app/features/home/data/models/discovery_presentations.dart';
import 'package:faji_app/features/home/data/models/home_discovery_query.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/data/repositories/customer_profile_repository.dart';
import 'package:faji_app/features/home/data/repositories/home_business_repository.dart';
import 'package:faji_app/features/home/presentation/widgets/discovery_media_image.dart';
import 'package:faji_app/features/home/presentation/widgets/floating_home_nav.dart';
import 'package:faji_app/features/home/presentation/widgets/home_header.dart';
import 'package:faji_app/features/home/presentation/widgets/promo_banner_carousel.dart';
import 'package:faji_app/features/home/presentation/widgets/whats_on_section.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:flutter_test/flutter_test.dart';

import '../auth/fake_auth_repository.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('Home uses server offers, not demo campaigns, and opens Offers', (
    tester,
  ) async {
    final api = _HomePromotionsTransport();
    final controller = CustomerPromotionsController(
      CustomerPromotionsRepository(api),
    )..switchAccount('customer-one');
    addTearDown(controller.dispose);
    await controller.load();
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: UserHomeScreen(
          repository: _SuccessfulEmptyDiscoveryRepository(),
          promotionsController: controller,
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: true,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Server-authored offer'), findsOneWidget);
    expect(find.text('CURRENT OFFER · ILLUSTRATIVE PHOTO'), findsOneWidget);
    expect(
      find.byWidgetPredicate(
        (widget) =>
            widget is Image &&
            widget.image is AssetImage &&
            (widget.image as AssetImage).assetName.endsWith(
              'photo-1559339352-11d035aa65de.jpg',
            ),
      ),
      findsOneWidget,
    );
    expect(find.text('Expired offer'), findsNothing);
    expect(find.text('Get 20% off your next reservation'), findsNothing);
    expect(find.text('Claim Offer'), findsNothing);

    await tester.tap(find.text('View offers'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Server offer description'), findsOneWidget);
    expect(api.calls, 1);
    await tester.pageBack();
    await tester.pumpAndSettle();

    controller.switchAccount('customer-two');
    await tester.pumpAndSettle();
    expect(find.text('Server-authored offer'), findsNothing);
    expect(
      find.byKey(const ValueKey('home-promotions-unavailable')),
      findsOneWidget,
    );
    expect(find.text('Get 20% off your next reservation'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'explicit Figma review renders original prototype independently of live inventory',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final repository = _SuccessfulEmptyDiscoveryRepository();
      final api = _HomePromotionsTransport();
      final controller = CustomerPromotionsController(
        CustomerPromotionsRepository(api),
      )..switchAccount('customer-one');
      addTearDown(controller.dispose);
      await controller.load();
      await tester.pumpWidget(
        MaterialApp(
          theme: FajiTheme.light,
          home: UserHomeScreen(
            repository: repository,
            promotionsController: controller,
            demoConfiguration: const DiscoveryDemoConfiguration(
              requestedEnabled: true,
              requestedFigmaHomeReview: true,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(repository.queries, isEmpty);
      expect(find.text('Alex Johnson'), findsNothing);
      expect(find.text('Welcome'), findsOneWidget);
      expect(find.text('Get 20% off your\nnext reservation'), findsOneWidget);
      expect(find.text('Server-authored offer'), findsNothing);
      expect(find.text('Deadpool & Wolverine'), findsOneWidget);
      expect(find.text('NOW IN CINEMAS'), findsOneWidget);
      await tester.enterText(
        find.byKey(const ValueKey('home-search-field')),
        'Landmark',
      );
      await tester.pump(const Duration(milliseconds: 350));
      await tester.pumpAndSettle();
      await tester.drag(
        find.byKey(const ValueKey('customer-home-scroll')),
        const Offset(0, -560),
      );
      await tester.pumpAndSettle();
      expect(find.text('Landmark Beach'), findsOneWidget);
      expect(find.text('Shiro Lagos'), findsNothing);
      expect(repository.queries, isEmpty);
      expect(tester.takeException(), isNull);
    },
  );

  test('Figma review cannot be enabled without demo opt-in', () {
    expect(
      const DiscoveryDemoConfiguration(
        requestedEnabled: false,
        requestedFigmaHomeReview: true,
      ).isFigmaHomeReview,
      isFalse,
    );
  });

  testWidgets('Home offers errors can retry independently of the venue feed', (
    tester,
  ) async {
    final api = _HomePromotionsTransport()..fail = true;
    final controller = CustomerPromotionsController(
      CustomerPromotionsRepository(api),
    )..switchAccount('customer-one');
    addTearDown(controller.dispose);
    await controller.load();
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: UserHomeScreen(
          repository: _SuccessfulVenueDiscoveryRepository(),
          promotionsController: controller,
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: false,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Unable to load offers.'), findsOneWidget);
    api.fail = false;
    await tester.tap(find.text('Retry offers'));
    await tester.pumpAndSettle();
    expect(find.text('Server-authored offer'), findsOneWidget);
    expect(api.calls, 2);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Home lists public event offerings and opens typed detail', (
    tester,
  ) async {
    final repository = _FeaturedEventDiscovery();
    CustomerOfferingDestination? opened;
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        onGenerateRoute: (settings) {
          expect(settings.name, CustomerDestination.offeringDetail);
          opened = settings.arguments! as CustomerOfferingDestination;
          return MaterialPageRoute<void>(
            builder: (_) => Scaffold(
              appBar: AppBar(title: const Text('Event detail')),
              body: const Text('Event detail content'),
            ),
          );
        },
        home: UserHomeScreen(
          repository: repository,
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: false,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(repository.eventCalls, 1);
    expect(find.text('Live concert'), findsOneWidget);
    expect(find.text('Illustrative photo'), findsOneWidget);
    expect(find.text('Unrelated product'), findsNothing);
    await tester.tap(find.text('View details'));
    await tester.pumpAndSettle();
    expect(opened?.offeringId, _FeaturedEventDiscovery.eventId);
    expect(opened?.branchId, _FeaturedEventDiscovery.branchId);
    expect(opened?.businessId, _FeaturedEventDiscovery.businessId);
    expect(opened?.type, DiscoverySelectionType.event);
    expect(opened?.eventId, isNull);
    expect(opened?.isPlaceholder, isFalse);
    await tester.pageBack();
    await tester.pumpAndSettle();
    await tester.tap(find.text('See all'));
    await tester.pumpAndSettle();
    expect(repository.eventCalls, 2);
    expect(find.text('Live concert'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('Home keeps its sections and does not present sample venues', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: UserHomeScreen(
          repository: HomeBusinessRepository(baseUrl: ''),
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: false,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byType(HomeHeader), findsOneWidget);
    expect(find.byType(TextField), findsOneWidget);
    expect(
      find.byKey(const ValueKey('home-promotions-unavailable')),
      findsOneWidget,
    );
    expect(
      find.byKey(const ValueKey('home-whats-on-unavailable')),
      findsOneWidget,
    );
    expect(find.text('All'), findsOneWidget);
    await tester.drag(
      find.byKey(const ValueKey('customer-home-scroll')),
      const Offset(0, -400),
    );
    await tester.pumpAndSettle();
    expect(
      find.textContaining('Discovery is not configured yet'),
      findsOneWidget,
    );
    expect(find.text('Shiro Lagos'), findsNothing);
    expect(find.text('Alex Johnson'), findsNothing);
    expect(find.text('12 ROOFTOPS AVAILABLE'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'Home header uses supplied customer identity and initials fallback',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: FajiTheme.light,
          home: const Scaffold(
            body: HomeHeader(repository: _ProfileRepository()),
          ),
        ),
      );
      await tester.pumpAndSettle();

      expect(find.text('Tola Adeyemi'), findsOneWidget);
      expect(find.text('TA'), findsOneWidget);
      expect(find.text('Alex Johnson'), findsNothing);
      expect(find.byTooltip('Notifications'), findsOneWidget);
      expect(find.bySemanticsLabel('Notifications'), findsOneWidget);
    },
  );

  testWidgets(
    'signed-in design review shows real account name, photo and changing local greeting',
    (tester) async {
      final subject = 'faith-review';
      final data = await rootBundle.load(
        'assets/home_images/photo-1534528741775-53994a69daeb.jpg',
      );
      final photo = base64Encode(data.buffer.asUint8List());
      SharedPreferences.setMockInitialValues({
        'fajify.customer.avatar.${base64Url.encode(utf8.encode(subject))}':
            photo,
      });
      final repository = FakeAuthRepository()
        ..session = AuthSession(
          subject: subject,
          provider: IdentityProvider.betterAuth,
          expiresAt: DateTime.now().add(const Duration(hours: 1)),
          emailVerified: true,
          customerAccess: true,
        );
      final auth = AuthController(repository);
      await auth.restore();
      var now = DateTime(2026, 12, 31, 7);
      await tester.pumpWidget(
        AuthScope(
          controller: auth,
          child: MaterialApp(
            home: Scaffold(
              body: HomeHeader(figmaReview: true, clock: () => now),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Customer faith-review'), findsOneWidget);
      expect(find.text('Good morning'), findsOneWidget);
      expect(find.bySemanticsLabel('Profile photo'), findsOneWidget);
      expect(find.text('Alex Johnson'), findsNothing);
      now = DateTime(2026, 12, 31, 18);
      await tester.pump(const Duration(minutes: 1));
      expect(find.text('Good evening'), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
      auth.dispose();
      await repository.changes.close();
    },
  );

  test('Greeting follows local time throughout the day', () {
    expect(greetingForTime(DateTime(2026, 12, 31, 7)), 'Good morning');
    expect(greetingForTime(DateTime(2026, 12, 31, 13)), 'Good afternoon');
    expect(greetingForTime(DateTime(2026, 12, 31, 18)), 'Good evening');
    expect(greetingForTime(DateTime(2026, 12, 31, 23)), 'Good night');
  });

  testWidgets('Home distinguishes loading from a successful empty response', (
    tester,
  ) async {
    final repository = _PendingDiscoveryRepository();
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
    await tester.pump();
    expect(find.byKey(const ValueKey('home-promo-loading')), findsOneWidget);
    expect(find.byKey(const ValueKey('home-whats-on-loading')), findsOneWidget);
    expect(find.text('Loading profile…'), findsNothing);
    expect(find.byType(CircularProgressIndicator), findsNothing);
    expect(find.textContaining('Discovery is unavailable'), findsNothing);

    repository.result.complete(const []);
    await tester.pumpAndSettle();
    expect(
      find.text('No places match your search and filters.'),
      findsOneWidget,
    );
    expect(find.byType(CircularProgressIndicator), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'opted-in debug empty feed presents local demo home content clearly',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        MaterialApp(
          theme: FajiTheme.light,
          home: UserHomeScreen(
            repository: _SuccessfulEmptyDiscoveryRepository(),
            demoConfiguration: const DiscoveryDemoConfiguration(
              requestedEnabled: true,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.byType(PromoBannerCarousel), findsOneWidget);
      expect(find.text('Get 20% off your next reservation'), findsOneWidget);
      expect(find.text('LIMITED SPOTS TONIGHT'), findsOneWidget);
      expect(find.byType(WhatsOnSection), findsOneWidget);
      expect(find.textContaining('not live merchant inventory'), findsNothing);
      expect(find.text('DEMO ONLY'), findsNothing);
      expect(
        find.bySemanticsLabel(
          RegExp('Demo only. Illustrative merchant details.'),
        ),
        findsWidgets,
      );
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('demo category chips filter locally without another API query', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final repository = _SuccessfulEmptyDiscoveryRepository();
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: UserHomeScreen(
          repository: repository,
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: true,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final beachChip = find.descendant(
      of: find.byKey(const ValueKey('home-category-Beach')),
      matching: find.text('Beach'),
    );
    await tester.tap(beachChip);
    await tester.pumpAndSettle();
    await tester.drag(
      find.byKey(const ValueKey('customer-home-scroll')),
      const Offset(0, -750),
    );
    await tester.pumpAndSettle();

    expect(repository.queries, hasLength(1));
    expect(find.text('Landmark Beach'), findsOneWidget);
    expect(find.text('Ilashe Beach Resort'), findsWidgets);
    expect(find.text('Shiro Lagos'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'real venue results take priority over development home content',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: FajiTheme.light,
          home: UserHomeScreen(
            repository: _SuccessfulVenueDiscoveryRepository(),
            demoConfiguration: const DiscoveryDemoConfiguration(
              requestedEnabled: true,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(
        find.byKey(const ValueKey('home-promotions-unavailable')),
        findsOneWidget,
      );
      expect(find.text('Get 20% off your next reservation'), findsNothing);
      expect(find.text('Plan an outing'), findsOneWidget);
      expect(find.byType(WhatsOnSection), findsNothing);
      await tester.drag(
        find.byKey(const ValueKey('customer-home-scroll')),
        const Offset(0, -450),
      );
      await tester.pumpAndSettle();
      expect(find.text('Real venue from API'), findsOneWidget);
      final image = tester.widget<DiscoveryMediaImage>(
        find.byType(DiscoveryMediaImage),
      );
      expect(
        image.media?.url,
        'https://api.example.test/api/v1/discovery/venues/live-venue-id/cover',
      );
      expect(find.textContaining('not live merchant inventory'), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('compact Home remains scrollable with enlarged text', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context)
              .copyWith(textScaler: const TextScaler.linear(1.7)),
          child: child!,
        ),
        home: UserHomeScreen(
          repository: HomeBusinessRepository(baseUrl: ''),
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: false,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final scroll = find.byKey(const ValueKey('customer-home-scroll'));
    final headerTop = tester.getTopLeft(find.byType(HomeHeader)).dy;
    await tester.drag(scroll, const Offset(0, -360));
    await tester.pumpAndSettle();
    expect(find.byType(HomeHeader), findsOneWidget);
    expect(
      tester.getTopLeft(find.byType(HomeHeader)).dy,
      closeTo(headerTop, 1),
    );
    expect(tester.takeException(), isNull);
  });

  testWidgets('plan action menu dismisses on outside tap and Android Back', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(_navApp());
    await tester.tap(find.byKey(const ValueKey('home-plan-actions-toggle')));
    await tester.pumpAndSettle();
    expect(find.text('Plan For Me'), findsOneWidget);
    expect(find.text('Browse Plans'), findsOneWidget);

    await tester.tapAt(const Offset(20, 260));
    await tester.pumpAndSettle();
    expect(_quickActionIsIgnored(tester, 'Plan For Me'), isTrue);

    await tester.tap(find.byKey(const ValueKey('home-plan-actions-toggle')));
    await tester.pumpAndSettle();
    expect(find.text('Browse Plans'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(_quickActionIsIgnored(tester, 'Browse Plans'), isTrue);
    expect(find.text('Home navigation test'), findsOneWidget);
  });

  testWidgets(
    'plan menu actions invoke only their guarded destination callbacks',
    (tester) async {
      String? selected;
      await tester.pumpWidget(
        _navApp(
          onPlanForMe: () => selected = 'plan-for-me',
          onBrowsePlans: () => selected = 'browse-plans',
        ),
      );
      await tester.tap(find.byKey(const ValueKey('home-plan-actions-toggle')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Plan For Me'));
      await tester.pumpAndSettle();
      expect(selected, 'plan-for-me');
      expect(_quickActionIsIgnored(tester, 'Plan For Me'), isTrue);
    },
  );

  testWidgets('Browse Plans menu action invokes its destination callback', (
    tester,
  ) async {
    String? selected;
    await tester.pumpWidget(
      _navApp(onBrowsePlans: () => selected = 'browse-plans'),
    );
    await tester.tap(find.byKey(const ValueKey('home-plan-actions-toggle')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Browse Plans'));
    await tester.pumpAndSettle();
    expect(selected, 'browse-plans');
  });

  testWidgets('Profile tab keeps the protected Customer route', (tester) async {
    final repository = FakeAuthRepository()
      ..session = AuthSession(
        subject: 'home-customer',
        provider: IdentityProvider.betterAuth,
        expiresAt: DateTime.now().add(const Duration(hours: 1)),
        emailVerified: true,
        customerAccess: true,
      );
    final auth = AuthController(repository);
    await auth.restore();

    await tester.pumpWidget(
      AuthScope(
        controller: auth,
        child: MaterialApp(
          theme: FajiTheme.light,
          home: const UserHomeScreen(),
          onGenerateRoute: (settings) => MaterialPageRoute<void>(
            settings: settings,
            builder: (_) => CustomerAccessGate(
              controller: auth,
              builder: (_) =>
                  const Scaffold(body: Text('Protected Customer profile')),
              deniedBuilder: (_) =>
                  const Scaffold(body: Text('Customer access denied')),
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('home-nav-profile')));
    await tester.pumpAndSettle();

    expect(find.text('Protected Customer profile'), findsOneWidget);
    expect(find.text('Customer access denied'), findsNothing);
    await tester.pumpWidget(const SizedBox.shrink());
    auth.dispose();
    await repository.changes.close();
  });

  testWidgets('reduced motion menu opens without a transition', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context).copyWith(disableAnimations: true),
          child: child!,
        ),
        home: Scaffold(
          body: Stack(
            children: [
              Positioned.fill(
                child: FloatingHomeNav(
                  onNavigation: (_) {},
                  onPlanForMe: () {},
                  onBrowsePlans: () {},
                ),
              ),
            ],
          ),
        ),
      ),
    );
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('home-plan-actions-toggle')));
    await tester.pump();
    expect(find.text('Plan For Me'), findsOneWidget);
  });
}

Widget _navApp({VoidCallback? onPlanForMe, VoidCallback? onBrowsePlans}) =>
    MaterialApp(
      theme: FajiTheme.light,
      home: Scaffold(
        body: Stack(
          children: [
            const Center(child: Text('Home navigation test')),
            Positioned.fill(
              child: FloatingHomeNav(
                onNavigation: (_) {},
                onPlanForMe: onPlanForMe ?? () {},
                onBrowsePlans: onBrowsePlans ?? () {},
              ),
            ),
          ],
        ),
      ),
    );

bool _quickActionIsIgnored(WidgetTester tester, String label) {
  final ignorePointer = find.ancestor(
    of: find.text(label),
    matching: find.byType(IgnorePointer),
  );
  return tester.widget<IgnorePointer>(ignorePointer.first).ignoring;
}

class _ProfileRepository implements CustomerProfileRepository {
  const _ProfileRepository();

  @override
  Future<CustomerProfile> loadCurrentProfile() async =>
      const CustomerProfile(fullName: 'Tola Adeyemi');
}

class _PendingDiscoveryRepository extends CustomerDiscoveryRepository {
  final result = Completer<List<VenueSummary>>();
  final queries = <HomeDiscoveryQuery>[];

  @override
  Future<List<VenueSummary>> loadBusinesses() => result.future;

  @override
  Future<List<VenueSummary>> loadHomeBusinesses({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
  }) {
    queries.add(query);
    return result.future;
  }
}

class _SuccessfulEmptyDiscoveryRepository extends CustomerDiscoveryRepository {
  final queries = <HomeDiscoveryQuery>[];

  @override
  Future<DiscoveryPage<VenueSummary>> loadHomeVenuePage({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
    int offset = 0,
    int limit = 20,
  }) async {
    queries.add(query);
    return const DiscoveryPage(items: [], nextOffset: null);
  }
}

class _SuccessfulVenueDiscoveryRepository extends CustomerDiscoveryRepository {
  @override
  Future<DiscoveryPage<VenueSummary>> loadHomeVenuePage({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
    int offset = 0,
    int limit = 20,
  }) async => const DiscoveryPage(
    items: [
      VenueSummary(
        id: 'live-venue-id',
        businessId: 'live-business-id',
        businessName: 'Live business',
        name: 'Real venue from API',
        address: 'Victoria Island',
        timezone: 'Africa/Lagos',
        summary: 'A real API listing.',
        city: 'Lagos',
        publicPhone: null,
        latitude: null,
        longitude: null,
        distanceKm: null,
        rating: '4.2',
        reviewCount: 2,
        cover: DiscoveryMedia(
          id: 'venue-cover-live-venue-id',
          url: 'https://api.example.test/api/v1/discovery/venues/live-venue-id/cover',
          alt: 'Published venue cover',
          position: 0,
        ),
      ),
    ],
    nextOffset: null,
  );
}

class _HomePromotionsTransport implements AuthenticatedCustomerTransport {
  int calls = 0;
  bool fail = false;

  @override
  Future<T> request<T>(
    String method,
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    expect(method, 'GET');
    expect(pathSegments, ['customer', 'promotions']);
    calls++;
    if (fail) throw StateError('QA failure');
    return decode({
      'items': [
        {
          'id': 'live-offer',
          'business_id': 'business-one',
          'title': 'Server-authored offer',
          'description': 'Server offer description',
          'expires_at': '2099-01-01T00:00:00Z',
        },
        {
          'id': 'expired-offer',
          'business_id': 'business-one',
          'title': 'Expired offer',
          'description': 'Past offer',
          'expires_at': '2020-01-01T00:00:00Z',
        },
      ],
      'nextOffset': null,
    });
  }
}

class _FeaturedEventDiscovery extends _SuccessfulEmptyDiscoveryRepository {
  static const eventId = '11111111-1111-4111-8111-111111111111';
  static const branchId = '22222222-2222-4222-8222-222222222222';
  static const businessId = '33333333-3333-4333-8333-333333333333';
  int eventCalls = 0;

  @override
  Future<DiscoveryPage<OfferingSummary>> loadOfferings({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
    OfferingKind? category,
    String? branchId,
    int offset = 0,
    int limit = 20,
  }) async {
    expect(category, OfferingKind.event);
    eventCalls++;
    return const DiscoveryPage(
      items: [
        OfferingSummary(
          id: eventId,
          businessId: businessId,
          branchId: _FeaturedEventDiscovery.branchId,
          businessName: 'Published business',
          branchName: 'Published venue',
          address: null,
          name: 'Live concert',
          description: null,
          kind: OfferingKind.event,
          priceMinor: '100000',
          currency: 'NGN',
        ),
        OfferingSummary(
          id: '44444444-4444-4444-8444-444444444444',
          businessId: businessId,
          branchId: _FeaturedEventDiscovery.branchId,
          businessName: 'Published business',
          branchName: 'Published venue',
          address: null,
          name: 'Unrelated product',
          description: null,
          kind: OfferingKind.product,
          priceMinor: '100',
          currency: 'NGN',
        ),
      ],
      nextOffset: null,
    );
  }
}

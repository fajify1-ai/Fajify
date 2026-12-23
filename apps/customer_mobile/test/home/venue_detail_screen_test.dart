
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/home/data/models/discovery_presentations.dart';
import 'package:faji_app/features/home/data/models/home_discovery_query.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/data/repositories/home_business_repository.dart';
import 'package:faji_app/features/home/presentation/screens/venue_detail_screen.dart';
import 'package:faji_app/features/bookings/presentation/screens/reservation_screen.dart';
import 'package:faji_app/features/wishlist/data/repositories/wishlist_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

const venueId = '11111111-1111-4111-8111-111111111111';
const businessId = '22222222-2222-4222-8222-222222222222';

void main() {
  testWidgets('live venue reservation CTA chooses actual service catalogue and supports menu search', (tester) async {
    final repo = _VenueRepository(detail: _detail());
    await tester.pumpWidget(MaterialApp(home: VenueDetailScreen(
      destination: const CustomerVenueDestination(venueId: venueId, businessId: businessId),
      repository: repo,
    )));
    await tester.pumpAndSettle();
    final reserve = find.byKey(const ValueKey('venue-reservation-selection'));
    await tester.scrollUntilVisible(reserve, 200, scrollable: find.byType(Scrollable).first);
    await tester.ensureVisible(reserve);
    await tester.pumpAndSettle();
    await tester.tap(reserve);
    await tester.pumpAndSettle();
    expect(repo.offeringKinds.last, OfferingKind.service);
    final search = find.byType(TextField);
    await tester.scrollUntilVisible(search, 160, scrollable: find.byType(Scrollable).first);
    await tester.ensureVisible(search);
    await tester.pumpAndSettle();
    await tester.enterText(search, 'table');
    await tester.tap(find.byTooltip('Search venue menu'));
    await tester.pumpAndSettle();
    expect(repo.offeringQueries.last, 'table');
    expect(repo.offeringBranchIds.last, venueId);
  });

  testWidgets('demo venue uses the reference detail presentation safely', (
    tester,
  ) async {
    final repository = _VenueRepository(detail: _detail());

    await tester.pumpWidget(
      MaterialApp(
        home: VenueDetailScreen(
          destination: const CustomerVenueDestination(
            venueId: 'demo-venue-shiro-lagos',
            businessId: 'demo-business-shiro-lagos',
            isPlaceholder: true,
          ),
          repository: repository,
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: true,
          ),
        ),
      ),
    );

    await tester.pumpAndSettle();

    expect(
      tester.getSize(find.byKey(const ValueKey('venue-detail-gallery'))).height,
      260,
    );

    expect(
      find.byKey(const ValueKey('venue-detail-statistics')),
      findsOneWidget,
    );

    expect(
      find.byKey(const ValueKey('venue-demo-promotion')),
      findsOneWidget,
    );

    expect(
      find.textContaining('Date Night Special'),
      findsOneWidget,
    );

    expect(
      find.byKey(const ValueKey('venue-reservation-selection')),
      findsOneWidget,
    );

    expect(repository.detailCalls, isEmpty);
    expect(repository.offeringBranchIds, isEmpty);
  });

  testWidgets(
    'demo venue reservation action opens local reservation selection',
    (tester) async {
      final repository = _VenueRepository(detail: _detail());

      await tester.pumpWidget(
        MaterialApp(
          home: VenueDetailScreen(
            destination: const CustomerVenueDestination(
              venueId: 'demo-venue-shiro-lagos',
              businessId: 'demo-business-shiro-lagos',
              isPlaceholder: true,
            ),
            repository: repository,
            demoConfiguration: const DiscoveryDemoConfiguration(
              requestedEnabled: true,
            ),
          ),
        ),
      );

      await tester.pumpAndSettle();

      await tester.tap(
        find.byKey(const ValueKey('venue-reservation-selection')),
      );

      await tester.pumpAndSettle();

      expect(
        find.text('Book Your\nReservation here'),
        findsOneWidget,
      );

      expect(repository.detailCalls, isEmpty);
      expect(repository.offeringBranchIds, isEmpty);
    },
  );

  testWidgets('each demo catalogue heart adds and removes its offering', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});

    final wishlist = WishlistRepository.instance
      ..clearAccount()
      ..bindDemoAccount(
        'catalogue-heart-customer',
        enabled: true,
      );

    final offering = DiscoveryDemoPlaceholders.offerings.firstWhere(
      (item) => item.summary.branchId == 'demo-venue-shiro-lagos',
    );

    await tester.pumpWidget(
      MaterialApp(
        home: VenueDetailScreen(
          destination: const CustomerVenueDestination(
            venueId: 'demo-venue-shiro-lagos',
            businessId: 'demo-business-shiro-lagos',
            isPlaceholder: true,
          ),
          repository: _VenueRepository(detail: _detail()),
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: true,
          ),
        ),
      ),
    );

    await tester.pumpAndSettle();

    final venueHeart = find.byTooltip('Save venue');

    expect(venueHeart, findsOneWidget);

    await tester.tap(venueHeart);
    await tester.pumpAndSettle();

    expect(
      wishlist.isSaved('demo-venue-shiro-lagos'),
      isTrue,
    );

    await tester.tap(
      find.byTooltip('Remove from wishlist').first,
    );

    await tester.pumpAndSettle();

    expect(
      wishlist.isSaved('demo-venue-shiro-lagos'),
      isFalse,
    );

    await tester.scrollUntilVisible(
      find.text('Wagyu Beef Tenderloin'),
      200,
      scrollable: find.byType(Scrollable).first,
    );

    final heart = find.byKey(
      ValueKey('offering-save-${offering.summary.id}'),
    );

    expect(heart, findsOneWidget);
    expect(wishlist.isSaved(offering.summary.id), isFalse);

    await tester.tap(heart);
    await tester.pumpAndSettle();
    await wishlist.flushDemoPersistence();

    expect(wishlist.isSaved(offering.summary.id), isTrue);

    expect(
      tester.widget<IconButton>(heart).tooltip,
      'Remove from wishlist',
    );

    await tester.tap(heart);
    await tester.pumpAndSettle();
    await wishlist.flushDemoPersistence();

    expect(wishlist.isSaved(offering.summary.id), isFalse);

    final eventOffering = DiscoveryDemoPlaceholders.offerings.firstWhere(
      (item) =>
          item.summary.branchId == 'demo-venue-shiro-lagos' &&
          item.summary.kind == OfferingKind.event,
    );

    final calendar = find.byKey(
      ValueKey('offering-calendar-${eventOffering.summary.id}'),
    );

    await tester.scrollUntilVisible(
      calendar,
      220,
      scrollable: find.byType(Scrollable).first,
    );

    await tester.tap(calendar);
    await tester.pumpAndSettle();

    expect(find.byType(ReservationScreen), findsOneWidget);
    expect(find.text('Number of guest'), findsOneWidget);

    tester.state<NavigatorState>(
      find.byType(Navigator).first,
    ).pop();

    await tester.pumpAndSettle();

    expect(find.byType(VenueDetailScreen), findsOneWidget);

    wishlist.clearAccount();
    await (await SharedPreferences.getInstance()).clear();
  });

  testWidgets('loads venue, branch, hours, rating and public review', (
    tester,
  ) async {
    final repository = _VenueRepository(
      detail: _detail(),
      reviews: const DiscoveryPage(
        items: [
          VenueReview(
            id: 'review-1',
            rating: 5,
            body: 'Friendly service',
            createdAt: '2026-06-04T10:30:00Z',
            author: 'Verified customer',
          ),
        ],
        nextOffset: null,
      ),
    );

    await tester.pumpWidget(_app(repository));
    await tester.pumpAndSettle();

    expect(find.text('Harbor Branch'), findsWidgets);
    expect(find.text('Fajify Kitchens'), findsOneWidget);

    await _scrollToReviews(tester);

    expect(repository.detailCalls, [venueId]);
    expect(repository.reviewOffsets, [0]);

    expect(find.text('Fresh local meals'), findsOneWidget);
    expect(find.text('12 Marina Road, Lagos'), findsOneWidget);
    expect(find.text('+234 800 000 0000'), findsOneWidget);
    expect(find.text('Day 1'), findsOneWidget);

    expect(
      find.text('9:00 AM – 12:00 PM\n1:00 PM – 6:00 PM'),
      findsOneWidget,
    );

    expect(
      find.text('Times shown in Africa/Lagos.'),
      findsOneWidget,
    );

    expect(find.text('Friendly service'), findsOneWidget);
    expect(find.text('Verified customer'), findsOneWidget);
  });

  testWidgets('keeps venue information visible when reviews fail and retries', (
    tester,
  ) async {
    final repository = _VenueRepository(
      detail: _detail(),
      reviewFailures: 1,
    );

    await tester.pumpWidget(_app(repository));
    await tester.pumpAndSettle();

    expect(find.text('Harbor Branch'), findsWidgets);

    await _scrollToReviews(tester);

    final reviewRetry = find.byKey(
      const ValueKey('venue-reviews-retry'),
    );

    expect(reviewRetry, findsOneWidget);

    expect(
      find.textContaining('temporarily unavailable'),
      findsOneWidget,
    );

    await tester.ensureVisible(reviewRetry);
    await tester.tap(reviewRetry);
    await tester.pumpAndSettle();

    expect(repository.reviewOffsets, [0, 0]);
  });

  testWidgets('catalogue and review retries reload only their own sections', (
    tester,
  ) async {
    final repository = _VenueRepository(
      detail: _detail(),
      offeringFailures: 1,
      reviewFailures: 1,
    );

    await tester.pumpWidget(_app(repository));
    await tester.pumpAndSettle();

    expect(repository.offeringBranchIds, [venueId]);
    expect(repository.reviewOffsets, [0]);

    await tester.drag(
      find.byKey(const ValueKey('venue-detail-scroll')),
      const Offset(0, -1000),
    );

    await tester.pumpAndSettle();

    final catalogueRetry = find.byKey(
      const ValueKey('venue-catalogue-retry'),
    );

    expect(catalogueRetry, findsOneWidget);

    await tester.ensureVisible(catalogueRetry);
    await tester.tap(catalogueRetry);
    await tester.pumpAndSettle();

    expect(repository.offeringBranchIds, [venueId, venueId]);
    expect(repository.reviewOffsets, [0]);
    expect(catalogueRetry, findsNothing);

    await _scrollToReviews(tester);

    final reviewsRetry = find.byKey(
      const ValueKey('venue-reviews-retry'),
    );

    expect(reviewsRetry, findsOneWidget);

    await tester.ensureVisible(reviewsRetry);
    await tester.tap(reviewsRetry);
    await tester.pumpAndSettle();

    expect(repository.offeringBranchIds, [venueId, venueId]);
    expect(repository.reviewOffsets, [0, 0]);
    expect(reviewsRetry, findsNothing);
  });

  testWidgets('paginates reviews and prevents duplicate records', (
    tester,
  ) async {
    final repository = _VenueRepository(
      detail: _detail(),
      reviewPages: {
        0: const DiscoveryPage(
          items: [
            VenueReview(
              id: 'review-1',
              rating: 4,
              body: 'First review',
              createdAt: '2026-01-01T00:00:00Z',
              author: 'Customer',
            ),
          ],
          nextOffset: 20,
        ),
        20: const DiscoveryPage(
          items: [
            VenueReview(
              id: 'review-1',
              rating: 4,
              body: 'First review',
              createdAt: '2026-01-01T00:00:00Z',
              author: 'Customer',
            ),
            VenueReview(
              id: 'review-2',
              rating: 3,
              body: 'Second review',
              createdAt: '2026-02-01T00:00:00Z',
              author: 'Another customer',
            ),
          ],
          nextOffset: null,
        ),
      },
    );

    await tester.pumpWidget(_app(repository));
    await tester.pumpAndSettle();

    await _scrollToReviews(tester);

    await tester.tap(find.text('Load more reviews'));
    await tester.pumpAndSettle();

    expect(repository.reviewOffsets, [0, 20]);
    expect(find.text('First review'), findsOneWidget);
    expect(find.text('Second review'), findsOneWidget);
  });

  testWidgets('shows retry state when venue detail is unavailable', (
    tester,
  ) async {
    final repository = _VenueRepository(
      detailError: true,
      detail: _detail(),
    );

    await tester.pumpWidget(_app(repository));
    await tester.pumpAndSettle();

    expect(
      find.textContaining(
        'Venue information is temporarily unavailable.',
      ),
      findsOneWidget,
    );

    expect(find.text('Retry'), findsOneWidget);

    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();

    expect(repository.detailCalls, [venueId, venueId]);
  });

  testWidgets('supports a multi-image gallery and reduces motion accessibly', (
    tester,
  ) async {
    final repository = _VenueRepository(
      detail: _detail(
        media: const [
          DiscoveryMedia(
            id: 'later',
            url: 'http://invalid/image-b',
            alt: 'Second',
            position: 2,
          ),
          DiscoveryMedia(
            id: 'first',
            url: 'http://invalid/image-a',
            alt: 'First',
            position: 1,
          ),
        ],
      ),
      reviews: const DiscoveryPage(
        items: [],
        nextOffset: null,
      ),
    );

    await tester.pumpWidget(
      MaterialApp(
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context).copyWith(
            disableAnimations: true,
          ),
          child: child!,
        ),
        home: VenueDetailScreen(
          destination: const CustomerVenueDestination(
            venueId: venueId,
            businessId: businessId,
          ),
          repository: repository,
        ),
      ),
    );

    await tester.pumpAndSettle();

    expect(
      find.bySemanticsLabel('Photo 1 of 2'),
      findsOneWidget,
    );

    expect(
      find.bySemanticsLabel('Show photo 2'),
      findsOneWidget,
    );

    await tester.tap(
      find.bySemanticsLabel('Show photo 2'),
    );

    await tester.pumpAndSettle();

    expect(
      find.bySemanticsLabel('Photo 2 of 2'),
      findsOneWidget,
    );

    await tester.pump(const Duration(seconds: 5));

    expect(
      find.bySemanticsLabel('Photo 2 of 2'),
      findsOneWidget,
    );
  });

  testWidgets(
    'compact enlarged-text layout remains scrollable without overflow',
    (tester) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;

      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        MaterialApp(
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context).copyWith(
              textScaler: const TextScaler.linear(1.6),
            ),
            child: child!,
          ),
          home: VenueDetailScreen(
            destination: const CustomerVenueDestination(
              venueId: venueId,
              businessId: businessId,
            ),
            repository: _VenueRepository(detail: _detail()),
          ),
        ),
      );

      await tester.pumpAndSettle();

      await tester.drag(
        find.byKey(const ValueKey('venue-detail-scroll')),
        const Offset(0, -1100),
      );

      await tester.pumpAndSettle();

      expect(find.text('Opening hours'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('rejects a malformed typed route without requesting data', (
    tester,
  ) async {
    final repository = _VenueRepository(detail: _detail());

    await tester.pumpWidget(
      MaterialApp(
        home: VenueDetailScreen(
          destination: const CustomerVenueDestination(
            venueId: '../bad-id',
            businessId: businessId,
          ),
          repository: repository,
        ),
      ),
    );

    await tester.pumpAndSettle();

    expect(
      find.text('This venue link is not valid.'),
      findsOneWidget,
    );

    expect(repository.detailCalls, isEmpty);
  });

  testWidgets('placeholder IDs never fall through to live detail requests', (
    tester,
  ) async {
    final repository = _VenueRepository(detail: _detail());

    await tester.pumpWidget(
      MaterialApp(
        home: VenueDetailScreen(
          destination: const CustomerVenueDestination(
            venueId: 'demo-venue-shiro-lagos',
            businessId: 'demo-business-shiro-lagos',
            isPlaceholder: true,
          ),
          repository: repository,
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: false,
          ),
        ),
      ),
    );

    await tester.pumpAndSettle();

    expect(
      find.text('Demonstration venues are disabled in this build.'),
      findsOneWidget,
    );

    expect(repository.detailCalls, isEmpty);
    expect(repository.reviewOffsets, isEmpty);
  });
}

Widget _app(_VenueRepository repository) => MaterialApp(
  home: VenueDetailScreen(
    destination: const CustomerVenueDestination(
      venueId: venueId,
      businessId: businessId,
    ),
    repository: repository,
  ),
);

Future<void> _scrollToReviews(WidgetTester tester) async {
  await tester.drag(
    find.byKey(const ValueKey('venue-detail-scroll')),
    const Offset(0, -1800),
  );

  await tester.pumpAndSettle();
}

VenueDetail _detail({
  List<DiscoveryMedia> media = const [],
}) => VenueDetail(
  id: venueId,
  businessId: businessId,
  businessName: 'Fajify Kitchens',
  name: 'Harbor Branch',
  address: '12 Marina Road',
  timezone: 'Africa/Lagos',
  summary: 'Fresh local meals',
  city: 'Lagos',
  publicPhone: '+234 800 000 0000',
  latitude: null,
  longitude: null,
  distanceKm: null,
  rating: '4.8',
  reviewCount: 31,
  media: media,
  hours: const [
    VenueHours(
      weekday: 1,
      opensMinute: 540,
      closesMinute: 720,
    ),
    VenueHours(
      weekday: 1,
      opensMinute: 780,
      closesMinute: 1080,
    ),
    VenueHours(
      weekday: 3,
      opensMinute: -1,
      closesMinute: 1080,
    ),
  ],
);

class _VenueRepository extends CustomerDiscoveryRepository {
  _VenueRepository({
    required this.detail,
    this.reviews = const DiscoveryPage(
      items: [],
      nextOffset: null,
    ),
    this.reviewPages = const {},
    this.offeringFailures = 0,
    this.reviewFailures = 0,
    this.detailError = false,
  });

  final VenueDetail detail;
  final DiscoveryPage<VenueReview> reviews;
  final Map<int, DiscoveryPage<VenueReview>> reviewPages;

  int offeringFailures;
  int reviewFailures;
  bool detailError;

  final List<String> detailCalls = [];
  final List<int> reviewOffsets = [];
  final List<String?> offeringBranchIds = [];
  final List<OfferingKind?> offeringKinds = [];
  final List<String?> offeringQueries = [];

  @override
  Future<VenueDetail> loadVenue(String id) async {
    detailCalls.add(id);

    if (detailError) {
      detailError = false;
      throw Exception('private backend diagnostic');
    }

    return detail;
  }

  @override
  Future<DiscoveryPage<OfferingSummary>> loadOfferings({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
    OfferingKind? category,
    String? branchId,
    int offset = 0,
    int limit = 20,
  }) async {
    offeringBranchIds.add(branchId);
    offeringKinds.add(category);
    offeringQueries.add(query.q);

    if (offeringFailures > 0) {
      offeringFailures--;
      throw Exception('private backend diagnostic');
    }

    return const DiscoveryPage(
      items: [],
      nextOffset: null,
    );
  }

  @override
  Future<DiscoveryPage<VenueReview>> loadVenueReviews(
    String id, {
    int offset = 0,
    int limit = 20,
  }) async {
    reviewOffsets.add(offset);

    if (reviewFailures > 0) {
      reviewFailures--;
      throw Exception('private backend diagnostic');
    }

    return reviewPages[offset] ?? reviews;
  }
}

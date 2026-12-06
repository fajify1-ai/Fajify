import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/data/models/discovery_presentations.dart';
import 'package:faji_app/features/home/data/models/home_discovery_query.dart';
import 'package:faji_app/features/home/data/repositories/home_business_repository.dart';
import 'package:faji_app/features/home/presentation/screens/offering_detail_screen.dart';
import 'package:faji_app/features/home/presentation/screens/venue_detail_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const _branchId = '11111111-1111-4111-8111-111111111111';
const _businessId = '22222222-2222-4222-8222-222222222222';
const _offeringId = '33333333-3333-4333-8333-333333333333';

void main() {
  test('typed offering destination validates separate identifiers', () {
    const destination = CustomerOfferingDestination(
      offeringId: _offeringId,
      businessId: _businessId,
      branchId: _branchId,
      type: DiscoverySelectionType.event,
      eventAvailabilityResourceId: _offeringId,
    );
    expect(destination.isValid, isTrue);
    expect(
      const CustomerOfferingDestination(
        offeringId: _offeringId,
        businessId: _businessId,
        branchId: _branchId,
        type: DiscoverySelectionType.event,
        eventAvailabilityResourceId: _branchId,
      ).isValid,
      isFalse,
    );
  });

  testWidgets('venue catalogue requests only its own branch', (tester) async {
    final repo = _Repository(
      offerings: [
        _summary(id: _offeringId, branch: _branchId),
        _summary(
          id: '44444444-4444-4444-8444-444444444444',
          branch: '55555555-5555-4555-8555-555555555555',
        ),
      ],
    );
    await tester.pumpWidget(_venueApp(repo));
    await tester.pumpAndSettle();
    expect(repo.offeringRequests, [(_branchId, null, 0)]);
    await tester.drag(
      find.byKey(const ValueKey('venue-detail-scroll')),
      const Offset(0, -1200),
    );
    await tester.pumpAndSettle();
    expect(find.text('Local Product'), findsOneWidget);
    expect(find.text('Other Branch Product'), findsNothing);
  });

  testWidgets('development placeholder opens local product detail only', (
    tester,
  ) async {
    final repo = _Repository();
    await tester.pumpWidget(
      MaterialApp(
        routes: {
          CustomerDestination.offeringDetail: (context) => OfferingDetailScreen(
            destination:
                ModalRoute.of(context)!.settings.arguments!
                    as CustomerOfferingDestination,
            repository: repo,
            demoConfiguration: const DiscoveryDemoConfiguration(
              requestedEnabled: true,
            ),
          ),
        },
        home: VenueDetailScreen(
          destination: const CustomerVenueDestination(
            venueId: 'demo-venue-shiro-lagos',
            businessId: 'demo-business-shiro-lagos',
            isPlaceholder: true,
          ),
          repository: repo,
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: true,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('Demonstration venue'), findsOneWidget);
    await tester.drag(
      find.byKey(const ValueKey('venue-detail-scroll')),
      const Offset(0, -800),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Wagyu Beef Tenderloin').first);
    await tester.pumpAndSettle();
    expect(find.byType(OfferingDetailScreen), findsOneWidget);
    expect(find.text('Wagyu Beef Tenderloin'), findsWidgets);
    expect(repo.offeringDetailCalls, isEmpty);
    expect(repo.slotCalls, isEmpty);
    expect(repo.eventAvailabilityCalls, isEmpty);
  });

  testWidgets(
    'real product details call the exact offering and availability APIs',
    (tester) async {
      final repo = _Repository(detail: _detail());
      await tester.pumpWidget(
        MaterialApp(
          home: OfferingDetailScreen(
            destination: const CustomerOfferingDestination(
              offeringId: _offeringId,
              businessId: _businessId,
              branchId: _branchId,
              type: DiscoverySelectionType.product,
            ),
            repository: repo,
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(repo.offeringDetailCalls, [_offeringId]);
      expect(repo.slotCalls, [_offeringId]);
      expect(find.text('Product information'), findsNothing);
      expect(find.text('Price unavailable'), findsNothing);
      expect(
        find.byKey(const ValueKey('offering-detail-price')),
        findsOneWidget,
      );
      expect(find.textContaining('Browsing only'), findsOneWidget);
    },
  );

  testWidgets('event detail uses the explicit event availability resource id', (
    tester,
  ) async {
    final repo = _Repository(detail: _detail(kind: OfferingKind.event));
    await tester.pumpWidget(
      MaterialApp(
        home: OfferingDetailScreen(
          destination: const CustomerOfferingDestination(
            offeringId: _offeringId,
            businessId: _businessId,
            branchId: _branchId,
            type: DiscoverySelectionType.event,
            eventAvailabilityResourceId: _offeringId,
          ),
          repository: repo,
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(repo.eventAvailabilityCalls, [_offeringId]);
    expect(repo.slotCalls, isEmpty);
    expect(find.text('Event details'), findsOneWidget);
    expect(find.textContaining('remaining'), findsOneWidget);
  });
}

Widget _venueApp(_Repository repository) => MaterialApp(
  home: VenueDetailScreen(
    destination: const CustomerVenueDestination(
      venueId: _branchId,
      businessId: _businessId,
    ),
    repository: repository,
  ),
);

OfferingSummary _summary({required String id, required String branch}) =>
    OfferingSummary(
      id: id,
      businessId: _businessId,
      branchId: branch,
      businessName: 'Test Business',
      branchName: branch == _branchId ? 'Venue Branch' : 'Other Branch',
      address: null,
      name: branch == _branchId ? 'Local Product' : 'Other Branch Product',
      description: 'A supported description.',
      kind: OfferingKind.product,
      priceMinor: '1250',
      currency: 'NGN',
    );

OfferingDetail _detail({OfferingKind kind = OfferingKind.product}) =>
    OfferingDetail(
      id: _offeringId,
      businessId: _businessId,
      branchId: _branchId,
      businessName: 'Test Business',
      branchName: 'Venue Branch',
      address: 'Victoria Island',
      name: 'Local Product',
      description: 'A supported description.',
      kind: kind,
      priceMinor: '1250',
      currency: 'NGN',
      media: const [],
      event: kind == OfferingKind.event
          ? EventOfferingDetails(
              startsAt: DateTime.utc(2027, 2, 1, 10),
              endsAt: DateTime.utc(2027, 2, 1, 12),
              maxGuests: 20,
              startsAtRaw: '2027-02-01T10:00:00Z',
              endsAtRaw: '2027-02-01T12:00:00Z',
            )
          : null,
      package: null,
      customerReservationEnabled: false,
      customerOrderEnabled: true,
    );

class _Repository extends CustomerDiscoveryRepository {
  _Repository({this.offerings = const [], this.detail});
  final List<OfferingSummary> offerings;
  final OfferingDetail? detail;
  final offeringRequests = <(String?, OfferingKind?, int)>[];
  final offeringDetailCalls = <String>[];
  final slotCalls = <String>[];
  final eventAvailabilityCalls = <String>[];

  @override
  Future<VenueDetail> loadVenue(String id) async => VenueDetail(
    id: id,
    businessId: _businessId,
    businessName: 'Test Business',
    name: 'Venue Branch',
    address: 'Victoria Island',
    timezone: 'Africa/Lagos',
    summary: 'A test venue.',
    city: 'Lagos',
    publicPhone: null,
    latitude: null,
    longitude: null,
    distanceKm: null,
    rating: '0',
    reviewCount: 0,
    media: const [],
    hours: const [],
  );

  @override
  Future<DiscoveryPage<VenueReview>> loadVenueReviews(
    String id, {
    int offset = 0,
    int limit = 20,
  }) async => const DiscoveryPage(items: [], nextOffset: null);

  @override
  Future<DiscoveryPage<OfferingSummary>> loadOfferings({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
    OfferingKind? category,
    String? branchId,
    int offset = 0,
    int limit = 20,
  }) async {
    offeringRequests.add((branchId, category, offset));
    return DiscoveryPage(items: offerings, nextOffset: null);
  }

  @override
  Future<OfferingDetail> loadOffering(String id) async {
    offeringDetailCalls.add(id);
    return detail!;
  }

  @override
  Future<DiscoveryPage<OfferingAvailability>> loadOfferingAvailability(
    String id, {
    int offset = 0,
    int limit = 20,
  }) async {
    slotCalls.add(id);
    return const DiscoveryPage(items: [], nextOffset: null);
  }

  @override
  Future<EventAvailability> loadEventAvailability(String id) async {
    eventAvailabilityCalls.add(id);
    return EventAvailability(
      capacity: 20,
      issued: 3,
      held: 1,
      remaining: 16,
      startsAt: DateTime.utc(2027, 2, 1, 10),
      endsAt: DateTime.utc(2027, 2, 1, 12),
      startsAtRaw: '2027-02-01T10:00:00Z',
      endsAtRaw: '2027-02-01T12:00:00Z',
    );
  }
}

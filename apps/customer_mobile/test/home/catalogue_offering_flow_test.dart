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
const _eventId = '44444444-4444-4444-8444-444444444444';

void main() {
  test('event resource is separate and is never inferred from offering id', () {
    const destination = CustomerOfferingDestination(
      offeringId: _offeringId,
      businessId: _businessId,
      branchId: _branchId,
      type: DiscoverySelectionType.event,
      eventId: _eventId,
    );
    expect(destination.isValid, isTrue);
    expect(
      CustomerOfferingDestination.fromSelection(
        const DiscoverySelection(
          type: DiscoverySelectionType.event,
          id: _offeringId,
          businessId: _businessId,
          branchId: _branchId,
        ),
        isPlaceholder: false,
      ).eventId,
      isNull,
    );
    expect(
      const CustomerOfferingDestination(
        offeringId: _offeringId,
        businessId: _businessId,
        branchId: _branchId,
        type: DiscoverySelectionType.product,
        eventId: _eventId,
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
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final repo = _Repository();
    CustomerSelectionHandoff? openedSelection;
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
          CustomerDestination.selectionHandoff: (context) {
            openedSelection =
                ModalRoute.of(context)!.settings.arguments!
                    as CustomerSelectionHandoff;
            return const Scaffold(body: Text('Demo selection prepared'));
          },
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
    expect(
      find.textContaining('Demonstration venue'),
      findsNothing,
    );
    for (
      var attempt = 0;
      attempt < 8 && find.text('Wagyu Beef Tenderloin').evaluate().isEmpty;
      attempt++
    ) {
      await tester.drag(
        find.byKey(const ValueKey('venue-detail-scroll')),
        const Offset(0, -350),
      );
      await tester.pumpAndSettle();
    }
    expect(find.text('Wagyu Beef Tenderloin'), findsWidgets);
    await tester.tap(find.text('Wagyu Beef Tenderloin').first);
    await tester.pumpAndSettle();
    expect(find.byType(OfferingDetailScreen), findsOneWidget);
    expect(find.text('Wagyu Beef Tenderloin'), findsWidgets);
    expect(repo.offeringDetailCalls, isEmpty);
    expect(repo.slotCalls, isEmpty);
    expect(repo.eventAvailabilityCalls, isEmpty);
    final prepare = find.byKey(const ValueKey('offering-selection-prepare'));
    for (
      var attempt = 0;
      attempt < 8 && tester.getCenter(prepare).dy >= 800;
      attempt++
    ) {
      await tester.drag(find.byType(CustomScrollView), const Offset(0, -250));
      await tester.pumpAndSettle();
    }
    await tester.ensureVisible(prepare);
    expect(tester.widget<OutlinedButton>(prepare).onPressed, isNotNull);
    await tester.tap(prepare);
    await tester.pumpAndSettle();
    expect(find.text('Demo selection prepared'), findsOneWidget);
    expect(openedSelection?.offeringId, 'demo-offering-wagyu');
    expect(openedSelection?.isPlaceholder, isTrue);
    expect(openedSelection?.isValid, isTrue);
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

  testWidgets('event detail uses the verified catalogue id for ticket inventory', (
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
            eventId: _eventId,
          ),
          repository: repo,
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(repo.eventAvailabilityCalls, [_offeringId]);
    expect(repo.slotCalls, isEmpty);
    expect(find.byKey(const ValueKey('event-detail-hero')), findsOneWidget);
    expect(
      tester.getSize(find.byKey(const ValueKey('event-detail-hero'))).height,
      280,
    );
    expect(find.text('About this event'), findsOneWidget);
    expect(find.text('4 issued or held'), findsOneWidget);
    expect(find.text('16 remaining'), findsOneWidget);
    expect(
      find.byKey(const ValueKey('event-selection-prepare')),
      findsOneWidget,
    );
    expect(
      tester
          .widget<FilledButton>(
            find.byKey(const ValueKey('event-selection-prepare')),
          )
          .onPressed,
      isNotNull,
    );
  });

  testWidgets('event detail revalidates catalogue ticket inventory before handoff', (
    tester,
  ) async {
    final repo = _Repository(detail: _detail(kind: OfferingKind.event));
    CustomerSelectionHandoff? opened;
    await tester.pumpWidget(
      MaterialApp(
        routes: {
          CustomerDestination.selectionHandoff: (context) {
            opened =
                ModalRoute.of(context)!.settings.arguments!
                    as CustomerSelectionHandoff;
            return const Scaffold(body: Text('Event selection prepared'));
          },
        },
        home: OfferingDetailScreen(
          destination: const CustomerOfferingDestination(
            offeringId: _offeringId,
            businessId: _businessId,
            branchId: _branchId,
            type: DiscoverySelectionType.event,
          ),
          repository: repo,
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(repo.eventAvailabilityCalls, [_offeringId]);
    expect(find.text('16 remaining'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('event-selection-prepare')));
    await tester.pumpAndSettle();
    expect(find.text('Event selection prepared'), findsOneWidget);
    expect(opened?.offeringId, _offeringId);
    expect(opened?.eventId, _offeringId);
    expect(opened?.remainingCapacity, 16);
    expect(repo.eventAvailabilityCalls, [_offeringId, _offeringId]);
    expect(opened?.eventStartsAtRaw, '2027-02-01T10:00:00Z');
    expect(opened?.eventEndsAtRaw, '2027-02-01T12:00:00Z');
    expect(opened?.isValid, isTrue);
  });

  testWidgets('service handoff preserves selected available interval', (
    tester,
  ) async {
    final start = DateTime.parse('2027-01-05T10:00:00+01:00');
    final end = start.add(const Duration(minutes: 45));
    final repo = _Repository(
      detail: _detail(kind: OfferingKind.service),
      availability: [
        OfferingAvailability(
          id: '55555555-5555-4555-8555-555555555555',
          catalogueId: _offeringId,
          startsAt: start,
          endsAt: end,
          remaining: 4,
          startsAtRaw: start.toIso8601String(),
          endsAtRaw: end.toIso8601String(),
        ),
      ],
    );
    CustomerSelectionHandoff? opened;
    await tester.pumpWidget(
      MaterialApp(
        routes: {
          CustomerDestination.selectionHandoff: (context) {
            opened =
                ModalRoute.of(context)!.settings.arguments!
                    as CustomerSelectionHandoff;
            return const Scaffold(body: Text('Selection handoff opened'));
          },
        },
        home: OfferingDetailScreen(
          destination: const CustomerOfferingDestination(
            offeringId: _offeringId,
            businessId: _businessId,
            branchId: _branchId,
            type: DiscoverySelectionType.service,
          ),
          repository: repo,
        ),
      ),
    );
    await tester.pumpAndSettle();

    final prepare = find.byKey(const ValueKey('offering-selection-prepare'));
    await tester.ensureVisible(prepare);
    await tester.pumpAndSettle();
    await tester.tap(prepare);
    await tester.pumpAndSettle();

    final slotDay = find.byKey(
      ValueKey('availability-date-${start.year}-${start.month}-${start.day}'),
    );
    expect(slotDay, findsOneWidget);
    await tester.ensureVisible(slotDay);
    await tester.tap(slotDay);
    await tester.pumpAndSettle();
    expect(find.text('Pick a Date'), findsOneWidget);
    await tester.tap(
      find.byKey(const ValueKey('availability-calendar-continue-time')),
    );
    await tester.pumpAndSettle();
    expect(find.text('Choose a time'), findsOneWidget);
    await tester.tap(
      find.byKey(
        const ValueKey(
          'availability-time-slot-55555555-5555-4555-8555-555555555555',
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(
      find.byKey(const ValueKey('availability-calendar-confirm')),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(prepare);
    await tester.pumpAndSettle();
    expect(tester.widget<OutlinedButton>(prepare).onPressed, isNotNull);
    await tester.tap(prepare);
    await tester.pumpAndSettle();

    expect(find.text('Selection handoff opened'), findsOneWidget);
    expect(opened?.action, CustomerSelectionAction.serviceReservation);
    expect(opened?.offeringId, _offeringId);
    expect(opened?.branchId, _branchId);
    expect(opened?.slotId, '55555555-5555-4555-8555-555555555555');
    expect(opened?.remainingCapacity, 4);
    expect(opened?.startsAtRaw, start.toIso8601String());
    expect(opened?.endsAtRaw, end.toIso8601String());
    expect(opened?.priceMinor, '1250');
    expect(opened?.currency, 'NGN');
    expect(opened?.isValid, isTrue);
  });

  testWidgets('full and expired availability slots cannot be selected', (
    tester,
  ) async {
    final future = DateTime.now().add(const Duration(days: 2));
    final repo = _Repository(
      detail: _detail(kind: OfferingKind.service),
      availability: [
        OfferingAvailability(
          id: '55555555-5555-4555-8555-555555555555',
          catalogueId: _offeringId,
          startsAt: future,
          endsAt: future.add(const Duration(minutes: 30)),
          remaining: 0,
        ),
        OfferingAvailability(
          id: '66666666-6666-4666-8666-666666666666',
          catalogueId: _offeringId,
          startsAt: DateTime.now().subtract(const Duration(days: 1)),
          endsAt: DateTime.now().subtract(const Duration(hours: 23)),
          remaining: 3,
        ),
      ],
    );
    await tester.pumpWidget(
      MaterialApp(
        home: OfferingDetailScreen(
          destination: const CustomerOfferingDestination(
            offeringId: _offeringId,
            businessId: _businessId,
            branchId: _branchId,
            type: DiscoverySelectionType.service,
          ),
          repository: repo,
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    final prepare = find.byKey(const ValueKey('offering-selection-prepare'));
    await tester.ensureVisible(prepare);
    await tester.pumpAndSettle();
    expect(tester.widget<OutlinedButton>(prepare).onPressed, isNull);
    expect(find.textContaining('Full'), findsOneWidget);
    expect(find.textContaining('Expired'), findsOneWidget);
  });

  test('selection handoff rejects mixed real and demo identifiers', () {
    expect(
      const CustomerSelectionHandoff(
        action: CustomerSelectionAction.productOrder,
        businessId: _businessId,
        branchId: _branchId,
        venueName: 'Venue',
        offeringId: 'demo-offering-pizza',
        offeringName: 'Pizza',
        offeringType: DiscoverySelectionType.product,
      ).isValid,
      isFalse,
    );
  });

  testWidgets('event detail fits a compact screen with enlarged text', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(320, 640);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    final repo = _Repository(detail: _detail(kind: OfferingKind.event));
    await tester.pumpWidget(
      MaterialApp(
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context)
              .copyWith(textScaler: const TextScaler.linear(1.3)),
          child: child!,
        ),
        home: OfferingDetailScreen(
          destination: const CustomerOfferingDestination(
            offeringId: _offeringId,
            businessId: _businessId,
            branchId: _branchId,
            type: DiscoverySelectionType.event,
            eventId: _eventId,
          ),
          repository: repo,
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byKey(const ValueKey('event-detail-hero')), findsOneWidget);
    expect(
      find.byKey(const ValueKey('event-selection-prepare')),
      findsOneWidget,
    );
    expect(tester.takeException(), isNull);
  });

  testWidgets('availability calendar fits a compact enlarged-text viewport', (
    tester,
  ) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(320, 640);
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final startsAt = DateTime.now().add(const Duration(days: 8));
    final repo = _Repository(
      detail: _detail(kind: OfferingKind.service),
      availability: [
        OfferingAvailability(
          id: '55555555-5555-4555-8555-555555555555',
          catalogueId: _offeringId,
          startsAt: startsAt,
          endsAt: startsAt.add(const Duration(minutes: 45)),
          remaining: 2,
        ),
      ],
    );
    await tester.pumpWidget(
      MaterialApp(
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context)
              .copyWith(textScaler: const TextScaler.linear(1.3)),
          child: child!,
        ),
        home: OfferingDetailScreen(
          destination: const CustomerOfferingDestination(
            offeringId: _offeringId,
            businessId: _businessId,
            branchId: _branchId,
            type: DiscoverySelectionType.service,
          ),
          repository: repo,
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(tester.takeException(), isNull);
    final prepare = find.byKey(const ValueKey('offering-selection-prepare'));
    await tester.ensureVisible(prepare);
    await tester.pumpAndSettle();
    await tester.tap(prepare);
    await tester.pumpAndSettle();

    expect(find.text('Pick a Date'), findsOneWidget);
    expect(
      find.byKey(const ValueKey('availability-calendar-days')),
      findsOneWidget,
    );
    expect(tester.takeException(), isNull);
  });

  testWidgets('demo event can open its matching demo venue locally', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final repo = _Repository();
    CustomerVenueDestination? openedVenue;
    await tester.pumpWidget(
      MaterialApp(
        routes: {
          CustomerDestination.venueDetail: (context) {
            openedVenue =
                ModalRoute.of(context)!.settings.arguments!
                    as CustomerVenueDestination;
            return const Scaffold(body: Text('Venue destination opened'));
          },
        },
        home: OfferingDetailScreen(
          destination: const CustomerOfferingDestination(
            offeringId: 'demo-offering-jazz-event',
            businessId: 'demo-business-shiro-lagos',
            branchId: 'demo-venue-shiro-lagos',
            type: DiscoverySelectionType.event,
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
    final venueButton = find.byKey(const ValueKey('event-view-venue'));
    await tester.ensureVisible(venueButton);
    await tester.drag(find.byType(CustomScrollView), const Offset(0, -260));
    await tester.pumpAndSettle();
    await tester.tap(venueButton);
    await tester.pumpAndSettle();

    expect(find.text('Venue destination opened'), findsOneWidget);
    expect(openedVenue?.venueId, 'demo-venue-shiro-lagos');
    expect(openedVenue?.businessId, 'demo-business-shiro-lagos');
    expect(openedVenue?.isPlaceholder, isTrue);
    expect(repo.offeringDetailCalls, isEmpty);
    expect(repo.slotCalls, isEmpty);
    expect(repo.eventAvailabilityCalls, isEmpty);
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
      customerReservationEnabled: kind == OfferingKind.service,
      customerOrderEnabled: kind == OfferingKind.product,
    );

class _Repository extends CustomerDiscoveryRepository {
  _Repository({
    this.offerings = const [],
    this.detail,
    this.availability = const [],
  });
  final List<OfferingSummary> offerings;
  final OfferingDetail? detail;
  final List<OfferingAvailability> availability;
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
    return DiscoveryPage(items: availability, nextOffset: null);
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

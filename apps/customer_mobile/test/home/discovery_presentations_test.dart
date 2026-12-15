import 'package:faji_app/core/theme/faji_theme.dart';
import 'package:faji_app/features/home/data/models/discovery_presentations.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/presentation/widgets/discovery_media_image.dart';
import 'package:faji_app/features/home/presentation/widgets/offering_cards.dart';
import 'package:faji_app/features/home/presentation/widgets/venue_card.dart';
import 'package:faji_app/features/home/presentation/widgets/whats_on_card.dart';
import 'package:faji_app/features/wishlist/data/models/wishlist_item.dart';
import 'package:faji_app/features/wishlist/data/repositories/wishlist_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  group('contract-shaped presentation models', () {
    testWidgets('every What’s On card shares the persistent wishlist heart', (
      tester,
    ) async {
      SharedPreferences.setMockInitialValues({});
      final repository = WishlistRepository.instance
        ..clearAccount()
        ..bindDemoAccount('customer-hearts', enabled: true);
      var pending = Future<void>.value();
      for (final item in DiscoveryDemoPlaceholders.whatsOn) {
        var opened = false;
        var ctaOpened = false;
        Future<void> pumpCard({required bool saved}) async {
          await tester.pumpWidget(
            MaterialApp(
              home: Scaffold(
                body: Center(
                  child: WhatsOnCard(
                    item: item,
                    width: 320,
                    saved: saved,
                    onSaved: (_) => pending = repository.toggle(
                      WishlistItem.fromWhatsOn(item),
                    ),
                    onTap: () => opened = true,
                    onCtaPressed: () => ctaOpened = true,
                  ),
                ),
              ),
            ),
          );
          await tester.pumpAndSettle();
        }

        await pumpCard(saved: false);
        expect(find.text(item.title), findsOneWidget, reason: item.id);
        await tester.tap(find.byTooltip('Save item'));
        await pending;
        expect(repository.isSaved(item.id), isTrue, reason: item.id);
        await pumpCard(saved: true);
        await tester.tap(find.byTooltip('Remove from saved'));
        await pending;
        expect(repository.isSaved(item.id), isFalse, reason: item.id);
        await tester.tap(find.text(item.ctaText!));
        expect(ctaOpened, isTrue, reason: item.id);
        await tester.tap(find.text(item.title));
        expect(opened, isTrue, reason: item.id);
      }
      repository.clearAccount();
      await (await SharedPreferences.getInstance()).clear();
      expect(tester.takeException(), isNull);
    });

    testWidgets('every demo venue card exposes save, remove, and details', (
      tester,
    ) async {
      for (final item in DiscoveryDemoPlaceholders.venues) {
        var saved = false;
        DiscoverySelection? selected;
        Widget card({required bool isSaved}) => VenueCard(
          key: ValueKey('${item.summary.id}-$isSaved'),
          venue: item.summary,
          isPlaceholder: true,
          demoCategoryLabel: item.presentation.categoryLabel,
          demoImageAsset: item.presentation.imageAsset,
          demoCategoryIcon: item.presentation.categoryIcon,
          demoTagLabel: item.presentation.tagLabel,
          demoPriceLabel: item.presentation.priceLabel,
          demoStatusLabel: item.presentation.statusLabel,
          demoRatingLabel: item.presentation.ratingLabel,
          demoHealthScores: item.presentation.healthScores,
          saved: isSaved,
          onSaved: (value) => saved = value,
          onSelected: (value) => selected = value,
        );

        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: SingleChildScrollView(child: card(isSaved: false)),
            ),
          ),
        );
        expect(
          find.text(item.summary.name),
          findsOneWidget,
          reason: item.summary.id,
        );
        await tester.tap(
          find.byKey(ValueKey('venue-card-photo-${item.summary.id}')),
        );
        expect(
          selected?.id,
          item.summary.id,
          reason: 'card tap ${item.summary.id}',
        );
        await tester.tap(
          find.byKey(ValueKey('venue-save-action-${item.summary.id}')),
        );
        expect(saved, isTrue, reason: item.summary.id);

        saved = true;
        await tester.pumpWidget(
          MaterialApp(
            home: Scaffold(
              body: SingleChildScrollView(child: card(isSaved: true)),
            ),
          ),
        );
        await tester.tap(
          find.byKey(ValueKey('venue-save-action-${item.summary.id}')),
        );
        expect(saved, isFalse, reason: item.summary.id);
        await tester.tap(
          find.byKey(ValueKey('venue-view-details-${item.summary.id}')),
        );
        expect(selected?.id, item.summary.id, reason: item.summary.id);
        expect(
          selected?.businessId,
          item.summary.businessId,
          reason: item.summary.id,
        );
        expect(tester.takeException(), isNull, reason: item.summary.id);
      }
    });

    test('venue, business, branch, and offering identifiers stay distinct', () {
      const venue = VenueSummary(
        id: 'venue-uuid',
        businessId: 'business-uuid',
        businessName: 'Merchant name',
        name: 'Branch name',
        address: null,
        timezone: 'Africa/Lagos',
        summary: 'Venue summary',
        city: 'Lagos',
        publicPhone: null,
        latitude: null,
        longitude: null,
        distanceKm: null,
        rating: '4.65',
        reviewCount: 12,
      );
      const offering = OfferingSummary(
        id: 'catalogue-uuid',
        businessId: 'business-uuid',
        branchId: 'branch-uuid',
        businessName: 'Merchant name',
        branchName: 'Branch name',
        address: null,
        name: 'Offering name',
        description: null,
        kind: OfferingKind.product,
        priceMinor: '12345',
        currency: 'NGN',
      );

      expect(venue.id, 'venue-uuid');
      expect(venue.businessId, 'business-uuid');
      expect(venue.verifiedAverageRating, 4.65);
      expect(offering.id, 'catalogue-uuid');
      expect(offering.branchId, 'branch-uuid');
      expect(offering.businessId, 'business-uuid');
      expect(offering.kind, OfferingKind.product);
    });

    test('no-review venue aggregate does not become a zero-star review', () {
      final venue = _venue(rating: '0', reviewCount: 0);
      expect(venue.rating, '0');
      expect(venue.verifiedAverageRating, isNull);
      expect(
        _venue(rating: 'not-a-number', reviewCount: 2).verifiedAverageRating,
        isNull,
      );
      expect(
        _venue(rating: '5.1', reviewCount: 1).verifiedAverageRating,
        isNull,
      );
    });

    test('detail-only data remains separate from list summaries', () {
      final event = EventOfferingDetails(
        startsAt: _fixedStart,
        endsAt: _fixedEnd,
        maxGuests: 80,
      );
      const packageDetails = PackageOfferingDetails(
        pricingModel: PackagePricingModel.perGuest,
        minGuests: 2,
        maxGuests: 8,
        components: [
          PackageComponent(
            catalogueId: 'included-offering-id',
            name: 'Dinner',
            category: 'service',
            quantity: 1,
          ),
        ],
        addOns: [],
      );
      final detail = OfferingDetail(
        id: 'event-offering-id',
        businessId: 'business-id',
        branchId: 'branch-id',
        businessName: 'Merchant',
        branchName: 'Branch',
        address: null,
        name: 'Event',
        description: null,
        kind: OfferingKind.event,
        priceMinor: '0',
        currency: 'NGN',
        media: const [],
        event: event,
        package: null,
        customerReservationEnabled: false,
        customerOrderEnabled: false,
      );
      final summary = _offering();

      expect(summary, isNot(isA<OfferingDetail>()));
      expect(detail.event!.maxGuests, 80);
      expect(detail.package, isNull);
      expect(detail.customerReservationEnabled, isFalse);
      expect(packageDetails.minGuests, 2);
      expect(
        packageDetails.components.single.catalogueId,
        'included-offering-id',
      );
      expect(
        OfferingAvailability(
          id: 'slot-id',
          catalogueId: 'event-offering-id',
          startsAt: _fixedStart,
          endsAt: _fixedEnd,
          remaining: 4,
        ).remaining,
        4,
      );
    });

    test(
      'media accepts only absolute HTTPS URLs without embedded credentials',
      () {
        expect(
          _media('https://cdn.example.test/venue.jpg').isSafeHttpsUrl,
          isTrue,
        );
        expect(
          _media('http://cdn.example.test/venue.jpg').isSafeHttpsUrl,
          isFalse,
        );
        expect(
          _media('https://user:secret@cdn.example.test/a').isSafeHttpsUrl,
          isFalse,
        );
        expect(_media('not a URL').isSafeHttpsUrl, isFalse);
      },
    );
  });

  group('money presentation', () {
    test(
      'formats NGN and other supported currencies by minor-unit exponent',
      () {
        expect(
          MoneyPresentation.tryParse('123456', 'NGN')!.formatted,
          '₦1,234.56',
        );
        expect(
          MoneyPresentation.tryParse('123456', 'USD')!.formatted,
          r'$1,234.56',
        );
        expect(
          MoneyPresentation.tryParse('123456', 'EUR')!.formatted,
          '€1,234.56',
        );
        expect(
          MoneyPresentation.tryParse('123456', 'JPY')!.formatted,
          '¥123,456',
        );
        expect(
          MoneyPresentation.tryParse('123456', 'KWD')!.formatted,
          'KD123.456',
        );
      },
    );

    test(
      'preserves large minor-unit strings without floating-point rounding',
      () {
        const raw = '900719925474099312345';
        final money = MoneyPresentation.tryParse(raw, 'USD')!;
        expect(money.minorUnits, raw);
        expect(money.formatted, r'$9,007,199,254,740,993,123.45');
      },
    );

    test('distinguishes free prices from missing and malformed values', () {
      final free = MoneyPresentation.tryParse('0', 'NGN')!;
      expect(free.formatted, 'Free');
      expect(MoneyPresentation.tryParse(null, 'NGN'), isNull);
      expect(MoneyPresentation.tryParse('100', null), isNull);
      expect(MoneyPresentation.tryParse('-100', 'NGN'), isNull);
      expect(MoneyPresentation.tryParse('01', 'NGN'), isNull);
      expect(MoneyPresentation.tryParse('100', 'ZZZ'), isNull);
    });
  });

  group('discovery card widgets', () {
    testWidgets(
      'venue card uses summary data and omits absent rating and price',
      (tester) async {
        await _pump(
          tester,
          VenueCard(venue: _venue(rating: '0', reviewCount: 0)),
        );

        expect(find.text('Branch name'), findsOneWidget);
        expect(find.text('Merchant name'), findsNothing);
        expect(find.text('Lagos'), findsOneWidget);
        expect(find.text('Venue summary'), findsNothing);
        expect(find.byIcon(Icons.star_rounded), findsNothing);
        expect(find.textContaining('Free'), findsNothing);
        expect(find.text('Book'), findsNothing);
        expect(find.byType(IconButton), findsNothing);
        expect(find.byType(DiscoveryMediaImage), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );

    testWidgets('demo venue price sits with the name above the action row', (
      tester,
    ) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await _pump(
        tester,
        Padding(
          padding: const EdgeInsets.symmetric(horizontal: 20),
          child: VenueCard(
            venue: _venue(rating: '0', reviewCount: 0),
            isPlaceholder: true,
            demoTagLabel: 'Fine Dining',
            demoRatingLabel: 'Demo rating · 4.8',
            demoPriceLabel: '₦25,000+',
            demoHealthScores: const [92, 80, 70],
            onSelected: (_) {},
          ),
        ),
      );

      expect(find.text('Resp.'), findsOneWidget);
      expect(find.text('Satis.'), findsOneWidget);
      expect(find.text('Qual.'), findsOneWidget);
      expect(find.text('Fine Dining'), findsOneWidget);
      expect(find.text('DEMO ONLY'), findsNothing);
      expect(find.text('Book'), findsOneWidget);
      expect(find.text('₦25,000+'), findsOneWidget);
      expect(find.byIcon(Icons.info_outline_rounded), findsOneWidget);
      expect(
        find.byKey(const ValueKey('venue-demo-health-information')),
        findsNothing,
      );
      expect(
        tester.getCenter(find.text('Resp.')).dy,
        closeTo(tester.getCenter(find.text('Book')).dy, 1),
      );
      expect(
        tester.getCenter(find.text('Qual.')).dy,
        closeTo(tester.getCenter(find.text('Book')).dy, 1),
      );
      expect(
        tester.getCenter(find.text('₦25,000+').first).dy,
        lessThan(tester.getCenter(find.text('Book')).dy),
      );
      expect(tester.takeException(), isNull);
    });

    testWidgets(
      'venue card selection carries venue and business IDs separately',
      (tester) async {
        DiscoverySelection? selected;
        await _pump(
          tester,
          VenueCard(
            venue: _venue(rating: '4.8', reviewCount: 6),
            onSelected: (value) => selected = value,
          ),
        );
        expect(find.text('4.8'), findsOneWidget);
        expect(find.text('(6)'), findsNothing);
        await tester.tap(
          find.byKey(const ValueKey('venue-view-details-venue-id')),
        );
        expect(selected?.type, DiscoverySelectionType.venue);
        expect(selected?.id, 'venue-id');
        expect(selected?.businessId, 'business-id');
        expect(selected?.branchId, isNull);
      },
    );

    testWidgets(
      'product and service cards render distinct API kinds and selection',
      (tester) async {
        DiscoverySelection? selection;
        await _pump(
          tester,
          ProductCard(
            offering: _offering(kind: OfferingKind.product),
            onSelected: (value) => selection = value,
          ),
        );
        expect(find.text('Product'), findsOneWidget);
        expect(find.text('₦123.45'), findsOneWidget);
        await tester.tap(find.byKey(const ValueKey('offering-view-details')));
        expect(selection?.type, DiscoverySelectionType.product);
        expect(selection?.id, 'offering-id');
        expect(selection?.branchId, 'branch-id');

        await _pump(
          tester,
          ServiceCard(offering: _offering(kind: OfferingKind.service)),
        );
        expect(find.text('Service'), findsOneWidget);
        expect(find.text('Add to Cart'), findsNothing);
        expect(find.text('Book'), findsNothing);
      },
    );

    testWidgets('event card shows only supplied event details and selection', (
      tester,
    ) async {
      DiscoverySelection? selection;
      await _pump(
        tester,
        EventPreviewCard(
          offering: _offering(kind: OfferingKind.event),
          event: EventOfferingDetails(
            startsAt: _fixedStart,
            endsAt: _fixedEnd,
            maxGuests: 80,
          ),
          availability: OfferingAvailability(
            id: 'slot-id',
            catalogueId: 'offering-id',
            startsAt: _fixedStart,
            endsAt: _fixedEnd,
            remaining: 4,
          ),
          onSelected: (value) => selection = value,
        ),
      );
      expect(find.textContaining('Capacity: 80'), findsOneWidget);
      expect(
        find.textContaining('4 available in this time slot'),
        findsOneWidget,
      );
      expect(find.textContaining('going'), findsNothing);
      expect(find.textContaining('joined'), findsNothing);
      await tester.tap(find.byKey(const ValueKey('offering-view-details')));
      expect(selection?.type, DiscoverySelectionType.event);
      expect(selection?.id, 'offering-id');
    });

    testWidgets(
      'package card uses supplied inclusions and pricing model without totals',
      (tester) async {
        await _pump(
          tester,
          PackagePreviewCard(
            offering: _offering(kind: OfferingKind.package),
            packageDetails: const PackageOfferingDetails(
              pricingModel: PackagePricingModel.perGroup,
              minGuests: 2,
              maxGuests: 6,
              components: [
                PackageComponent(
                  catalogueId: 'dinner-id',
                  name: 'Dinner',
                  category: 'service',
                  quantity: 1,
                ),
              ],
              addOns: [],
            ),
          ),
        );
        expect(find.text('Package'), findsOneWidget);
        expect(find.text('Price per group'), findsOneWidget);
        expect(find.text('2–6 guests'), findsOneWidget);
        expect(find.text('1 × Dinner'), findsOneWidget);
        expect(find.textContaining('total'), findsNothing);
        expect(find.text('Book Now'), findsNothing);
      },
    );

    testWidgets(
      'unsupported currency hides price; long text scales without overflow',
      (tester) async {
        tester.view.physicalSize = const Size(320, 640);
        tester.view.devicePixelRatio = 1;
        addTearDown(tester.view.resetPhysicalSize);
        addTearDown(tester.view.resetDevicePixelRatio);
        await tester.pumpWidget(
          MaterialApp(
            theme: FajiTheme.light,
            builder: (context, child) => MediaQuery(
              data: MediaQuery.of(context)
                  .copyWith(textScaler: const TextScaler.linear(1.8)),
              child: child!,
            ),
            home: Scaffold(
              body: SingleChildScrollView(
                child: ProductCard(
                  offering: _offering(
                    kind: OfferingKind.product,
                    name: 'A very long product name designed to wrap across a compact phone screen',
                    description: 'A long description that should remain readable when the system text is enlarged and the screen is narrow.',
                    currency: 'ZZZ',
                  ),
                ),
              ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(find.text('Price unavailable'), findsOneWidget);
        expect(tester.takeException(), isNull);
      },
    );
  });
}

final _fixedStart = DateTime.utc(2026, 6, 1, 18);
final _fixedEnd = DateTime.utc(2026, 6, 1, 20);

VenueSummary _venue({required String rating, required int reviewCount}) =>
    VenueSummary(
      id: 'venue-id',
      businessId: 'business-id',
      businessName: 'Merchant name',
      name: 'Branch name',
      address: null,
      timezone: 'Africa/Lagos',
      summary: 'Venue summary',
      city: 'Lagos',
      publicPhone: null,
      latitude: null,
      longitude: null,
      distanceKm: null,
      rating: rating,
      reviewCount: reviewCount,
    );

OfferingSummary _offering({
  OfferingKind kind = OfferingKind.product,
  String name = 'Offering name',
  String? description = 'Offering description',
  String currency = 'NGN',
}) => OfferingSummary(
  id: 'offering-id',
  businessId: 'business-id',
  branchId: 'branch-id',
  businessName: 'Merchant name',
  branchName: 'Branch name',
  address: null,
  name: name,
  description: description,
  kind: kind,
  priceMinor: '12345',
  currency: currency,
);

DiscoveryMedia _media(String url) =>
    DiscoveryMedia(id: 'media-id', url: url, alt: 'Venue photo', position: 0);

Future<void> _pump(WidgetTester tester, Widget child) async {
  await tester.pumpWidget(
    MaterialApp(
      theme: FajiTheme.light,
      home: Scaffold(body: child),
    ),
  );
  await tester.pumpAndSettle();
}

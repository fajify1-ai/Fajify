import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/data/models/discovery_presentations.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test(
    'central demo venues use typed backend-shaped detail and review models',
    () {
    expect(DiscoveryDemoPlaceholders.venues, hasLength(12));
      expect(
        DiscoveryDemoPlaceholders.venues.map((venue) => venue.summary.name),
        containsAll([
          'Shiro Lagos',
          'Landmark Beach',
          'Filmhouse Cinemas',
          'Muri Okunola Park',
          'Nok by Alara',
          'Hard Rock Cafe',
          'Silverbird Cinemas',
          'Ilashe Beach Resort',
          'The Island Club',
          'Sky Bar Lagos',
          "Domino's Pizza",
        ]),
      );
      for (final record in DiscoveryDemoPlaceholders.venues) {
        expect(record.isPlaceholder, isTrue);
        expect(record.summary.id, startsWith('demo-venue-'));
        expect(record.presentation.priceLabel, isNot(startsWith('Demo · ')));
        expect(record.presentation.statusLabel, isNot(startsWith('Demo · ')));
        expect(record.presentation.ratingLabel, isNot(startsWith('Demo rating · ')));
        expect(record.summary.businessId, startsWith('demo-business-'));
        expect(record.detail.id, record.summary.id);
        expect(record.detail.businessId, record.summary.businessId);
        expect(record.detail.media, isNotEmpty);
        expect(record.detail.hours, isA<List<VenueHours>>());
        expect(record.detail.publicPhone, isNull);
        expect(
          record.detail.media.every(
            (media) =>
                media.assetPath?.startsWith('assets/home_images/') == true &&
                media.url.isEmpty,
          ),
          isTrue,
        );
        expect(record.reviews, everyElement(isA<VenueReview>()));
      }
    },
  );

  test('central demo inventory covers supported offering kinds and typed availability', () {
    final kinds = DiscoveryDemoPlaceholders.offerings
        .map((record) => record.summary.kind)
        .toSet();
    expect(kinds, {
      OfferingKind.product,
      OfferingKind.service,
      OfferingKind.event,
      OfferingKind.package,
    });
    for (final record in DiscoveryDemoPlaceholders.offerings) {
      expect(record.isPlaceholder, isTrue);
      expect(record.summary.id, startsWith('demo-offering-'));
      expect(record.detail.id, record.summary.id);
      expect(record.summary.priceMinor, matches(RegExp(r'^\d+$')));
      expect(record.summary.currency, 'NGN');
      expect(record.detail.customerOrderEnabled, isFalse);
      expect(record.detail.customerReservationEnabled, isFalse);
      if (record.summary.kind == OfferingKind.event) {
        expect(record.availability, isEmpty);
        expect(record.eventAvailability, isA<EventAvailability>());
      } else {
        expect(record.availability, isNotEmpty);
      }
    }
    final event = DiscoveryDemoPlaceholders.offerings.firstWhere(
      (record) => record.summary.kind == OfferingKind.event,
    );
    expect(event.detail.event, isA<EventOfferingDetails>());
    expect(event.eventAvailability, isA<EventAvailability>());
    final package = DiscoveryDemoPlaceholders.offerings.firstWhere(
      (record) => record.summary.kind == OfferingKind.package,
    );
    expect(package.detail.package, isA<PackageOfferingDetails>());
  });

  test('demo gate requires explicit opt-in and excludes release mode', () {
    expect(
      const DiscoveryDemoConfiguration(requestedEnabled: false).isEnabled,
      isFalse,
    );
    expect(
      const DiscoveryDemoConfiguration(requestedEnabled: true).isEnabled,
      isTrue,
    );
  });

  test('demo ID namespace is centrally recognizable', () {
    expect(
      DiscoveryDemoPlaceholders.isPlaceholderId('demo-venue-shiro-lagos'),
      isTrue,
    );
    expect(
      DiscoveryDemoPlaceholders.isPlaceholderId(
        '11111111-1111-4111-8111-111111111111',
      ),
      isFalse,
    );
  });

  test('Figma promotional and billboard content uses all local references', () {
    expect(DiscoveryDemoPlaceholders.promotions, hasLength(4));
    expect(
      DiscoveryDemoPlaceholders.promotions.map((promo) => promo.eyebrow),
      [
        'Limited spots tonight',
        '12 rooftops available now',
        'This weekend · Lekki & VI',
        'New on fajify',
      ],
    );
    expect(
      DiscoveryDemoPlaceholders.promotions.map((promo) => promo.ctaText),
      ['Claim Offer', 'Browse Rooftops', 'Get Day Pass', 'Plan For Me →'],
    );
    expect(
      DiscoveryDemoPlaceholders.promotions.map((promo) => promo.title),
      [
        'Get 20% off your next reservation',
        'Book a table with the best city views',
        'Beach clubs open — passes from ₦5,000',
        'Plan your night out in under 2 minutes',
      ],
    );
    expect(DiscoveryDemoPlaceholders.whatsOn, hasLength(6));
    expect(
      DiscoveryDemoPlaceholders.promotions.every(
        (promo) =>
            promo.id.startsWith('demo-') &&
            promo.imagePath.startsWith('assets/home_images/'),
      ),
      isTrue,
    );
    expect(
      DiscoveryDemoPlaceholders.whatsOn.every(
        (item) =>
            item.id.startsWith('demo-') &&
            item.image.startsWith('assets/home_images/') &&
            item.isDevelopmentDemo,
      ),
      isTrue,
    );
  });
}

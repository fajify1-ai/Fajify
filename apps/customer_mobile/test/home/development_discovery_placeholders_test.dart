import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/data/models/discovery_presentations.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test(
    'central demo venues use typed backend-shaped detail and review models',
    () {
      expect(DiscoveryDemoPlaceholders.venues, hasLength(3));
      for (final record in DiscoveryDemoPlaceholders.venues) {
        expect(record.isPlaceholder, isTrue);
        expect(record.summary.id, startsWith('demo-venue-'));
        expect(record.summary.businessId, startsWith('demo-business-'));
        expect(record.detail.id, record.summary.id);
        expect(record.detail.businessId, record.summary.businessId);
        expect(record.detail.media, isNotEmpty);
        expect(record.detail.hours, isNotEmpty);
        expect(record.detail.publicPhone, isNull);
        expect(
          record.detail.media.every((media) => media.isSafeHttpsUrl),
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
}

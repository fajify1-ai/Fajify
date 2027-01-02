import 'dart:convert';

import 'package:faji_app/features/home/data/models/discovery_presentations.dart';
import 'package:faji_app/features/home/data/models/home_discovery_query.dart';
import 'package:faji_app/features/home/data/repositories/home_business_repository.dart';
import 'package:faji_flutter_api_client/faji_flutter_api_client.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

void main() {
  test('venue list uses only q/location and typed pagination', () async {
    late http.Request request;
    final repository = _repository((value) async {
      request = value;
      return _json({
        'items': [_venueJson(id: 'venue-a')],
        'nextOffset': 20,
      });
    });

    final page = await repository.loadHomeVenuePage(
      query: const HomeDiscoveryQuery(
        q: 'coffee & tea',
        location: 'Victoria Island',
      ),
      limit: 20,
    );
    expect(request.url.path, '/api/v1/discovery/venues');
    expect(request.url.queryParameters, {
      'q': 'coffee & tea',
      'location': 'Victoria Island',
      'limit': '20',
      'offset': '0',
    });
    expect(page.items.single.id, 'venue-a');
    expect(page.items.single.businessId, 'business-a');
    expect(page.nextOffset, 20);
  });

  test('venue search combines server category, name and location', () async {
    late http.Request request;
    final repository = _repository((value) async {
      request = value;
      return _json({'items': [], 'nextOffset': null});
    });
    final page = await repository.loadHomeVenuePage(query: const HomeDiscoveryQuery(
      q: 'restaurant', location: 'Lekki', category: OfferingKind.product,
    ));
    expect(request.url.queryParameters, {
      'q': 'restaurant', 'location': 'Lekki', 'category': 'product',
      'limit': '20', 'offset': '0',
    });
    expect(page.items, isEmpty);
  });

  test('published venue covers resolve without extra discovery requests', () async {
    const id = '11111111-1111-4111-8111-111111111111';
    const path = '/api/v1/discovery/venues/$id/cover';
    var requests = 0;
    final repository = _repository((request) async {
      requests++;
      return _json({
        'items': [
          {..._venueJson(id: id), 'cover': {'url': path, 'alt': 'Dining room'}},
          {
            ..._venueJson(id: 'venue-b'),
            'cover': {'url': 'https://cdn.fajify.com/photo.jpg', 'alt': ''},
          },
          {..._venueJson(id: 'venue-c'), 'cover': null},
          _venueJson(id: 'venue-d'),
        ],
        'nextOffset': null,
      });
    });
    final page = await repository.loadHomeVenuePage();
    expect(requests, 1);
    expect(page.items[0].cover?.url, 'https://api.fajify.com$path');
    expect(page.items[0].cover?.alt, 'Dining room');
    expect(page.items[1].cover?.url, 'https://cdn.fajify.com/photo.jpg');
    expect(page.items[2].cover, isNull);
    expect(page.items[3].cover, isNull);
  });

  test('unsafe or malformed optional covers do not hide valid venues', () async {
    final covers = <Object?>[
      {'url': '//untrusted.example.test/photo.jpg', 'alt': ''},
      {'url': '/api/v1/discovery/venues/other/cover', 'alt': ''},
      {'url': 'http://cdn.fajify.com/photo.jpg', 'alt': ''},
      {'url': 'https://user:password@cdn.fajify.com/photo.jpg', 'alt': ''},
      {'url': 'https://cdn.fajify.com/photo.jpg', 'alt': 5},
      'unexpected cover',
    ];
    final repository = _repository((_) async => _json({
      'items': [
        for (var i = 0; i < covers.length; i++)
          {..._venueJson(id: 'venue-$i'), 'cover': covers[i]},
      ],
      'nextOffset': null,
    }));
    final page = await repository.loadHomeVenuePage();
    expect(page.items, hasLength(covers.length));
    expect(page.items.every((venue) => venue.cover == null), isTrue);
  });

  test(
    'venue detail, media, weekly hours and reviews decode separately',
    () async {
      final repository = _repository((request) async {
        if (request.url.path.endsWith('/reviews')) {
          return _json({
            'items': [
              {
                'id': 'review-a',
                'rating': 5,
                'body': 'Lovely',
                'createdAt': '2026-01-02T11:00:00+01:00',
                'author': 'Verified customer',
              },
            ],
            'nextOffset': null,
          });
        }
        final venue = _venueJson(id: 'venue-a')
          ..addAll({
            'media': [
              {
                'id': 'media-a',
                'url': 'https://cdn.fajify.com/venue.jpg',
                'alt': 'Dining room',
                'position': 0,
              },
            ],
            'cover': {
              'url': '/api/v1/discovery/venues/venue-a/cover',
              'alt': 'Published cover',
            },
            'hours': [
              {'weekday': 1, 'opensMinute': 540, 'closesMinute': 1320},
            ],
          });
        return _json(venue);
      });

      final detail = await repository.loadVenue('venue-a');
      expect(detail.id, 'venue-a');
      expect(detail.media.single.alt, 'Dining room');
      expect(detail.cover?.url, 'https://api.fajify.com/api/v1/discovery/venues/venue-a/cover');
      expect(detail.hours.single.closesMinute, 1320);
      final reviews = await repository.loadVenueReviews('venue-a');
      expect(reviews.items.single.createdAt, '2026-01-02T11:00:00+01:00');
      expect(reviews.items.single.author, 'Verified customer');
    },
  );

  test(
    'categories remain offering taxonomy and offerings retain stable IDs',
    () async {
      final repository = _repository((request) async {
        if (request.url.path.endsWith('/categories')) {
          return _json({
            'items': [
              {'id': 'product', 'name': 'Products'},
              {'id': 'event', 'name': 'Events'},
            ],
          });
        }
        return _json({
          'items': [_offeringJson(id: 'catalogue-a')],
          'nextOffset': null,
        });
      });

      final categories = await repository.loadCategories();
      expect(categories.map((item) => item.id), [
        OfferingKind.product,
        OfferingKind.event,
      ]);
      final page = await repository.loadOfferings(
        query: const HomeDiscoveryQuery(q: 'meal', location: 'Ikoyi'),
        category: OfferingKind.product,
        branchId: 'branch-a',
      );
      expect(page.items.single.id, 'catalogue-a');
      expect(page.items.single.businessId, 'business-a');
      expect(page.items.single.branchId, 'branch-a');
      expect(page.items.single.priceMinor, '900719925474099312345');
    },
  );

  test(
    'offering detail decodes event and package only from detail payload',
    () async {
      final repository = _repository(
        (_) async => _json({
          ..._offeringJson(id: 'catalogue-event', category: 'event'),
          'media': [],
          'event': {
            'startsAt': '2026-08-01T18:00:00+01:00',
            'endsAt': '2026-08-01T21:00:00+01:00',
            'maxGuests': 90,
          },
          'package': null,
          'customerReservationEnabled': false,
          'customerOrderEnabled': false,
        }),
      );
      final event = await repository.loadOffering('catalogue-event');
      expect(event.event!.startsAtRaw, '2026-08-01T18:00:00+01:00');
      expect(event.event!.maxGuests, 90);

      final packageRepository = _repository(
        (_) async => _json({
          ..._offeringJson(id: 'catalogue-package', category: 'package'),
          'media': [],
          'event': null,
          'package': {
            'pricingModel': 'per_guest',
            'minGuests': 2,
            'maxGuests': 10,
            'components': [
              {
                'catalogueId': 'catalogue-item',
                'name': 'Lunch',
                'category': 'product',
                'quantity': 2,
              },
            ],
            'addOns': [],
          },
          'customerReservationEnabled': false,
          'customerOrderEnabled': false,
        }),
      );
      final package = await packageRepository.loadOffering('catalogue-package');
      expect(package.package!.pricingModel, PackagePricingModel.perGuest);
      expect(package.package!.components.single.catalogueId, 'catalogue-item');
    },
  );

  test(
    'offering and event availability use their documented response shapes',
    () async {
      final repository = _repository((request) async {
        if (request.url.path.contains('/events/')) {
          return _json({
            'data': {
              'capacity': 100,
              'issued': 25,
              'held': 5,
              'remaining': 70,
              'startsAt': '2026-08-01T17:00:00Z',
              'endsAt': '2026-08-01T20:00:00Z',
            },
          });
        }
        return _json({
          'items': [
            {
              'id': 'slot-a',
              'catalogueId': 'catalogue-a',
              'startsAt': '2026-08-01T17:00:00Z',
              'endsAt': '2026-08-01T18:00:00Z',
              'remaining': 3,
            },
          ],
          'nextOffset': null,
        });
      });
      final slots = await repository.loadOfferingAvailability('catalogue-a');
      expect(slots.items.single.startsAtRaw, '2026-08-01T17:00:00Z');
      expect(slots.items.single.remaining, 3);
      final event = await repository.loadEventAvailability('event-a');
      expect(event.remaining, 70);
      expect(event.startsAtRaw, '2026-08-01T17:00:00Z');
    },
  );

  test(
    'invalid pagination, unknown enums and missing required fields fail safely',
    () async {
      final invalidPage = _repository(
        (_) async => _json({
          'items': [_venueJson(id: 'venue-a')],
          'nextOffset': 0,
        }),
      );
      await expectLater(
        invalidPage.loadHomeVenuePage(),
        throwsA(
          isA<ApiFailure>().having(
            (failure) => failure.code,
            'code',
            'INVALID_NEXT_OFFSET',
          ),
        ),
      );

      final unknown = _repository(
        (_) async => _json({
          'items': [_offeringJson(id: 'catalogue-a', category: 'unknown-kind')],
          'nextOffset': null,
        }),
      );
      await expectLater(
        unknown.loadOfferings(),
        throwsA(
          isA<ApiFailure>().having(
            (failure) => failure.kind,
            'kind',
            ApiFailureKind.invalidResponse,
          ),
        ),
      );

      final missing = _repository(
        (_) async => _json({
          'items': [
            {'id': 'venue-a'},
          ],
          'nextOffset': null,
        }),
      );
      await expectLater(
        missing.loadHomeVenuePage(),
        throwsA(
          isA<ApiFailure>().having(
            (failure) => failure.kind,
            'kind',
            ApiFailureKind.invalidResponse,
          ),
        ),
      );
    },
  );

  test(
    'duplicate records within a page are deduplicated by stable ID',
    () async {
      final repository = _repository(
        (_) async => _json({
          'items': [_venueJson(id: 'venue-a'), _venueJson(id: 'venue-a')],
          'nextOffset': null,
        }),
      );
      expect((await repository.loadHomeVenuePage()).items, hasLength(1));
    },
  );

  test(
    'demo identifiers are rejected before any live discovery request',
    () async {
      final requests = <http.Request>[];
      final repository = _repository((request) async {
        requests.add(request);
        return _json({'items': [], 'nextOffset': null});
      });
      final attempts = <Future<Object?>>[
        repository.loadVenue('demo-venue-shiro-lagos'),
        repository.loadVenueReviews('demo-venue-shiro-lagos'),
        repository.loadOfferings(branchId: 'demo-venue-shiro-lagos'),
        repository.loadOffering('demo-offering-wagyu'),
        repository.loadOfferingAvailability('demo-offering-wagyu'),
        repository.loadEventAvailability('demo-event-jazz'),
      ];
      for (final attempt in attempts) {
        await expectLater(
          attempt,
          throwsA(
            isA<ApiFailure>().having(
              (failure) => failure.code,
              'code',
              'DEMO_ID_NOT_ALLOWED',
            ),
          ),
        );
      }
      expect(requests, isEmpty);
    },
  );
}

HomeBusinessRepository _repository(
  Future<http.Response> Function(http.Request) handler,
) => HomeBusinessRepository(
  baseUrl: 'https://api.fajify.com',
  client: PublicApiClient(
    baseUrl: 'https://api.fajify.com',
    client: MockClient(handler),
  ),
);

http.Response _json(Object value) => http.Response(
  _encode(value),
  200,
  headers: {'content-type': 'application/json'},
);

String _encode(Object value) => const JsonEncoder().convert(value);

Map<String, Object?> _venueJson({required String id}) => {
  'id': id,
  'businessId': 'business-a',
  'businessName': 'Fajify Merchant',
  'name': 'A Venue',
  'address': null,
  'timezone': 'Africa/Lagos',
  'summary': 'Venue summary',
  'city': 'Lagos',
  'publicPhone': null,
  'latitude': null,
  'longitude': null,
  'distanceKm': null,
  'rating': '0',
  'reviewCount': 0,
};

Map<String, Object?> _offeringJson({
  required String id,
  String category = 'product',
}) => {
  'id': id,
  'businessId': 'business-a',
  'branchId': 'branch-a',
  'businessName': 'Fajify Merchant',
  'branchName': 'Victoria Island',
  'address': null,
  'name': 'Offering',
  'description': null,
  'category': category,
  'priceMinor': '900719925474099312345',
  'currency': 'NGN',
};

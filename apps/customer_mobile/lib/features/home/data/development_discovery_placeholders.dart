import 'package:flutter/foundation.dart';

import 'models/discovery_presentations.dart';

/// Build-time gate for demonstration discovery records.
///
/// Run a development build with `--dart-define=FAJIFY_DISCOVERY_DEMO=true`.
/// Release builds always report disabled, even if the define is supplied.
@immutable
class DiscoveryDemoConfiguration {
  const DiscoveryDemoConfiguration({required this.requestedEnabled});

  static const development = DiscoveryDemoConfiguration(
    requestedEnabled: bool.fromEnvironment(
      'FAJIFY_DISCOVERY_DEMO',
      defaultValue: false,
    ),
  );

  /// Injectable only so tests can exercise both enabled and disabled paths.
  final bool requestedEnabled;

  bool get isEnabled => kDebugMode && requestedEnabled;
}

/// Fields that exist only to present the visual design remain separate from
/// the response-shaped VenueSummary and VenueDetail objects below.
@immutable
class DiscoveryDemoVenuePresentation {
  const DiscoveryDemoVenuePresentation({required this.categoryLabel});

  final String categoryLabel;
}

@immutable
class DiscoveryDemoVenue {
  const DiscoveryDemoVenue({
    required this.summary,
    required this.detail,
    required this.reviews,
    required this.presentation,
  });

  final VenueSummary summary;
  final VenueDetail detail;
  final List<VenueReview> reviews;
  final DiscoveryDemoVenuePresentation presentation;

  bool get isPlaceholder => true;
}

@immutable
class DiscoveryDemoOffering {
  const DiscoveryDemoOffering({
    required this.summary,
    required this.detail,
    required this.availability,
    this.eventAvailability,
    this.menuCategory,
  });

  final OfferingSummary summary;
  final OfferingDetail detail;
  final List<OfferingAvailability> availability;
  final EventAvailability? eventAvailability;

  /// Local Figma presentation label; never sent as a backend category.
  final String? menuCategory;

  bool get isPlaceholder => true;
}

/// Centralized, schema-shaped demonstration records sourced from image and
/// content references in the extracted Figma Make project. The identifiers
/// intentionally use `demo-` strings (not UUIDs), so they cannot pass to live
/// resource routes that require backend UUIDs.
abstract final class DiscoveryDemoPlaceholders {
  static bool isPlaceholderId(String id) => id.startsWith('demo-');

  static const _restaurantGallery = <DiscoveryMedia>[
    DiscoveryMedia(
      id: 'demo-media-shiro-1',
      url: 'https://images.unsplash.com/photo-1414235077428-338989a2e8c0?w=860&h=520&fit=crop&auto=format',
      alt: 'Restaurant dining room demonstration image',
      position: 0,
    ),
    DiscoveryMedia(
      id: 'demo-media-shiro-2',
      url: 'https://images.unsplash.com/photo-1559339352-11d035aa65de?w=800&h=520&fit=crop&auto=format',
      alt: 'Restaurant interior demonstration image',
      position: 1,
    ),
    DiscoveryMedia(
      id: 'demo-media-shiro-3',
      url: 'https://images.unsplash.com/photo-1517248135467-4c7edcad34c4?w=800&h=520&fit=crop&auto=format',
      alt: 'Restaurant table demonstration image',
      position: 2,
    ),
  ];

  static const _beachGallery = <DiscoveryMedia>[
    DiscoveryMedia(
      id: 'demo-media-landmark-1',
      url: 'https://images.unsplash.com/photo-1507525428034-b723cf961d3e?w=860&h=520&fit=crop&auto=format',
      alt: 'Beach demonstration image',
      position: 0,
    ),
    DiscoveryMedia(
      id: 'demo-media-landmark-2',
      url: 'https://images.unsplash.com/photo-1540541338287-41700207dee6?w=800&h=520&fit=crop&auto=format',
      alt: 'Leisure resort demonstration image',
      position: 1,
    ),
  ];

  static const _parkGallery = <DiscoveryMedia>[
    DiscoveryMedia(
      id: 'demo-media-park-1',
      url: 'https://images.unsplash.com/photo-1566073771259-6a8506099945?w=860&h=520&fit=crop&auto=format',
      alt: 'Outdoor leisure demonstration image',
      position: 0,
    ),
  ];

  static final venues = List<DiscoveryDemoVenue>.unmodifiable([
    _venue(
      id: 'demo-venue-shiro-lagos',
      businessId: 'demo-business-shiro-lagos',
      businessName: 'Shiro Restaurant',
      name: 'Shiro Restaurant',
      address: 'Victoria Island',
      city: 'Lagos',
      summary: 'A contemporary dining experience in Lagos.',
      rating: '4.8',
      hours: const [
        VenueHours(weekday: 1, opensMinute: 720, closesMinute: 1260),
        VenueHours(weekday: 2, opensMinute: 720, closesMinute: 1260),
        VenueHours(weekday: 3, opensMinute: 720, closesMinute: 1260),
        VenueHours(weekday: 4, opensMinute: 720, closesMinute: 1260),
        VenueHours(weekday: 5, opensMinute: 720, closesMinute: 1320),
        VenueHours(weekday: 6, opensMinute: 720, closesMinute: 1320),
      ],
      media: _restaurantGallery,
      categoryLabel: 'Restaurant',
      reviews: const [
        VenueReview(
          id: 'demo-review-shiro-1',
          rating: 5,
          body: 'A welcoming atmosphere and a memorable meal.',
          createdAt: '2026-08-12T18:00:00Z',
          author: 'Demo customer',
        ),
        VenueReview(
          id: 'demo-review-shiro-2',
          rating: 4,
          body: 'Lovely setting for dinner.',
          createdAt: '2026-07-26T18:00:00Z',
          author: 'Demo customer',
        ),
      ],
    ),
    _venue(
      id: 'demo-venue-landmark-beach',
      businessId: 'demo-business-landmark-beach',
      businessName: 'Landmark Beach',
      name: 'Landmark Beach',
      address: 'Water Corporation Road, Oniru',
      city: 'Lagos',
      summary: 'A beach and leisure destination by the Lagos shoreline.',
      rating: '4.7',
      hours: const [
        VenueHours(weekday: 1, opensMinute: 540, closesMinute: 1080),
        VenueHours(weekday: 2, opensMinute: 540, closesMinute: 1080),
        VenueHours(weekday: 3, opensMinute: 540, closesMinute: 1080),
        VenueHours(weekday: 4, opensMinute: 540, closesMinute: 1080),
        VenueHours(weekday: 5, opensMinute: 540, closesMinute: 1080),
        VenueHours(weekday: 6, opensMinute: 540, closesMinute: 1080),
        VenueHours(weekday: 0, opensMinute: 540, closesMinute: 1080),
      ],
      media: _beachGallery,
      categoryLabel: 'Beach',
      reviews: const [
        VenueReview(
          id: 'demo-review-landmark-1',
          rating: 5,
          body: 'A relaxing spot for a day outdoors.',
          createdAt: '2026-08-06T12:00:00Z',
          author: 'Demo customer',
        ),
      ],
    ),
    _venue(
      id: 'demo-venue-muri-okunola-park',
      businessId: 'demo-business-muri-okunola-park',
      businessName: 'Muri Okunola Park',
      name: 'Muri Okunola Park',
      address: 'Victoria Island',
      city: 'Lagos',
      summary: 'An outdoor leisure space in the city.',
      rating: '4.5',
      hours: const [
        VenueHours(weekday: 1, opensMinute: 480, closesMinute: 1080),
        VenueHours(weekday: 2, opensMinute: 480, closesMinute: 1080),
        VenueHours(weekday: 3, opensMinute: 480, closesMinute: 1080),
        VenueHours(weekday: 4, opensMinute: 480, closesMinute: 1080),
        VenueHours(weekday: 5, opensMinute: 480, closesMinute: 1080),
        VenueHours(weekday: 6, opensMinute: 480, closesMinute: 1080),
        VenueHours(weekday: 0, opensMinute: 480, closesMinute: 1080),
      ],
      media: _parkGallery,
      categoryLabel: 'Outdoor leisure',
      reviews: const [],
    ),
  ]);

  static final _venuesById = {
    for (final venue in venues) venue.summary.id: venue,
  };

  static final offerings = List<DiscoveryDemoOffering>.unmodifiable([
    _offering(
      id: 'demo-offering-wagyu',
      businessId: 'demo-business-shiro-lagos',
      branchId: 'demo-venue-shiro-lagos',
      businessName: 'Shiro Restaurant',
      branchName: 'Shiro Restaurant',
      name: 'Wagyu Beef Tenderloin',
      description: 'Premium cut, prepared to order.',
      kind: OfferingKind.product,
      priceMinor: '3500000',
      media: [_restaurantGallery.first],
      menuCategory: 'Mains',
    ),
    _offering(
      id: 'demo-offering-beach-access',
      businessId: 'demo-business-landmark-beach',
      branchId: 'demo-venue-landmark-beach',
      businessName: 'Landmark Beach',
      branchName: 'Landmark Beach',
      name: 'Day Beach Access',
      description: 'A demonstration beach access service.',
      kind: OfferingKind.service,
      priceMinor: '500000',
      media: [_beachGallery.first],
      menuCategory: 'Access',
    ),
    _offering(
      id: 'demo-offering-jazz-event',
      businessId: 'demo-business-shiro-lagos',
      branchId: 'demo-venue-shiro-lagos',
      businessName: 'Shiro Restaurant',
      branchName: 'Shiro Restaurant',
      name: 'Jazz & Dinner Evening',
      description: 'A sample event listing for development previews.',
      kind: OfferingKind.event,
      priceMinor: '3500000',
      media: [_restaurantGallery[2]],
      event: EventOfferingDetails(
        startsAt: DateTime.utc(2027, 2, 19, 18),
        endsAt: DateTime.utc(2027, 2, 19, 22),
        startsAtRaw: '2027-02-19T18:00:00Z',
        endsAtRaw: '2027-02-19T22:00:00Z',
        maxGuests: 40,
      ),
      eventAvailability: EventAvailability(
        capacity: 40,
        issued: 6,
        held: 2,
        remaining: 32,
        startsAt: DateTime.utc(2027, 2, 19, 18),
        endsAt: DateTime.utc(2027, 2, 19, 22),
        startsAtRaw: '2027-02-19T18:00:00Z',
        endsAtRaw: '2027-02-19T22:00:00Z',
      ),
      menuCategory: 'Events',
    ),
    _offering(
      id: 'demo-offering-beach-package',
      businessId: 'demo-business-landmark-beach',
      branchId: 'demo-venue-landmark-beach',
      businessName: 'Landmark Beach',
      branchName: 'Landmark Beach',
      name: 'Beach Day Package',
      description: 'A sample group package for development previews.',
      kind: OfferingKind.package,
      priceMinor: '4500000',
      media: [_beachGallery[1]],
      package: const PackageOfferingDetails(
        pricingModel: PackagePricingModel.perGroup,
        minGuests: 2,
        maxGuests: 6,
        components: [
          PackageComponent(
            catalogueId: 'demo-component-access',
            name: 'Beach access',
            category: 'service',
            quantity: 2,
          ),
        ],
        addOns: [
          PackageAddon(
            catalogueId: 'demo-addon-lounger',
            name: 'Lounger hire',
            category: 'service',
            maxQuantity: 2,
            priceMinor: '50000',
            currency: 'NGN',
          ),
        ],
      ),
      menuCategory: 'Packages',
    ),
  ]);

  static final _offeringsById = {
    for (final offering in offerings) offering.summary.id: offering,
  };

  static DiscoveryDemoVenue? venueById(String id) => _venuesById[id];

  static DiscoveryDemoOffering? offeringById(String id) => _offeringsById[id];

  static VenueSummary _summary({
    required String id,
    required String businessId,
    required String businessName,
    required String name,
    required String address,
    required String city,
    required String summary,
    required String rating,
    required int reviewCount,
  }) => VenueSummary(
    id: id,
    businessId: businessId,
    businessName: businessName,
    name: name,
    address: address,
    timezone: 'Africa/Lagos',
    summary: summary,
    city: city,
    publicPhone: null,
    latitude: null,
    longitude: null,
    distanceKm: null,
    rating: rating,
    reviewCount: reviewCount,
  );

  static DiscoveryDemoVenue _venue({
    required String id,
    required String businessId,
    required String businessName,
    required String name,
    required String address,
    required String city,
    required String summary,
    required String rating,
    required List<VenueHours> hours,
    required List<DiscoveryMedia> media,
    required String categoryLabel,
    required List<VenueReview> reviews,
  }) {
    final venueSummary = _summary(
      id: id,
      businessId: businessId,
      businessName: businessName,
      name: name,
      address: address,
      city: city,
      summary: summary,
      rating: rating,
      reviewCount: reviews.length,
    );
    return DiscoveryDemoVenue(
      summary: venueSummary,
      detail: VenueDetail(
        id: venueSummary.id,
        businessId: venueSummary.businessId,
        businessName: venueSummary.businessName,
        name: venueSummary.name,
        address: venueSummary.address,
        timezone: venueSummary.timezone,
        summary: venueSummary.summary,
        city: venueSummary.city,
        publicPhone: venueSummary.publicPhone,
        latitude: venueSummary.latitude,
        longitude: venueSummary.longitude,
        distanceKm: venueSummary.distanceKm,
        rating: venueSummary.rating,
        reviewCount: venueSummary.reviewCount,
        media: media,
        hours: hours,
      ),
      reviews: reviews,
      presentation: DiscoveryDemoVenuePresentation(
        categoryLabel: categoryLabel,
      ),
    );
  }

  static DiscoveryDemoOffering _offering({
    required String id,
    required String businessId,
    required String branchId,
    required String businessName,
    required String branchName,
    required String name,
    required String description,
    required OfferingKind kind,
    required String priceMinor,
    required List<DiscoveryMedia> media,
    String? menuCategory,
    EventOfferingDetails? event,
    PackageOfferingDetails? package,
    EventAvailability? eventAvailability,
  }) {
    final summary = OfferingSummary(
      id: id,
      businessId: businessId,
      branchId: branchId,
      businessName: businessName,
      branchName: branchName,
      address: null,
      name: name,
      description: description,
      kind: kind,
      priceMinor: priceMinor,
      currency: 'NGN',
    );
    return DiscoveryDemoOffering(
      summary: summary,
      detail: OfferingDetail(
        id: summary.id,
        businessId: summary.businessId,
        branchId: summary.branchId,
        businessName: summary.businessName,
        branchName: summary.branchName,
        address: summary.address,
        name: summary.name,
        description: summary.description,
        kind: summary.kind,
        priceMinor: summary.priceMinor,
        currency: summary.currency,
        media: media,
        event: event,
        package: package,
        customerReservationEnabled: false,
        customerOrderEnabled: false,
      ),
      availability: kind == OfferingKind.event
          ? const []
          : [
              OfferingAvailability(
                id: 'demo-availability-$id',
                catalogueId: id,
                startsAt: DateTime.utc(2027, 2, 1),
                endsAt: DateTime.utc(2027, 2, 2),
                remaining: 8,
                startsAtRaw: '2027-02-01T00:00:00Z',
                endsAtRaw: '2027-02-02T00:00:00Z',
              ),
            ],
      eventAvailability: eventAvailability,
      menuCategory: menuCategory,
    );
  }
}

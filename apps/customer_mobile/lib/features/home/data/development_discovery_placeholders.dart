import 'package:flutter/foundation.dart';

import 'models/discovery_presentations.dart';
import 'models/home_promo.dart';
import 'models/whats_on_item.dart';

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
  const DiscoveryDemoVenuePresentation({
    required this.categoryLabel,
    required this.imageAsset,
    required this.categoryIcon,
    required this.tagLabel,
    required this.priceLabel,
    required this.statusLabel,
    required this.ratingLabel,
    required this.priceNaira,
    required this.ratingValue,
    required this.healthScores,
    this.reservationTimeLabel,
    this.reservationTimeValue,
    this.promotionTitle,
    this.promotionDescription,
    this.actionLabel,
  });

  final String categoryLabel;
  final String imageAsset;
  final String categoryIcon;
  final String tagLabel;
  final String priceLabel;
  final String statusLabel;
  final String ratingLabel;
  final int? priceNaira;
  final double? ratingValue;
  final List<int> healthScores;
  final String? reservationTimeLabel;
  final String? reservationTimeValue;
  final String? promotionTitle;
  final String? promotionDescription;
  final String? actionLabel;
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

/// Browse Plans presentation fixtures from the prototype. This is explicitly
/// UI-only; these records have no live package identifiers or API schema.
@immutable
class DemoBrowsePlanPresentation {
  const DemoBrowsePlanPresentation({
    required this.id,
    required this.name,
    required this.imageAsset,
    required this.inclusions,
    required this.priceNaira,
    required this.maxPeople,
    required this.category,
  });

  final String id;
  final String name;
  final String imageAsset;
  final List<String> inclusions;
  final int priceNaira;
  final int maxPeople;
  final String category;
}

/// Centralized, schema-shaped demonstration records sourced from image and
/// content references in the extracted Figma Make project. The identifiers
/// intentionally use `demo-` strings (not UUIDs), so they cannot pass to live
/// resource routes that require backend UUIDs.
abstract final class DiscoveryDemoPlaceholders {
  static const _images = 'assets/home_images/';

  static const browsePlans = <DemoBrowsePlanPresentation>[
    DemoBrowsePlanPresentation(
      id: 'demo-plan-beach',
      name: 'ILASHE BEACH',
      imageAsset: '${_images}photo-1542314831-068cd1dbfeeb.jpg',
      inclusions: [
        'Beach Access & Accommodation',
        'Buffet Included',
        'All Game Activities',
      ],
      priceNaira: 100000,
      maxPeople: 10,
      category: 'Beach',
    ),
    DemoBrowsePlanPresentation(
      id: 'demo-plan-game-night',
      name: 'GAME NIGHT',
      imageAsset: '${_images}photo-1511882150382-421056c89033.jpg',
      inclusions: [
        'Uno Cards',
        'Truth Or Dare Cards',
        'Jenga',
        '6 Shot Glasses',
      ],
      priceNaira: 35000,
      maxPeople: 6,
      category: 'Experience',
    ),
    DemoBrowsePlanPresentation(
      id: 'demo-plan-food-tray',
      name: 'FOOD TRAY',
      imageAsset: '${_images}photo-1565299624946-b28f40a0ae38.jpg',
      inclusions: [
        'Boneless Wings / Chicken Bites',
        'Fried Chicken',
        'Seasoned Fries',
        '1 Litre Coca-Cola',
      ],
      priceNaira: 50000,
      maxPeople: 4,
      category: 'Food',
    ),
    DemoBrowsePlanPresentation(
      id: 'demo-plan-rooftop-dinner',
      name: 'ROOFTOP DINNER',
      imageAsset: '${_images}photo-1658394818344-20f0f11a9121.jpg',
      inclusions: [
        '3-Course Dinner',
        'Welcome Cocktails',
        'Live Music',
        'Skyline View',
      ],
      priceNaira: 85000,
      maxPeople: 8,
      category: 'Dining',
    ),
    DemoBrowsePlanPresentation(
      id: 'demo-plan-spa',
      name: 'SPA & RELAX DAY',
      imageAsset: '${_images}photo-1544161515-4ab6ce6db874.jpg',
      inclusions: [
        'Full Body Massage',
        'Facial Treatment',
        'Sauna Access',
        'Herbal Tea Included',
      ],
      priceNaira: 45000,
      maxPeople: 2,
      category: 'Wellness',
    ),
    DemoBrowsePlanPresentation(
      id: 'demo-plan-cinema',
      name: 'CINEMA PACKAGE',
      imageAsset: '${_images}photo-1489599849927-2ee91cede3ba.jpg',
      inclusions: [
        '2 Movie Tickets',
        'Large Popcorn & Drinks',
        'Reserved Seats',
        'Parking Pass',
      ],
      priceNaira: 18000,
      maxPeople: 2,
      category: 'Cinema',
    ),
  ];

  /// These are presentation-only fixtures. They appear only after a successful
  /// unfiltered empty discovery response in an opted-in debug build.
  static const promotions = <HomePromo>[
    HomePromo(
      id: 'demo-promo-offer',
      imagePath: '${_images}photo-1559339352-11d035aa65de.jpg',
      eyebrow: 'Limited spots tonight',
      title: 'Get 20% off your next reservation',
      ctaText: 'Claim Offer',
      accentColor: 0xfffa3f38,
    ),
    HomePromo(
      id: 'demo-promo-rooftop',
      imagePath: '${_images}photo-1514362545857-3bc16c4c7d1b.jpg',
      eyebrow: '12 rooftops available now',
      title: 'Book a table with the best city views',
      ctaText: 'Browse Rooftops',
      accentColor: 0xfff97316,
    ),
    HomePromo(
      id: 'demo-promo-beach',
      imagePath: '${_images}photo-1507525428034-b723cf961d3e.jpg',
      eyebrow: 'This weekend · Lekki & VI',
      title: 'Beach clubs open — passes from ₦5,000',
      ctaText: 'Get Day Pass',
      accentColor: 0xff0ea5e9,
    ),
    HomePromo(
      id: 'demo-promo-city',
      imagePath: '${_images}photo-1477959858617-67f85cf4f1df.jpg',
      eyebrow: 'New on fajify',
      title: 'Plan your night out in under 2 minutes',
      ctaText: 'Plan For Me →',
      accentColor: 0xffa855f7,
    ),
  ];

  static const whatsOn = <WhatsOnItem>[
    WhatsOnItem(
      id: 'demo-whats-on-cinema-premiere',
      title: 'Deadpool & Wolverine',
      category: 'Cinema',
      promoText: 'NOW SHOWING',
      subtitle: 'Book tickets from ₦3,500',
      image: '${_images}photo-1440404653325-ab127d49abc1.jpg',
      ctaText: 'Book Tickets',
      isDevelopmentDemo: true,
    ),
    WhatsOnItem(
      id: 'demo-whats-on-festival',
      title: 'Art Lagos Festival',
      category: 'Event',
      promoText: 'COMING UP',
      subtitle: 'Balmoral Convention Centre',
      image: '${_images}photo-1561065270-5c2af775b542.jpg',
      ctaText: 'Get Free Pass',
      isDevelopmentDemo: true,
      eventDateLabel: 'Free · This weekend',
      eventVenue: 'Balmoral Convention Centre',
      eventBusinessId: 'demo-business-events',
      eventBranchId: 'demo-venue-balmoral',
      ticketPriceMinor: '0',
      ticketCurrency: 'NGN',
    ),
    WhatsOnItem(
      id: 'demo-whats-on-dinner',
      title: 'Dinner at Nok by Alara',
      category: 'Offer',
      promoText: 'EXCLUSIVE DINING',
      subtitle: 'An evening worth sharing',
      image: '${_images}photo-1742134516273-03ec7c4eb0c7.jpg',
      ctaText: 'Claim Offer',
      isDevelopmentDemo: true,
    ),
    WhatsOnItem(
      id: 'demo-whats-on-sky-bar',
      title: 'Sky Bar Lagos',
      category: 'New venue',
      promoText: 'ROOFTOP EXPERIENCE',
      subtitle: 'Take in the city views',
      image: '${_images}photo-1658394818344-20f0f11a9121.jpg',
      ctaText: 'Reserve a Spot',
      isDevelopmentDemo: true,
    ),
    WhatsOnItem(
      id: 'demo-whats-on-filmhouse',
      title: 'Filmhouse Lekki',
      category: 'Cinema',
      promoText: 'NOW SHOWING',
      subtitle: 'Enjoy the latest releases',
      image: '${_images}photo-1489599849927-2ee91cede3ba.jpg',
      ctaText: 'Pick a Showtime',
      isDevelopmentDemo: true,
    ),
    WhatsOnItem(
      id: 'demo-whats-on-ilashe',
      title: 'Ilashe Beach Party',
      category: 'Event',
      promoText: 'COMING UP',
      subtitle: 'Lagos Island · ₦15,000',
      image: '${_images}photo-1699730148132-1409a3728479.jpg',
      ctaText: 'Get Tickets',
      isDevelopmentDemo: true,
      eventDateLabel: 'Tomorrow night',
      eventVenue: 'Ilashe Beach Resort',
      eventBusinessId: 'demo-business-ilashe-resort',
      eventBranchId: 'demo-venue-ilashe-resort',
      ticketPriceMinor: '1500000',
      ticketCurrency: 'NGN',
    ),
  ];

  static bool isPlaceholderId(String id) => id.startsWith('demo-');

  static const _restaurantGallery = <DiscoveryMedia>[
    DiscoveryMedia(
      id: 'demo-media-shiro-1',
      url: '',
      alt: 'Restaurant dining room demonstration image',
      position: 0,
      assetPath: '${_images}photo-1742134516273-03ec7c4eb0c7.jpg',
    ),
    DiscoveryMedia(
      id: 'demo-media-shiro-2',
      url: '',
      alt: 'Restaurant interior demonstration image',
      position: 1,
      assetPath: '${_images}photo-1559339352-11d035aa65de.jpg',
    ),
    DiscoveryMedia(
      id: 'demo-media-shiro-3',
      url: '',
      alt: 'Restaurant table demonstration image',
      position: 2,
      assetPath: '${_images}photo-1517248135467-4c7edcad34c4.jpg',
    ),
  ];

  static const _beachGallery = <DiscoveryMedia>[
    DiscoveryMedia(
      id: 'demo-media-landmark-1',
      url: '',
      alt: 'Beach demonstration image',
      position: 0,
      assetPath: '${_images}photo-1507525428034-b723cf961d3e.jpg',
    ),
    DiscoveryMedia(
      id: 'demo-media-landmark-2',
      url: '',
      alt: 'Leisure resort demonstration image',
      position: 1,
      assetPath: '${_images}photo-1566073771259-6a8506099945.jpg',
    ),
  ];

  static const _parkGallery = <DiscoveryMedia>[
    DiscoveryMedia(
      id: 'demo-media-park-1',
      url: '',
      alt: 'Outdoor leisure demonstration image',
      position: 0,
      assetPath: '${_images}photo-1566073771259-6a8506099945.jpg',
    ),
  ];

  static List<DiscoveryMedia> _gallery(String id, String alt, String path) => [
    DiscoveryMedia(id: id, url: '', alt: alt, position: 0, assetPath: path),
  ];

  static final venues = List<DiscoveryDemoVenue>.unmodifiable([
    _venue(
      id: 'demo-venue-shiro-lagos',
      businessId: 'demo-business-shiro-lagos',
      businessName: 'Shiro Restaurant',
      name: 'Shiro Lagos',
      address: 'Victoria Island',
      city: 'Lagos',
      summary: 'A contemporary dining experience in Lagos.',
      rating: '4.8',
      healthScores: const [86, 94, 92],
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
      imageAsset: '${_images}photo-1742134516273-03ec7c4eb0c7.jpg',
      tagLabel: 'Fine Dining',
      priceLabel: '₦25,000+',
      priceNaira: 25000,
      statusLabel: 'Open',
      reservationTimeLabel: 'Reserve time',
      reservationTimeValue: '30–45 min',
      promotionTitle: 'Date Night Special',
      promotionDescription: 'Dinner for 2 with complimentary wine. Book now.',
      actionLabel: 'Book a Reservation',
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
      healthScores: const [91, 93, 90],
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
      imageAsset: '${_images}photo-1507525428034-b723cf961d3e.jpg',
      tagLabel: 'Beach',
      priceLabel: '₦5,000+',
      priceNaira: 5000,
      statusLabel: 'Open',
      reservationTimeLabel: 'Entry from',
      reservationTimeValue: '₦5,000',
      promotionTitle: 'Weekend Package',
      promotionDescription: 'All-day beach access + lunch included. Save 20%.',
      actionLabel: 'Book Beach Access',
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
      id: 'demo-venue-filmhouse-lekki',
      businessId: 'demo-business-filmhouse',
      businessName: 'Filmhouse Cinemas',
      name: 'Filmhouse Cinemas',
      address: 'Lekki Phase 1',
      city: 'Lagos',
      summary: 'A sample cinema listing for the Home screen preview.',
      rating: '4.6',
      healthScores: const [83, 90, 88],
      hours: const [],
      media: _gallery(
        'demo-media-filmhouse',
        'Cinema preview image',
        '${_images}photo-1489599849927-2ee91cede3ba.jpg',
      ),
      categoryLabel: 'Cinema',
      imageAsset: '${_images}photo-1489599849927-2ee91cede3ba.jpg',
      tagLabel: 'Cinema',
      priceLabel: '₦3,500+',
      priceNaira: 3500,
      statusLabel: 'Open',
      reviews: const [],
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
      categoryLabel: 'Park',
      imageAsset: '${_images}photo-1566073771259-6a8506099945.jpg',
      tagLabel: 'Outdoor',
      priceLabel: 'Free entry',
      priceNaira: 0,
      statusLabel: 'Open',
      reviews: const [],
    ),
    _venue(
      id: 'demo-venue-nok-by-alara',
      businessId: 'demo-business-nok-by-alara',
      businessName: 'Nok by Alara',
      name: 'Nok by Alara',
      address: 'Ikoyi',
      city: 'Lagos',
      summary: 'A sample restaurant listing for the Home screen preview.',
      rating: '4.9',
      hours: const [],
      media: _gallery(
        'demo-media-nok',
        'Restaurant preview image',
        '${_images}photo-1649970967701-7ad717f520a4.jpg',
      ),
      categoryLabel: 'Restaurant',
      imageAsset: '${_images}photo-1649970967701-7ad717f520a4.jpg',
      tagLabel: 'Rooftop',
      priceLabel: '₦30,000+',
      priceNaira: 30000,
      statusLabel: 'Open',
      reviews: const [],
    ),
    _venue(
      id: 'demo-venue-hard-rock-cafe',
      businessId: 'demo-business-hard-rock-cafe',
      businessName: 'Hard Rock Cafe',
      name: 'Hard Rock Cafe',
      address: 'Oniru Estate',
      city: 'Lagos',
      summary: 'A sample bar and grill listing for the Home screen preview.',
      rating: '4.6',
      hours: const [],
      media: _gallery(
        'demo-media-hard-rock',
        'Bar preview image',
        '${_images}photo-1568644396922-5c3bfae12521.jpg',
      ),
      categoryLabel: 'Bar',
      imageAsset: '${_images}photo-1568644396922-5c3bfae12521.jpg',
      tagLabel: 'Bar & Grill',
      priceLabel: '₦15,000+',
      priceNaira: 15000,
      statusLabel: 'Closed',
      reviews: const [],
    ),
    _venue(
      id: 'demo-venue-silverbird',
      businessId: 'demo-business-silverbird',
      businessName: 'Silverbird Cinemas',
      name: 'Silverbird Cinemas',
      address: 'Ikeja City Mall',
      city: 'Lagos',
      summary: 'A sample cinema listing for the Home screen preview.',
      rating: '4.5',
      hours: const [],
      media: _gallery(
        'demo-media-silverbird',
        'Cinema preview image',
        '${_images}photo-1595769816263-9b910be24d5f.jpg',
      ),
      categoryLabel: 'Cinema',
      imageAsset: '${_images}photo-1595769816263-9b910be24d5f.jpg',
      tagLabel: 'Cinema',
      priceLabel: '₦3,000+',
      priceNaira: 3000,
      statusLabel: 'Open',
      reviews: const [],
    ),
    _venue(
      id: 'demo-venue-ilashe-resort',
      businessId: 'demo-business-ilashe-resort',
      businessName: 'Ilashe Beach Resort',
      name: 'Ilashe Beach Resort',
      address: 'Lagos Island',
      city: 'Lagos',
      summary: 'A sample beach resort listing for the Home screen preview.',
      rating: '4.9',
      hours: const [],
      media: _gallery(
        'demo-media-ilashe',
        'Resort preview image',
        '${_images}photo-1542314831-068cd1dbfeeb.jpg',
      ),
      categoryLabel: 'Beach',
      imageAsset: '${_images}photo-1542314831-068cd1dbfeeb.jpg',
      tagLabel: 'Resort',
      priceLabel: '₦45,000',
      priceNaira: 45000,
      statusLabel: 'Open',
      reviews: const [],
    ),
    _venue(
      id: 'demo-venue-island-club',
      businessId: 'demo-business-island-club',
      businessName: 'The Island Club',
      name: 'The Island Club',
      address: 'Ikoyi',
      city: 'Lagos',
      summary: 'A sample club listing for the Home screen preview.',
      rating: '4.8',
      hours: const [],
      media: _gallery(
        'demo-media-island-club',
        'Club preview image',
        '${_images}photo-1566417713940-fe7c737a9ef2.jpg',
      ),
      categoryLabel: 'Club',
      imageAsset: '${_images}photo-1566417713940-fe7c737a9ef2.jpg',
      tagLabel: 'Exclusive',
      priceLabel: '₦60,000+',
      priceNaira: 60000,
      statusLabel: 'Closed',
      reviews: const [],
    ),
    _venue(
      id: 'demo-venue-sky-bar',
      businessId: 'demo-business-sky-bar',
      businessName: 'Sky Bar Lagos',
      name: 'Sky Bar Lagos',
      address: 'Victoria Island',
      city: 'Lagos',
      summary: 'A sample rooftop bar listing for the Home screen preview.',
      rating: '4.7',
      hours: const [],
      media: _gallery(
        'demo-media-sky-bar',
        'Rooftop bar preview image',
        '${_images}photo-1658394818344-20f0f11a9121.jpg',
      ),
      categoryLabel: 'Bar',
      imageAsset: '${_images}photo-1658394818344-20f0f11a9121.jpg',
      tagLabel: 'Rooftop',
      priceLabel: '₦20,000+',
      priceNaira: 20000,
      statusLabel: 'Open',
      reviews: const [],
    ),
    _venue(
      id: 'demo-venue-balmoral',
      businessId: 'demo-business-events',
      businessName: 'Balmoral Convention Centre',
      name: 'Balmoral Convention Centre',
      address: 'Federal Palace, Victoria Island',
      city: 'Lagos',
      summary: 'Event venue for the local Art Lagos Festival demonstration.',
      rating: '4.5',
      hours: const [],
      media: _gallery(
        'demo-media-balmoral',
        'Art Lagos Festival venue preview',
        '${_images}photo-1561065270-5c2af775b542.jpg',
      ),
      categoryLabel: 'Event venue',
      imageAsset: '${_images}photo-1561065270-5c2af775b542.jpg',
      tagLabel: 'Event venue',
      priceLabel: 'Free event',
      priceNaira: 0,
      statusLabel: 'Open',
      reviews: const [],
    ),
    _venue(
      id: 'demo-venue-dominos-pizza',
      businessId: 'demo-business-dominos-pizza',
      businessName: "Domino's Pizza",
      name: "Domino's Pizza",
      address: 'Surulere',
      city: 'Lagos',
      summary: 'A sample food listing for the Home screen preview.',
      rating: '4.8',
      hours: const [],
      media: _gallery(
        'demo-media-dominos',
        'Pizza preview image',
        '${_images}photo-1513104890138-7c749659a591.jpg',
      ),
      categoryLabel: 'Restaurant',
      imageAsset: '${_images}photo-1513104890138-7c749659a591.jpg',
      tagLabel: 'Delivery',
      priceLabel: '₦2,000+',
      priceNaira: 2000,
      statusLabel: 'Open',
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
    required String imageAsset,
    String? tagLabel,
    String? priceLabel,
    int? priceNaira,
    List<int>? healthScores,
    String? statusLabel,
    String? reservationTimeLabel,
    String? reservationTimeValue,
    String? promotionTitle,
    String? promotionDescription,
    String? actionLabel,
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
        imageAsset: imageAsset,
        categoryIcon: switch (categoryLabel) {
          'Restaurant' => '🍽️',
          'Beach' => '🏖️',
          'Cinema' => '🎬',
          'Park' => '🌿',
          'Bar' => '🍹',
          'Club' => '🎶',
          _ => '🌄',
        },
        tagLabel: tagLabel ?? categoryLabel,
        priceLabel: priceLabel ?? '',
        statusLabel: statusLabel ?? 'Open',
        ratingLabel: rating,
        priceNaira: priceNaira,
        ratingValue: double.tryParse(rating),
        healthScores: healthScores ?? _sampleHealthScores(rating),
        reservationTimeLabel: reservationTimeLabel,
        reservationTimeValue: reservationTimeValue,
        promotionTitle: promotionTitle,
        promotionDescription: promotionDescription,
        actionLabel: actionLabel,
      ),
    );
  }

  static List<int> _sampleHealthScores(String rating) {
    final base = double.tryParse(rating) ?? 4.5;
    int clamp(double value) => value.round().clamp(0, 99);
    return List<int>.unmodifiable([
      clamp((base - 4) * 85 + 55),
      clamp((base - 4) * 90 + 52),
      clamp((base - 4) * 80 + 58),
    ]);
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

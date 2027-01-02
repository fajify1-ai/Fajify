import 'package:flutter/foundation.dart';

/// Public, token-free media from discovery responses or local demo assets.
@immutable
class DiscoveryMedia {
  const DiscoveryMedia({
    required this.id,
    required this.url,
    required this.alt,
    required this.position,
    this.assetPath,
  });

  final String id;
  final String url;
  final String alt;
  final int position;

  /// Local-only presentation image. API decoders never populate this field.
  final String? assetPath;

  bool get isSafeHttpsUrl {
    final uri = Uri.tryParse(url);
    return uri != null &&
        uri.scheme == 'https' &&
        uri.host.isNotEmpty &&
        uri.userInfo.isEmpty;
  }
}

@immutable
class DiscoveryPage<T> {
  const DiscoveryPage({required this.items, required this.nextOffset});

  final List<T> items;
  final int? nextOffset;
}

@immutable
class DiscoveryCategory {
  const DiscoveryCategory({required this.id, required this.name});

  final OfferingKind id;
  final String name;
}

@immutable
class VenueReview {
  const VenueReview({
    required this.id,
    required this.rating,
    required this.body,
    required this.createdAt,
    required this.author,
  });

  final String id;
  final int rating;
  final String body;
  final String createdAt;
  final String author;
}

/// Exact list-response fields for GET /api/v1/discovery/venues.
@immutable
class VenueSummary {
  const VenueSummary({
    required this.id,
    required this.businessId,
    required this.businessName,
    required this.name,
    required this.address,
    required this.timezone,
    required this.summary,
    required this.city,
    required this.publicPhone,
    required this.latitude,
    required this.longitude,
    required this.distanceKm,
    required this.rating,
    required this.reviewCount,
    this.cover,
  });

  /// A branch/venue identifier. It is distinct from [businessId].
  final String id;
  final String businessId;
  final String businessName;
  final String name;
  final String? address;
  final String timezone;
  final String summary;
  final String city;
  final String? publicPhone;
  final double? latitude;
  final double? longitude;
  final double? distanceKm;

  /// Decimal string from the API; preserve it until a display value is needed.
  final String rating;
  final int reviewCount;

  /// Backend-published cover; null for older responses or unavailable media.
  final DiscoveryMedia? cover;

  double? get verifiedAverageRating {
    if (reviewCount <= 0) return null;
    final value = double.tryParse(rating);
    if (value == null || !value.isFinite || value < 1 || value > 5) {
      return null;
    }
    return value;
  }
}

@immutable
class VenueHours {
  const VenueHours({
    required this.weekday,
    required this.opensMinute,
    required this.closesMinute,
  });

  final int weekday;
  final int opensMinute;
  final int closesMinute;
}

/// Detail-only fields are kept separate from the venue list summary.
@immutable
class VenueDetail extends VenueSummary {
  const VenueDetail({
    required super.id,
    required super.businessId,
    required super.businessName,
    required super.name,
    required super.address,
    required super.timezone,
    required super.summary,
    required super.city,
    required super.publicPhone,
    required super.latitude,
    required super.longitude,
    required super.distanceKm,
    required super.rating,
    required super.reviewCount,
    super.cover,
    required this.media,
    required this.hours,
  });

  final List<DiscoveryMedia> media;
  final List<VenueHours> hours;
}

enum OfferingKind { product, service, package, event }

OfferingKind? offeringKindFromApi(String value) => switch (value) {
  'product' => OfferingKind.product,
  'service' => OfferingKind.service,
  'package' => OfferingKind.package,
  'event' => OfferingKind.event,
  _ => null,
};

String offeringKindApiValue(OfferingKind kind) => switch (kind) {
  OfferingKind.product => 'product',
  OfferingKind.service => 'service',
  OfferingKind.package => 'package',
  OfferingKind.event => 'event',
};

/// Exact list-response fields for GET /api/v1/discovery/offerings.
@immutable
class OfferingSummary {
  const OfferingSummary({
    required this.id,
    required this.businessId,
    required this.branchId,
    required this.businessName,
    required this.branchName,
    required this.address,
    required this.name,
    required this.description,
    required this.kind,
    required this.priceMinor,
    required this.currency,
  });

  /// Offering/catalogue ID. It is distinct from [branchId] and [businessId].
  final String id;
  final String businessId;
  final String branchId;
  final String businessName;
  final String branchName;
  final String? address;
  final String name;
  final String? description;
  final OfferingKind kind;

  /// Decimal integer in minor units, carried as text to preserve precision.
  final String priceMinor;
  final String currency;

  MoneyPresentation? get price =>
      MoneyPresentation.tryParse(priceMinor, currency);
}

@immutable
class EventOfferingDetails {
  const EventOfferingDetails({
    required this.startsAt,
    required this.endsAt,
    required this.maxGuests,
    this.startsAtRaw,
    this.endsAtRaw,
  });

  final DateTime startsAt;
  final DateTime endsAt;
  final int maxGuests;
  final String? startsAtRaw;
  final String? endsAtRaw;
}

enum PackagePricingModel { perGroup, perGuest }

@immutable
class PackageComponent {
  const PackageComponent({
    required this.catalogueId,
    required this.name,
    required this.category,
    required this.quantity,
  });

  final String catalogueId;
  final String name;
  final String category;
  final int quantity;
}

@immutable
class PackageAddon {
  const PackageAddon({
    required this.catalogueId,
    required this.name,
    required this.category,
    required this.maxQuantity,
    required this.priceMinor,
    required this.currency,
  });

  final String catalogueId;
  final String name;
  final String category;
  final int maxQuantity;
  final String priceMinor;
  final String currency;

  MoneyPresentation? get price =>
      MoneyPresentation.tryParse(priceMinor, currency);
}

@immutable
class PackageOfferingDetails {
  const PackageOfferingDetails({
    required this.pricingModel,
    required this.minGuests,
    required this.maxGuests,
    required this.components,
    required this.addOns,
  });

  final PackagePricingModel pricingModel;
  final int minGuests;
  final int maxGuests;
  final List<PackageComponent> components;
  final List<PackageAddon> addOns;
}

@immutable
class OfferingAvailability {
  const OfferingAvailability({
    required this.id,
    required this.catalogueId,
    required this.startsAt,
    required this.endsAt,
    required this.remaining,
    this.startsAtRaw,
    this.endsAtRaw,
  });

  final String id;
  final String catalogueId;
  final DateTime startsAt;
  final DateTime endsAt;
  final int remaining;
  final String? startsAtRaw;
  final String? endsAtRaw;
}

/// Event-specific ticket availability comes from a distinct response envelope.
@immutable
class EventAvailability {
  const EventAvailability({
    required this.capacity,
    required this.issued,
    required this.held,
    required this.remaining,
    required this.startsAt,
    required this.endsAt,
    this.startsAtRaw,
    this.endsAtRaw,
  });

  final int capacity;
  final int issued;
  final int held;
  final int remaining;
  final DateTime startsAt;
  final DateTime endsAt;
  final String? startsAtRaw;
  final String? endsAtRaw;
}

/// Detail response. Event/package/media data are not fields on OfferingSummary.
@immutable
class OfferingDetail extends OfferingSummary {
  const OfferingDetail({
    required super.id,
    required super.businessId,
    required super.branchId,
    required super.businessName,
    required super.branchName,
    required super.address,
    required super.name,
    required super.description,
    required super.kind,
    required super.priceMinor,
    required super.currency,
    required this.media,
    required this.event,
    required this.package,
    required this.customerReservationEnabled,
    required this.customerOrderEnabled,
  });

  final List<DiscoveryMedia> media;
  final EventOfferingDetails? event;
  final PackageOfferingDetails? package;
  final bool customerReservationEnabled;
  final bool customerOrderEnabled;
}

enum DiscoverySelectionType { venue, product, service, event, package }

/// Carries the correct API identifiers; IDs from different resources are not interchangeable.
@immutable
class DiscoverySelection {
  const DiscoverySelection({
    required this.type,
    required this.id,
    required this.businessId,
    this.branchId,
  });

  final DiscoverySelectionType type;
  final String id;
  final String businessId;
  final String? branchId;
}

@immutable
class MoneyPresentation {
  const MoneyPresentation._({
    required this.minorUnits,
    required this.currency,
    required this.exponent,
    required this.symbol,
  });

  final String minorUnits;
  final String currency;
  final int exponent;
  final String symbol;

  static const _currencyMetadata = <String, (int, String)>{
    'NGN': (2, '₦'),
    'USD': (2, r'$'),
    'EUR': (2, '€'),
    'GBP': (2, '£'),
    'CAD': (2, r'CA$'),
    'AUD': (2, r'A$'),
    'NZD': (2, r'NZ$'),
    'GHS': (2, 'GH₵'),
    'KES': (2, 'KSh'),
    'ZAR': (2, 'R'),
    'CHF': (2, 'CHF'),
    'INR': (2, '₹'),
    'CNY': (2, 'CN¥'),
    'JPY': (0, '¥'),
    'KRW': (0, '₩'),
    'XAF': (0, 'FCFA'),
    'XOF': (0, 'CFA'),
    'XPF': (0, 'CFP'),
    'BHD': (3, 'BD'),
    'IQD': (3, 'IQD'),
    'JOD': (3, 'JD'),
    'KWD': (3, 'KD'),
    'LYD': (3, 'LYD'),
    'OMR': (3, 'OMR'),
    'TND': (3, 'DT'),
    'CLF': (4, 'CLF'),
  };

  /// Returns null for missing, malformed, or unsupported currency values.
  static MoneyPresentation? tryParse(String? minorUnits, String? currency) {
    if (minorUnits == null || currency == null) return null;
    if (!RegExp(r'^(0|[1-9][0-9]*)$').hasMatch(minorUnits)) return null;
    final metadata = _currencyMetadata[currency];
    if (metadata == null) return null;
    return MoneyPresentation._(
      minorUnits: minorUnits,
      currency: currency,
      exponent: metadata.$1,
      symbol: metadata.$2,
    );
  }

  String get formatted {
    final exponent = this.exponent;
    if (minorUnits == '0') return 'Free';
    final padded = minorUnits.padLeft(exponent + 1, '0');
    final whole = exponent == 0
        ? padded
        : padded.substring(0, padded.length - exponent);
    final fraction = exponent == 0
        ? ''
        : padded.substring(padded.length - exponent);
    final grouped = whole.replaceAllMapped(
      RegExp(r'\B(?=(\d{3})+(?!\d))'),
      (_) => ',',
    );
    final amount = exponent == 0 ? grouped : '$grouped.$fraction';
    return '$symbol$amount';
  }

  String get semanticLabel =>
      minorUnits == '0' ? 'Free, $currency' : '$currency $formatted';
}

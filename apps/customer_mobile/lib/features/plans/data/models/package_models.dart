import '../../../../core/customer_api/src/customer_api_models.dart';

enum PackagePricingModel { perGroup, perGuest }

class PackageAddon {
  const PackageAddon({
    required this.catalogueId,
    required this.name,
    required this.category,
    required this.maxQuantity,
    required this.priceMinor,
    required this.currency,
  });
  final String catalogueId, name, category, currency;
  final int maxQuantity;
  final BigInt priceMinor;
  factory PackageAddon.fromJson(Object? value) {
    final m = _map(value);
    return PackageAddon(
      catalogueId: _text(m, 'catalogueId'),
      name: _text(m, 'name'),
      category: _text(m, 'category'),
      maxQuantity: _int(m, 'maxQuantity', 1, 10000),
      priceMinor: _amount(m, 'priceMinor'),
      currency: requireCurrencyCode(m['currency']),
    );
  }
}

class PlanPackage {
  const PlanPackage({
    required this.id,
    required this.businessId,
    required this.branchId,
    required this.businessName,
    required this.branchName,
    required this.address,
    required this.name,
    required this.description,
    required this.priceMinor,
    required this.currency,
    required this.pricingModel,
    required this.minGuests,
    required this.maxGuests,
    required this.groupTotalMinor,
  });
  final String id,
      businessId,
      branchId,
      businessName,
      branchName,
      name,
      currency;
  final String? address, description;
  final BigInt priceMinor, groupTotalMinor;
  final PackagePricingModel pricingModel;
  final int minGuests, maxGuests;
  factory PlanPackage.fromJson(Object? value) {
    final m = _map(value);
    return PlanPackage(
      id: _text(m, 'id'),
      businessId: _text(m, 'businessId'),
      branchId: _text(m, 'branchId'),
      businessName: _text(m, 'businessName'),
      branchName: _text(m, 'branchName'),
      address: _nullableText(m, 'address'),
      name: _text(m, 'name'),
      description: _nullableText(m, 'description'),
      priceMinor: _amount(m, 'priceMinor'),
      currency: requireCurrencyCode(m['currency']),
      pricingModel: switch (m['pricingModel']) {
        'per_group' => PackagePricingModel.perGroup,
        'per_guest' => PackagePricingModel.perGuest,
        _ => throw const FormatException('Unknown package pricing model.'),
      },
      minGuests: _int(m, 'minGuests', 1, 10000),
      maxGuests: _int(m, 'maxGuests', 1, 10000),
      groupTotalMinor: _amount(m, 'groupTotalMinor'),
    );
  }
}

class PackagePage {
  const PackagePage(this.items, this.nextOffset);
  final List<PlanPackage> items;
  final int? nextOffset;
}

class PackageComponent {
  const PackageComponent({
    required this.catalogueId,
    required this.name,
    required this.category,
    required this.quantity,
  });
  final String catalogueId, name, category;
  final int quantity;
}

class PackageDetails {
  const PackageDetails({
    required this.package,
    required this.components,
    required this.addOns,
  });
  final PlanPackage package;
  final List<PackageComponent> components;
  final List<PackageAddon> addOns;
}

/// Only backend-supported discovery filters are sent. Occasion/activity text is retained locally.
class PlanSearchFilters {
  const PlanSearchFilters({
    this.query,
    this.location,
    this.branchId,
    this.latitude,
    this.longitude,
    this.radiusKm,
    this.minimumBudgetMinor,
    this.maximumBudgetMinor,
    this.currency = 'NGN',
    this.guests,
    this.startsAt,
    this.offset = 0,
    this.limit = 20,
  });
  final String? query, location, branchId;
  final String currency;
  final double? latitude, longitude;
  final int? radiusKm, guests;
  final BigInt? minimumBudgetMinor, maximumBudgetMinor;
  final DateTime? startsAt;
  final int offset, limit;
  Map<String, String> toQueryParameters() {
    if (minimumBudgetMinor != null && minimumBudgetMinor! < BigInt.zero ||
        maximumBudgetMinor != null && maximumBudgetMinor! < BigInt.zero ||
        minimumBudgetMinor != null &&
            maximumBudgetMinor != null &&
            minimumBudgetMinor! > maximumBudgetMinor!) {
      throw ArgumentError('Invalid budget range.');
    }
    if (guests != null && (guests! < 1 || guests! > 10000)) {
      throw ArgumentError.value(guests, 'guests');
    }
    if (offset < 0 || offset > 10000 || limit < 1 || limit > 50) {
      throw ArgumentError('Invalid pagination.');
    }
    if (!RegExp(r'^[A-Z]{3}$').hasMatch(currency)) {
      throw ArgumentError.value(currency, 'currency');
    }
    if ((latitude == null) != (longitude == null) ||
        radiusKm != null &&
            (latitude == null || radiusKm! < 1 || radiusKm! > 100)) {
      throw ArgumentError(
        'Latitude and longitude are required together; radius must be 1–100 km.',
      );
    }
    if (latitude != null &&
        (latitude! < -90 ||
            latitude! > 90 ||
            longitude! < -180 ||
            longitude! > 180)) {
      throw ArgumentError('Invalid coordinates.');
    }
    if (query != null && query!.length > 120 ||
        location != null && location!.length > 120) {
      throw ArgumentError('Search text is too long.');
    }
    if (branchId != null &&
        (!isUuid(branchId!) || branchId!.startsWith('demo-'))) {
      throw ArgumentError.value(
        branchId,
        'branchId',
        'A live UUID is required.',
      );
    }
    if (startsAt != null &&
        (!startsAt!.isUtc || !startsAt!.isAfter(DateTime.now().toUtc()))) {
      throw ArgumentError('Date/time must be explicit and in the future.');
    }
    return {
      if (query?.trim().isNotEmpty ?? false) 'q': query!.trim(),
      if (location?.trim().isNotEmpty ?? false) 'location': location!.trim(),
      'branchId': ?branchId,
      if (latitude != null) 'latitude': '$latitude',
      if (longitude != null) 'longitude': '$longitude',
      if (radiusKm != null) 'radiusKm': '$radiusKm',
      if (minimumBudgetMinor != null) 'minBudgetMinor': '$minimumBudgetMinor',
      if (maximumBudgetMinor != null) 'maxBudgetMinor': '$maximumBudgetMinor',
      'currency': currency,
      if (guests != null) 'guests': '$guests',
      if (startsAt != null) 'startsAt': startsAt!.toIso8601String(),
      'category': 'package',
      'limit': '$limit',
      'offset': '$offset',
    };
  }
}

class PackageQuoteRequest {
  const PackageQuoteRequest({
    required this.guests,
    this.startsAt,
    this.addOns = const {},
  });
  final int guests;
  final DateTime? startsAt;

  /// Catalogue identifier to quantity.
  final Map<String, int> addOns;
  Map<String, Object?> toJson() => {
    'guests': guests,
    if (startsAt != null) 'startsAt': startsAt!.toUtc().toIso8601String(),
    'addOns': [
      for (final e in addOns.entries)
        {'catalogueId': e.key, 'quantity': e.value},
    ],
  };
  void validate(PlanPackage pack, List<PackageAddon> available) {
    if (guests < pack.minGuests || guests > pack.maxGuests) {
      throw ArgumentError.value(
        guests,
        'guests',
        'Outside package guest limits.',
      );
    }
    if (startsAt != null && !startsAt!.isAfter(DateTime.now())) {
      throw ArgumentError.value(startsAt, 'startsAt', 'Must be in the future.');
    }
    final byId = {for (final a in available) a.catalogueId: a};
    for (final e in addOns.entries) {
      final addon = byId[e.key];
      if (addon == null || e.value < 1 || e.value > addon.maxQuantity) {
        throw ArgumentError.value(
          e.value,
          'addOns',
          'Invalid add-on or quantity.',
        );
      }
    }
  }
}

class PackageQuoteLine {
  const PackageQuoteLine({
    required this.catalogueId,
    required this.quantity,
    required this.unitPriceMinor,
    required this.totalMinor,
  });
  final String catalogueId;
  final int quantity;
  final BigInt unitPriceMinor, totalMinor;
}

class PackageQuote {
  const PackageQuote({
    required this.catalogueId,
    required this.guests,
    required this.baseMinor,
    required this.totalMinor,
    required this.currency,
    required this.addOns,
    required this.capacityHeld,
    required this.checkoutEnabled,
  });
  final String catalogueId, currency;
  final int guests;
  final BigInt baseMinor, totalMinor;
  final List<PackageQuoteLine> addOns;
  final bool capacityHeld, checkoutEnabled;
  bool get isNonBinding => !capacityHeld && !checkoutEnabled;
  factory PackageQuote.fromJson(Object? value) {
    final m = _map(value);
    final addons = m['addOns'];
    if (addons is! List) throw const FormatException('Invalid quote add-ons.');
    final q = PackageQuote(
      catalogueId: _text(m, 'catalogueId'),
      guests: _int(m, 'guests', 1, 10000),
      baseMinor: _amount(m, 'baseMinor'),
      totalMinor: _amount(m, 'totalMinor'),
      currency: requireCurrencyCode(m['currency']),
      addOns: List.unmodifiable(
        addons.map((v) {
          final a = _map(v);
          return PackageQuoteLine(
            catalogueId: _text(a, 'catalogueId'),
            quantity: _int(a, 'quantity', 1, 10000),
            unitPriceMinor: _amount(a, 'unitPriceMinor'),
            totalMinor: _amount(a, 'totalMinor'),
          );
        }),
      ),
      capacityHeld: _bool(m, 'capacityHeld'),
      checkoutEnabled: _bool(m, 'checkoutEnabled'),
    );
    if (q.capacityHeld || q.checkoutEnabled) {
      throw const FormatException('Unexpected package quote capability.');
    }
    // Keep PostgreSQL signed bigint's exact bound on Dart VM and web.
    final maximumMinor = BigInt.parse('9223372036854775807');
    if (q.baseMinor > maximumMinor ||
        q.totalMinor > maximumMinor ||
        q.addOns.any(
          (line) =>
              line.unitPriceMinor > maximumMinor ||
              line.totalMinor > maximumMinor ||
              line.unitPriceMinor * BigInt.from(line.quantity) !=
                  line.totalMinor,
        )) {
      throw const FormatException('Quote line amounts are invalid.');
    }
    final computed = q.addOns.fold(
      q.baseMinor,
      (sum, line) => sum + line.totalMinor,
    );
    if (computed != q.totalMinor) {
      throw const FormatException('Quote totals do not reconcile.');
    }
    return q;
  }
}

Map<String, dynamic> _map(Object? v) {
  if (v is Map<String, dynamic>) return v;
  if (v is Map) return v.map((k, v) => MapEntry('$k', v));
  throw const FormatException('Expected JSON object.');
}

String _text(Map<String, dynamic> m, String k) {
  final v = m[k];
  if (v is! String || v.isEmpty) throw FormatException('Invalid $k.');
  return v;
}

String? _nullableText(Map<String, dynamic> m, String k) {
  final v = m[k];
  if (v == null) return null;
  if (v is! String) throw FormatException('Invalid $k.');
  return v;
}

int _int(Map<String, dynamic> m, String k, int min, int max) {
  final v = m[k];
  if (v is! int || v < min || v > max) throw FormatException('Invalid $k.');
  return v;
}

BigInt _amount(Map<String, dynamic> m, String k) {
  final v = m[k];
  if (v is! String || !RegExp(r'^(0|[1-9][0-9]{0,18})$').hasMatch(v)) {
    throw FormatException('Invalid $k.');
  }
  return BigInt.parse(v);
}

bool _bool(Map<String, dynamic> m, String k) {
  final v = m[k];
  if (v is! bool) throw FormatException('Invalid $k.');
  return v;
}

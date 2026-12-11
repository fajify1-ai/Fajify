import '../data/models/package_models.dart';

/// Planning inputs accepted by the authenticated M6 plan contract. Activity
/// preferences remain local to public Browse Plans searches.
class PlanningPreferences {
  const PlanningPreferences({
    required this.occasion,
    required this.budgetMinor,
    required this.currency,
    required this.guests,
    required this.startsAfter,
    required this.startsBefore,
    this.location,
    this.latitude,
    this.longitude,
    this.radiusKm,
    this.categories = const [],
    this.activityPreferences = const [],
  });
  final String occasion, currency;
  final BigInt budgetMinor;
  final int guests;
  final DateTime startsAfter, startsBefore;
  final String? location;
  final double? latitude, longitude;
  final int? radiusKm;
  final List<String> categories, activityPreferences;

  void validate() {
    if (occasion.trim().isEmpty || occasion.trim().length > 80) {
      throw ArgumentError.value(occasion, 'occasion');
    }
    if (budgetMinor < BigInt.zero ||
        budgetMinor > BigInt.parse('9999999999999999999')) {
      throw ArgumentError.value(budgetMinor, 'budgetMinor');
    }
    if (!RegExp(r'^[A-Z]{3}$').hasMatch(currency)) {
      throw ArgumentError.value(currency, 'currency');
    }
    if (guests < 1 || guests > 50) {
      throw ArgumentError.value(guests, 'guests');
    }
    final from = startsAfter.toUtc();
    final to = startsBefore.toUtc();
    if (!from.isAfter(DateTime.now().toUtc()) ||
        !to.isAfter(from) ||
        to.difference(from) > const Duration(days: 31)) {
      throw ArgumentError(
        'Planning window must be future, ordered, and at most 31 days.',
      );
    }
    if ((latitude == null) != (longitude == null) ||
        latitude != null &&
            (!latitude!.isFinite ||
                !longitude!.isFinite ||
                latitude! < -90 ||
                latitude! > 90 ||
                longitude! < -180 ||
                longitude! > 180)) {
      throw ArgumentError(
        'Latitude and longitude must be valid and supplied together.',
      );
    }
    if (radiusKm != null &&
        (latitude == null || radiusKm! < 1 || radiusKm! > 100)) {
      throw ArgumentError.value(radiusKm, 'radiusKm');
    }
    if (location != null &&
        (location!.trim().isEmpty || location!.length > 120)) {
      throw ArgumentError.value(location, 'location');
    }
    if (categories.length > 8 ||
        categories.any(
          (c) => !const {'service', 'package', 'event'}.contains(c),
        ) ||
        activityPreferences.length > 8 ||
        activityPreferences.any((a) => a.trim().isEmpty || a.length > 40)) {
      throw ArgumentError('Unsupported planning category or preference.');
    }
  }

  PlanSearchFilters toPackageSearch({
    String? query,
    int offset = 0,
    int limit = 20,
  }) {
    validate();
    return PlanSearchFilters(
      query: query,
      location: location,
      latitude: latitude,
      longitude: longitude,
      radiusKm: radiusKm,
      maximumBudgetMinor: budgetMinor,
      currency: currency,
      guests: guests,
      startsAt: startsAfter.toUtc(),
      offset: offset,
      limit: limit,
    );
  }
}

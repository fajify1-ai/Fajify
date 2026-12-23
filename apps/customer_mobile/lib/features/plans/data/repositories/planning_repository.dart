import '../../../../core/customer_api/customer_api.dart';
import '../../application/planning_preferences.dart';

class SavedCustomerPlan {
  const SavedCustomerPlan({
    required this.id,
    required this.revision,
    required this.status,
    required this.occasion,
    required this.budgetMinor,
    required this.currency,
    required this.guests,
    required this.startsAfter,
    required this.startsBefore,
    required this.location,
    required this.categories,
    required this.attributes,
    this.latitude, this.longitude, this.radiusKm,
  });
  final String id, status, occasion, budgetMinor, currency;
  final int revision, guests;
  final DateTime startsAfter, startsBefore;
  final String? location;
  final double? latitude, longitude;
  final int? radiusKm;
  final List<String> categories, attributes;
  factory SavedCustomerPlan.fromJson(Object? value) {
    final m = _obj(value);
    return SavedCustomerPlan(
      id: _str(m, 'id'),
      revision: _integer(m, 'revision'),
      status: _str(m, 'status'),
      occasion: _str(m, 'occasion'),
      budgetMinor: _str(m, 'budgetMinor'),
      currency: requireCurrencyCode(m['currency']),
      guests: _integer(m, 'guests'),
      startsAfter: parseApiDateTime(m['startsAfter']),
      startsBefore: parseApiDateTime(m['startsBefore']),
      location: m['location'] as String?,
      categories: _strings(m, 'categories'),
      attributes: _strings(m, 'attributes'),
      latitude: (m['latitude'] as num?)?.toDouble(),
      longitude: (m['longitude'] as num?)?.toDouble(),
      radiusKm: (m['radiusKm'] as num?)?.toInt(),
    );
  }
}

class PlanRecommendation {
  const PlanRecommendation({
    required this.id,
    required this.availabilityId,
    required this.name,
    required this.category,
    required this.startsAt,
    required this.totalMinor,
    required this.currency,
    required this.score,
    required this.reasons,
    required this.bookingStatus,
    required this.bookingMethod,
    this.businessId,
    this.branchId,
  });
  final String id,
      availabilityId,
      name,
      category,
      bookingStatus,
      bookingMethod,
      currency;
  final String? businessId, branchId;
  final DateTime startsAt;
  final BigInt totalMinor;
  final int score;
  final List<String> reasons;
  factory PlanRecommendation.fromJson(Object? value) {
    final m = _obj(value);
    final amount = m['totalMinor'];
    if (amount is! String ||
        !RegExp(r'^(0|[1-9][0-9]{0,18})$').hasMatch(amount)) {
      throw const FormatException('Invalid recommendation price.');
    }
    return PlanRecommendation(
      id: _str(m, 'id'),
      availabilityId: _str(m, 'availabilityId'),
      name: _str(m, 'name'),
      category: _str(m, 'category'),
      startsAt: parseApiDateTime(m['startsAt']),
      totalMinor: BigInt.parse(amount),
      currency: requireCurrencyCode(m['currency']),
      score: _integer(m, 'score'),
      reasons: _strings(m, 'reasons'),
      bookingStatus: _str(m, 'bookingStatus'),
      bookingMethod: _str(m, 'bookingMethod'),
      businessId: m['businessId'] is String ? m['businessId'] as String : null,
      branchId: m['branchId'] is String ? m['branchId'] as String : null,
    );
  }
}

class PlanRecommendationPage {
  const PlanRecommendationPage(this.items, this.evaluatedAt, this.alternatives);
  final List<PlanRecommendation> items;
  final DateTime evaluatedAt;
  final List<String> alternatives;
}

/// Authenticated saved-plan and recommendation access. No booking or payment
/// operations are exposed by this repository.
class CustomerPlanningRepository {
  CustomerPlanningRepository(this.transport);
  final AuthenticatedCustomerTransport transport;
  Future<CustomerSavedPlanPage> list({int limit = 20, int offset = 0}) async {
    if (limit < 1 || limit > 50 || offset < 0 || offset > 10000) {
      throw ArgumentError('Invalid page.');
    }
    return transport.request(
      'GET',
      ['plans'],
      queryParameters: {'limit': '$limit', 'offset': '$offset'},
      decode: CustomerSavedPlanPage.fromJson,
    );
  }

  Future<SavedCustomerPlan> get(String id) => transport.request('GET', [
    'plans',
    _id(id),
  ], decode: SavedCustomerPlan.fromJson);
  Future<SavedCustomerPlan> update(
    String id,
    PlanningPreferences p, {
    required int revision,
  }) {
    p.validate();
    return transport.request(
      'PUT',
      ['plans', _id(id)],
      body: {..._body(p), 'revision': revision},
      decode: SavedCustomerPlan.fromJson,
    );
  }

  Future<SavedCustomerPlan> archive(String id) => transport.request('POST', [
    'plans',
    _id(id),
    'archive',
  ], decode: SavedCustomerPlan.fromJson);
  Future<SavedCustomerPlan> create(PlanningPreferences p) {
    p.validate();
    return transport.request(
      'POST',
      ['plans'],
      body: _body(p),
      decode: SavedCustomerPlan.fromJson,
    );
  }

  Map<String, dynamic> _body(PlanningPreferences p) => {
    'occasion': _required(p.occasion, 'occasion'),
    'budgetMinor': '${p.budgetMinor}',
    'currency': p.currency,
    'guests': p.guests,
    'startsAfter': p.startsAfter.toUtc().toIso8601String(),
    'startsBefore': p.startsBefore.toUtc().toIso8601String(),
    if (p.location != null) 'location': p.location,
    if (p.latitude != null) 'latitude': p.latitude,
    if (p.longitude != null) 'longitude': p.longitude,
    if (p.radiusKm != null) 'radiusKm': p.radiusKm,
    'categories': p.categories,
    'attributes': p.activityPreferences,
  };

  Future<PlanRecommendationPage> recommendations(String planId) async {
    requireLiveId(planId);
    if (!isUuid(planId)) throw ArgumentError.value(planId, 'planId');
    return transport.request(
      'GET',
      ['plans', planId, 'recommendations'],
      decode: (raw) {
        final m = _obj(raw),
            items = m['items'],
            alternatives = m['alternatives'];
        if (items is! List || alternatives is! List) {
          throw const FormatException('Invalid recommendations.');
        }
        return PlanRecommendationPage(
          List.unmodifiable(items.map(PlanRecommendation.fromJson)),
          parseApiDateTime(m['evaluatedAt']),
          List.unmodifiable(
            alternatives.map((v) {
              final a = _obj(v);
              return _str(a, 'description');
            }),
          ),
        );
      },
    );
  }
}

class CustomerSavedPlanPage {
  const CustomerSavedPlanPage(this.items, this.nextOffset);
  final List<SavedCustomerPlan> items;
  final int? nextOffset;
  factory CustomerSavedPlanPage.fromJson(Object? value) {
    final m = _obj(value), raw = m['items'], next = m['nextOffset'];
    if (raw is! List || (next != null && (next is! int || next < 1))) {
      throw const FormatException('Invalid saved-plan page.');
    }
    return CustomerSavedPlanPage(
      List.unmodifiable(raw.map(SavedCustomerPlan.fromJson)),
      next as int?,
    );
  }
}

String _id(String value) {
  requireLiveId(value);
  if (!isUuid(value)) throw ArgumentError.value(value, 'id');
  return value;
}

Map<String, dynamic> _obj(Object? v) {
  if (v is Map<String, dynamic>) return v;
  if (v is Map) return v.map((k, v) => MapEntry('$k', v));
  throw const FormatException('Expected object.');
}

String _str(Map<String, dynamic> m, String k) {
  final v = m[k];
  if (v is! String || v.isEmpty) throw FormatException('Invalid $k.');
  return v;
}

int _integer(Map<String, dynamic> m, String k) {
  final v = m[k];
  if (v is! int || v < 0) throw FormatException('Invalid $k.');
  return v;
}

List<String> _strings(Map<String, dynamic> m, String k) {
  final v = m[k];
  if (v is! List || v.any((x) => x is! String)) {
    throw FormatException('Invalid $k.');
  }
  return List.unmodifiable(v.cast<String>());
}

String _required(String v, String field) {
  if (v.trim().isEmpty) throw ArgumentError.value(v, field);
  return v.trim();
}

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
    this.latitude,
    this.longitude,
    this.radiusKm,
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

/// The immutable server recommendation and saved-plan revision shown to the
/// customer. Never substitute a different date, guest count, or offer.
class PlanBookingSelection {
  const PlanBookingSelection(this.plan, this.item);
  final SavedCustomerPlan plan;
  final PlanRecommendation item;

  bool get supportsHold =>
      plan.status == 'draft' &&
      plan.revision > 0 &&
      plan.guests >= 1 &&
      plan.guests <= 50 &&
      [
        plan.id,
        item.id,
        item.availabilityId,
        item.businessId,
        item.branchId,
      ].every((id) => id != null && isUuid(id)) &&
      item.bookingMethod == 'paid_hold' &&
      ['service', 'package'].contains(item.category) &&
      item.currency == plan.currency &&
      item.currency == 'NGN' &&
      item.totalMinor > BigInt.zero &&
      item.totalMinor <= BigInt.parse('9223372036854775807') &&
      !item.startsAt.isBefore(plan.startsAfter) &&
      !item.startsAt.isAfter(plan.startsBefore);

  bool matchesPlan(SavedCustomerPlan current) =>
      current.id == plan.id &&
      current.revision == plan.revision &&
      current.status == 'draft' &&
      current.guests == plan.guests &&
      current.currency == plan.currency;

  bool matchesRecommendation(PlanRecommendation current) =>
      current.id == item.id &&
      current.availabilityId == item.availabilityId &&
      current.businessId == item.businessId &&
      current.branchId == item.branchId &&
      current.category == item.category &&
      current.bookingMethod == item.bookingMethod &&
      current.startsAt == item.startsAt &&
      current.totalMinor == item.totalMinor &&
      current.currency == item.currency;
}

class PlanBookingHold {
  const PlanBookingHold({
    required this.id,
    required this.paymentIntentId,
    required this.catalogueId,
    required this.availabilityId,
    required this.amountMinor,
    required this.currency,
    required this.quantity,
    required this.status,
    required this.expiresAt,
  });
  final String id,
      paymentIntentId,
      catalogueId,
      availabilityId,
      currency,
      status;
  final BigInt amountMinor;
  final int quantity;
  final DateTime expiresAt;

  factory PlanBookingHold.fromJson(Object? raw) {
    final m = _obj(raw);
    final amount = _str(m, 'amountMinor');
    if (!RegExp(r'^(0|[1-9][0-9]{0,18})$').hasMatch(amount)) {
      throw const FormatException('Invalid hold amount.');
    }
    final status = _str(m, 'status');
    if (![
      'held',
      'confirmed',
      'expired',
      'cancelled',
      'late',
    ].contains(status)) {
      throw const FormatException('Invalid hold status.');
    }
    return PlanBookingHold(
      id: _id(_str(m, 'id')),
      paymentIntentId: _id(_str(m, 'paymentIntentId')),
      catalogueId: _id(_str(m, 'catalogueId')),
      availabilityId: _id(_str(m, 'availabilityId')),
      amountMinor: BigInt.parse(amount),
      currency: requireCurrencyCode(m['currency']),
      quantity: _integer(m, 'quantity'),
      status: status,
      expiresAt: parseApiDateTime(m['expiresAt']),
    );
  }

  bool matches(PlanBookingSelection selection) =>
      catalogueId == selection.item.id &&
      availabilityId == selection.item.availabilityId &&
      amountMinor == selection.item.totalMinor &&
      currency == selection.item.currency &&
      quantity == selection.plan.guests;
}

/// Authenticated saved-plan, recommendation and exact paid-hold access.
/// This never initiates payment or treats a hold as confirmation.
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

  Future<PlanBookingHold> createBookingHold(
    PlanBookingSelection selection, {
    required String guestName,
    required String requestKey,
  }) {
    final name = guestName.trim();
    if (!selection.supportsHold ||
        name.isEmpty ||
        name.length > 120 ||
        !RegExp(r'^[A-Za-z0-9_-]{8,100}$').hasMatch(requestKey)) {
      throw ArgumentError('Invalid exact plan booking request.');
    }
    return transport.request(
      'POST',
      ['plans', _id(selection.plan.id), 'booking-holds'],
      body: {
        'revision': selection.plan.revision,
        'availabilityId': _id(selection.item.availabilityId),
        'expectedTotalMinor': selection.item.totalMinor.toString(),
        'guestName': name,
        'requestKey': requestKey,
      },
      requestKey: requestKey,
      decode: (raw) {
        final hold = PlanBookingHold.fromJson(raw);
        if (!hold.matches(selection)) {
          throw const FormatException(
            'Hold does not match selected recommendation.',
          );
        }
        return hold;
      },
    );
  }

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

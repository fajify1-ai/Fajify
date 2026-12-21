import 'dart:async';
import 'dart:convert';
import 'dart:typed_data';

import 'package:flutter/services.dart' show MethodChannel;
import 'package:faji_flutter_core/better_auth.dart';
import 'package:http/http.dart' as http;

import 'config.dart';
import 'models.dart' as ui;
import 'services.dart' as services;
import 'branch_services.dart';

typedef AccessTokenProvider = Future<String> Function();

class BusinessApiFailure implements Exception {
  const BusinessApiFailure(this.statusCode, this.message);

  final int statusCode;
  final String message;

  @override
  String toString() => message;
}

class BusinessApiClient {
  BusinessApiClient(
    this.config, {
    required AccessTokenProvider accessToken,
    http.Client? client,
  }) : _accessToken = accessToken,
       _client = client ?? http.Client(),
       _authClient = null;

  BusinessApiClient.withBetterAuth(
    this.config, {
    required FajiAuthClient authClient,
  }) : _accessToken = null,
       _client = null,
       _authClient = authClient;

  final BusinessConfig config;
  final AccessTokenProvider? _accessToken;
  final http.Client? _client;
  final FajiAuthClient? _authClient;

  Uri _apiUrl(String path) {
    final base = Uri.parse(config.apiBaseUrl);
    final basePath = base.path.replaceFirst(RegExp(r'/+$'), '');
    final prefix = basePath.endsWith('/api/v1')
        ? basePath
        : '${basePath == '' ? '' : basePath}/api/v1';
    return base.resolve('$prefix/$path');
  }

  Future<Object?> get(List<String> segments) => _request('GET', segments);

  Future<Object?> getPage(List<String> segments, Map<String, String> query) =>
      _request('GET', segments, null, query);

  Future<Object?> post(List<String> segments, [Object? body]) =>
      _request('POST', segments, body);

  Future<Object?> put(List<String> segments, Object body) =>
      _request('PUT', segments, body);

  Future<Object?> patch(List<String> segments, [Object? body]) =>
      _request('PATCH', segments, body);

  Future<Object?> _request(
    String method,
    List<String> segments, [
    Object? body,
    Map<String, String>? query,
  ]) async {
    final suffix = query == null || query.isEmpty ? '' : '?${Uri(queryParameters: query).query}';
    final path = segments.map(Uri.encodeComponent).join('/') + suffix;
    final authClient = _authClient;
    if (authClient != null) {
      try {
        return await authClient.requestData(
          '/api/v1/$path',
          body: _jsonBody(body),
          method: method,
        );
      } on FajiAuthException catch (exception) {
        throw BusinessApiFailure(
          _authFailureStatus(exception.kind),
          exception.message,
        );
      }
    }

    final accessTokenProvider = _accessToken;
    final client = _client;
    if (accessTokenProvider == null || client == null) {
      throw StateError('Business API authentication is not configured.');
    }
    final token = await accessTokenProvider();
    final uri = _apiUrl(path);
    final headers = <String, String>{
      'Accept': 'application/json',
      'Authorization': 'Bearer $token',
      if (body != null) 'Content-Type': 'application/json',
    };

    try {
      final request = http.Request(method, uri)
        ..headers.addAll(headers)
        ..followRedirects = false
        ..body = body == null ? '' : jsonEncode(body);
      final response = await (() async =>
          http.Response.fromStream(await client.send(request)))()
          .timeout(const Duration(seconds: 15));
      if (response.statusCode < 200 || response.statusCode >= 300) {
        throw BusinessApiFailure(response.statusCode, _errorMessage(response));
      }
      if (response.body.isEmpty) return null;
      try {
        return jsonDecode(response.body);
      } on FormatException {
        throw const BusinessApiFailure(
          502,
          'The Business API returned an invalid response.',
        );
      }
    } on BusinessApiFailure {
      rethrow;
    } on http.ClientException {
      throw const BusinessApiFailure(
        0,
        'Could not reach the Business API. Check your connection and retry.',
      );
    } on TimeoutException {
      throw const BusinessApiFailure(
        0,
        'The Business API did not respond in time. Retry the request.',
      );
    }
  }

  Map<String, dynamic>? _jsonBody(Object? value) {
    if (value == null) return null;
    if (value is! Map) {
      throw ArgumentError.value(value, 'body', 'Expected a JSON object.');
    }
    final body = <String, dynamic>{};
    for (final entry in value.entries) {
      if (entry.key is! String) {
        throw ArgumentError.value(value, 'body', 'Expected string keys.');
      }
      body[entry.key as String] = entry.value;
    }
    return body;
  }

  int _authFailureStatus(FajiAuthFailureKind kind) => switch (kind) {
    FajiAuthFailureKind.invalidSession ||
    FajiAuthFailureKind.invalidCredentials => 401,
    FajiAuthFailureKind.forbidden => 403,
    FajiAuthFailureKind.rateLimited => 429,
    FajiAuthFailureKind.validation => 400,
    FajiAuthFailureKind.unavailable => 503,
    FajiAuthFailureKind.invalidResponse => 502,
    FajiAuthFailureKind.network ||
    FajiAuthFailureKind.storage ||
    FajiAuthFailureKind.logoutIncomplete ||
    FajiAuthFailureKind.other => 0,
  };

  String _errorMessage(http.Response response) {
    if (response.statusCode >= 500) {
      return 'The Business API is temporarily unavailable. Retry later.';
    }
    if (response.statusCode >= 300 && response.statusCode < 400) {
      return 'The Business API returned an unexpected redirect.';
    }
    try {
      final payload = jsonDecode(response.body);
      if (payload is Map<String, dynamic>) {
        final message = payload['message'];
        if (message is String && message.trim().isNotEmpty) return message;
        if (message is List && message.every((item) => item is String)) {
          return message.join('\n');
        }
      }
    } on FormatException {
      // Use the status-specific message when the server body is not JSON.
    }
    return switch (response.statusCode) {
      400 => 'The request was not accepted. Check the entered values.',
      401 => 'Your session expired. Sign in again.',
      403 => 'You do not have permission for this business action.',
      404 => 'This business record is no longer available.',
      409 => 'The record changed or the requested transition is not allowed.',
      _ => 'The Business API request failed (${response.statusCode}).',
    };
  }
}

class MerchantBranch {
  const MerchantBranch({
    this.isDefault = false,
    required this.id,
    required this.businessId,
    required this.name,
    required this.active,
    required this.timezone,
    this.address,
    this.contactEmail,
  });

  final String id;
  final String businessId;
  final String name;
  final bool active;
  final String timezone;
  final String? address;
  final bool isDefault;
  final String? contactEmail;

  factory MerchantBranch.fromJson(Map<String, dynamic> json) => MerchantBranch(
    id: _string(json, 'id'),
    businessId: _string(json, 'business_id'),
    name: _string(json, 'name'),
    active: _boolean(json, 'active'),
    timezone: _string(json, 'timezone'),
    address: _optionalString(json, 'address'),
    contactEmail: _optionalString(json, 'contact_email'),
    isDefault: json['is_default'] == true,
  );
}

class MerchantFunds {
  const MerchantFunds(this.eligible, this.simulated, this.payments, this.payouts, {this.policy, this.hasMore = false, this.payable, this.recoveryDebt, this.canSimulateWithdrawal = false,
    this.settlementEnvironment, this.recipientConfigured});
  final Map<String, dynamic>? policy;
  final bool hasMore;
  final int eligible;
  final bool simulated;
  final bool canSimulateWithdrawal;
  final String? settlementEnvironment;
  final bool? recipientConfigured;
  final int? payable;
  final int? recoveryDebt;
  final List<Map<String, dynamic>> payments;
  final List<Map<String, dynamic>> payouts;
}

class MerchantCatalogueItem {
  final Uint8List? image;
  final String? menuCategory;
  final Map<String, dynamic>? calendar;
  static Uint8List? _photo(Object? value) {
    const prefix = 'data:image/jpeg;base64,';
    if (value is! String || !value.startsWith(prefix) || value.length > 56000) {
      return null;
    }
    try {
      return base64Decode(value.substring(prefix.length));
    } on FormatException {
      return null;
    }
  }
  const MerchantCatalogueItem({
    this.calendar,
    this.menuCategory,
    this.image,
    required this.id,
    required this.name,
    required this.kind,
    required this.priceMinor,
    required this.currency,
    required this.published,
    required this.active,
    this.description,
  });

  final String id;
  final String name;
  final String kind;
  final int priceMinor;
  final String currency;
  final bool published;
  final bool active;
  final String? description;

  factory MerchantCatalogueItem.fromJson(Map<String, dynamic> json) =>
      MerchantCatalogueItem(
        image: _photo(json['menu_photo']),
        menuCategory: _optionalString(json, 'menu_category'),
        calendar: json['reservation_capacity'] == null ? null : json,
        id: _string(json, 'id'),
        name: _string(json, 'name'),
        kind: _string(json, 'kind'),
        priceMinor: _integer(json, 'price_minor'),
        currency: _string(json, 'currency'),
        published: _boolean(json, 'published'),
        active: _boolean(json, 'active'),
        description: _optionalString(json, 'description'),
      );
}

class MerchantAvailability {
  const MerchantAvailability({
    required this.id,
    required this.catalogueId,
    required this.startsAt,
    required this.endsAt,
    required this.capacity,
    required this.reserved,
    required this.active,
  });

  final String id;
  final String catalogueId;
  final DateTime startsAt;
  final DateTime endsAt;
  final int capacity;
  final int reserved;
  final bool active;

  factory MerchantAvailability.fromJson(Map<String, dynamic> json) =>
      MerchantAvailability(
        id: _string(json, 'id'),
        catalogueId: _string(json, 'catalogue_id'),
        startsAt: _dateTime(json, 'starts_at'),
        endsAt: _dateTime(json, 'ends_at'),
        capacity: _integer(json, 'capacity'),
        reserved: _integer(json, 'reserved'),
        active: _boolean(json, 'active'),
      );
}

class MerchantReservation {
  const MerchantReservation({
    required this.id,
    required this.availabilityId,
    required this.customerSubject,
    required this.guests,
    required this.status,
    required this.createdAt,
    this.guestName,
    this.checkedInAt,
    this.moves = const [],
    this.paid = false,
    this.canCancelWithSimulatedRefund = false,
    this.payment,
  });

  final String id;
  final String availabilityId;
  final String customerSubject;
  final int guests;
  final String status;
  final DateTime createdAt;
  final String? guestName;
  final DateTime? checkedInAt;
  final List<ui.SeatingMove> moves;
  final bool paid;
  final bool canCancelWithSimulatedRefund;
  final ui.ReservationPayment? payment;

  factory MerchantReservation.fromJson(Map<String, dynamic> json) =>
      MerchantReservation(
        id: _string(json, 'id'),
        availabilityId: _string(json, 'availability_id'),
        customerSubject: _string(json, 'customer_subject'),
        guests: _integer(json, 'guests'),
        status: _string(json, 'status'),
        createdAt: _dateTime(json, 'created_at'),
        guestName: _optionalString(json, 'guest_name'),
        checkedInAt: DateTime.tryParse('${json['checked_in_at']}'),
        paid: json['paid'] == true,
        canCancelWithSimulatedRefund: json['can_cancel_with_simulated_refund'] == true,
        payment: switch (json['payment_breakdown']) {
          final Map<String, dynamic> payment => (
            paid: _integer(payment, 'amount_minor'),
            platformPenalty: int.tryParse('${payment['platform_penalty_minor']}'),
            businessPenalty: int.tryParse('${payment['business_penalty_minor']}'),
            cancellationRefund: int.tryParse('${payment['cancellation_refund_minor']}'),
            refunded: _integer(payment, 'refunded_minor'),
          ),
          _ => null,
        },
        moves: [
          for (final move in _list(json['seating_moves'] ?? []))
            (previous: _dateTime(move, 'previous_start'),
             next: _dateTime(move, 'next_start'),
             changed: _dateTime(move, 'changed_at')),
        ],
      );
}

class MerchantOrder {
  const MerchantOrder({
    required this.id,
    required this.customerSubject,
    required this.status,
    required this.totalMinor,
    required this.currency,
    required this.createdAt,
    this.walkInName,
    this.pickupRequired = false,
    this.delivery = false,
    this.paymentState,
    this.payment,
    this.deliveryAddress,
    this.cancellationReason,
    this.cancelledAt,
    this.lines = const [],
  });

  final String id;
  final String customerSubject;
  final String status;
  final int? totalMinor;
  final String currency;
  final DateTime createdAt;
  final String? walkInName;
  final bool pickupRequired;
  final bool delivery;
  final String? paymentState;
  final ui.OrderPayment? payment;
  final String? deliveryAddress;
  final String? cancellationReason;
  final DateTime? cancelledAt;
  final List<MerchantOrderLine> lines;

  factory MerchantOrder.fromJson(Map<String, dynamic> json) => MerchantOrder(
    id: _string(json, 'id'),
    customerSubject: _string(json, 'customer_subject'),
    status: _string(json, 'status'),
    totalMinor: _orderMinor(json['total_minor'] ?? json['totalMinor']),
    currency: _string(json, 'currency'),
    createdAt: _dateTime(json, 'created_at'),
    walkInName: _optionalString(json, 'walk_in_name'),
    cancellationReason: _optionalString(json, 'cancellation_reason'),
    cancelledAt: json['status'] == 'cancelled' ? DateTime.tryParse('${json['updated_at']}') : null,
    pickupRequired: json['pickup_required'] == true,
    delivery: json['delivery'] == true,
    paymentState: _optionalString(json, 'payment_state'),
        payment: switch (json['payment_breakdown']) {
          final Map<String, dynamic> p => (
            id: _string(p, 'id'),
            gross: _integer(p, 'amount_minor'),
            platform: p['platform_minor'] == null ? null : _integer(p, 'platform_minor'),
            business: p['business_minor'] == null ? null : _integer(p, 'business_minor'),
            refunded: _integer(p, 'refunded_minor'),
            cancelled: p['resolution'] == 'cancelled',
          ),
          _ => null,
        },
    deliveryAddress: _optionalString(json, 'delivery_address'),
    lines: MerchantOrderLine.fromJsonList(
      json['items'] ?? json['order_lines'] ?? json['lines'],
    ),
  );
}

class MerchantOrderLine {
  const MerchantOrderLine({
    required this.name,
    required this.quantity,
    required this.unitPriceMinor,
    required this.totalMinor,
  });

  final String name;
  final int quantity;
  final int unitPriceMinor;
  final int? totalMinor;

  static List<MerchantOrderLine> fromJsonList(Object? value) {
    if (value is! List) return const [];
    return value
        .whereType<Map>()
        .map((raw) {
          final json = raw.cast<String, dynamic>();
          final quantity = _integer(json, 'quantity');
          final unitPrice = _integer(
            json,
            'unit_price_minor',
            fallbackKeys: const ['unitPriceMinor'],
          );
          // Branch orders supply quantity and unit price without a line total.
          const totalKeys = [
            'total_minor',
            'totalMinor',
            'line_total_minor',
            'lineTotalMinor',
          ];
          final int? total;
          if (totalKeys.any(json.containsKey)) {
            total = _orderMinor(_firstValue(json, totalKeys));
          } else {
            final product = BigInt.from(quantity) * BigInt.from(unitPrice);
            if (!product.isValidInt) {
              throw const BusinessApiFailure(502, 'Invalid order line amount.');
            }
            total = product.toInt();
          }
          final name =
              _optionalString(
                json,
                'name',
                fallbackKeys: const ['catalogue_name', 'catalogueName'],
              ) ??
              _string(
                json,
                'catalogue_id',
                fallbackKeys: const ['catalogueId'],
              );
          return MerchantOrderLine(
            name: name,
            quantity: quantity,
            unitPriceMinor: unitPrice,
            totalMinor: total,
          );
        })
        .toList(growable: false);
  }
}

bool? branchOpenAt(DateTime local, List<BranchHour>? hours, Object? specials) {
  final date = local.toIso8601String().substring(0, 10);
  final override = specials is Map ? specials[date] : null;
  if (override is Map && override['closed'] == true) return false;
  final minute = local.hour * 60 + local.minute;
  if (override is Map && override['open'] is int && override['close'] is int) {
    if (minute < (override['open'] as int) || minute >= (override['close'] as int)) {
      return false;
    }
  }
  if (hours == null || hours.isEmpty) return null;
  return hours.any((slot) => slot.weekday == local.weekday % 7 &&
      slot.opensMinute <= minute && minute < slot.closesMinute);
}

class BranchHour {
  const BranchHour(this.weekday, this.opensMinute, this.closesMinute);

  final int weekday;
  final int opensMinute;
  final int closesMinute;

  factory BranchHour.fromJson(Map<String, dynamic> json) => BranchHour(
    _integer(json, 'weekday'),
    _integer(json, 'opens_minute'),
    _integer(json, 'closes_minute'),
  );

  Map<String, int> toJson() => {
    'weekday': weekday,
    'opensMinute': opensMinute,
    'closesMinute': closesMinute,
  };
}

class MerchantStaffGrant {
  const MerchantStaffGrant({
    required this.subject,
    this.email,
    required this.resourceType,
    required this.resourceId,
    required this.role,
    required this.active,
  });

  final String subject;
  final String? email;
  final String resourceType;
  final String resourceId;
  final String role;
  final bool active;

  factory MerchantStaffGrant.fromJson(Map<String, dynamic> json) =>
      MerchantStaffGrant(
        subject: _string(json, 'identity_subject'),
        email: _optionalString(json, 'email'),
        resourceType: _string(json, 'resource_type'),
        resourceId: _string(json, 'resource_id'),
        role: _string(json, 'role'),
        active: _boolean(json, 'active'),
      );
}

class MerchantEventConfig {
  const MerchantEventConfig({
    required this.startsAt,
    required this.endsAt,
    required this.maxGuests,
  });

  final DateTime startsAt;
  final DateTime endsAt;
  final int maxGuests;

  factory MerchantEventConfig.fromJson(Map<String, dynamic> json) =>
      MerchantEventConfig(
        startsAt: _dateTime(json, 'starts_at'),
        endsAt: _dateTime(json, 'ends_at'),
        maxGuests: _integer(json, 'max_guests'),
      );
}

class MerchantPackageComponent {
  const MerchantPackageComponent({
    required this.catalogueId,
    required this.quantity,
  });

  final String catalogueId;
  final int quantity;

  factory MerchantPackageComponent.fromJson(Map<String, dynamic> json) =>
      MerchantPackageComponent(
        catalogueId: _string(json, 'component_id'),
        quantity: _integer(json, 'quantity'),
      );
}

class MerchantOverview {
  const MerchantOverview({
    required this.branches,
    required this.catalogueItems,
    required this.reservations,
    required this.orders,
    required this.fulfilledOrderTotalMinor,
    this.rating,
    this.health,
    this.reviews = 0,
    this.collections = const {},
  });

  final int branches;
  final int catalogueItems;
  final int reservations;
  final int orders;

  /// Fulfilled order value, not settled or withdrawable revenue.
  final int fulfilledOrderTotalMinor;
  final double? rating;
  final int? health;
  final int reviews;
  final Map<String, int> collections;

  int? revenue(DateTime day) => collections[day.toIso8601String().substring(0, 10)];

  List<int?> week(DateTime today) => List.generate(7, (i) {
    final day = DateTime.utc(today.year, today.month, today.day - today.weekday + i + 1);
    return i >= today.weekday ? null : revenue(day);
  });

  factory MerchantOverview.fromJson(Map<String, dynamic> json) =>
      MerchantOverview(
        branches: _integer(json, 'branches'),
        catalogueItems: _integer(json, 'catalogue_items'),
        reservations: _integer(json, 'reservations'),
        orders: _integer(json, 'orders'),
        fulfilledOrderTotalMinor: _integer(json, 'fulfilled_order_total_minor'),
        rating: double.tryParse('${json['customer_rating']}'),
        health: int.tryParse('${json['health_score']}'),
        reviews: int.tryParse('${json['review_count']}') ?? 0,
        collections: {
          if (json['collections_available'] == true && json['daily_collections'] is List)
            for (final day in _list(json['daily_collections']))
              _string(day, 'date'): _integer(day, 'amount_minor'),
        },
      );
}

/// Observed seating IDs only. Customer names and payment data are never cached.
class SeatingChanges {
  Map<String, String> _slots = {};
  final _moved = <String>{};

  Set<String> observe(Map<String, String> next) {
    _moved.removeWhere((id) => !next.containsKey(id));
    for (final entry in next.entries) {
      final old = _slots[entry.key];
      if (old != null && old != entry.value) _moved.add(entry.key);
    }
    _slots = Map.of(next);
    return Set.unmodifiable(_moved);
  }

  String encode() => jsonEncode({
    for (final entry in _slots.entries.take(250))
      entry.key: [entry.value, _moved.contains(entry.key)],
  });

  void restore(String? raw) {
    clear();
    if (raw == null) return;
    try {
      final data = jsonDecode(raw);
      if (data is! Map<String, dynamic>) return;
      for (final entry in data.entries.take(250)) {
        if (entry.value case [final String slot, final bool moved]) {
          _slots[entry.key] = slot;
          if (moved) _moved.add(entry.key);
        }
      }
    } on FormatException {
      // Invalid device data must never block fetching live bookings.
    }
  }

  void clear() {
    _slots.clear();
    _moved.clear();
  }
}

class BusinessApiRepository implements services.BusinessRepository {
  BusinessApiRepository(this.api, {this.readSeatings, this.writeSeatings});

  final Future<String?> Function(String key)? readSeatings;
  final Future<void> Function(String key, String value)? writeSeatings;
  String? seatingAccount;
  String? _loadedKey;
  Future<void> _writes = Future<void>.value();
  int _request = 0;

  Future<void> _restoreSeatings(String key, int generation, int request) async {
    if (_loadedKey == key) return;
    String? raw;
    try {
      await _writes;
      raw = await readSeatings?.call(key);
    } on Exception {
      // Continue with server data when device storage is unavailable.
    }
    if (generation != _scopeGeneration || request != _request) return;
    _changes.restore(raw);
    _loadedKey = key;
  }

  void _persistSeatings(String key, String data) {
    _writes = _writes.then((_) async {
      try {
        await writeSeatings?.call(key, data);
      } on Exception {
        // Keep the in-memory comparison until storage is available.
      }
    });
  }

  final BusinessApiClient api;
  String? selectedBranchId;
  MerchantOverview? lastOverview;
  List<MerchantBranch> lastBranches = const [];
  Map<String, dynamic>? calendar;
  List<BranchHour>? _openingHours;
  Duration? _utcOffset;

  bool? get openNow {
    final offset = _utcOffset;
    if (offset == null) return null;
    return branchOpenAt(DateTime.now().toUtc().add(offset), _openingHours, calendar?['special_dates']);
  }

  Future<(List<BranchHour>?, Duration?)> _schedule(String business, String branch) async {
    final zone = lastBranches.where((b) => b.id == branch && b.businessId == business)
        .firstOrNull?.timezone;
    if (zone == null) return (null, null);
    try {
      final offset = zone == 'Africa/Lagos' ? 3600000 :
          await const MethodChannel('fajify/branch_clock').invokeMethod<int>('offset', zone);
      if (offset == null) return (null, null);
      final slots = await hours(business, branch);
      return (slots, Duration(milliseconds: offset));
    } on Exception {
      return (null, null);
    }
  }
  List<MerchantAvailability> lastAvailability = const [];
  Map<String, MerchantOrder> _ordersById = const {};

  final _changes = SeatingChanges();
  int _scopeGeneration = 0;

  void selectBranch(String? branchId) {
    if (branchId == null || selectedBranchId != branchId) {
      _scopeGeneration++;
      _changes.clear();
      _loadedKey = null;
      lastOverview = null;
      lastAvailability = const [];
      calendar = null;
      _openingHours = null;
      _utcOffset = null;
      if (branchId == null) lastBranches = const [];
      _ordersById = const {};
    }
    selectedBranchId = branchId;
  }

  Future<List<MerchantBranch>> loadBranches(String businessId) async {
    final generation = _scopeGeneration;
    final result = (await branches(businessId))
        .where((branch) => branch.businessId == businessId).toList(growable: false);
    if (generation != _scopeGeneration) return result;
    lastBranches = result;
    if (!lastBranches.any(
      (branch) => branch.id == selectedBranchId && branch.active,
    )) {
      final nextBranch = lastBranches
          .where((branch) => branch.active)
          .firstOrNull
          ?.id;
      selectBranch(nextBranch);
    }
    lastBranches = result;
    return result;
  }

  @override
  Future<ui.BusinessSnapshot> load(String businessId) =>
      _load(businessId, includeReservations: true, includeOverview: true);

  Future<ui.BusinessSnapshot> loadSetup(String businessId) =>
      _load(businessId, includeReservations: false, includeOverview: true);

  Future<ui.BusinessSnapshot> loadStaffWorkspace(String businessId) =>
      _load(businessId, includeReservations: true, includeOverview: false);

  Future<ui.BusinessSnapshot> _load(
    String businessId, {
    required bool includeReservations,
    required bool includeOverview,
  }) async {
    final generation = _scopeGeneration;
    final request = ++_request;
    final branchId = selectedBranchId;
    if (branchId == null) {
      final result = includeOverview ? await dashboardOverview(businessId) : null;
      if (generation == _scopeGeneration) lastOverview = result;
      return ui.BusinessSnapshot.empty;
    }
    final values = await Future.wait<Object?>([
      catalogue(businessId, branchId),
      availability(businessId, branchId),
      if (includeReservations)
        reservations(businessId, branchId)
      else
        Future.value(<MerchantReservation>[]),
      orders(businessId, branchId),
      if (includeOverview) dashboardOverview(businessId),
      _schedule(businessId, branchId),
    ]);
    final items = values[0] as List<MerchantCatalogueItem>;
    final availabilityRows = values[1] as List<MerchantAvailability>;
    final reservationRows = values[2] as List<MerchantReservation>;
    final orderRows = values[3] as List<MerchantOrder>;
    Set<String> moved = const {};
    final account = seatingAccount;
    final cacheKey = includeReservations && account != null && readSeatings != null
        ? 'business_seatings_v1_${base64Url.encode(utf8.encode(jsonEncode([api.config.apiBaseUrl, account, businessId, branchId])))}'
        : null;
    if (cacheKey != null && generation == _scopeGeneration && request == _request) {
      await _restoreSeatings(cacheKey, generation, request);
    }
    if (generation == _scopeGeneration && request == _request) {
      if (includeReservations) {
        final before = _changes.encode();
        moved = _changes.observe({for (final row in reservationRows) row.id: row.availabilityId});
        if (cacheKey != null) {
          final after = _changes.encode();
          if (before != after) _persistSeatings(cacheKey, after);
        }
      }
      final (openingHours, utcOffset) = values.last as (List<BranchHour>?, Duration?);
      _openingHours = openingHours;
      _utcOffset = utcOffset;
      lastAvailability = availabilityRows;
      calendar = items.where((i) => i.active && i.calendar != null).firstOrNull?.calendar;
      lastOverview = includeOverview ? values[4] as MerchantOverview? : null;
      _ordersById = {for (final order in orderRows) order.id: order};
    }
    final ends = {for (final slot in availabilityRows) slot.id: slot.endsAt};
    final starts = {
      for (final slot in availabilityRows) slot.id: slot.startsAt,
    };
    return ui.BusinessSnapshot(
      reservations: reservationRows
          .map(
            (reservation) => ui.Reservation(
              reservation.id,
              'Customer',
              ui.lagosClock(starts[reservation.availabilityId] ?? reservation.createdAt),
              starts[reservation.availabilityId] == null
                  ? 'Time unavailable'
                  : _timeLabel(starts[reservation.availabilityId]!),
              reservation.guests,
              endsAt: ends[reservation.availabilityId],
              startsAt: starts[reservation.availabilityId],
              checkedInAt: reservation.checkedInAt,
              paid: reservation.paid,
              canCancelWithSimulatedRefund: reservation.canCancelWithSimulatedRefund,
              payment: reservation.payment,
            rescheduled: reservation.moves.isNotEmpty || moved.contains(reservation.id),
            moves: reservation.moves,
              scheduleKnown: starts.containsKey(reservation.availabilityId),
              confirmed: reservation.status == 'confirmed',
              status: reservation.status,
              guestName: reservation.guestName,
            ),
          )
          .toList(growable: false),
      orders: orderRows
          .map(
            (order) => ui.MerchantOrder(
              order.id,
              order.lines.isEmpty
                  ? 'Order'
                  : order.lines.map((line) => line.name).join(' + '),
              order.walkInName?.trim().isNotEmpty == true
                  ? order.walkInName!.trim()
                  : 'Customer',
              order.totalMinor,
              _orderStage(order.status),
              _minutesAgo(order.createdAt),
              currency: order.currency,
              pickupRequired: order.pickupRequired,
              delivery: order.delivery,
              paymentState: order.paymentState,
            payment: order.payment,
              deliveryAddress: order.deliveryAddress,
              status: order.status,
              createdAt: order.createdAt,
              cancellationReason: order.cancellationReason,
              cancelledAt: order.cancelledAt,
              lines: order.lines
                  .map(
                    (line) => ui.MerchantOrderLine(
                      name: line.name,
                      quantity: line.quantity,
                      unitPriceMinor: line.unitPriceMinor,
                      totalMinor: line.totalMinor,
                    ),
                  )
                  .toList(growable: false),
            ),
          )
          .toList(growable: false),
      menu: items
          .where((item) => item.kind != 'service')
          .map(
            (item) => ui.MenuItem(
              item.id,
              item.name,
              item.menuCategory ?? _kindLabel(item.kind),
              item.priceMinor,
              available: item.active && item.published,
              imageBytes: item.image,
              kind: item.kind,
              description: item.description,
              currency: item.currency,
              active: item.active,
            ),
          )
          .toList(growable: false),
      services: items
          .where((item) => item.kind == 'service')
          .map(
            (item) => ui.BusinessCapability(
              item.id,
              item.name,
              item.description ?? 'Merchant service',
              item.active && item.published,
              'Availability',
              item.active && item.published ? 'Published' : 'Not published',
              'Price',
              item.priceMinor,
            ),
          )
          .toList(growable: false),
    );
  }

  @override
  Future<ui.MerchantOrder> advanceOrder(
    String businessId,
    String orderId,
  ) async {
    final branchId = _requireBranch();
    var order = _ordersById[orderId];
    order ??= (await orders(
      businessId,
      branchId,
    )).where((candidate) => candidate.id == orderId).firstOrNull;
    if (order == null) {
      throw const BusinessApiFailure(404, 'Order is no longer available.');
    }
    if (order.status == 'ready' && order.pickupRequired) {
      throw const BusinessApiFailure(409, 'Verify the recipient code first.');
    }
    final next = switch (order.status) {
      'placed' => 'accepted',
      'accepted' => 'preparing',
      'preparing' => 'ready',
      'ready' => 'fulfilled',
      _ => throw const BusinessApiFailure(
        409,
        'This order cannot be advanced from its current status.',
      ),
    };
    final updated = await setOrderStatus(businessId, branchId, orderId, next);
    _ordersById = {..._ordersById, orderId: updated};
    return ui.MerchantOrder(
      updated.id,
      'Order',
      'Customer',
      updated.totalMinor,
      _orderStage(updated.status),
      _minutesAgo(updated.createdAt),
      currency: updated.currency,
      status: updated.status,
      createdAt: updated.createdAt,
      lines: updated.lines
          .map(
            (line) => ui.MerchantOrderLine(
              name: line.name,
              quantity: line.quantity,
              unitPriceMinor: line.unitPriceMinor,
              totalMinor: line.totalMinor,
            ),
          )
          .toList(growable: false),
    );
  }

  @override
  Future<ui.MenuItem> saveMenu(
    String businessId,
    ui.MenuItem item, {
    bool canPublish = true,
  }) async {
    final branchId = _requireBranch();
    if (item.photoRequest != null) {
      final saved = _map(await api.post(
        ['businesses', businessId, 'branches', branchId, 'menu'],
        {
          'requestKey': item.photoRequest,
          if (!item.id.startsWith('menu-local-')) 'id': item.id,
          'name': item.name.trim(),
          'kind': item.kind,
          'description': item.description ?? '',
          'category': item.category,
          'priceMinor': item.amount,
          'published': canPublish && item.available,
          'photo': item.imageBytes == null ? '' : 'data:image/jpeg;base64,${base64Encode(item.imageBytes!)}',
        },
      ));
      return ui.MenuItem(_string(saved, 'id'), item.name, item.category, item.amount,
        available: _boolean(saved, 'published'), kind: item.kind,
        description: item.description, imageBytes: item.imageBytes);
    }
    final body = <String, Object?>{
      'name': item.name.trim(),
      'kind': item.kind,
      'priceMinor': item.amount,
      'currency': item.currency,
      'published': canPublish && item.available,
    };
    final saved = item.id.startsWith('menu-local-')
        ? await createCatalogueItem(businessId, branchId, body)
        : await updateCatalogueItem(businessId, branchId, item.id, {
            'name': body['name'],
            'priceMinor': body['priceMinor'],
            if (canPublish || !item.available) 'published': body['published'],
            'active': item.active,
          });
    return ui.MenuItem(
      saved.id,
      saved.name,
      _kindLabel(saved.kind),
      saved.priceMinor,
      available: saved.published,
      kind: saved.kind,
      description: saved.description,
      currency: saved.currency,
      active: saved.active,
    );
  }

  Future<BranchServicesSettings> branchServices(String businessId, String branchId) =>
      _branchServices(businessId, branchId);

  Future<BranchServicesSettings> changeBranchService(
    String businessId,
    String branchId,
    BranchService service,
    bool enabled,
  ) => _branchServices(businessId, branchId, service: service, enabled: enabled);

  Future<BranchServicesSettings> _branchServices(
    String businessId,
    String branchId, {
    BranchService? service,
    bool? enabled,
  }) async {
    final path = ['businesses', businessId, 'branches', branchId, 'services'];
    final response = service == null
        ? await api.get(path)
        : await api.patch(path, {'key': service.apiKey, 'enabled': enabled!});
    try {
      return BranchServicesSettings.fromResponse(response);
    } on FormatException {
      throw const BusinessApiFailure(502, 'Branch services could not be verified. Refresh to retry.');
    }
  }

  @override
  Future<void> setService(
    String businessId,
    String serviceId,
    bool enabled,
  ) async {
    final branchId = _requireBranch();
    await updateCatalogueItem(businessId, branchId, serviceId, {
      'active': enabled,
      'published': enabled,
    });
  }

  Future<MerchantReservation> setReservation(
    String businessId,
    String reservationId,
    String status, {
    bool fullSimulatedRefund = false,
  }) => setReservationStatus(businessId, _requireBranch(), reservationId, status,
      fullSimulatedRefund: fullSimulatedRefund);

  Future<MerchantAvailability> setSlot(
    String businessId,
    String slotId,
    bool active,
  ) => setAvailabilityActive(businessId, _requireBranch(), slotId, active);

  Future<List<BranchHour>> loadHours(String businessId) =>
      hours(businessId, _requireBranch());

  Future<Object?> saveHours(String businessId, List<BranchHour> values) =>
      replaceHours(businessId, _requireBranch(), values);

  String _requireBranch() {
    final branch = selectedBranchId;
    if (branch == null) {
      throw const BusinessApiFailure(
        409,
        'Select an active branch before managing its operations.',
      );
    }
    return branch;
  }

  static ui.OrderStage _orderStage(String status) => switch (status) {
    'placed' => ui.OrderStage.fresh,
    'accepted' => ui.OrderStage.accepted,
    'preparing' => ui.OrderStage.preparing,
    'ready' => ui.OrderStage.ready,
    'fulfilled' => ui.OrderStage.completed,
    _ => ui.OrderStage.cancelled,
  };

  static String _kindLabel(String kind) => switch (kind) {
    'product' => 'Product',
    'service' => 'Service',
    'package' => 'Package',
    'event' => 'Event',
    _ => kind,
  };

  static int _minutesAgo(DateTime value) => DateTime.now()
      .difference(value.toLocal())
      .inMinutes
      .clamp(0, 1000000)
      .toInt();

  static String _timeLabel(DateTime value) {
    final local = ui.lagosClock(value);
    final hour = local.hour % 12 == 0 ? 12 : local.hour % 12;
    final minute = local.minute.toString().padLeft(2, '0');
    return '$hour:$minute ${local.hour < 12 ? 'AM' : 'PM'}';
  }

  Future<List<MerchantBranch>> branches(String businessId) async =>
      _list(await api.get(['businesses', businessId, 'branches']))
          .map(MerchantBranch.fromJson)
          .toList(growable: false);

  Future<MerchantBranch> createBranch(
    String businessId,
    Map<String, Object?> input,
  ) async => MerchantBranch.fromJson(
    _map(await api.post(['businesses', businessId, 'branches'], input)),
  );

  Future<MerchantBranch> createLocatedBranch(
    String businessId,
    Map<String, Object?> input,
  ) async => MerchantBranch.fromJson(
    _map(
      await api.post(['businesses', businessId, 'branches', 'located'], input),
    ),
  );

  Future<void> submitBranchLocation(
    String businessId,
    String branchId,
    Map<String, Object?> input,
  ) async {
    final path = ['businesses', businessId, 'branches', branchId, 'location'];
    final current = _map(await api.get(path));
    final proposal = current['proposal'];
    if (proposal is Map && proposal['status'] == 'pending') {
      throw const BusinessApiFailure(
        409,
        'A location change is already under review.',
      );
    }
    final draft = _map(
      await api.put(
        [...path, 'draft'],
        {...input, 'revision': proposal is Map ? proposal['revision'] : 0},
      ),
    );
    await api.post(
      [...path, _string(draft, 'id'), 'submit'],
      {'revision': _integer(draft, 'revision')},
    );
  }

  Future<MerchantBranch> updateBranch(
    String businessId,
    String branchId,
    Map<String, Object?> input,
  ) async => MerchantBranch.fromJson(
    _map(
      await api.patch(['businesses', businessId, 'branches', branchId], input),
    ),
  );

  Future<List<MerchantCatalogueItem>> catalogue(
    String businessId,
    String branchId,
  ) async => _list(
    await api.get([
      'businesses',
      businessId,
      'branches',
      branchId,
      'catalogue',
    ]),
  ).map(MerchantCatalogueItem.fromJson).toList(growable: false);

  Future<MerchantCatalogueItem> createCatalogueItem(
    String businessId,
    String branchId,
    Map<String, Object?> input,
  ) async => MerchantCatalogueItem.fromJson(
    _map(
      await api.post([
        'businesses',
        businessId,
        'branches',
        branchId,
        'catalogue',
      ], input),
    ),
  );

  Future<MerchantCatalogueItem> updateCatalogueItem(
    String businessId,
    String branchId,
    String itemId,
    Map<String, Object?> input,
  ) async => MerchantCatalogueItem.fromJson(
    _map(
      await api.patch([
        'businesses',
        businessId,
        'branches',
        branchId,
        'catalogue',
        itemId,
      ], input),
    ),
  );

  Future<List<MerchantAvailability>> availability(
    String businessId,
    String branchId,
  ) async => _list(
    await api.get([
      'businesses',
      businessId,
      'branches',
      branchId,
      'availability',
    ]),
  ).map(MerchantAvailability.fromJson).toList(growable: false);

  Future<MerchantAvailability> createAvailability(
    String businessId,
    String branchId,
    Map<String, Object?> input,
  ) async => MerchantAvailability.fromJson(
    _map(
      await api.post([
        'businesses',
        businessId,
        'branches',
        branchId,
        'availability',
      ], input),
    ),
  );

  Future<MerchantAvailability> setAvailabilityActive(
    String businessId,
    String branchId,
    String slotId,
    bool active,
  ) async => MerchantAvailability.fromJson(
    _map(
      await api.patch(
        [
          'businesses',
          businessId,
          'branches',
          branchId,
          'availability',
          slotId,
        ],
        {'active': active},
      ),
    ),
  );

  Future<List<MerchantReservation>> reservations(
    String businessId,
    String branchId,
  ) async => _list(
    await api.get([
      'businesses',
      businessId,
      'branches',
      branchId,
      'reservations',
    ]),
  ).map(MerchantReservation.fromJson).toList(growable: false);

  Future<MerchantReservation> setReservationStatus(
    String businessId,
    String branchId,
    String reservationId,
    String status, {
    bool fullSimulatedRefund = false,
  }) async => MerchantReservation.fromJson(
    _map(
      await api.patch(
        [
          'businesses',
          businessId,
          'branches',
          branchId,
          'reservations',
          reservationId,
          'status',
        ],
        {'status': status, if (fullSimulatedRefund) 'fullSimulatedRefund': true},
      ),
    ),
  );

  Future<List<MerchantOrder>> orders(
    String businessId,
    String branchId,
  ) async => _list(
    await api.get(['businesses', businessId, 'branches', branchId, 'orders']),
  ).map(MerchantOrder.fromJson).toList(growable: false);

  /// The business ledger balance shown on the web dashboard. This is not
  /// payout eligibility; the earnings screen reads that separately.
  Future<int> dashboardPayableBalance(String business) async {
    final finance = _map(await api.getPage(
      ['businesses', business, 'finance'],
      {'limit': '1', 'offset': '0'},
    ));
    final value = finance['payableMinor'];
    final amount = value is int
        ? value
        : value is String && RegExp(r'^-?\d+$').hasMatch(value)
        ? int.tryParse(value)
        : null;
    if (amount == null) {
      throw const BusinessApiFailure(502, 'The Business API returned an invalid payable balance.');
    }
    return amount;
  }

  Future<int> availableBalance(String business) async {
    final summary = await api.get(['businesses', business, 'settlement-summary']);
    return _integer(_map(summary), 'eligibleMinor');
  }

  Future<MerchantFunds> funds(String business, {int offset = 0, Map<String, String> filters = const {}}) async {
    final values = await Future.wait([
      api.get(['businesses', business, 'settlement-summary']),
      api.getPage(['businesses', business, 'finance'], {'limit': '21', 'offset': '$offset', ...filters}),
    ]);
    final summary = _map(values.first);
    final finance = _map(values.last);
    final payments = _list(finance['payments']);
    final payouts = _list(finance['batches']);
    return MerchantFunds(
      _integer(summary, 'eligibleMinor'),
      summary['environment'] == 'simulated',
      payments.take(20).toList(),
      payouts.take(20).toList(),
      canSimulateWithdrawal: summary['environment'] == 'simulated' && summary['recipient'] == true,
      settlementEnvironment: summary['environment'] is String ? summary['environment'] as String : null,
      recipientConfigured: summary['recipient'] is bool ? summary['recipient'] as bool : null,
      payable: int.tryParse('${finance['payableMinor']}'),
      recoveryDebt: int.tryParse('${finance['recoveryDebtMinor']}'),
      hasMore: payments.length > 20 || payouts.length > 20,
      policy: finance['policy'] is Map<String, dynamic> ? _map(finance['policy']) : null,
    );
  }

  Future<void> simulatedPayout(String business, String key, int amount) async {
    if (amount <= 0) throw const BusinessApiFailure(400, 'Invalid amount.');
    final receipt = _map(await api.post(
      ['businesses', business, 'simulated-payouts'],
      {'requestKey': key, 'amountMinor': amount.toString()},
    ));
    if (receipt['businessId'] != business || receipt['status'] != 'succeeded' ||
        _integer(receipt, 'amountMinor') != amount || _string(receipt, 'id').isEmpty) {
      throw const BusinessApiFailure(502, 'Check withdrawal history before retrying.');
    }
  }

  Future<void> saveCalendar(String business, Map<String, Object?> input) async {
    await api.post(
      ['businesses', business, 'branches', _requireBranch(), 'reservation-calendar'],
      input,
    );
  }

  Future<void> addWalkIn(String business, String key, String name,
      Map<String, int> quantities) async {
    await api.post(
      ['businesses', business, 'branches', _requireBranch(), 'orders'],
      {
        'requestKey': key,
        'customerSubject': 'walk-in:$key',
        if (name.trim().isNotEmpty) 'customerName': name.trim(),
        'items': [
          for (final entry in quantities.entries)
            {'catalogueId': entry.key, 'quantity': entry.value},
        ],
      },
    );
  }

  Future<void> admitGuest(String business, String id, String? token) async {
    final result = _map(await api.post(
      ['businesses', business, 'branches', _requireBranch(), 'tickets',
        token == null ? 'check-in' : 'redemption'],
      token == null ? {'id': id} : {'token': token},
    ));
    if (result['id'] != id || !{'checked_in', 'redeemed'}.contains(result['status'])) {
      throw const BusinessApiFailure(502, 'Check the guest record before retrying.');
    }
  }

  Future<void> verifyRecipient(String businessId, String orderId, String code) async {
    final proof = code.trim().toUpperCase();
    if (!RegExp(r'^[A-F0-9]{16}$').hasMatch(proof)) {
      throw const BusinessApiFailure(400, 'Enter a valid recipient code.');
    }
    final receipt = _map(await api.post(
      ['businesses', businessId, 'branches', _requireBranch(), 'orders', orderId, 'pickup'],
      {'code': proof},
    ));
    if (receipt['id'] != orderId || receipt['status'] != 'fulfilled') {
      throw const BusinessApiFailure(502, 'Check the order before retrying.');
    }
  }

  Future<MerchantOrder> setOrderStatus(
    String businessId,
    String branchId,
    String orderId,
    String status, {
    String? cancellationReason,
  }) async => MerchantOrder.fromJson(
    _map(
      await api.patch(
        [
          'businesses',
          businessId,
          'branches',
          branchId,
          'orders',
          orderId,
          'status',
        ],
        {'status': status, if (cancellationReason != null) 'cancellationReason': cancellationReason},
      ),
    ),
  );

  Future<List<BranchHour>> hours(String businessId, String branchId) async =>
      _list(
        await api.get([
          'businesses',
          businessId,
          'branches',
          branchId,
          'hours',
        ]),
      ).map(BranchHour.fromJson).toList(growable: false);

  Future<Object?> replaceHours(
    String businessId,
    String branchId,
    List<BranchHour> hours,
  ) => api.patch(
    ['businesses', businessId, 'branches', branchId, 'hours'],
    {'slots': hours.map((hour) => hour.toJson()).toList(growable: false)},
  );

  Future<MerchantEventConfig> event(
    String businessId,
    String branchId,
    String itemId,
  ) async => MerchantEventConfig.fromJson(
    _map(
      await api.get([
        'businesses',
        businessId,
        'branches',
        branchId,
        'events',
        itemId,
      ]),
    ),
  );

  Future<MerchantEventConfig> configureEvent(
    String businessId,
    String branchId,
    String itemId,
    Map<String, Object?> input,
  ) async => MerchantEventConfig.fromJson(
    _map(
      await api.patch([
        'businesses',
        businessId,
        'branches',
        branchId,
        'events',
        itemId,
      ], input),
    ),
  );

  Future<List<MerchantPackageComponent>> packageComponents(
    String businessId,
    String branchId,
    String itemId,
  ) async => _list(
    await api.get([
      'businesses',
      businessId,
      'branches',
      branchId,
      'packages',
      itemId,
    ]),
  ).map(MerchantPackageComponent.fromJson).toList(growable: false);

  Future<Object?> replacePackageComponents(
    String businessId,
    String branchId,
    String itemId,
    List<Map<String, Object>> components,
  ) => api.patch(
    ['businesses', businessId, 'branches', branchId, 'packages', itemId],
    {'components': components},
  );

  /// An unavailable overview does not make branch records or the finance
  /// panel unavailable. A denied overview reveals no metrics; scoped list
  /// requests still enforce their own permissions. Preserve session expiry.
  Future<MerchantOverview?> dashboardOverview(String businessId) async {
    try {
      return await overview(businessId);
    } on BusinessApiFailure catch (failure) {
      if (failure.statusCode == 401) rethrow;
      return null;
    }
  }

  Future<MerchantOverview> overview(String businessId) async =>
      MerchantOverview.fromJson(
        _map(await api.get(['businesses', businessId, 'overview'])),
      );

  Future<List<MerchantStaffGrant>> staff(String businessId) async =>
      _list(await api.get(['businesses', businessId, 'staff']))
          .map(MerchantStaffGrant.fromJson)
          .toList(growable: false);

  Future<Object?> grantStaff(
    String businessId, {
    required String email,
    required String role,
    String? branchId,
  }) => api.post(
    ['businesses', businessId, 'staff', 'email'],
    {
      'email': email,
      'role': role,
      if (branchId != null) 'branchId': branchId,
    },
  );

  Future<Object?> revokeStaff(
    String businessId, {
    required String subject,
    required String role,
    String? branchId,
  }) => api.post(
    ['businesses', businessId, 'staff', 'revocations'],
    {
      'subject': subject,
      'role': role,
      if (branchId != null) 'branchId': branchId,
    },
  );
}

List<Map<String, dynamic>> _list(Object? value) {
  if (value is! List || value.any((item) => item is! Map<String, dynamic>)) {
    throw const BusinessApiFailure(
      502,
      'The Business API returned an invalid list response.',
    );
  }
  return value.cast<Map<String, dynamic>>();
}

Map<String, dynamic> _map(Object? value) {
  if (value is! Map<String, dynamic>) {
    throw const BusinessApiFailure(
      502,
      'The Business API returned an invalid record response.',
    );
  }
  return value;
}

String _string(
  Map<String, dynamic> json,
  String key, {
  List<String> fallbackKeys = const [],
}) {
  final value = json[key] ?? _firstValue(json, fallbackKeys);
  if (value is! String || value.isEmpty) {
    throw BusinessApiFailure(502, 'The Business API returned invalid "$key".');
  }
  return value;
}

String? _optionalString(
  Map<String, dynamic> json,
  String key, {
  List<String> fallbackKeys = const [],
}) {
  final value = json[key] ?? _firstValue(json, fallbackKeys);
  if (value == null) return null;
  if (value is! String) {
    throw BusinessApiFailure(502, 'The Business API returned invalid "$key".');
  }
  return value;
}

// Omitted or invalid order amounts are unavailable. Never infer an order
// total from its items or display an unavailable amount as zero.
int? _orderMinor(Object? value) {
  final text = value is String ? value.trim() : '$value';
  final digits = RegExp(r'^([0-9]+)(?:\.0+)?$').firstMatch(text)?.group(1);
  return digits == null ? null : int.tryParse(digits);
}

int _integer(
  Map<String, dynamic> json,
  String key, {
  List<String> fallbackKeys = const [],
}) {
  final value = json[key] ?? _firstValue(json, fallbackKeys);
  final parsed = value is int ? value : int.tryParse('$value');
  if (parsed == null || parsed < 0) {
    throw BusinessApiFailure(502, 'The Business API returned invalid "$key".');
  }
  return parsed;
}

Object? _firstValue(Map<String, dynamic> json, List<String> keys) {
  for (final key in keys) {
    if (json[key] != null) return json[key];
  }
  return null;
}

bool _boolean(Map<String, dynamic> json, String key) {
  final value = json[key];
  if (value is! bool) {
    throw BusinessApiFailure(502, 'The Business API returned invalid "$key".');
  }
  return value;
}

DateTime _dateTime(Map<String, dynamic> json, String key) {
  final raw = _string(json, key);
  final value = DateTime.tryParse(raw);
  if (value == null) {
    throw BusinessApiFailure(502, 'The Business API returned invalid "$key".');
  }
  return value;
}

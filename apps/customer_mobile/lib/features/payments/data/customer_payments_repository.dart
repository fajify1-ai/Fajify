import 'dart:convert';

import 'payment_models.dart';

typedef CustomerJsonDecoder<T> = T Function(Object? json);

/// The `request` call shape implemented by AuthenticatedCustomerTransport in
/// the API foundation. Passing its method tear-off keeps auth/session storage
/// owned by the shared client and allows isolated mock-backed tests.
typedef AuthenticatedCustomerRequest = Future<T> Function<T>(
  String method,
  List<String> pathSegments, {
  Map<String, String> queryParameters,
  Map<String, dynamic>? body,
  String? requestKey,
  required CustomerJsonDecoder<T> decode,
});

typedef CustomerAccountIdentity = Future<String?> Function();

class CustomerPaymentsRepository {
  CustomerPaymentsRepository({
    required this._request,
    required this._accountIdentity,
  });

  final AuthenticatedCustomerRequest _request;
  final CustomerAccountIdentity _accountIdentity;
  final Map<String, ({String fingerprint, Future<Object?> future})> _writes =
      {};

  Future<PaidHold> createHold(PaidHoldRequest input) {
    final sourceId = _liveId(input.sourceId, 'sourceId');
    final quantityValid = input.quantity >= 1 && input.quantity <= 50;
    final guestName = input.guestName.trim();
    if (!quantityValid || guestName.isEmpty || guestName.length > 120) {
      throw ArgumentError('Hold quantity or guest name is invalid.');
    }
    final key = _requestKey(input.requestKey);
    final body = <String, dynamic>{
      'kind': input.kind.name,
      'sourceId': sourceId,
      'quantity': input.quantity,
      'guestName': guestName,
      'requestKey': key,
    };
    return _write(
      'POST',
      'customer/paid-holds',
      key,
      body,
      () => _request(
        'POST',
        ['customer', 'paid-holds'],
        body: body,
        requestKey: key,
        decode: (raw) {
          final hold = PaidHold.fromJson(raw);
          if (hold.kind != input.kind ||
              hold.quantity != input.quantity ||
              hold.guestName != guestName ||
              (input.kind == PaidHoldKind.ticket
                          ? hold.catalogueId
                          : hold.availabilityId)
                      ?.toLowerCase() !=
                  sourceId.toLowerCase()) {
            throw const FormatException('Hold does not match the request.');
          }
          return hold;
        },
      ),
    );
  }

  Future<CustomerPage<PaidHold>> listHolds({int limit = 20, int offset = 0}) =>
      _page(
        ['customer', 'paid-holds'],
        limit: limit,
        offset: offset,
        decode: PaidHold.fromJson,
        idOf: (v) => v.id,
      );

  Future<PaidHold> cancelHold(String holdId) {
    final id = _liveId(holdId, 'holdId');
    return _write(
      'POST',
      'customer/paid-holds/$id/cancellation',
      id,
      const {},
      () => _request(
        'POST',
        ['customer', 'paid-holds', id, 'cancellation'],
        body: const {},
        decode: (raw) {
          final hold = PaidHold.fromJson(raw);
          _matchId(hold.id, id);
          return hold;
        },
      ),
    );
  }

  Future<PreparedPaymentIntent> prepareOrderPayment({
    required String orderId,
    required String requestKey,
  }) {
    final id = _liveId(orderId, 'orderId');
    final key = _requestKey(requestKey);
    final body = <String, dynamic>{'requestKey': key};
    return _write(
      'POST',
      'customer/orders/$id/payment-intent',
      key,
      body,
      () => _request(
        'POST',
        ['customer', 'orders', id, 'payment-intent'],
        body: body,
        requestKey: key,
        decode: (raw) {
          final intent = PreparedPaymentIntent.fromJson(raw);
          _matchId(intent.orderId, id);
          if (intent.checkoutEnabled) {
            throw const FormatException('Unsupported checkout capability.');
          }
          return intent;
        },
      ),
    );
  }

  Future<PreparedPaymentIntent> retryOrderPayment({
    required String orderId,
    required String previousPaymentIntentId,
    required String requestKey,
  }) {
    final id = _liveId(orderId, 'orderId');
    final priorIntent = _liveId(
      previousPaymentIntentId,
      'previousPaymentIntentId',
    );
    final key = _requestKey(requestKey);
    final body = <String, dynamic>{
      'previousPaymentIntentId': priorIntent,
      'requestKey': key,
    };
    return _write(
      'POST',
      'customer/orders/$id/payment-retry',
      key,
      body,
      () => _request(
        'POST',
        ['customer', 'orders', id, 'payment-retry'],
        body: body,
        requestKey: key,
        decode: (raw) {
          final intent = PreparedPaymentIntent.fromJson(raw);
          _matchId(intent.orderId, id);
          if (intent.checkoutEnabled) {
            throw const FormatException('Unsupported checkout capability.');
          }
          return intent;
        },
      ),
    );
  }

  Future<PaymentStatusView> paymentStatus(String paymentIntentId) {
    final id = _liveId(paymentIntentId, 'paymentIntentId');
    return _read(['customer', 'payments', id], (raw) {
      final payment = PaymentStatusView.fromJson(raw);
      _matchId(payment.paymentIntentId, id);
      return payment;
    });
  }

  Future<OrderPaymentLink> orderPaymentState(String orderId) => _read([
    'customer',
    'orders',
    _liveId(orderId, 'orderId'),
    'payment-state',
  ], OrderPaymentLink.fromJson);

  /// Backend checkout is currently simulated and explicitly disabled. Keep
  /// capability visible to callers without invoking the simulated write.
  Future<CheckoutCapability> checkoutCapability(String paymentIntentId) async {
    final id = _liveId(paymentIntentId, 'paymentIntentId');
    await _requireAccount();
    return CheckoutCapability(
      mode: CheckoutMode.simulated,
      enabled: false,
      paymentIntentId: id,
    );
  }

  Future<CustomerRefund> requestRefund({
    required String paymentIntentId,
    required String requestKey,
    required BigInt amountMinor,
    required String reason,
  }) {
    final id = _liveId(paymentIntentId, 'paymentIntentId');
    final key = _requestKey(requestKey);
    final cleanReason = reason.trim();
    if (amountMinor <= BigInt.zero ||
        amountMinor.toString().length > 16 ||
        cleanReason.length < 5 ||
        cleanReason.length > 500) {
      throw ArgumentError('Refund amount or reason is invalid.');
    }
    final body = <String, dynamic>{
      'requestKey': key,
      'amountMinor': amountMinor.toString(),
      'reason': cleanReason,
    };
    return _write(
      'POST',
      'customer/payments/$id/refunds',
      key,
      body,
      () => _request(
        'POST',
        ['customer', 'payments', id, 'refunds'],
        body: body,
        requestKey: key,
        decode: (raw) {
          final refund = CustomerRefund.fromJson(raw);
          _matchId(refund.paymentIntentId, id);
          if (refund.amountMinor != amountMinor) {
            throw const FormatException(
              'Refund amount does not match request.',
            );
          }
          return refund;
        },
      ),
    );
  }

  Future<CustomerPage<CustomerRefund>> listRefunds({
    int limit = 20,
    int offset = 0,
  }) => _page(
    ['customer', 'refunds'],
    limit: limit,
    offset: offset,
    decode: CustomerRefund.fromJson,
    idOf: (v) => v.id,
  );

  Future<CustomerReceipt> receipt(String paymentIntentId) {
    final id = _liveId(paymentIntentId, 'paymentIntentId');
    return _read(['customer', 'payments', id, 'receipt'], (raw) {
      final receipt = CustomerReceipt.fromJson(raw);
      _matchId(receipt.id, id);
      return receipt;
    });
  }

  Future<CustomerPage<T>> _page<T>(
    List<String> path, {
    required int limit,
    required int offset,
    required T Function(Object?) decode,
    required String Function(T) idOf,
  }) async {
    _validatePage(limit, offset);
    final account = await _requireAccount();
    final page = await _request(
      'GET',
      path,
      queryParameters: {'limit': '$limit', 'offset': '$offset'},
      decode: (json) => _decodePage(json, decode, offset, idOf),
    );
    await _ensureAccount(account);
    return page;
  }

  Future<T> _read<T>(List<String> path, T Function(Object?) decode) async {
    final account = await _requireAccount();
    final result = await _request('GET', path, decode: decode);
    await _ensureAccount(account);
    return result;
  }

  Future<T> _write<T>(
    String method,
    String operation,
    String key,
    Object? body,
    Future<T> Function() send,
  ) async {
    final account = await _requireAccount();
    final mapKey = '$account $method $operation $key';
    final fingerprint = jsonEncode(body);
    final prior = _writes[mapKey];
    if (prior != null) {
      if (prior.fingerprint != fingerprint) {
        throw StateError(
          'This request key was already used with other details.',
        );
      }
      final value = await prior.future;
      await _ensureAccount(account);
      return value as T;
    }
    final future = send();
    _writes[mapKey] = (fingerprint: fingerprint, future: future);
    try {
      final value = await future;
      await _ensureAccount(account);
      return value;
    } finally {
      _writes.remove(mapKey);
    }
  }

  Future<String> _requireAccount() async {
    final id = await _accountIdentity();
    if (id == null || id.isEmpty) {
      throw StateError('A signed in customer account is required.');
    }
    return id;
  }

  Future<void> _ensureAccount(String original) async {
    if (await _accountIdentity() != original) {
      throw StateError('The customer account changed during this request.');
    }
  }

  static CustomerPage<T> _decodePage<T>(
    Object? json,
    T Function(Object?) decode,
    int requestedOffset,
    String Function(T) idOf,
  ) {
    final m = paymentJsonMap(json);
    final items = m['items'];
    if (items is! List) throw const FormatException('Invalid page items.');
    final next = m['nextOffset'];
    if (next != null && (next is! int || next <= requestedOffset)) {
      throw const FormatException('Invalid page cursor.');
    }
    final seen = <String>{};
    final result = <T>[];
    for (final raw in items) {
      final item = decode(raw);
      if (seen.add(idOf(item))) result.add(item);
    }
    return CustomerPage<T>(
      items: List.unmodifiable(result),
      nextOffset: next as int?,
    );
  }

  static void _validatePage(int limit, int offset) {
    if (limit < 1 || limit > 50 || offset < 0 || offset > 10000) {
      throw ArgumentError(
        'Pagination must satisfy limit 1–50 and offset 0–10000.',
      );
    }
  }

  static void _matchId(String actual, String expected) {
    if (actual.toLowerCase() != expected.toLowerCase()) {
      throw const FormatException(
        'Server response does not match the requested resource.',
      );
    }
  }

  static String _liveId(String value, String name) {
    final id = value.trim();
    if (!RegExp(
          r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89a-fA-F][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$',
        ).hasMatch(id) ||
        RegExp(
          r'^(demo|mock|fixture|sample|simulated|local)-',
          caseSensitive: false,
        ).hasMatch(id)) {
      throw ArgumentError.value(value, name, 'A live UUID is required.');
    }
    return id;
  }

  static String _requestKey(String value) {
    if (!RegExp(r'^[A-Za-z0-9_-]{8,100}$').hasMatch(value)) {
      throw ArgumentError.value(value, 'requestKey');
    }
    return value;
  }
}

class CustomerPage<T> {
  const CustomerPage({required this.items, required this.nextOffset});
  final List<T> items;
  final int? nextOffset;
}

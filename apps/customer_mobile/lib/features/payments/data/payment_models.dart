/// Contract models for customer paid holds and payments. Amounts stay in
/// integer minor units; this layer never calculates a charge from local prices.
enum PaidHoldKind { reservation, ticket }

enum PaidHoldStatus { held, confirmed, expired, cancelled, late }

enum PaymentStatus { pending, succeeded, failed, cancelled }

enum CustomerPaymentState { pending, failed, verifiedSuccess, cancelled }

enum RefundStatus {
  requested,
  approved,
  submitting,
  pending,
  processed,
  failed,
  uncertain,
  rejected,
}

enum CheckoutMode { simulated }

enum ReceiptPaymentMode { simulated, test, live, unknown }

/// The authenticated order-to-intent link. The route changes after a
/// server-side retry; never trust an intent ID submitted in a URL or locally.
class OrderPaymentLink {
  const OrderPaymentLink({
    required this.paymentIntentId,
    required this.status,
    required this.mode,
    required this.submitted,
    required this.delivery,
  });
  final String? paymentIntentId;
  final PaymentStatus? status;
  final String? mode;
  final bool submitted, delivery;
  factory OrderPaymentLink.fromJson(Object? raw) {
    final m = _map(raw);
    final id = _nullableUuid(m, 'paymentIntentId');
    final status = m['status'] == null ? null : _paymentStatus(m, 'status');
    final mode = _nullableString(m, 'mode');
    final submitted = _bool(m, 'submitted');
    if (id == null
        ? (status != null || mode != null || submitted)
        : (status == null || !['legacy', 'simulated'].contains(mode))) {
      throw const FormatException('Invalid order payment link.');
    }
    return OrderPaymentLink(
      paymentIntentId: id,
      status: status,
      mode: mode,
      submitted: submitted,
      delivery: _bool(m, 'delivery'),
    );
  }
}

class PaidHoldRequest {
  const PaidHoldRequest({
    required this.kind,
    required this.sourceId,
    required this.quantity,
    required this.guestName,
    required this.requestKey,
  });

  final PaidHoldKind kind;

  /// Availability ID for reservations; event catalogue ID for tickets.
  final String sourceId;
  final int quantity;
  final String guestName;
  final String requestKey;
}

class PaidHold {
  const PaidHold({
    required this.id,
    required this.paymentIntentId,
    required this.kind,
    required this.status,
    required this.quantity,
    required this.expiresAt,
    required this.reservationId,
    required this.businessId,
    required this.branchId,
    required this.catalogueId,
    required this.availabilityId,
    required this.guestName,
    required this.createdAt,
    this.amountMinor,
    this.currency,
  });

  final String id;
  final String paymentIntentId;
  final PaidHoldKind kind;
  final PaidHoldStatus status;
  final int quantity;
  final DateTime expiresAt;
  final String? reservationId;
  final String businessId;
  final String branchId;
  final String catalogueId;
  final String? availabilityId;
  final String guestName;
  final DateTime createdAt;
  final BigInt? amountMinor;
  final String? currency;

  factory PaidHold.fromJson(Object? json) {
    final m = _map(json);
    return PaidHold(
      id: _uuid(m, 'id'),
      paymentIntentId: _uuid(m, 'paymentIntentId'),
      kind: _enum(m, 'kind', {
        'reservation': PaidHoldKind.reservation,
        'ticket': PaidHoldKind.ticket,
      }),
      status: _enum(m, 'status', {
        'held': PaidHoldStatus.held,
        'confirmed': PaidHoldStatus.confirmed,
        'expired': PaidHoldStatus.expired,
        'cancelled': PaidHoldStatus.cancelled,
        'late': PaidHoldStatus.late,
      }),
      quantity: _int(m, 'quantity'),
      expiresAt: _date(m, 'expiresAt'),
      reservationId: _nullableUuid(m, 'reservationId'),
      businessId: _uuid(m, 'businessId'),
      branchId: _uuid(m, 'branchId'),
      catalogueId: _uuid(m, 'catalogueId'),
      availabilityId: _nullableUuid(m, 'availabilityId'),
      guestName: _string(m, 'guestName'),
      createdAt: _date(m, 'createdAt'),
      amountMinor: m.containsKey('amountMinor')
          ? _minor(m, 'amountMinor')
          : null,
      currency: m.containsKey('currency') ? _currency(m, 'currency') : null,
    );
  }
}

class PreparedPaymentIntent {
  const PreparedPaymentIntent({
    required this.paymentIntentId,
    required this.orderId,
    required this.amountMinor,
    required this.currency,
    required this.status,
    required this.checkoutEnabled,
  });

  final String paymentIntentId;
  final String orderId;
  final BigInt amountMinor;
  final String currency;
  final PaymentStatus status;
  final bool checkoutEnabled;

  factory PreparedPaymentIntent.fromJson(Object? json) {
    final m = _map(json);
    return PreparedPaymentIntent(
      paymentIntentId: _uuid(m, 'paymentIntentId'),
      orderId: _uuid(m, 'orderId'),
      amountMinor: _minor(m, 'amountMinor'),
      currency: _currency(m, 'currency'),
      status: _paymentStatus(m, 'status'),
      checkoutEnabled: _bool(m, 'checkoutEnabled'),
    );
  }
}

class PaymentEvent {
  const PaymentEvent({
    required this.type,
    required this.previousStatus,
    required this.status,
    required this.createdAt,
  });
  final String type;
  final String? previousStatus;
  final String status;
  final DateTime createdAt;

  factory PaymentEvent.fromJson(Object? json) {
    final m = _map(json);
    return PaymentEvent(
      type: _string(m, 'type'),
      previousStatus: _nullableString(m, 'previousStatus'),
      status: _string(m, 'status'),
      createdAt: _date(m, 'createdAt'),
    );
  }
}

class PaymentStatusView {
  const PaymentStatusView({
    required this.paymentIntentId,
    required this.status,
    required this.amountMinor,
    required this.currency,
    required this.createdAt,
    required this.verifiedAt,
    required this.events,
  });
  final String paymentIntentId;
  final PaymentStatus status;
  final BigInt amountMinor;
  final String currency;
  final DateTime createdAt;
  final DateTime? verifiedAt;
  final List<PaymentEvent> events;
  bool get isSimulated => events.any(
    (event) =>
        event.type.startsWith('simulated_') ||
        event.type.startsWith('payment.simulated.'),
  );

  /// A terminal backend status alone is insufficient to claim a verified
  /// capture; the authoritative verification timestamp must also be present.
  CustomerPaymentState get customerState => switch (status) {
    PaymentStatus.pending => CustomerPaymentState.pending,
    PaymentStatus.failed => CustomerPaymentState.failed,
    PaymentStatus.cancelled => CustomerPaymentState.cancelled,
    PaymentStatus.succeeded
        when verifiedAt != null &&
            !verifiedAt!.isBefore(createdAt) &&
            !isSimulated =>
      CustomerPaymentState.verifiedSuccess,
    PaymentStatus.succeeded => CustomerPaymentState.pending,
  };

  factory PaymentStatusView.fromJson(Object? json) {
    final m = _map(json);
    final rawEvents = m['events'];
    if (rawEvents is! List) throw const FormatException('Invalid events.');
    return PaymentStatusView(
      paymentIntentId: _uuid(m, 'paymentIntentId'),
      status: _paymentStatus(m, 'status'),
      amountMinor: _minor(m, 'amountMinor'),
      currency: _currency(m, 'currency'),
      createdAt: _date(m, 'createdAt'),
      verifiedAt: m['verifiedAt'] == null ? null : _date(m, 'verifiedAt'),
      events: List.unmodifiable(rawEvents.map(PaymentEvent.fromJson)),
    );
  }
}

class CheckoutCapability {
  const CheckoutCapability({
    required this.mode,
    required this.enabled,
    required this.paymentIntentId,
  });
  final CheckoutMode mode;
  final bool enabled;
  final String paymentIntentId;
}

class CustomerRefund {
  const CustomerRefund({
    required this.id,
    required this.paymentIntentId,
    required this.amountMinor,
    required this.status,
    required this.reason,
    required this.createdAt,
  });
  final String id;
  final String paymentIntentId;
  final BigInt amountMinor;
  final RefundStatus status;
  final String reason;
  final DateTime createdAt;

  factory CustomerRefund.fromJson(Object? json) {
    final m = _map(json);
    return CustomerRefund(
      id: _uuid(m, 'id'),
      paymentIntentId: _uuid(m, 'paymentIntentId'),
      amountMinor: _minor(m, 'amountMinor', positive: true),
      status: _enum(m, 'status', {
        'requested': RefundStatus.requested,
        'approved': RefundStatus.approved,
        'submitting': RefundStatus.submitting,
        'pending': RefundStatus.pending,
        'processed': RefundStatus.processed,
        'failed': RefundStatus.failed,
        'uncertain': RefundStatus.uncertain,
        'rejected': RefundStatus.rejected,
      }),
      reason: _string(m, 'reason'),
      createdAt: _date(m, 'createdAt'),
    );
  }
}

class CustomerReceipt {
  const CustomerReceipt({
    required this.id,
    required this.amountMinor,
    required this.currency,
    required this.verifiedAt,
    required this.filename,
    required this.contentType,
    required this.content,
    this.paymentMode = ReceiptPaymentMode.unknown,
  });
  final String id;
  final BigInt amountMinor;
  final String currency;
  final DateTime verifiedAt;
  final String filename;
  final String contentType;
  final String content;
  final ReceiptPaymentMode paymentMode;
  bool get isSimulated =>
      paymentMode == ReceiptPaymentMode.simulated ||
      content.toLowerCase().contains('simulated payment outcome');

  bool matches(PaymentStatusView payment) =>
      id.toLowerCase() == payment.paymentIntentId.toLowerCase() &&
      amountMinor == payment.amountMinor &&
      currency == payment.currency &&
      payment.status == PaymentStatus.succeeded &&
      payment.verifiedAt != null &&
      !payment.verifiedAt!.isBefore(payment.createdAt) &&
      verifiedAt.isAtSameMomentAs(payment.verifiedAt!);

  bool verifiesLivePayment(PaymentStatusView payment) =>
      matches(payment) &&
      !isSimulated &&
      paymentMode == ReceiptPaymentMode.live &&
      payment.customerState == CustomerPaymentState.verifiedSuccess;

  factory CustomerReceipt.fromJson(Object? json) {
    final m = _map(json);
    final content = _string(m, 'content');
    final contentType = _string(m, 'contentType');
    if (contentType != 'text/plain' || content.length > 16384) {
      throw const FormatException('Invalid receipt content.');
    }
    return CustomerReceipt(
      id: _uuid(m, 'id'),
      amountMinor: _minor(m, 'amount_minor'),
      currency: _currency(m, 'currency'),
      verifiedAt: _date(m, 'verified_at'),
      filename: _string(m, 'filename'),
      contentType: contentType,
      content: content,
      paymentMode: switch (m['payment_mode']) {
        'simulated' => ReceiptPaymentMode.simulated,
        'test' => ReceiptPaymentMode.test,
        'live' => ReceiptPaymentMode.live,
        _ => ReceiptPaymentMode.unknown,
      },
    );
  }
}

Map<String, dynamic> paymentJsonMap(Object? json) => _map(json);

Map<String, dynamic> _map(Object? json) {
  if (json is Map<String, dynamic>) return json;
  if (json is Map) return json.map((key, value) => MapEntry('$key', value));
  throw const FormatException('Expected an object.');
}

String _string(Map<String, dynamic> m, String key) {
  final value = m[key];
  if (value is! String) throw FormatException('Invalid $key.');
  return value;
}

String? _nullableString(Map<String, dynamic> m, String key) =>
    m[key] == null ? null : _string(m, key);
bool _bool(Map<String, dynamic> m, String key) {
  final value = m[key];
  if (value is! bool) throw FormatException('Invalid $key.');
  return value;
}

int _int(Map<String, dynamic> m, String key) {
  final value = m[key];
  if (value is! int) throw FormatException('Invalid $key.');
  return value;
}

String _uuid(Map<String, dynamic> m, String key) {
  final value = _string(m, key);
  if (!RegExp(
    r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89a-fA-F][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$',
  ).hasMatch(value)) {
    throw FormatException('Invalid $key.');
  }
  return value;
}

String? _nullableUuid(Map<String, dynamic> m, String key) =>
    m[key] == null ? null : _uuid(m, key);

BigInt _minor(Map<String, dynamic> m, String key, {bool positive = false}) {
  final value = m[key];
  final text = value is String || value is int ? value.toString() : '';
  if (!(positive ? RegExp(r'^[1-9][0-9]*$') : RegExp(r'^[0-9]+$')).hasMatch(
    text,
  )) {
    throw FormatException('Invalid $key.');
  }
  return BigInt.parse(text);
}

String _currency(Map<String, dynamic> m, String key) {
  final value = _string(m, key);
  if (value != 'NGN') throw FormatException('Unsupported $key.');
  return value;
}

DateTime _date(Map<String, dynamic> m, String key) {
  final value = _string(m, key);
  if (!RegExp(r'^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$').hasMatch(value)) {
    throw FormatException('Invalid $key.');
  }
  return DateTime.parse(value).toUtc();
}

T _enum<T>(Map<String, dynamic> m, String key, Map<String, T> allowed) {
  final value = _string(m, key);
  final decoded = allowed[value];
  if (decoded == null) throw FormatException('Unknown $key.');
  return decoded;
}

PaymentStatus _paymentStatus(Map<String, dynamic> m, String key) =>
    _enum(m, key, {
      'pending': PaymentStatus.pending,
      'succeeded': PaymentStatus.succeeded,
      'failed': PaymentStatus.failed,
      'cancelled': PaymentStatus.cancelled,
    });

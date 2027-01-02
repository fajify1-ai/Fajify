import '../../core/customer_api/customer_api.dart';
import '../bookings/data/models/customer_reservation.dart'
    show ReservationRecord, ReservationStatus;
import '../orders/data/order_models.dart';
import '../payments/data/payment_models.dart';
import '../rides/customer_rides_repository.dart';

enum ActivityKind { reservation, order, payment, ride }

extension ActivityKindLabel on ActivityKind {
  String get label => switch (this) {
    ActivityKind.reservation => 'Bookings',
    ActivityKind.order => 'Orders',
    ActivityKind.payment => 'Payments',
    ActivityKind.ride => 'Rides',
  };
}

class ActivityEntry {
  const ActivityEntry(
    this.kind,
    this.id,
    this.title,
    this.status,
    this.createdAt, {
    this.amountMinor,
    this.currency,
  });
  final ActivityKind kind;
  final String id, title, status;
  final DateTime createdAt;
  final BigInt? amountMinor;
  final String? currency;
  String get key => '${kind.name}:$id';
}

class ActivityDetail {
  const ActivityDetail(
    this.entry, {
    this.payment,
    this.receipt,
    this.paymentUnavailable = false,
    this.delivery = false,
    this.simulated = false,
  });
  final ActivityEntry entry;
  final PaymentStatusView? payment;
  final CustomerReceipt? receipt;
  final bool paymentUnavailable, delivery, simulated;
}

/// Read only owned resources. The backend does not expose a universal payment
/// list: the payment section lists paid-hold intent references and order
/// detail obtains its current payment-state. No holds or intents are created.
class CustomerActivityRepository {
  const CustomerActivityRepository(this.api);
  final AuthenticatedCustomerTransport api;
  static const _paths = {
    ActivityKind.reservation: 'reservations',
    ActivityKind.order: 'orders',
    ActivityKind.payment: 'paid-holds',
    ActivityKind.ride: 'rides',
  };

  Future<CustomerPage<ActivityEntry>> page(ActivityKind kind, int offset) =>
      api.request(
        'GET',
        ['customer', _paths[kind]!],
        queryParameters: {'limit': '20', 'offset': '$offset'},
        decode: (value) => decodeCustomerPage(
          value,
          (row) => _entry(kind, row),
          requestedOffset: offset,
          idOf: (entry) => entry.key,
        ),
      );

  ActivityEntry _entry(ActivityKind kind, Object? raw) {
    final row = Map<String, dynamic>.from(raw as Map);
    final ActivityEntry result;
    switch (kind) {
      case ActivityKind.reservation:
        final item = ReservationRecord.fromJson(row);
        result = ActivityEntry(
          kind,
          item.id,
          'Reservation · ${item.guests} guests',
          item.status == ReservationStatus.checkedIn
              ? 'Checked in'
              : item.status == ReservationStatus.unknown
              ? 'Status unknown'
              : item.status.name,
          item.createdAt,
        );
      case ActivityKind.order:
        final item = CustomerOrder.fromJson(row);
        result = ActivityEntry(
          kind,
          item.id,
          'Order',
          item.status.name,
          item.createdAt,
          amountMinor: BigInt.parse(item.totalMinor),
          currency: item.currency,
        );
      case ActivityKind.payment:
        final item = PaidHold.fromJson(row);
        result = ActivityEntry(
          kind,
          item.paymentIntentId,
          item.kind == PaidHoldKind.ticket
              ? 'Ticket payment'
              : 'Reservation payment',
          'Payment status available in details',
          item.createdAt,
        );
      case ActivityKind.ride:
        final item = CustomerRideHistoryItem.fromJson(row);
        result = ActivityEntry(
          kind,
          item.id,
          'Ride',
          item.status,
          item.createdAt,
          amountMinor: item.amountMinor,
          currency: item.currency,
        );
    }
    if (!isUuid(result.id)) {
      throw const FormatException('Invalid activity reference');
    }
    return result;
  }

  Future<PaymentStatusView> _payment(String id) => api.request(
    'GET',
    ['customer', 'payments', id],
    decode: (value) {
      final result = PaymentStatusView.fromJson(value);
      if (result.paymentIntentId != id) {
        throw const FormatException('Payment mismatch');
      }
      return result;
    },
  );

  Future<CustomerReceipt?> _matchingReceipt(
    PaymentStatusView payment,
    bool Function() active,
  ) async {
    if (payment.customerState != CustomerPaymentState.verifiedSuccess ||
        !active()) {
      return null;
    }
    try {
      final receipt = await api.request('GET', [
        'customer',
        'payments',
        payment.paymentIntentId,
        'receipt',
      ], decode: CustomerReceipt.fromJson);
      if (!active()) throw StateError('Account changed');
      return receipt.matches(payment) ? receipt : null;
    } catch (_) {
      if (!active()) throw StateError('Account changed');
      return null;
    }
  }

  Future<ActivityDetail> detail(
    ActivityKind kind,
    String id, {
    required bool Function() active,
  }) async {
    void assertActive() {
      if (!active()) throw StateError('Account changed');
    }

    assertActive();
    if (!isUuid(id)) throw const FormatException('Invalid activity reference');
    if (kind == ActivityKind.payment) {
      final payment = await _payment(id);
      assertActive();
      final receipt = await _matchingReceipt(payment, active);
      assertActive();
      return ActivityDetail(
        ActivityEntry(
          kind,
          id,
          'Payment',
          paymentLabel(payment, receipt: receipt),
          payment.createdAt,
          amountMinor: payment.amountMinor,
          currency: payment.currency,
        ),
        payment: payment,
        receipt: receipt,
      );
    }
    final entry = await api.request(
      'GET',
      ['customer', _paths[kind]!, id],
      decode: (raw) {
        final result = _entry(kind, raw);
        if (result.id != id) throw const FormatException('Activity mismatch');
        return result;
      },
    );
    assertActive();
    if (kind != ActivityKind.order) return ActivityDetail(entry);
    try {
      final state = await api.request('GET', [
        'customer',
        'orders',
        id,
        'payment-state',
      ], decode: OrderPaymentLink.fromJson);
      assertActive();
      final paymentId = state.paymentIntentId;
      if (paymentId == null) {
        return ActivityDetail(entry, delivery: state.delivery);
      }
      final payment = await _payment(paymentId);
      assertActive();
      if (payment.amountMinor != entry.amountMinor ||
          payment.currency != entry.currency ||
          payment.status != state.status) {
        return ActivityDetail(
          entry,
          delivery: state.delivery,
          paymentUnavailable: true,
        );
      }
      final receipt = state.mode == 'simulated'
          ? null
          : await _matchingReceipt(payment, active);
      assertActive();
      return ActivityDetail(
        entry,
        payment: payment,
        receipt: receipt,
        simulated: state.mode == 'simulated',
        delivery: state.delivery,
      );
    } catch (_) {
      assertActive();
      return ActivityDetail(entry, paymentUnavailable: true);
    }
  }

  static String paymentLabel(
    PaymentStatusView value, {
    bool simulated = false,
    CustomerReceipt? receipt,
  }) {
    if (simulated || value.isSimulated || receipt?.isSimulated == true) {
      return 'Simulation · no real charge';
    }
    if (receipt != null &&
        receipt.matches(value) &&
        receipt.paymentMode == ReceiptPaymentMode.test) {
      return 'Test payment · no live charge';
    }
    return switch (value.customerState) {
      CustomerPaymentState.verifiedSuccess =>
        receipt?.verifiesLivePayment(value) == true
            ? 'Verified payment'
            : 'Payment reported; live payment not verified',
      CustomerPaymentState.pending => 'Awaiting verified payment status',
      CustomerPaymentState.failed => 'Payment failed',
      CustomerPaymentState.cancelled => 'Payment cancelled',
    };
  }
}

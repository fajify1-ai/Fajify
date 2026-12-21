import 'dart:math' show Random;
import 'dart:typed_data';

String merchantRequestKey() {
  final random = Random.secure();
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replaceAllMapped(
    RegExp('[xy]'),
    (m) => (m[0] == 'y' ? 8 + random.nextInt(4) : random.nextInt(16)).toRadixString(16),
  );
}

// Calendar fields for Nigeria, independent of the device time zone.
DateTime lagosClock(DateTime instant) =>
    instant.toUtc().add(const Duration(hours: 1));


enum OrderStage { fresh, accepted, preparing, ready, completed, cancelled }

enum LoadState { loading, data, empty, error }

enum DemoScenario { populated, empty, error }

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
}

typedef SeatingMove = ({DateTime previous, DateTime next, DateTime changed});
typedef OrderPayment = ({String id, int gross, int? platform, int? business, int refunded, bool cancelled});

typedef ReservationPayment = ({
  int paid,
  int? platformPenalty,
  int? businessPenalty,
  int? cancellationRefund,
  int refunded,
});

class Reservation {
  const Reservation(
    this.id,
    this.guest,
    this.date,
    this.time,
    this.party, {
    this.confirmed = true,
    this.status = 'confirmed',
    this.guestName,
    this.scheduleKnown = true,
    this.endsAt,
    this.startsAt,
    this.checkedInAt,
    this.paid = false,
    this.canCancelWithSimulatedRefund = false,
    this.payment,
    this.rescheduled = false,
    this.moves = const [],
  });
  final String id;
  final String guest;
  final DateTime date;
  final String time;
  final int party;
  final bool confirmed;
  final String status;
  final String? guestName;
  final bool scheduleKnown;
  final DateTime? endsAt;
  final DateTime? startsAt;
  final DateTime? checkedInAt;
  final bool paid;
  final bool canCancelWithSimulatedRefund;
  final ReservationPayment? payment;
  final bool rescheduled;
  final List<SeatingMove> moves;

  String summary(DateTime now) => [
    '$time · $party guests',
    if (rescheduled) 'Rescheduled',
    if (arrival(now) case final message?) message,
  ].join('\n');

  String? arrival(DateTime now) {
    final start = startsAt;
    if (start == null) return null;
    final check = checkedInAt;
    if (check != null) {
      final delay = check.difference(start);
      return delay.isNegative || delay == Duration.zero
          ? 'Arrived on time' : 'Arrived ${(delay.inMicroseconds / 60000000).ceil()} min late';
    }
    if (status != 'confirmed') return null;
    if (endedAt(now)) return 'Seating ended · Verify attendance';
    if (!now.isAfter(start)) return null;
    return endsAt == null ? 'Late arrival' : 'Late arrival · Check-in still open';
  }
  bool endedAt(DateTime now) =>
      endsAt != null && !now.isBefore(endsAt!);

  String get displayName =>
      guestName?.trim().isNotEmpty == true ? guestName!.trim() : guest;

  String get statusLabel => switch (status) {
    'confirmed' => confirmed ? 'Confirmed' : 'Pending',
    'checked_in' => 'Checked in',
    'completed' => 'Completed',
    'cancelled' => 'Cancelled',
    'missed_order' => 'Missed Order',
    'pending' => 'Pending',
    _ => 'Unknown',
  };
}

class MerchantOrder {
  const MerchantOrder(
    this.id,
    this.title,
    this.guest,
    this.amount,
    this.stage,
    this.minutesAgo, {
    this.currency = 'NGN',
    this.status = 'placed',
    this.createdAt,
    this.lines = const [],
    this.pickupRequired = false,
    this.delivery = false,
    this.paymentState,
    this.payment,
    this.deliveryAddress,
    this.cancellationReason,
    this.cancelledAt,
  });
  final String id;
  final String title;
  final String guest;
  final int? amount;
  final OrderStage stage;
  final int minutesAgo;
  final String currency;
  final String status;
  final DateTime? createdAt;
  final List<MerchantOrderLine> lines;
  final bool pickupRequired;
  final bool delivery;
  final String? paymentState;
  final OrderPayment? payment;
  final String? deliveryAddress;
  final String? cancellationReason;
  final DateTime? cancelledAt;
  bool get paymentBlocked => (paymentState != null || pickupRequired) &&
      !const {'paid', 'simulated_paid', 'succeeded'}.contains(paymentState);
  String get paymentLabel => switch (paymentState) {
    'paid' || 'succeeded' => 'Paid',
    'simulated_paid' => 'Paid · Simulated',
    'pending' => 'Payment pending',
    'failed' => 'Payment failed',
    'cancelled' => 'Payment cancelled',
    'refunded' => 'Refunded',
    _ => 'Payment unconfirmed',
  };
  bool get needsProof => pickupRequired && stage == OrderStage.ready;
  MerchantOrder withStage(OrderStage value) => MerchantOrder(
    id,
    title,
    guest,
    amount,
    value,
    minutesAgo,
    currency: currency,
    status: switch (value) {
      OrderStage.fresh => 'placed',
      OrderStage.accepted => 'accepted',
      OrderStage.preparing => 'preparing',
      OrderStage.ready => 'ready',
      OrderStage.completed => 'fulfilled',
      OrderStage.cancelled => 'cancelled',
    },
    createdAt: createdAt,
    lines: lines,
    pickupRequired: pickupRequired,
    delivery: delivery,
    paymentState: paymentState,
    deliveryAddress: deliveryAddress,
    payment: payment,
    cancellationReason: cancellationReason,
    cancelledAt: cancelledAt,
  );
}

class MenuItem {
  const MenuItem(
    this.id,
    this.name,
    this.category,
    this.amount, {
    this.available = true,
    this.imageAsset,
    this.imageBytes,
    this.photoRequest,
    this.kind = 'product',
    this.description,
    this.currency = 'NGN',
    this.active = true,
  });
  final String id;
  final String name;
  final String category;
  final int amount;
  final bool available;
  final String? imageAsset;
  final Uint8List? imageBytes;
  final String? photoRequest;
  final String kind;
  final String? description;
  final String currency;
  final bool active;
  MenuItem withAvailability(bool value) => MenuItem(
    id,
    name,
    category,
    amount,
    available: value,
    imageAsset: imageAsset,
    imageBytes: imageBytes,
    kind: kind,
    description: description,
    currency: currency,
    active: value || active,
  );
}

class BusinessCapability {
  const BusinessCapability(
    this.id,
    this.name,
    this.description,
    this.enabled,
    this.metricLabel,
    this.metricValue,
    this.amountLabel,
    this.amount,
  );
  final String id;
  final String name;
  final String description;
  final bool enabled;
  final String metricLabel;
  final String metricValue;
  final String amountLabel;
  final int amount;
  BusinessCapability withEnabled(bool value) => BusinessCapability(
    id,
    name,
    description,
    value,
    metricLabel,
    metricValue,
    amountLabel,
    amount,
  );
}

class BusinessSnapshot {
  const BusinessSnapshot({
    required this.reservations,
    required this.orders,
    required this.menu,
    required this.services,
  });
  final List<Reservation> reservations;
  final List<MerchantOrder> orders;
  final List<MenuItem> menu;
  final List<BusinessCapability> services;
  static const empty = BusinessSnapshot(
    reservations: [],
    orders: [],
    menu: [],
    services: [],
  );
}

String money(int minorUnits, {String currency = 'NGN'}) {
  final digits = (minorUnits.abs() ~/ 100).toString();
  final whole = digits.replaceAllMapped(
    RegExp(r'\B(?=(\d{3})+(?!\d))'),
    (_) => ',',
  );
  final cents = minorUnits.abs() % 100;
  final symbol = currency == 'NGN' ? '₦' : '$currency ';
  return '${minorUnits < 0 ? '-' : ''}$symbol$whole${cents == 0 ? '' : '.${cents.toString().padLeft(2, '0')}'}';
}

int? parsePrice(String value) {
  final text = value.trim();
  if (!RegExp(r'^\d{1,8}(\.\d{1,2})?$').hasMatch(text)) return null;
  final parts = text.split('.');
  final amount =
      int.parse(parts.first) * 100 +
      (parts.length == 2 ? int.parse(parts[1].padRight(2, '0')) : 0);
  return amount > 0 ? amount : null;
}

String stageLabel(OrderStage stage) => switch (stage) {
  OrderStage.fresh => 'New',
  OrderStage.accepted => 'Accepted',
  OrderStage.preparing => 'Preparing',
  OrderStage.ready => 'Ready',
  OrderStage.completed => 'Completed',
  OrderStage.cancelled => 'Cancelled',
};

bool sameDay(DateTime a, DateTime b) =>
    a.year == b.year && a.month == b.month && a.day == b.day;

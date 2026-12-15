/// Reservation states returned by the Customer API. Unknown values are kept
/// explicit so a newer server state can never be mistaken for confirmation.
enum ReservationStatus {
  confirmed,
  checkedIn,
  completed,
  cancelled,
  unknown;

  static ReservationStatus parse(Object? value) => switch (value) {
    'confirmed' => confirmed,
    'checked_in' => checkedIn,
    'completed' => completed,
    'cancelled' => cancelled,
    _ => unknown,
  };

  String get wireValue => switch (this) {
    confirmed => 'confirmed',
    checkedIn => 'checked_in',
    completed => 'completed',
    cancelled => 'cancelled',
    unknown => 'unknown',
  };
}

class ReservationRequest {
  const ReservationRequest({
    required this.requestKey,
    required this.availabilityId,
    required this.guests,
    required this.guestName,
  });

  final String requestKey;
  final String availabilityId;
  final int guests;
  final String guestName;

  Map<String, Object?> toJson() => {
    'requestKey': requestKey,
    'availabilityId': availabilityId,
    'guests': guests,
    'guestName': guestName.trim(),
  };

  String? validate() {
    if (!RegExp(r'^[A-Za-z0-9_-]{8,100}$').hasMatch(requestKey)) {
      return 'The reservation request key is invalid.';
    }
    if (!isUuid(availabilityId) || availabilityId.startsWith('demo-')) {
      return 'Select a valid live availability slot.';
    }
    if (guests < 1 || guests > 10000) {
      return 'Guest count must be between 1 and 10,000.';
    }
    final name = guestName.trim();
    if (name.isEmpty || name.length > 120) {
      return 'Guest name must be between 1 and 120 characters.';
    }
    return null;
  }
}

class ReservationRecord {
  const ReservationRecord({
    required this.id,
    required this.businessId,
    required this.branchId,
    required this.availabilityId,
    required this.guests,
    required this.guestName,
    required this.status,
    required this.createdAt,
    this.catalogueId,
    this.offeringId,
  });

  final String id;
  final String businessId;
  final String branchId;
  final String availabilityId;

  /// The reservation API does not currently return either catalogueId or
  /// offeringId. These remain null until a contract explicitly supplies them.
  final String? catalogueId;
  final String? offeringId;
  final int guests;
  final String? guestName;
  final ReservationStatus status;
  final DateTime createdAt;

  bool get isConfirmed => status == ReservationStatus.confirmed;
  bool get cancellationMayBeAttempted => status == ReservationStatus.confirmed;

  factory ReservationRecord.fromJson(Map<String, Object?> json) {
    String string(String key) {
      final value = json[key];
      if (value is! String || value.isEmpty) {
        throw FormatException('Invalid $key');
      }
      return value;
    }

    final guests = json['guests'];
    final guestName = json['guestName'];
    final createdAt = DateTime.tryParse(string('createdAt'));
    if (guests is! int ||
        guests < 1 ||
        !(guestName == null || guestName is String) ||
        createdAt == null) {
      throw const FormatException('Invalid reservation response');
    }
    return ReservationRecord(
      id: string('id'),
      businessId: string('businessId'),
      branchId: string('branchId'),
      availabilityId: string('availabilityId'),
      guests: guests,
      guestName: guestName as String?,
      status: ReservationStatus.parse(json['status']),
      createdAt: createdAt,
    );
  }
}

class ReservationPage {
  const ReservationPage({required this.items, required this.nextOffset});
  final List<ReservationRecord> items;
  final int? nextOffset;

  factory ReservationPage.fromJson(Map<String, Object?> json) {
    final items = json['items'];
    final next = json['nextOffset'];
    if (items is! List || !(next == null || next is int)) {
      throw const FormatException('Invalid reservation page');
    }
    return ReservationPage(
      items: items
          .map((item) {
            if (item is! Map) {
              throw const FormatException('Invalid reservation item');
            }
            return ReservationRecord.fromJson(Map<String, Object?>.from(item));
          })
          .toList(growable: false),
      nextOffset: next as int?,
    );
  }
}

class CancellationResult {
  const CancellationResult(this.reservation);
  final ReservationRecord reservation;
  bool get confirmed => reservation.status == ReservationStatus.cancelled;
}

class ReservationAvailability {
  const ReservationAvailability({
    required this.id,
    required this.catalogueId,
    required this.startsAt,
    required this.endsAt,
    required this.remaining,
  });

  final String id;
  final String catalogueId;
  final DateTime startsAt;
  final DateTime endsAt;
  final int remaining;

  bool canFit(int guests, {DateTime? now}) =>
      isUuid(id) &&
      isUuid(catalogueId) &&
      !id.startsWith('demo-') &&
      !catalogueId.startsWith('demo-') &&
      remaining >= guests &&
      startsAt.isAfter(now ?? DateTime.now());
}

class ReservationAvailabilityPage {
  const ReservationAvailabilityPage({
    required this.items,
    required this.nextOffset,
  });
  final List<ReservationAvailability> items;
  final int? nextOffset;
}

bool isUuid(String value) => RegExp(
  r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$',
).hasMatch(value);

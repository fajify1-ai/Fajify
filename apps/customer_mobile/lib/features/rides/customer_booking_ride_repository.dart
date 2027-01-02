import '../../core/customer_api/customer_api.dart';

class BookingRideLink {
  const BookingRideLink({
    required this.id,
    required this.reservationId,
    required this.rideId,
    required this.status,
    required this.createdAt,
    this.cancelledAt,
  });

  final String id, reservationId, rideId, status;
  final DateTime createdAt;
  final DateTime? cancelledAt;
  bool get active => status == 'active';

  factory BookingRideLink.fromJson(Object? value) {
    if (value is! Map) throw const FormatException('Invalid ride association.');
    final id = value['id'],
        reservation = value['reservationId'],
        ride = value['rideId'],
        status = value['status'];
    if (id is! String ||
        reservation is! String ||
        ride is! String ||
        !isUuid(id) ||
        !isUuid(reservation) ||
        !isUuid(ride) ||
        (status != 'active' && status != 'cancelled')) {
      throw const FormatException('Invalid ride association.');
    }
    final cancelledAt = value['cancelledAt'] == null
        ? null
        : parseApiDateTime(value['cancelledAt']);
    if ((status == 'active') != (cancelledAt == null)) {
      throw const FormatException('Invalid association state.');
    }
    return BookingRideLink(
      id: id,
      reservationId: reservation,
      rideId: ride,
      status: status as String,
      createdAt: parseApiDateTime(value['createdAt']),
      cancelledAt: cancelledAt,
    );
  }
}

/// M8 association only: never quotes, creates, cancels or pays for rides.
class CustomerBookingRideRepository {
  const CustomerBookingRideRepository(this.api);
  final AuthenticatedCustomerTransport api;
  static const _path = ['customer', 'integrations', 'booking-rides'];

  Future<CustomerPage<BookingRideLink>> list({int offset = 0}) => api.request(
    'GET',
    _path,
    queryParameters: {'limit': '20', 'offset': '$offset'},
    decode: (value) => decodeCustomerPage(
      value,
      BookingRideLink.fromJson,
      requestedOffset: offset,
      idOf: (link) => link.id,
    ),
  );

  Future<BookingRideLink> bind({
    required String reservationId,
    required String rideId,
    required String requestKey,
    required bool consent,
  }) {
    if (!consent || !isUuid(reservationId) || !isUuid(rideId)) {
      throw ArgumentError(
        'An existing booking, ride and explicit consent are required.',
      );
    }
    validateRequestKey(requestKey);
    return api.request(
      'POST',
      _path,
      body: {
        'reservationId': reservationId,
        'rideId': rideId,
        'consent': true,
        'requestKey': requestKey,
      },
      requestKey: requestKey,
      decode: (value) {
        final link = BookingRideLink.fromJson(value);
        if (link.reservationId != reservationId || link.rideId != rideId) {
          throw const FormatException('Association response does not match.');
        }
        return link;
      },
    );
  }

  Future<BookingRideLink> unlink(BookingRideLink link) {
    if (!isUuid(link.id) ||
        !isUuid(link.reservationId) ||
        !isUuid(link.rideId)) {
      throw ArgumentError('A server-issued association is required.');
    }
    return api.request(
      'PUT',
      [..._path, link.id, 'unlink'],
      decode: (value) {
        final result = BookingRideLink.fromJson(value);
        if (result.id != link.id ||
            result.reservationId != link.reservationId ||
            result.rideId != link.rideId ||
            result.active) {
          throw const FormatException('Unlink response does not match.');
        }
        return result;
      },
    );
  }
}

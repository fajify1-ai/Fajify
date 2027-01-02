import '../../core/customer_api/customer_api.dart';
import 'customer_rides_repository.dart';

class CustomerRideEvent {
  const CustomerRideEvent(this.id, this.from, this.to, this.occurredAt);
  final String id, from, to;
  final DateTime occurredAt;
  factory CustomerRideEvent.fromJson(Object? value) {
    if (value is! Map ||
        value['id'] is! String ||
        !isUuid(value['id'] as String)) {
      throw const FormatException('Invalid ride event.');
    }
    return CustomerRideEvent(
      value['id'] as String,
      requireCustomerRideStatus(value['from_state']),
      requireCustomerRideStatus(value['to_state']),
      parseApiDateTime(value['occurred_at']),
    );
  }
}

class CustomerDriverLocation {
  const CustomerDriverLocation(this.latitude, this.longitude, this.observedAt);
  final double latitude, longitude;
  final DateTime observedAt;
  bool fresh(DateTime now) {
    final age = now.difference(observedAt);
    return !age.isNegative && age < const Duration(seconds: 30);
  }

  factory CustomerDriverLocation.fromJson(Object? raw) {
    if (raw is! Map || raw['lat'] is! num || raw['lng'] is! num) {
      throw const FormatException('Invalid driver location.');
    }
    final lat = (raw['lat'] as num).toDouble(),
        lng = (raw['lng'] as num).toDouble();
    CustomerRidePoint(lat, lng).toJson();
    return CustomerDriverLocation(
      lat,
      lng,
      parseApiDateTime(raw['observed_at']),
    );
  }
}

class CustomerRideTimeline {
  const CustomerRideTimeline(
    this.rideId,
    this.status,
    this.events,
    this.cursor,
    this.driverLocation,
  );
  final String rideId, status;
  final List<CustomerRideEvent> events;
  final String? cursor;
  final CustomerDriverLocation? driverLocation;
  factory CustomerRideTimeline.fromJson(
    Object? raw,
    String expectedId,
    String? after,
  ) {
    if (raw is! Map || raw['rideId'] != expectedId || raw['events'] is! List) {
      throw const FormatException('Invalid ride tracking response.');
    }
    final status = requireCustomerRideStatus(raw['status']);
    final list = raw['events'] as List;
    if (list.length > 100) {
      throw const FormatException('Invalid ride event page.');
    }
    final events = list.map(CustomerRideEvent.fromJson).toList(growable: false);
    final cursor = raw['cursor'];
    if (cursor != null && (cursor is! String || !isUuid(cursor))) {
      throw const FormatException('Invalid ride event cursor.');
    }
    if (events.isEmpty
        ? cursor != after
        : cursor != events.last.id || cursor == after) {
      throw const FormatException('Ride event cursor did not match.');
    }
    final ids = events.map((e) => e.id).toSet();
    if (ids.length != events.length || ids.contains(after)) {
      throw const FormatException('Duplicated ride events.');
    }
    final location =
        customerRideLocationStatuses.contains(status) &&
            raw['driverLocation'] != null
        ? CustomerDriverLocation.fromJson(raw['driverLocation'])
        : null;
    return CustomerRideTimeline(
      expectedId,
      status,
      List.unmodifiable(events),
      cursor as String?,
      location,
    );
  }
}

/// Owner-scoped JSON tracking; never a dispatch, pricing, payment or GPS-write client.
class CustomerRideTrackingRepository {
  const CustomerRideTrackingRepository(this.api);
  final AuthenticatedCustomerTransport api;
  Future<CustomerRideTimeline> timeline(String rideId, {String? after}) {
    if (!isUuid(rideId) || (after != null && !isUuid(after))) {
      throw ArgumentError('Valid server ride and cursor required.');
    }
    return api.request(
      'GET',
      ['rides', rideId, 'timeline'],
      queryParameters: {'after': ?after},
      decode: (value) => CustomerRideTimeline.fromJson(value, rideId, after),
    );
  }

  Future<void> cancel(String rideId) {
    if (!isUuid(rideId)) throw ArgumentError('Valid server ride required.');
    return api.request<void>(
      'POST',
      ['customer', 'rides', rideId, 'cancellation'],
      decode: (value) {
        if (value is! Map ||
            value['rideId'] != rideId ||
            value['status'] != 'cancelled' ||
            value['replayed'] is! bool) {
          throw const FormatException('Cancellation was not confirmed.');
        }
      },
    );
  }
}

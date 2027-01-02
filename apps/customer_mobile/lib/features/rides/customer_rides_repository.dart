import '../../core/customer_api/customer_api.dart';

const customerRideStatuses = <String>{
  'requested', 'offered', 'assigned', 'driver_arriving',
  'driver_arrived', 'in_progress', 'completed', 'cancelled',
};
const customerRideTerminalStatuses = <String>{'completed', 'cancelled'};
const customerRideCancellableStatuses = <String>{'requested', 'offered', 'assigned', 'driver_arriving'};
const customerRideLocationStatuses = <String>{'assigned', 'driver_arriving', 'driver_arrived', 'in_progress'};

String requireCustomerRideStatus(Object? value) {
  if (value is! String || !customerRideStatuses.contains(value)) {
    throw const FormatException('Unknown ride status.');
  }
  return value;
}

class CustomerRidePoint {
  const CustomerRidePoint(this.latitude, this.longitude);
  final double latitude, longitude;
  Map<String, double> toJson() {
    if (!latitude.isFinite || latitude < -90 || latitude > 90 ||
        !longitude.isFinite || longitude < -180 || longitude > 180) {
      throw ArgumentError('Choose valid coordinates.');
    }
    return {'latitude': latitude, 'longitude': longitude};
  }
}

class CustomerRideRoute {
  const CustomerRideRoute({required this.pickup, required this.destination});
  final CustomerRidePoint pickup, destination;
  Map<String, dynamic> toJson() {
    if (pickup.latitude == destination.latitude && pickup.longitude == destination.longitude) {
      throw ArgumentError('Pickup and destination must differ.');
    }
    return {'pickup': pickup.toJson(), 'destination': destination.toJson(), 'category': 'standard'};
  }
}

class CustomerRideQuote {
  const CustomerRideQuote({required this.id, required this.amountMinor,
    required this.currency, required this.expiresAt});
  final String id, currency;
  final BigInt amountMinor;
  final DateTime expiresAt;
  factory CustomerRideQuote.fromJson(Object? value) {
    if (value is! Map || value['id'] is! String ||
        !isUuid(value['id'] as String) || value['distanceBasis'] != 'straight_line_estimate' ||
        value['category'] != 'standard') {
      throw const FormatException('Invalid ride quote.');
    }
    return CustomerRideQuote(id: value['id'] as String,
      amountMinor: _minor(value['amountMinor']),
      currency: requireCurrencyCode(value['currency']),
      expiresAt: parseApiDateTime(value['expiresAt']));
  }
}

class CustomerRideHistoryItem {
  const CustomerRideHistoryItem({required this.id, required this.status,
    required this.currency, required this.amountMinor, required this.createdAt});
  final String id, status, currency;
  final BigInt amountMinor;
  final DateTime createdAt;
  factory CustomerRideHistoryItem.fromJson(Object? value) {
    if (value is! Map || value['id'] is! String || !isUuid(value['id'] as String) ||
        value['status'] is! String || (value['status'] as String).isEmpty) {
      throw const FormatException('Invalid ride status.');
    }
    return CustomerRideHistoryItem(id: value['id'] as String, status: requireCustomerRideStatus(value['status']),
      currency: requireCurrencyCode(value['currency']),
      amountMinor: _minor(value['amount_minor']), createdAt: parseApiDateTime(value['created_at']));
  }
}

BigInt _minor(Object? value) {
  if (value is! String || !RegExp(r'^[0-9]{1,16}$').hasMatch(value)) {
    throw const FormatException('Invalid fare.');
  }
  final amount = BigInt.parse(value);
  if (amount < BigInt.one || amount > BigInt.parse('9007199254740991')) {
    throw const FormatException('Invalid fare amount.');
  }
  return amount;
}

/// Customer-owned first-party rides only; never estimates Uber/Bolt prices.
class CustomerRidesRepository {
  const CustomerRidesRepository(this.api);
  final AuthenticatedCustomerTransport api;
  Future<CustomerRideQuote> quote(CustomerRideRoute route) => api.request(
    'POST', ['customer', 'rides', 'quotes'], body: route.toJson(),
    decode: CustomerRideQuote.fromJson,
  );
  Future<String> create(CustomerRideRoute route, CustomerRideQuote quote, String idempotencyKey) {
    if (!RegExp(r'^[a-zA-Z0-9_-]{16,120}$').hasMatch(idempotencyKey)) {
      throw ArgumentError('Invalid ride request key.');
    }
    return api.request('POST', ['customer', 'rides'], body: {
      ...route.toJson(), 'quoteId': quote.id, 'idempotencyKey': idempotencyKey,
    }, decode: (value) {
      if (value is! Map || value['id'] is! String || !isUuid(value['id'] as String) ||
          value['replayed'] is! bool) {
        throw const FormatException('Invalid ride request.');
      }
      return value['id'] as String;
    });
  }

  Future<CustomerPage<CustomerRideHistoryItem>> history({int offset = 0}) => api.request(
    'GET', ['customer', 'rides'], queryParameters: {'limit': '20', 'offset': '$offset'},
    decode: (value) => decodeCustomerPage(value, CustomerRideHistoryItem.fromJson,
      requestedOffset: offset, idOf: (ride) => ride.id),
  );
  Future<CustomerRideHistoryItem> detail(String id) {
    if (!isUuid(id)) throw ArgumentError('Invalid ride identifier.');
    return api.request('GET', ['customer', 'rides', id], decode: (value) {
      final item = CustomerRideHistoryItem.fromJson(value);
      if (item.id != id) throw const FormatException('Ride detail does not match.');
      return item;
    });
  }
}

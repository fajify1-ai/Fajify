/// Branch capability settings are distinct from individual catalogue publication.
enum BranchService {
  reservations('service', 'bookings', true, 'service'),
  ordering('product', 'orders', true, 'product'),
  tickets('event', 'tickets', true, 'event'),
  merchantDelivery('merchant_delivery', 'orders', false, null),
  platformCourier('delivery', null, false, null),
  loyalty('loyalty', null, false, null),
  packages('package', 'packages', true, 'package'),
  addOns('addons', 'extras', false, null);

  const BranchService(this.apiKey, this.metricKey, this.hasListings, this.draftKind);

  final String apiKey;
  final String? metricKey;
  final bool hasListings;
  final String? draftKind;

  bool get isRequest => metricKey == null;
}

class BranchServicesSettings {
  BranchServicesSettings.fromResponse(Object? response)
      : this._(response is Map ? response : throw const FormatException(
          'Expected branch capability settings.',
        ));

  BranchServicesSettings._(Map row)
      : branchName = _name(row['name']),
        merchantDelivery = _delivery(row['merchant_delivery']),
        paused = _keys(row['paused']),
        requested = _keys(row['requested']),
        _metrics = Map.unmodifiable({
          for (final key in const ['bookings', 'orders', 'tickets', 'packages', 'extras'])
            key: _count(row[key]),
        }),
        _listings = _listingCounts(row['listings']);

  final String branchName;
  final bool merchantDelivery;
  final Set<String> paused;
  final Set<String> requested;
  final Map<String, int> _metrics;
  final Map<String, int> _listings;

  bool isActive(BranchService service) {
    if (service == BranchService.merchantDelivery) return merchantDelivery;
    if (service.isRequest) return requested.contains(service.apiKey);
    return !paused.contains(service.apiKey);
  }

  int get enabledCount => BranchService.values
      .where((service) => !service.isRequest && isActive(service))
      .length;

  int metric(BranchService service) => _metrics[service.metricKey] ?? 0;
  int listings(BranchService service) => _listings[service.apiKey] ?? 0;

  static String _name(Object? value) {
    if (value is String) return value;
    throw const FormatException('Invalid branch name.');
  }

  static bool _delivery(Object? value) {
    if (value is bool) return value;
    // Older API responses did not include the opt-in.
    if (value == null) return false;
    throw const FormatException('Invalid delivery setting.');
  }

  static Set<String> _keys(Object? value) {
    if (value is List && value.every((key) => key is String)) {
      return Set.unmodifiable(value.cast<String>());
    }
    throw const FormatException('Invalid capability list.');
  }

  static int _count(Object? value) {
    final number = value is int
        ? value
        : value is String && RegExp(r'^\d+$').hasMatch(value)
        ? int.tryParse(value)
        : null;
    if (number == null || number < 0) {
      throw const FormatException('Invalid capability count.');
    }
    return number;
  }

  static Map<String, int> _listingCounts(Object? value) {
    if (value == null) return const {};
    if (value is! Map) throw const FormatException('Invalid listing counts.');
    return Map.unmodifiable({
      for (final service in BranchService.values.where((tool) => tool.hasListings))
        if (value.containsKey(service.apiKey)) service.apiKey: _count(value[service.apiKey]),
    });
  }
}

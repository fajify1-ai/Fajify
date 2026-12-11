class CustomerTicket {
  const CustomerTicket._({
    required this.id,
    required this.holdId,
    required this.eventId,
    required this.status,
    required this.startsAt,
    required this.endsAt,
    required this.redeemedAt,
    String? qrToken,
  }) : _qrToken = qrToken;

  final String id;
  final String holdId;
  final String eventId;
  final String status;
  final DateTime startsAt;
  final DateTime endsAt;
  final DateTime? redeemedAt;

  /// Opaque credential issued by the backend. Never derive or log one locally.
  final String? _qrToken;
  String? get backendIssuedCredential => _qrToken;
  /// Informational event-time check only; it does not change backend status.
  bool get eventHasEndedByClock => DateTime.now().toUtc().isAfter(endsAt);

  factory CustomerTicket.fromJson(Object? json) {
    final m = _map(json);
    final status = _string(m, 'status');
    if (!const {'issued', 'redeemed', 'revoked'}.contains(status)) {
      throw const FormatException('Unknown ticket status.');
    }
    return CustomerTicket._(
      id: _uuid(m, 'id'),
      holdId: _uuid(m, 'holdId'),
      eventId: _uuid(m, 'eventId'),
      status: status,
      startsAt: _date(m, 'startsAt'),
      endsAt: _date(m, 'endsAt'),
      redeemedAt: m['redeemedAt'] == null ? null : _date(m, 'redeemedAt'),
      qrToken: _optionalString(m, 'qrToken'),
    );
  }
}

Map<String, dynamic> _map(Object? json) {
  if (json is Map<String, dynamic>) return json;
  if (json is Map) return json.map((key, value) => MapEntry('$key', value));
  throw const FormatException('Expected a ticket object.');
}

String _string(Map<String, dynamic> m, String key) {
  final value = m[key];
  if (value is! String) throw FormatException('Invalid $key.');
  return value;
}

String? _optionalString(Map<String, dynamic> m, String key) {
  if (!m.containsKey(key)) return null;
  return _string(m, key);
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

DateTime _date(Map<String, dynamic> m, String key) {
  final value = _string(m, key);
  if (!RegExp(r'^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$').hasMatch(value)) {
    throw FormatException('Invalid $key.');
  }
  return DateTime.parse(value).toUtc();
}

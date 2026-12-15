import 'dart:convert';

import 'customer_api_error.dart';

final _uuid = RegExp(
  r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$',
);

bool isUuid(String value) => _uuid.hasMatch(value);

/// Throws before a demo/fixture identifier can be sent to a live endpoint.
String requireLiveId(String value, {String name = 'id'}) {
  if (value.trim().isEmpty ||
      value.toLowerCase().startsWith('demo-') ||
      value.toLowerCase().startsWith('mock-') ||
      value.toLowerCase().startsWith('fixture-') ||
      value.toLowerCase().startsWith('sample-') ||
      value.toLowerCase().startsWith('simulated-') ||
      value.toLowerCase().startsWith('local-')) {
    throw ArgumentError.value(
      value,
      name,
      'A live resource identifier is required.',
    );
  }
  return value;
}

/// Rejects presentation-only identifiers and local fixture objects in JSON
/// write payloads before they can reach a live API endpoint.
void ensureLiveRequestBody(Object? value, {String field = 'body'}) {
  if (value is Map) {
    for (final entry in value.entries) {
      final key = '${entry.key}';
      final item = entry.value;
      if (const {
            'isDemo',
            'isPlaceholder',
            'isMock',
            'isLocalOnly',
            'isSimulated',
          }.contains(key) &&
          item == true) {
        throw ArgumentError.value(
          value,
          field,
          'Local fixture data cannot be sent to the API.',
        );
      }
      if (key == 'id' || RegExp(r'(?:Id|Ids|_id|_ids)$').hasMatch(key)) {
        if (item is String) requireLiveId(item, name: key);
        if (item is List) {
          for (final id in item) {
            if (id is String) requireLiveId(id, name: key);
          }
        }
      }
      ensureLiveRequestBody(item, field: key);
    }
  } else if (value is List) {
    for (final item in value) {
      ensureLiveRequestBody(item, field: field);
    }
  }
}

/// Backend requestKey contract: 8–100 ASCII letters, digits, '_' or '-'.
String createRequestKey() =>
    'cust_${DateTime.now().toUtc().microsecondsSinceEpoch}_${_RequestKeySequence.next++}';

abstract final class _RequestKeySequence {
  static int next = 0;
}

String validateRequestKey(String value) {
  if (!RegExp(r'^[A-Za-z0-9_-]{8,100}$').hasMatch(value)) {
    throw ArgumentError.value(value, 'requestKey');
  }
  return value;
}

class CustomerPage<T> {
  const CustomerPage({required this.items, required this.nextOffset});
  final List<T> items;
  final int? nextOffset;
}

/// Decodes the common `{items, nextOffset}` contract and rejects a cursor that
/// cannot advance. Duplicate IDs are removed while preserving server order.
CustomerPage<T> decodeCustomerPage<T>(
  Object? value,
  T Function(Object? value) decode, {
  required int requestedOffset,
  String? Function(T item)? idOf,
}) {
  final map = _map(value);
  final rawItems = map['items'];
  if (rawItems is! List) throw const FormatException('Invalid page items.');
  final next = map['nextOffset'];
  if (next != null && (next is! int || next <= requestedOffset)) {
    throw const FormatException('Invalid page cursor.');
  }
  final seen = <String>{};
  final items = <T>[];
  for (final raw in rawItems) {
    final item = decode(raw);
    final id = idOf?.call(item);
    if (id == null || seen.add(id)) items.add(item);
  }
  return CustomerPage(
    items: List.unmodifiable(items),
    nextOffset: next as int?,
  );
}

String requireCurrencyCode(Object? value) {
  if (value is! String || !RegExp(r'^[A-Z]{3}$').hasMatch(value)) {
    throw const FormatException('Invalid currency code.');
  }
  return value;
}

/// Integer minor units avoid floating point drift. Arithmetic requires the same
/// currency and never converts through a floating point representation.
class MinorAmount {
  const MinorAmount(this.minor, this.currency);
  final BigInt minor;
  final String currency;

  factory MinorAmount.parse(Object? minor, Object? currency) {
    if (minor is! int && minor is! String) {
      throw const FormatException('Invalid minor-unit amount.');
    }
    final text = minor.toString();
    if (!RegExp(r'^-?\d+$').hasMatch(text)) {
      throw const FormatException('Invalid minor-unit amount.');
    }
    return MinorAmount(BigInt.parse(text), requireCurrencyCode(currency));
  }

  MinorAmount operator +(MinorAmount other) {
    _sameCurrency(other);
    return MinorAmount(minor + other.minor, currency);
  }

  MinorAmount operator -(MinorAmount other) {
    _sameCurrency(other);
    return MinorAmount(minor - other.minor, currency);
  }

  void _sameCurrency(MinorAmount other) {
    if (currency != other.currency) {
      throw ArgumentError('Cannot combine different currencies.');
    }
  }
}

DateTime parseApiDateTime(Object? value) {
  if (value is! String ||
      !RegExp(r'^\d{4}-\d\d-\d\dT.*(?:Z|[+-]\d\d:\d\d)$').hasMatch(value)) {
    throw const FormatException('Invalid ISO 8601 date-time.');
  }
  try {
    return DateTime.parse(value).toUtc();
  } on FormatException {
    throw const FormatException('Invalid ISO 8601 date-time.');
  }
}

T decodeStrictEnum<T>(Object? value, Map<String, T> values) {
  if (value is! String || !values.containsKey(value)) {
    throw const FormatException('Unknown enum value.');
  }
  return values.entries.firstWhere((entry) => entry.key == value).value;
}

Map<String, dynamic> _map(Object? value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) return value.map((key, item) => MapEntry('$key', item));
  throw const FormatException('Expected a JSON object.');
}

/// Deterministic JSON fingerprint used only for local duplicate-key safety.
String customerRequestFingerprint(Object? value) => jsonEncode(value);

CustomerApiError invalidPageError() => const CustomerApiError(
  CustomerApiErrorKind.invalidResponse,
  message: 'The service returned an unexpected page. Please try again.',
);

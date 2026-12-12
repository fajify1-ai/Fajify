import '../../../../core/customer_api/customer_api.dart';

enum CustomerNotificationResourceType { reservation, order }

class CustomerNotification {
  const CustomerNotification({
    required this.id,
    required this.resourceType,
    required this.resourceId,
    required this.status,
    required this.title,
    required this.readAt,
    required this.createdAt,
  });
  final String id;
  final CustomerNotificationResourceType resourceType;
  final String resourceId;
  final String status;
  final String title;
  final DateTime? readAt;
  final DateTime createdAt;

  factory CustomerNotification.fromJson(Object? value) {
    final row = _obj(value);
    final readAt = row['readAt'];
    if (readAt != null && readAt is! String) {
      throw const FormatException('Invalid readAt.');
    }
    return CustomerNotification(
      id: _str(row, 'id'),
      resourceType: decodeStrictEnum(row['resourceType'], const {
        'reservation': CustomerNotificationResourceType.reservation,
        'order': CustomerNotificationResourceType.order,
      }),
      resourceId: _str(row, 'resourceId'),
      status: _str(row, 'status'),
      title: _str(row, 'title'),
      readAt: readAt == null ? null : parseApiDateTime(readAt),
      createdAt: parseApiDateTime(row['createdAt']),
    );
  }
}

class CustomerSupportNotice {
  const CustomerSupportNotice({
    required this.id,
    required this.caseId,
    required this.title,
    required this.readAt,
    required this.createdAt,
  });
  final String id;
  final String caseId;
  final String title;
  final DateTime? readAt;
  final DateTime createdAt;
  factory CustomerSupportNotice.fromJson(Object? value) {
    final row = _obj(value);
    final readAt = row['readAt'];
    if (readAt != null && readAt is! String) {
      throw const FormatException('Invalid readAt.');
    }
    return CustomerSupportNotice(
      id: _str(row, 'id'),
      caseId: _str(row, 'caseId'),
      title: _str(row, 'title'),
      readAt: readAt == null ? null : parseApiDateTime(readAt),
      createdAt: parseApiDateTime(row['createdAt']),
    );
  }
}

Map<String, dynamic> _obj(Object? value) {
  if (value is! Map) throw const FormatException('Expected object.');
  return value.map((key, value) => MapEntry('$key', value));
}

String _str(Map<String, dynamic> row, String key) {
  final value = row[key];
  if (value is! String) throw FormatException('Invalid $key.');
  return value;
}

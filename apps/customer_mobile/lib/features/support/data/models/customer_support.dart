import '../../../../core/customer_api/customer_api.dart';

enum SupportCategory { reservation, order, account, other }

enum SupportCaseStatus { open, closed }

class CustomerSupportCase {
  const CustomerSupportCase({
    required this.id,
    required this.category,
    required this.resourceId,
    required this.subject,
    required this.status,
    required this.createdAt,
    required this.updatedAt,
  });
  final String id;
  final SupportCategory category;
  final String? resourceId;
  final String subject;
  final SupportCaseStatus status;
  final DateTime createdAt;
  final DateTime updatedAt;
  factory CustomerSupportCase.fromJson(Object? value) {
    final r = _map(value);
    final resource = r['resourceId'];
    if (resource != null && resource is! String) {
      throw const FormatException('Invalid resourceId.');
    }
    return CustomerSupportCase(
      id: _str(r, 'id'),
      category: decodeStrictEnum(r['category'], const {
        'reservation': SupportCategory.reservation,
        'order': SupportCategory.order,
        'account': SupportCategory.account,
        'other': SupportCategory.other,
      }),
      resourceId: resource as String?,
      subject: _str(r, 'subject'),
      status: decodeStrictEnum(r['status'], const {
        'open': SupportCaseStatus.open,
        'closed': SupportCaseStatus.closed,
      }),
      createdAt: parseApiDateTime(r['createdAt']),
      updatedAt: parseApiDateTime(r['updatedAt']),
    );
  }
}

class CustomerSupportMessage {
  const CustomerSupportMessage({
    required this.id,
    required this.body,
    required this.createdAt,
  });
  final String id;
  final String body;
  final DateTime createdAt;
  factory CustomerSupportMessage.fromJson(Object? value) {
    final r = _map(value);
    return CustomerSupportMessage(
      id: _str(r, 'id'),
      body: _str(r, 'body'),
      createdAt: parseApiDateTime(r['createdAt']),
    );
  }
}

Map<String, dynamic> _map(Object? value) {
  if (value is! Map) throw const FormatException('Expected object.');
  return value.map((k, v) => MapEntry('$k', v));
}

String _str(Map<String, dynamic> r, String k) {
  final v = r[k];
  if (v is! String) throw FormatException('Invalid $k.');
  return v;
}

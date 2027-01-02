import '../../../../core/customer_api/customer_api.dart';
import '../models/customer_notification.dart';

enum CustomerNotificationFilter { all, unread, read }

class CustomerNotificationsRepository {
  const CustomerNotificationsRepository(this.api);
  final AuthenticatedCustomerTransport api;

  Future<CustomerPage<CustomerNotification>> list({
    int limit = 20,
    int offset = 0,
    CustomerNotificationFilter filter = CustomerNotificationFilter.all,
  }) => api.request(
    'GET',
    ['customer', 'notifications'],
    queryParameters: {
      ..._pageQuery(limit, offset),
      if (filter != CustomerNotificationFilter.all) 'state': filter.name,
    },
    decode: (json) => decodeCustomerPage(
      json,
      CustomerNotification.fromJson,
      requestedOffset: offset,
      idOf: (item) => item.id,
    ),
  );

  Future<int> unreadCount() => api.request('GET', [
    'customer',
    'notifications',
    'unread-count',
  ], decode: _decodeUnread);

  Future<int> markAllRead() => api.request('PUT', [
    'customer',
    'notifications',
    'read-all',
  ], decode: _decodeUnread);

  Future<CustomerNotification> markRead(String id) {
    requireLiveId(id);
    return api.request('PUT', [
      'customer',
      'notifications',
      id,
      'read',
    ], decode: CustomerNotification.fromJson);
  }

  Future<CustomerPage<CustomerSupportNotice>> supportNotices({
    int limit = 20,
    int offset = 0,
  }) => api.request(
    'GET',
    ['customer', 'support-notifications'],
    queryParameters: _pageQuery(limit, offset),
    decode: (json) => decodeCustomerPage(
      json,
      CustomerSupportNotice.fromJson,
      requestedOffset: offset,
      idOf: (item) => item.id,
    ),
  );

  Future<CustomerSupportNotice> markSupportNoticeRead(String id) {
    requireLiveId(id);
    return api.request('PUT', [
      'customer',
      'support-notifications',
      id,
      'read',
    ], decode: CustomerSupportNotice.fromJson);
  }
}

Map<String, String> _pageQuery(int limit, int offset) {
  if (limit < 1 || limit > 50 || offset < 0 || offset > 10000) {
    throw ArgumentError('Invalid pagination.');
  }
  return {'limit': '$limit', 'offset': '$offset'};
}

Map<String, dynamic> _map(Object? value) {
  if (value is! Map) throw const FormatException('Expected object.');
  return value.map((k, v) => MapEntry('$k', v));
}

int _decodeUnread(Object? json) {
  final count = _map(json)['unread'];
  if (count is! int || count < 0) {
    throw const FormatException('Invalid unread count.');
  }
  return count;
}

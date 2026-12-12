import '../../../../core/customer_api/customer_api.dart';
import '../models/customer_support.dart';

class CustomerSupportRepository {
  const CustomerSupportRepository(this.api);
  final AuthenticatedCustomerTransport api;

  Future<CustomerPage<CustomerSupportCase>> cases({
    int limit = 20,
    int offset = 0,
  }) => api.request(
    'GET',
    ['customer', 'support'],
    queryParameters: _query(limit, offset),
    decode: (json) => decodeCustomerPage(
      json,
      CustomerSupportCase.fromJson,
      requestedOffset: offset,
      idOf: (item) => item.id,
    ),
  );
  Future<CustomerSupportCase> detail(String id) {
    requireLiveId(id);
    return api.request('GET', [
      'customer',
      'support',
      id,
    ], decode: CustomerSupportCase.fromJson);
  }

  Future<CustomerPage<CustomerSupportMessage>> messages(
    String caseId, {
    int limit = 20,
    int offset = 0,
  }) {
    requireLiveId(caseId);
    return api.request(
      'GET',
      ['customer', 'support', caseId, 'messages'],
      queryParameters: _query(limit, offset),
      decode: (json) => decodeCustomerPage(
        json,
        CustomerSupportMessage.fromJson,
        requestedOffset: offset,
        idOf: (item) => item.id,
      ),
    );
  }

  Future<CustomerSupportCase> create({
    required String requestKey,
    required SupportCategory category,
    String? resourceId,
    required String subject,
    required String message,
  }) {
    validateRequestKey(requestKey);
    if ((category == SupportCategory.order ||
            category == SupportCategory.reservation) !=
        (resourceId != null)) {
      throw ArgumentError('Only order/reservation cases take a resourceId.');
    }
    if (resourceId != null) requireLiveId(resourceId);
    return api.request(
      'POST',
      ['customer', 'support'],
      requestKey: requestKey,
      body: {
        'requestKey': requestKey,
        'category': category.name,
        'resourceId': resourceId,
        'subject': subject,
        'message': message,
      },
      decode: CustomerSupportCase.fromJson,
    );
  }

  Future<CustomerSupportMessage> reply(
    String caseId, {
    required String requestKey,
    required String message,
  }) {
    requireLiveId(caseId);
    validateRequestKey(requestKey);
    return api.request(
      'POST',
      ['customer', 'support', caseId, 'messages'],
      requestKey: requestKey,
      body: {'requestKey': requestKey, 'message': message},
      decode: CustomerSupportMessage.fromJson,
    );
  }

  Future<CustomerSupportCase> close(String id) {
    requireLiveId(id);
    return api.request('PUT', [
      'customer',
      'support',
      id,
      'closure',
    ], decode: CustomerSupportCase.fromJson);
  }
}

Map<String, String> _query(int limit, int offset) {
  if (limit < 1 || limit > 50 || offset < 0 || offset > 10000) {
    throw ArgumentError('Invalid pagination.');
  }
  return {'limit': '$limit', 'offset': '$offset'};
}

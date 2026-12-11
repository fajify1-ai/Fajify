import '../../payments/data/customer_payments_repository.dart';
import 'customer_ticket.dart';

class CustomerTicketsRepository {
  const CustomerTicketsRepository({
    required AuthenticatedCustomerRequest request,
    required CustomerAccountIdentity accountIdentity,
  }) : _request = request,
       _accountIdentity = accountIdentity;

  final AuthenticatedCustomerRequest _request;
  final CustomerAccountIdentity _accountIdentity;

  Future<CustomerTicketPage> list({int limit = 20, int offset = 0}) async {
    if (limit < 1 || limit > 50 || offset < 0 || offset > 10000) {
      throw ArgumentError(
        'Pagination must satisfy limit 1–50 and offset 0–10000.',
      );
    }
    final account = await _accountIdentity();
    if (account == null || account.isEmpty) {
      throw StateError('A signed in customer account is required.');
    }
    final result = await _request(
      'GET',
      ['customer', 'tickets'],
      queryParameters: {'limit': '$limit', 'offset': '$offset'},
      decode: (json) => _decodePage(json, offset),
    );
    if (await _accountIdentity() != account) {
      throw StateError('The customer account changed during this request.');
    }
    return result;
  }

  static CustomerTicketPage _decodePage(Object? json, int offset) {
    final m = _map(json);
    final rawItems = m['items'];
    final next = m['nextOffset'];
    if (rawItems is! List ||
        (next != null && (next is! int || next <= offset))) {
      throw const FormatException('Invalid ticket page.');
    }
    final seen = <String>{};
    final items = <CustomerTicket>[];
    for (final raw in rawItems) {
      final ticket = CustomerTicket.fromJson(raw);
      if (seen.add(ticket.id)) items.add(ticket);
    }
    return CustomerTicketPage(
      items: List.unmodifiable(items),
      nextOffset: next as int?,
    );
  }
}

class CustomerTicketPage {
  const CustomerTicketPage({required this.items, required this.nextOffset});
  final List<CustomerTicket> items;
  final int? nextOffset;
}

Map<String, dynamic> _map(Object? json) {
  if (json is Map<String, dynamic>) return json;
  if (json is Map) return json.map((key, value) => MapEntry('$key', value));
  throw const FormatException('Expected an object.');
}

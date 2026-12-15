import 'customer_api_transport.dart';
import 'cart_models.dart';

abstract interface class CustomerCartRepository {
  Future<CustomerCart> load(String subject);
  Future<CustomerCart> save(
    String subject, {
    required int revision,
    required List<CartLine> items,
  });
}

class ApiCustomerCartRepository implements CustomerCartRepository {
  ApiCustomerCartRepository(this.transport);
  final CustomerApiTransport transport;

  @override
  Future<CustomerCart> load(String subject) async {
    final response = await transport.send(
      expectedSubject: subject,
      method: 'GET',
      path: '/api/v1/customer/cart',
    );
    return CustomerCart.fromJson(requireObject(response['data']));
  }

  @override
  Future<CustomerCart> save(
    String subject, {
    required int revision,
    required List<CartLine> items,
  }) async {
    if (items.length > 50 ||
        items.map((e) => e.catalogueId).toSet().length != items.length) {
      throw const CustomerApiException(
        CustomerApiFailureKind.validation,
        'Cart items are invalid.',
      );
    }
    for (final line in items) {
      if (!isUuid(line.catalogueId) ||
          line.quantity < 1 ||
          line.quantity > 100) {
        throw const CustomerApiException(
          CustomerApiFailureKind.validation,
          'Cart quantity or item is invalid.',
        );
      }
    }
    final response = await transport.send(
      expectedSubject: subject,
      method: 'PUT',
      path: '/api/v1/customer/cart',
      body: {
        'revision': revision,
        'items': items.map((e) => e.toJson()).toList(growable: false),
      },
    );
    return CustomerCart.fromJson(requireObject(response['data']));
  }
}

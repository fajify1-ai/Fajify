import '../../cart/data/customer_api_transport.dart';
import '../../cart/data/cart_models.dart' show isUuid;
import 'order_models.dart';

abstract interface class CustomerOrdersRepository {
  Future<CustomerOrderDetail> create(
    String subject,
    CreateOrderRequest request,
  );
  Future<CustomerOrderPage> history(
    String subject, {
    int limit = 20,
    int offset = 0,
  });
  Future<CustomerOrderDetail> detail(String subject, String orderId);
  Future<CustomerOrderDetail> cancel(String subject, String orderId);
}

class ApiCustomerOrdersRepository implements CustomerOrdersRepository {
  ApiCustomerOrdersRepository(this.transport);
  final CustomerApiTransport transport;

  @override
  Future<CustomerOrderDetail> create(
    String subject,
    CreateOrderRequest request,
  ) async {
    request.validate();
    final response = await transport.send(
      expectedSubject: subject,
      method: 'POST',
      path: request.cartRevision == null
          ? '/api/v1/customer/orders'
          : '/api/v1/customer/cart/${request.cartRevision}/orders',
      body: request.toJson(),
    );
    return CustomerOrderDetail.fromJson(response);
  }

  @override
  Future<CustomerOrderPage> history(
    String subject, {
    int limit = 20,
    int offset = 0,
  }) async {
    if (limit < 1 || limit > 50 || offset < 0 || offset > 10000) {
      throw const FormatException('Invalid page');
    }
    final response = await transport.send(
      expectedSubject: subject,
      method: 'GET',
      path: '/api/v1/customer/orders?limit=$limit&offset=$offset',
    );
    return CustomerOrderPage.fromJson(response);
  }

  @override
  Future<CustomerOrderDetail> detail(String subject, String orderId) async {
    if (!isUuid(orderId)) throw const FormatException('Invalid order id');
    return CustomerOrderDetail.fromJson(
      await transport.send(
        expectedSubject: subject,
        method: 'GET',
        path: '/api/v1/customer/orders/$orderId',
      ),
    );
  }

  @override
  Future<CustomerOrderDetail> cancel(String subject, String orderId) async {
    if (!isUuid(orderId)) throw const FormatException('Invalid order id');
    return CustomerOrderDetail.fromJson(
      await transport.send(
        expectedSubject: subject,
        method: 'POST',
        path: '/api/v1/customer/orders/$orderId/cancellation',
      ),
    );
  }
}

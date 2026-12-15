import '../../../../core/customer_api/customer_api.dart';
import '../models/customer_promotion.dart';

class CustomerPromotionsRepository {
  const CustomerPromotionsRepository(this.api);
  final AuthenticatedCustomerTransport api;
  Future<CustomerPage<CustomerPromotion>> list({
    int limit = 20,
    int offset = 0,
  }) {
    if (limit < 1 || limit > 50 || offset < 0 || offset > 10000) {
      throw ArgumentError('Invalid pagination.');
    }
    return api.request(
      'GET',
      ['customer', 'promotions'],
      queryParameters: {'limit': '$limit', 'offset': '$offset'},
      decode: (json) => decodeCustomerPage(
        json,
        CustomerPromotion.fromJson,
        requestedOffset: offset,
        idOf: (item) => item.id,
      ),
    );
  }
}

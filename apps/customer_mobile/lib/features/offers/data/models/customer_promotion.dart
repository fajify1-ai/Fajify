import '../../../../core/customer_api/customer_api.dart';

/// Server-authored promotion content. This model intentionally has no coupon
/// redemption or discount-application behavior.
class CustomerPromotion {
  const CustomerPromotion({
    required this.id,
    required this.businessId,
    required this.title,
    required this.description,
    required this.expiresAt,
  });
  final String id;
  final String businessId;
  final String title;
  final String description;
  final DateTime expiresAt;
  bool get isExpired => !expiresAt.isAfter(DateTime.now().toUtc());
  factory CustomerPromotion.fromJson(Object? value) {
    if (value is! Map) {
      throw const FormatException('Expected promotion object.');
    }
    final row = value.map((k, v) => MapEntry('$k', v));
    String str(String key) {
      final item = row[key];
      if (item is! String) throw FormatException('Invalid $key.');
      return item;
    }

    return CustomerPromotion(
      id: str('id'),
      businessId: str('business_id'),
      title: str('title'),
      description: str('description'),
      expiresAt: parseApiDateTime(row['expires_at']),
    );
  }
}

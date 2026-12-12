import '../../../../core/customer_api/customer_api.dart';

/// A saved published catalogue offering. Its identifier is catalogueId, never
/// a venue, branch, business, or wishlist-row identifier.
class CustomerWishlistEntry {
  const CustomerWishlistEntry({
    required this.id,
    required this.businessId,
    required this.branchId,
    required this.businessName,
    required this.branchName,
    required this.address,
    required this.name,
    required this.description,
    required this.category,
    required this.priceMinor,
    required this.currency,
    required this.media,
    required this.savedAt,
  });

  final String id;
  final String businessId;
  final String branchId;
  final String businessName;
  final String branchName;
  final String? address;
  final String name;
  final String? description;
  final String category;
  final String priceMinor;
  final String currency;
  final List<WishlistMedia> media;
  final DateTime savedAt;

  factory CustomerWishlistEntry.fromJson(Object? value) {
    final row = _object(value);
    final rawMedia = row['media'];
    if (rawMedia is! List) {
      throw const FormatException('Invalid wishlist media.');
    }
    return CustomerWishlistEntry(
      id: _string(row, 'id'),
      businessId: _string(row, 'businessId'),
      branchId: _string(row, 'branchId'),
      businessName: _string(row, 'businessName'),
      branchName: _string(row, 'branchName'),
      address: _nullableString(row, 'address'),
      name: _string(row, 'name'),
      description: _nullableString(row, 'description'),
      category: decodeStrictEnum(row['category'], const {
        'product': 'product',
        'service': 'service',
        'package': 'package',
        'event': 'event',
      }),
      priceMinor: _string(row, 'priceMinor'),
      currency: requireCurrencyCode(row['currency']),
      media: List.unmodifiable(rawMedia.map(WishlistMedia.fromJson)),
      savedAt: parseApiDateTime(row['savedAt']),
    );
  }
}

class WishlistMedia {
  const WishlistMedia({
    required this.id,
    required this.url,
    required this.alt,
    required this.position,
  });
  final String id;
  final String url;
  final String alt;
  final int position;
  factory WishlistMedia.fromJson(Object? value) {
    final row = _object(value);
    final position = row['position'];
    if (position is! int) {
      throw const FormatException('Invalid media position.');
    }
    return WishlistMedia(
      id: _string(row, 'id'),
      url: _string(row, 'url'),
      alt: _string(row, 'alt'),
      position: position,
    );
  }
}

Map<String, dynamic> _object(Object? value) {
  if (value is! Map) throw const FormatException('Expected object.');
  return value.map((key, value) => MapEntry('$key', value));
}

String _string(Map<String, dynamic> row, String key) {
  final value = row[key];
  if (value is! String) throw FormatException('Invalid $key.');
  return value;
}

String? _nullableString(Map<String, dynamic> row, String key) {
  final value = row[key];
  if (value != null && value is! String) throw FormatException('Invalid $key.');
  return value as String?;
}

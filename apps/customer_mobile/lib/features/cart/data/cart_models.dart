/// Cart contracts returned by WebCustomerController.
class CartLine {
  const CartLine({required this.catalogueId, required this.quantity});
  final String catalogueId;
  final int quantity;

  factory CartLine.fromJson(Map<String, dynamic> json) {
    final id = json['catalogueId'];
    final quantity = json['quantity'];
    if (id is! String ||
        !_isUuid(id) ||
        quantity is! int ||
        quantity < 1 ||
        quantity > 100) {
      throw const FormatException('Malformed cart line');
    }
    return CartLine(catalogueId: id.toLowerCase(), quantity: quantity);
  }

  Map<String, dynamic> toJson() => {
    'catalogueId': catalogueId,
    'quantity': quantity,
  };
}

class CartMedia {
  const CartMedia({
    required this.id,
    required this.url,
    required this.alt,
    required this.position,
  });
  final String id;
  final String url;
  final String? alt;
  final int position;
  factory CartMedia.fromJson(Map<String, dynamic> json) {
    if (json['id'] is! String ||
        json['url'] is! String ||
        json['position'] is! int ||
        (json['alt'] != null && json['alt'] is! String)) {
      throw const FormatException('Malformed cart media');
    }
    return CartMedia(
      id: json['id'] as String,
      url: json['url'] as String,
      alt: json['alt'] as String?,
      position: json['position'] as int,
    );
  }
}

class CartQuote {
  const CartQuote({
    required this.catalogueId,
    required this.name,
    required this.branchId,
    required this.branchName,
    required this.businessName,
    required this.media,
    required this.priceMinor,
    required this.currency,
    this.merchantDelivery = false,
  });
  final bool merchantDelivery;
  final String catalogueId, name, branchId, branchName, businessName, currency;
  final List<CartMedia> media;
  final String priceMinor;
  BigInt get unitPriceMinor => BigInt.parse(priceMinor);

  factory CartQuote.fromJson(Map<String, dynamic> json) {
    final media = json['media'];
    for (final key in [
      'id',
      'name',
      'branch_id',
      'branch_name',
      'business_name',
      'currency',
      'price_minor',
    ]) {
      if (json[key] is! String) {
        throw const FormatException('Malformed cart quote');
      }
    }
    if (!_isUuid(json['id'] as String) ||
        !_isUuid(json['branch_id'] as String) ||
        media is! List ||
        (json['merchant_delivery'] != null && json['merchant_delivery'] is! bool) ||
        !_isCurrency(json['currency'] as String)) {
      throw const FormatException('Malformed cart quote');
    }
    parseMinorUnits(json['price_minor'] as String);
    return CartQuote(
      catalogueId: json['id'] as String,
      name: json['name'] as String,
      branchId: json['branch_id'] as String,
      branchName: json['branch_name'] as String,
      businessName: json['business_name'] as String,
      media: media
          .map((e) => CartMedia.fromJson(_object(e)))
          .toList(growable: false),
      priceMinor: json['price_minor'] as String,
      currency: json['currency'] as String,
      merchantDelivery: json['merchant_delivery'] == true,
    );
  }
}

class CustomerCart {
  const CustomerCart({
    required this.revision,
    required this.items,
    required this.quotes,
    required this.checkoutEnabled,
  });
  final int revision;
  final List<CartLine> items;
  final List<CartQuote> quotes;
  final bool checkoutEnabled;

  factory CustomerCart.fromJson(Map<String, dynamic> json) {
    final items = json['items'], quotes = json['quotes'];
    if (json['revision'] is! int ||
        (json['revision'] as int) < 0 ||
        items is! List ||
        quotes is! List ||
        json['checkoutEnabled'] is! bool) {
      throw const FormatException('Malformed cart response');
    }
    final parsedItems = items
        .map((e) => CartLine.fromJson(_object(e)))
        .toList(growable: false);
    final parsedQuotes = quotes
        .map((e) => CartQuote.fromJson(_object(e)))
        .toList(growable: false);
    if (parsedItems.map((e) => e.catalogueId).toSet().length !=
            parsedItems.length ||
        parsedQuotes.map((e) => e.catalogueId).toSet().length !=
            parsedQuotes.length) {
      throw const FormatException('Duplicate cart records');
    }
    return CustomerCart(
      revision: json['revision'] as int,
      items: parsedItems,
      quotes: parsedQuotes,
      checkoutEnabled: json['checkoutEnabled'] as bool,
    );
  }

  BigInt? get subtotalMinor {
    if (items.isEmpty) return BigInt.zero;
    final byId = {for (final quote in quotes) quote.catalogueId: quote};
    if (items.any((line) => !byId.containsKey(line.catalogueId))) return null;
    final currencies = items
        .map((line) => byId[line.catalogueId]!.currency)
        .toSet();
    if (currencies.length != 1) return null;
    return items.fold<BigInt>(
      BigInt.zero,
      (sum, line) =>
          sum +
          byId[line.catalogueId]!.unitPriceMinor * BigInt.from(line.quantity),
    );
  }

  String? get currency {
    if (items.isEmpty) return null;
    final byId = {for (final quote in quotes) quote.catalogueId: quote};
    if (items.any((line) => !byId.containsKey(line.catalogueId))) return null;
    final currencies = items
        .map((line) => byId[line.catalogueId]!.currency)
        .toSet();
    return currencies.length == 1 ? currencies.single : null;
  }
}

Map<String, dynamic> _object(dynamic value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) return value.cast<String, dynamic>();
  throw const FormatException('Expected an object');
}

bool _isUuid(String value) => RegExp(
  r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89aAbB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$',
).hasMatch(value);
bool _isCurrency(String value) => RegExp(r'^[A-Z]{3}$').hasMatch(value);

/// Parse exact non-negative minor units into an int (never a double).
int parseMinorUnits(String value) {
  if (!RegExp(r'^(0|[1-9][0-9]{0,18})$').hasMatch(value)) {
    throw const FormatException('Invalid minor-unit amount');
  }
  return int.parse(value);
}

String formatMinorUnits(int amount, String currency, {int fractionDigits = 2}) {
  return formatMinorUnitsBigInt(
    BigInt.from(amount),
    currency,
    fractionDigits: fractionDigits,
  );
}

String formatMinorUnitsBigInt(
  BigInt amount,
  String currency, {
  int fractionDigits = 2,
}) {
  if (amount < BigInt.zero ||
      !_isCurrency(currency) ||
      fractionDigits < 0 ||
      fractionDigits > 6) {
    throw ArgumentError('Invalid amount or currency');
  }
  final digits = amount.toString().padLeft(fractionDigits + 1, '0');
  final value = fractionDigits == 0
      ? digits
      : '${digits.substring(0, digits.length - fractionDigits)}.${digits.substring(digits.length - fractionDigits)}';
  return '$currency $value';
}

bool isUuid(String value) => _isUuid(value);

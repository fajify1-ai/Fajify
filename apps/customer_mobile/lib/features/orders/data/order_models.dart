import '../../cart/data/cart_models.dart' show parseMinorUnits, isUuid;
import '../../cart/data/cart_models.dart' show CustomerCart;

enum CustomerOrderStatus {
  placed,
  accepted,
  preparing,
  ready,
  fulfilled,
  cancelled,
}

CustomerOrderStatus parseOrderStatus(Object? value) => switch (value) {
  'placed' => CustomerOrderStatus.placed,
  'accepted' => CustomerOrderStatus.accepted,
  'preparing' => CustomerOrderStatus.preparing,
  'ready' => CustomerOrderStatus.ready,
  'fulfilled' => CustomerOrderStatus.fulfilled,
  'cancelled' => CustomerOrderStatus.cancelled,
  _ => throw const FormatException('Unknown order status'),
};

class CreateOrderLine {
  const CreateOrderLine({
    required this.catalogueId,
    required this.quantity,
    required this.expectedPriceMinor,
  });
  final String catalogueId;
  final int quantity;
  final String expectedPriceMinor;
  Map<String, dynamic> toJson() => {
    'catalogueId': catalogueId,
    'quantity': quantity,
    'expectedPriceMinor': expectedPriceMinor,
  };
}

class CreateOrderRequest {
  const CreateOrderRequest({
    required this.branchId,
    required this.requestKey,
    required this.items,
    this.cartRevision,
    this.deliveryAddress,
  });
  final String branchId, requestKey;
  final int? cartRevision;
  final String? deliveryAddress;
  final List<CreateOrderLine> items;

  /// Prepares only this branch's lines from the quoted server cart. Orders are
  /// single-branch; other branch lines remain in the cart for separate actions.
  factory CreateOrderRequest.fromBranchCart(
    CustomerCart cart, {
    required String branchId,
    required String requestKey,
    String? deliveryAddress,
  }) {
    final quotes = {for (final quote in cart.quotes) quote.catalogueId: quote};
    final lines = <CreateOrderLine>[];
    final currencies = <String>{};
    for (final line in cart.items) {
      final quote = quotes[line.catalogueId];
      if (quote?.branchId.toLowerCase() == branchId.toLowerCase()) {
        currencies.add(quote!.currency);
        if (deliveryAddress != null && !quote.merchantDelivery) {
          throw const FormatException('This branch does not offer delivery.');
        }
        lines.add(
          CreateOrderLine(
            catalogueId: line.catalogueId,
            quantity: line.quantity,
            expectedPriceMinor: quote.priceMinor,
          ),
        );
      }
    }
    if (currencies.length > 1) {
      throw const FormatException(
        'A single-branch order cannot mix currencies.',
      );
    }
    final request = CreateOrderRequest(
      branchId: branchId,
      requestKey: requestKey,
      items: lines,
      cartRevision: cart.revision,
      deliveryAddress: deliveryAddress?.trim(),
    );
    request.validate();
    return request;
  }
  Map<String, dynamic> toJson() => {
    'branchId': branchId,
    'requestKey': requestKey,
    if (deliveryAddress != null) 'deliveryAddress': deliveryAddress,
    'items': items.map((e) => e.toJson()).toList(growable: false),
  };
  void validate() {
    if (!isUuid(branchId) ||
        (cartRevision != null && cartRevision! < 0) ||
        (deliveryAddress != null && (deliveryAddress!.trim().length < 8 || deliveryAddress!.length > 300)) ||
        !RegExp(r'^[A-Za-z0-9_-]{8,100}$').hasMatch(requestKey) ||
        items.isEmpty ||
        items.length > 100 ||
        items.map((e) => e.catalogueId).toSet().length != items.length) {
      throw const FormatException('Invalid order request');
    }
    for (final line in items) {
      if (!isUuid(line.catalogueId) ||
          line.quantity < 1 ||
          line.quantity > 10000) {
        throw const FormatException('Invalid order line');
      }
      parseMinorUnits(line.expectedPriceMinor);
    }
  }
}

class CustomerOrder {
  const CustomerOrder({
    required this.id,
    required this.businessId,
    required this.branchId,
    required this.status,
    required this.totalMinor,
    required this.currency,
    required this.createdAt,
  });
  final String id, businessId, branchId, totalMinor, currency;
  final CustomerOrderStatus status;
  final DateTime createdAt;
  int get totalMinorUnits => parseMinorUnits(totalMinor);
  factory CustomerOrder.fromJson(Map<String, dynamic> json) {
    for (final key in [
      'id',
      'businessId',
      'branchId',
      'totalMinor',
      'currency',
      'createdAt',
    ]) {
      if (json[key] is! String) throw const FormatException('Malformed order');
    }
    if (!_currency(json['currency'] as String)) {
      throw const FormatException('Malformed order currency');
    }
    parseMinorUnits(json['totalMinor'] as String);
    final created = DateTime.tryParse(json['createdAt'] as String);
    if (created == null ||
        !isUuid(json['id'] as String) ||
        !isUuid(json['businessId'] as String) ||
        !isUuid(json['branchId'] as String)) {
      throw const FormatException('Malformed order');
    }
    return CustomerOrder(
      id: json['id'] as String,
      businessId: json['businessId'] as String,
      branchId: json['branchId'] as String,
      status: parseOrderStatus(json['status']),
      totalMinor: json['totalMinor'] as String,
      currency: json['currency'] as String,
      createdAt: created,
    );
  }
}

class CustomerOrderItem {
  const CustomerOrderItem({
    required this.catalogueId,
    required this.quantity,
    required this.unitPriceMinor,
  });
  final String catalogueId, unitPriceMinor;
  final int quantity;
  factory CustomerOrderItem.fromJson(Map<String, dynamic> json) {
    if (json['catalogueId'] is! String ||
        !isUuid(json['catalogueId'] as String) ||
        json['quantity'] is! int ||
        (json['quantity'] as int) < 1 ||
        json['unitPriceMinor'] is! String) {
      throw const FormatException('Malformed order item');
    }
    parseMinorUnits(json['unitPriceMinor'] as String);
    return CustomerOrderItem(
      catalogueId: json['catalogueId'] as String,
      quantity: json['quantity'] as int,
      unitPriceMinor: json['unitPriceMinor'] as String,
    );
  }
}

class CustomerOrderDetail {
  const CustomerOrderDetail({required this.order, required this.items});
  final CustomerOrder order;
  final List<CustomerOrderItem> items;
  factory CustomerOrderDetail.fromJson(Map<String, dynamic> json) {
    final raw = json['items'];
    if (raw is! List) throw const FormatException('Malformed order detail');
    return CustomerOrderDetail(
      order: CustomerOrder.fromJson(json),
      items: raw
          .map((e) => CustomerOrderItem.fromJson(_map(e)))
          .toList(growable: false),
    );
  }
}

class CustomerOrderPage {
  const CustomerOrderPage({required this.items, required this.nextOffset});
  final List<CustomerOrder> items;
  final int? nextOffset;
  factory CustomerOrderPage.fromJson(Map<String, dynamic> json) {
    final items = json['items'], offset = json['nextOffset'];
    if (items is! List || (offset != null && offset is! int)) {
      throw const FormatException('Malformed order page');
    }
    return CustomerOrderPage(
      items: items
          .map((e) => CustomerOrder.fromJson(_map(e)))
          .toList(growable: false),
      nextOffset: offset as int?,
    );
  }
}

Map<String, dynamic> _map(dynamic value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) return value.cast<String, dynamic>();
  throw const FormatException('Expected object');
}

bool _currency(String value) => RegExp(r'^[A-Z]{3}$').hasMatch(value);

import 'package:flutter/foundation.dart';

/// Presentation-only menu fields are kept outside backend response models.
@immutable
class CustomerDemoMenuItem {
  const CustomerDemoMenuItem({
    required this.id,
    required this.name,
    required this.description,
    required this.tag,
    required this.tagColor,
    required this.priceNaira,
    required this.rating,
    required this.reviewCount,
    required this.imageAsset,
    required this.category,
  });

  final String id;
  final String name;
  final String description;
  final String tag;
  final int tagColor;
  final int priceNaira;
  final String rating;
  final String reviewCount;
  final String imageAsset;
  final String category;
}

abstract final class CustomerDemoDeliveryMenu {
  static const items = <CustomerDemoMenuItem>[
    CustomerDemoMenuItem(
      id: 'demo-delivery-pepperoni',
      name: 'PEPPERONI',
      description: 'Perfect for 2-3 guests',
      tag: 'Best for parties',
      tagColor: 0xfffa3f38,
      priceNaira: 20000,
      rating: '4.8',
      reviewCount: '1.8k',
      imageAsset: 'assets/home_images/photo-1534308983496-4fabb1a015ee.jpg',
      category: 'Pizza',
    ),
    CustomerDemoMenuItem(
      id: 'demo-delivery-bbq',
      name: 'BBQ',
      description: 'Perfect for 2-3 guests',
      tag: 'Best for parties',
      tagColor: 0xfffa3f38,
      priceNaira: 20000,
      rating: '4.8',
      reviewCount: '1.8k',
      imageAsset: 'assets/home_images/photo-1565299624946-b28f40a0ae38.jpg',
      category: 'Pizza',
    ),
    CustomerDemoMenuItem(
      id: 'demo-delivery-wings',
      name: 'Chicken Wings With Shawarma - 7PCS',
      description: 'Perfect for 7 guests',
      tag: 'Great for Hangout',
      tagColor: 0xfff97316,
      priceNaira: 15000,
      rating: '4.8',
      reviewCount: '1.8k',
      imageAsset: 'assets/home_images/photo-1567620832903-9fc6debc209f.jpg',
      category: 'Chickens',
    ),
    CustomerDemoMenuItem(
      id: 'demo-delivery-veggie',
      name: 'VEGGIE SUPREME',
      description: 'Perfect for 2-3 guests',
      tag: 'Healthy choice',
      tagColor: 0xff22c55e,
      priceNaira: 18000,
      rating: '4.6',
      reviewCount: '980',
      imageAsset: 'assets/home_images/photo-1574071318508-1cdbab80d002.jpg',
      category: 'Pizza',
    ),
    CustomerDemoMenuItem(
      id: 'demo-delivery-cake',
      name: 'CHOCOLATE LAVA CAKE',
      description: 'Rich & indulgent dessert',
      tag: 'Best seller',
      tagColor: 0xff8b5cf6,
      priceNaira: 5000,
      rating: '4.9',
      reviewCount: '2.1k',
      imageAsset: 'assets/home_images/photo-1606313564200-e75d5e30476c.jpg',
      category: 'Desserts',
    ),
    CustomerDemoMenuItem(
      id: 'demo-delivery-garlic-bread',
      name: 'GARLIC BREAD SIDES',
      description: 'Crispy, buttery garlic bread',
      tag: 'Popular side',
      tagColor: 0xfff59e0b,
      priceNaira: 3500,
      rating: '4.7',
      reviewCount: '750',
      // This exact prototype photograph was not present in the local export.
      imageAsset: '',
      category: 'Sides',
    ),
    CustomerDemoMenuItem(
      id: 'demo-delivery-coke',
      name: 'COCA COLA 45CL',
      description: 'Refreshing soft drink',
      tag: 'Best for parties',
      tagColor: 0xfffa3f38,
      priceNaira: 2000,
      rating: '4.5',
      reviewCount: '500',
      imageAsset: 'assets/home_images/photo-1622483767028-3f66f32aef97.jpg',
      category: 'Sides',
    ),
  ];

  static const categories = [
    'All',
    'Chickens',
    'Desserts',
    'Pizza',
    'Sides',
    'Extras',
  ];
}

@immutable
class CustomerDemoCartLine {
  const CustomerDemoCartLine({required this.item, required this.quantity});
  final CustomerDemoMenuItem item;
  final int quantity;
  int get totalNaira => item.priceNaira * quantity;
}

/// Ephemeral state for opted-in debug presentation only. Nothing is persisted
/// or sent to commerce APIs.
class CustomerDemoCommerceState extends ChangeNotifier {
  CustomerDemoCommerceState._();
  static final instance = CustomerDemoCommerceState._();

  final Map<String, int> _quantities = {};
  List<CustomerDemoCartLine> get lines => [
    for (final item in CustomerDemoDeliveryMenu.items)
      if ((_quantities[item.id] ?? 0) > 0)
        CustomerDemoCartLine(item: item, quantity: _quantities[item.id]!),
  ];
  int get itemCount => _quantities.values.fold(0, (sum, count) => sum + count);
  int get subtotalNaira => lines.fold(0, (sum, line) => sum + line.totalNaira);

  int quantityFor(String id) => _quantities[id] ?? 0;

  void increment(String id) {
    _quantities.update(id, (value) => value + 1, ifAbsent: () => 1);
    notifyListeners();
  }

  void decrement(String id) {
    final next = quantityFor(id) - 1;
    if (next <= 0) {
      _quantities.remove(id);
    } else {
      _quantities[id] = next;
    }
    notifyListeners();
  }

  void remove(String id) {
    _quantities.remove(id);
    notifyListeners();
  }

  void clear() {
    _quantities.clear();
    notifyListeners();
  }
}

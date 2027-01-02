import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'dart:convert';

import '../../home/data/development_discovery_placeholders.dart';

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
  static const venueId = 'demo-venue-dominos-pizza';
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
  bool _deliveryOfferActive = false;
  bool get deliveryOfferActive => _deliveryOfferActive;
  void activateDeliveryOffer() {
    if (_demoEnabled &&
        _accountSubject != null &&
        DiscoveryDemoConfiguration.development.isFigmaHomeReview) {
      _deliveryOfferActive = true;
      notifyListeners();
    }
  }

  final List<NokReviewOrder> _nokOrders = [];
  List<NokReviewOrder> get nokOrders => List.unmodifiable(_nokOrders);
  String? _accountSubject;
  bool _demoEnabled = DiscoveryDemoConfiguration.development.isEnabled;
  final List<CustomerDemoReservation> _reservations = [];
  int _reservationSequence = 0;
  int _accountGeneration = 0;
  Future<void> _restoreWork = Future<void>.value();
  Future<void> _writeWork = Future<void>.value();

  String? get accountSubject => _accountSubject;
  List<CustomerDemoReservation> get reservations =>
      List.unmodifiable(_reservations);

  void bindAccount(String? subject, {bool? enabled}) {
    _demoEnabled = enabled ?? DiscoveryDemoConfiguration.development.isEnabled;
    if (_accountSubject == subject) return;
    final generation = ++_accountGeneration;
    _accountSubject = subject;
    _quantities.clear();
    _deliveryOfferActive = false;
    _reservations.clear();
    _nokOrders.clear();
    _reservationSequence = 0;
    if (_demoEnabled && subject != null) {
      _restoreWork = _restoreReservations(subject, generation);
    } else {
      _restoreWork = Future<void>.value();
    }
    notifyListeners();
  }

  String _storageKey(String subject) =>
      'fajify.customer.demo.bookings.${base64Url.encode(utf8.encode(subject))}';

  Future<void> _restoreReservations(String subject, int generation) async {
    try {
      final preferences = await SharedPreferences.getInstance();
      final encoded = preferences.getString(_storageKey(subject));
      if (encoded == null ||
          _accountSubject != subject ||
          _accountGeneration != generation ||
          !_demoEnabled) {
        return;
      }
      final decoded = jsonDecode(encoded);
      if (decoded is! List) return;
      final restored = decoded
          .whereType<Map>()
          .map(
            (value) => CustomerDemoReservation.fromJson(
              Map<String, Object?>.from(value),
            ),
          )
          .toList();
      final existingIds = _reservations.map((item) => item.id).toSet();
      _reservations.addAll(restored.where((item) => existingIds.add(item.id)));
      notifyListeners();
    } catch (_) {
      // Local demo persistence is best-effort and never affects live services.
    }
  }

  Future<void> _persistReservations(
    String subject,
    List<CustomerDemoReservation> snapshot,
  ) async {
    try {
      final preferences = await SharedPreferences.getInstance();
      final existingJson = preferences.getString(_storageKey(subject));
      final existing = existingJson == null
          ? <CustomerDemoReservation>[]
          : (jsonDecode(existingJson) as List)
                .whereType<Map>()
                .map(
                  (value) => CustomerDemoReservation.fromJson(
                    Map<String, Object?>.from(value),
                  ),
                )
                .toList();
      final snapshotById = {for (final item in snapshot) item.id: item};
      final ordered = <CustomerDemoReservation>[
        ...snapshot,
        ...existing.where((item) => !snapshotById.containsKey(item.id)),
      ];
      await preferences.setString(
        _storageKey(subject),
        jsonEncode(ordered.map((item) => item.toJson()).toList()),
      );
    } catch (_) {
      // Storage failure leaves the in-session preview usable without affecting
      // any production transaction or backend record.
    }
  }

  Future<void> flushPersistence() async {
    await _restoreWork;
    await _writeWork;
  }

  bool recordReservation({
    required String title,
    required DateTime date,
    required String time,
    required int guests,
    required String location,
    int? totalNaira,
    String? rideSummary,
    Map<String, int> menuQuantities = const {},
  }) {
    if (!_demoEnabled || _accountSubject == null) {
      return false;
    }
    _reservations.insert(
      0,
      CustomerDemoReservation(
        id: 'demo-reservation-${DateTime.now().microsecondsSinceEpoch}-${++_reservationSequence}',
        title: title,
        date: date,
        time: time,
        guests: guests,
        location: location,
        totalNaira: totalNaira,
        rideSummary: rideSummary,
        menuQuantities: Map.unmodifiable(menuQuantities),
      ),
    );
    _writeWork = _persistReservations(
      _accountSubject!,
      List<CustomerDemoReservation>.unmodifiable(_reservations),
    );
    notifyListeners();
    return true;
  }

  void cancelReservation(String id) {
    final index = _reservations.indexWhere((item) => item.id == id);
    if (index < 0) return;
    _reservations[index] = _reservations[index].copyWith(status: 'cancelled');
    final subject = _accountSubject;
    if (_demoEnabled && subject != null) {
      _writeWork = _persistReservations(
        subject,
        List<CustomerDemoReservation>.unmodifiable(_reservations),
      );
    }
    notifyListeners();
  }

  List<CustomerDemoCartLine> get lines => [
    for (final item in CustomerDemoDeliveryMenu.items)
      if ((_quantities[item.id] ?? 0) > 0)
        CustomerDemoCartLine(item: item, quantity: _quantities[item.id]!),
  ];
  // NOK menu cart is separate from the delivery fixtures and scoped to the
  // currently bound review account. Neither cart submits to commerce APIs.
  List<CustomerDemoCartLine> get nokLines => diningLines(sky: false);
  List<CustomerDemoCartLine> get skyLines => diningLines(sky: true);
  List<CustomerDemoCartLine> get shiroLines =>
      diningLines(sky: false, shiro: true);
  List<CustomerDemoCartLine> get hardRockLines =>
      diningLines(sky: false, hardRock: true);
  List<CustomerDemoCartLine> diningLines({
    required bool sky,
    bool shiro = false,
    bool hardRock = false,
  }) => [
    if (_demoEnabled && _accountSubject != null)
      for (final item in DiscoveryDemoPlaceholders.offerings.where(
        (o) =>
            o.summary.branchId ==
            (sky
                ? 'demo-venue-sky-bar'
                : shiro
                ? 'demo-venue-shiro-lagos'
                : hardRock
                ? 'demo-venue-hard-rock-cafe'
                : 'demo-venue-nok-by-alara'),
      ))
        if (quantityFor(item.summary.id) > 0)
          CustomerDemoCartLine(
            item: CustomerDemoMenuItem(
              id: item.summary.id,
              name: item.summary.name,
              description: item.summary.description ?? '',
              tag: item.demoTag ?? '',
              tagColor: item.demoTagColor ?? 0xfffa3f38,
              priceNaira: int.parse(item.summary.priceMinor) ~/ 100,
              rating: item.demoRating ?? '',
              reviewCount: item.demoReviewCount ?? '',
              imageAsset: item.detail.media.firstOrNull?.assetPath ?? '',
              category: item.menuCategory ?? '',
            ),
            quantity: quantityFor(item.summary.id),
          ),
  ];
  bool recordNokOrder(NokReviewOrder order) {
    if (!_demoEnabled ||
        _accountSubject == null ||
        !DiscoveryDemoConfiguration.development.isFigmaHomeReview) {
      return false;
    }
    _nokOrders.insert(0, order);
    if (order.delivery) {
      clearVenue(CustomerDemoDeliveryMenu.venueId);
    } else {
      clearDiningCart(
        sky: order.sky,
        shiro: order.shiro,
        hardRock: order.hardRock,
      );
    }
    return true;
  }

  void clearNokCart() => clearDiningCart(sky: false);
  void clearDiningCart({
    required bool sky,
    bool shiro = false,
    bool hardRock = false,
  }) {
    _quantities.removeWhere(
      (id, _) => id.startsWith(
        sky
            ? 'demo-offering-sky-'
            : shiro
            ? 'demo-offering-shiro-'
            : hardRock
            ? 'demo-offering-hardrock-'
            : 'demo-offering-nok-',
      ),
    );
    notifyListeners();
  }

  int get itemCount => lines.fold(0, (sum, line) => sum + line.quantity);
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

  void clearVenue(String venueId) {
    if (venueId != CustomerDemoDeliveryMenu.venueId) return;
    _deliveryOfferActive = false;
    _quantities.removeWhere(
      (id, _) =>
          !id.startsWith('demo-offering-nok-') &&
          !id.startsWith('demo-offering-sky-') &&
          !id.startsWith('demo-offering-shiro-') &&
          !id.startsWith('demo-offering-hardrock-'),
    );
    notifyListeners();
  }

  void clear() {
    _accountGeneration++;
    _quantities.clear();
    _deliveryOfferActive = false;
    _reservations.clear();
    _nokOrders.clear();
    _accountSubject = null;
    _demoEnabled = false;
    _restoreWork = Future<void>.value();
    _reservationSequence = 0;
    notifyListeners();
  }
}

@immutable
class CustomerDemoReservation {
  const CustomerDemoReservation({
    required this.id,
    required this.title,
    required this.date,
    required this.time,
    required this.guests,
    required this.location,
    this.status = 'upcoming',
    this.totalNaira,
    this.rideSummary,
    this.menuQuantities = const {},
  });
  final String id;
  final String title;
  final DateTime date;
  final String time;
  final int guests;
  final String location;
  final String status;
  final int? totalNaira;
  final String? rideSummary;
  final Map<String, int> menuQuantities;

  CustomerDemoReservation copyWith({String? status}) => CustomerDemoReservation(
    id: id,
    title: title,
    date: date,
    time: time,
    guests: guests,
    location: location,
    status: status ?? this.status,
    totalNaira: totalNaira,
    rideSummary: rideSummary,
    menuQuantities: menuQuantities,
  );

  Map<String, Object?> toJson() => {
    'id': id,
    'title': title,
    'date': date.toIso8601String(),
    'time': time,
    'guests': guests,
    'location': location,
    'status': status,
    'totalNaira': totalNaira,
    'rideSummary': rideSummary,
    if (menuQuantities.isNotEmpty) 'menuQuantities': menuQuantities,
  };

  factory CustomerDemoReservation.fromJson(Map<String, Object?> json) =>
      CustomerDemoReservation(
        id: json['id'] as String,
        title: json['title'] as String,
        date: DateTime.parse(json['date'] as String),
        time: json['time'] as String,
        guests: json['guests'] as int,
        location: json['location'] as String,
        status: json['status'] as String? ?? 'upcoming',
        totalNaira: json['totalNaira'] as int?,
        rideSummary: json['rideSummary'] as String?,
        menuQuantities: Map<String, int>.from(
          (json['menuQuantities'] as Map?) ?? const {},
        ),
      );
}

@immutable
class NokReviewOrder {
  const NokReviewOrder({
    required this.lines,
    required this.totalNaira,
    this.sky = false,
    this.shiro = false,
    this.hardRock = false,
    this.delivery = false,
  });
  final bool sky;
  final bool shiro;
  final bool hardRock;
  final bool delivery;
  String get merchantName => delivery
      ? "Domino's Pizza"
      : sky
      ? 'Sky Bar Lagos'
      : shiro
      ? 'Shiro Lagos'
      : hardRock
      ? 'Hard Rock Cafe'
      : 'Nok by Alara';
  final List<CustomerDemoCartLine> lines;
  final int totalNaira;
  int get count => lines.fold(0, (sum, line) => sum + line.quantity);
}

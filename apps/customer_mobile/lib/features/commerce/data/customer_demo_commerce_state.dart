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
    _reservations.clear();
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
  }) {
    if (!_demoEnabled || _accountSubject == null) {
      return false;
    }
    _reservations.insert(
      0,
      CustomerDemoReservation(
        id: 'demo-reservation-${++_reservationSequence}',
        title: title,
        date: date,
        time: time,
        guests: guests,
        location: location,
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

  void clearVenue(String venueId) {
    if (venueId != CustomerDemoDeliveryMenu.venueId) return;
    _quantities.clear();
    notifyListeners();
  }

  void clear() {
    _accountGeneration++;
    _quantities.clear();
    _reservations.clear();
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
  });
  final String id;
  final String title;
  final DateTime date;
  final String time;
  final int guests;
  final String location;
  final String status;

  CustomerDemoReservation copyWith({String? status}) => CustomerDemoReservation(
    id: id,
    title: title,
    date: date,
    time: time,
    guests: guests,
    location: location,
    status: status ?? this.status,
  );

  Map<String, Object?> toJson() => {
    'id': id,
    'title': title,
    'date': date.toIso8601String(),
    'time': time,
    'guests': guests,
    'location': location,
    'status': status,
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
      );
}

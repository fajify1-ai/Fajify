import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../../../../core/customer_api/customer_api.dart';
import '../../../home/data/development_discovery_placeholders.dart';
import '../models/customer_wishlist_entry.dart';
import '../models/wishlist_item.dart';

abstract interface class CustomerWishlistRepository {
  List<WishlistItem> get items;
  Future<void> loadForCurrentUser();
  Future<void> add(WishlistItem item);
  Future<void> remove(String id);
}

/// Account scoped state and API adapter retained for the existing screen API.
class WishlistRepository extends ChangeNotifier
    implements CustomerWishlistRepository {
  WishlistRepository._();
  static final instance = WishlistRepository._();

  AuthenticatedCustomerTransport? _api;
  String? _subject;
  bool _demoEnabled = false;
  final List<CustomerWishlistEntry> _entries = [];
  final Map<String, WishlistItem> _demoEntries = {};
  int? _nextOffset;
  int _generation = 0;
  bool _loading = false;
  bool _saving = false;
  String? _demoAccountLoadedFor;
  Future<void> _demoRestoreWork = Future<void>.value();
  Future<void> _demoWriteWork = Future<void>.value();
  String? _loadError;
  String? _actionError;
  final Set<String> _pending = {};

  /// Call at the authenticated customer composition boundary. A subject change
  /// discards all prior-account state before another request can publish.
  void bind({
    required AuthenticatedCustomerTransport api,
    required String subject,
  }) {
    if (subject.isEmpty) throw ArgumentError.value(subject, 'subject');
    if (_subject != subject) {
      _generation++;
      _entries.clear();
      _demoEntries.clear();
      _demoAccountLoadedFor = null;
      _nextOffset = null;
      _loadError = null;
      _actionError = null;
      _pending.clear();
      _loading = false;
      _saving = false;
    }
    _subject = subject;
    _api = api;
    _demoEnabled = DiscoveryDemoConfiguration.development.isEnabled;
    notifyListeners();
  }

  /// Binds local preview state to the authenticated subject even when the API
  /// transport is not configured. Demo records never enter live endpoints.
  void bindDemoAccount(String? subject, {bool? enabled}) {
    _demoEnabled = enabled ?? DiscoveryDemoConfiguration.development.isEnabled;
    if (!_demoEnabled) {
      _demoEntries.clear();
      _demoAccountLoadedFor = null;
      return;
    }
    if (_subject != subject) {
      _demoEntries.clear();
      _demoAccountLoadedFor = null;
      _generation++;
    }
    _subject = subject;
    if (subject != null && _demoAccountLoadedFor != subject) {
      final generation = _generation;
      _demoAccountLoadedFor = subject;
      _demoRestoreWork = _restoreDemoItems(subject, generation);
    }
  }

  String _demoStorageKey(String subject) =>
      'fajify.customer.demo.wishlist.${base64Url.encode(utf8.encode(subject))}';

  Future<void> _restoreDemoItems(String subject, int generation) async {
    try {
      final preferences = await SharedPreferences.getInstance();
      final encoded = preferences.getString(_demoStorageKey(subject));
      if (encoded == null || !_current(subject, generation) || !_demoEnabled) {
        return;
      }
      final decoded = jsonDecode(encoded);
      if (decoded is! List) return;
      for (final value in decoded.whereType<Map>()) {
        final item = _demoItemFromJson(Map<String, Object?>.from(value));
        _demoEntries[item.id] = item;
      }
      notifyListeners();
    } catch (_) {
      // Demo persistence is best-effort and isolated from live wishlist calls.
    }
  }

  Future<void> _persistDemoItems(
    String subject,
    List<WishlistItem> snapshot,
  ) async {
    try {
      final preferences = await SharedPreferences.getInstance();
      await preferences.setString(
        _demoStorageKey(subject),
        jsonEncode(snapshot.map(_demoItemToJson).toList()),
      );
    } catch (_) {
      // Leave the local session usable if platform storage is unavailable.
    }
  }

  Future<void> flushDemoPersistence() async {
    await _demoRestoreWork;
    await _demoWriteWork;
  }

  Map<String, Object?> _demoItemToJson(WishlistItem item) => {
    'id': item.id,
    'sourceId': item.sourceId,
    'sourceType': item.sourceType.name,
    'businessId': item.businessId,
    'branchId': item.branchId,
    'planId': item.planId,
    'title': item.title,
    'imageUrl': item.imageUrl,
    'category': item.category,
    'location': item.location,
    'price': item.price,
    'rating': item.rating,
    'createdAt': item.createdAt.toIso8601String(),
  };

  WishlistItem _demoItemFromJson(Map<String, Object?> json) => WishlistItem(
    id: json['id'] as String,
    sourceId: json['sourceId'] as String,
    sourceType: WishlistSourceType.values.byName(json['sourceType'] as String),
    businessId: json['businessId'] as String? ?? '',
    branchId: json['branchId'] as String? ?? '',
    planId: json['planId'] as String? ?? '',
    title: json['title'] as String,
    imageUrl: json['imageUrl'] as String,
    category: json['category'] as String,
    location: json['location'] as String,
    price: json['price'] as int?,
    rating: (json['rating'] as num?)?.toDouble(),
    isPlaceholder: true,
    createdAt: DateTime.parse(json['createdAt'] as String),
  );

  /// Immediately drops cached entries and transport ownership at logout or
  /// account switching. Late responses from the prior generation are ignored.
  void clearAccount() {
    _generation++;
    _subject = null;
    _demoEnabled = false;
    _demoAccountLoadedFor = null;
    _api = null;
    _entries.clear();
    _demoEntries.clear();
    _nextOffset = null;
    _loadError = null;
    _actionError = null;
    _pending.clear();
    _loading = false;
    _saving = false;
    notifyListeners();
  }

  List<CustomerWishlistEntry> get entries => List.unmodifiable(_entries);
  @override
  List<WishlistItem> get items => List.unmodifiable([
    ..._entries.map(WishlistItem.fromCustomerEntry),
    ..._demoEntries.values,
  ]);
  Set<String> get savedIds => {
    ..._entries.map((entry) => entry.id),
    for (final item in _demoEntries.values) ...{item.id, item.sourceId},
  };
  bool isSaved(String catalogueId) => savedIds.contains(catalogueId);
  int? get nextOffset => _nextOffset;
  bool get isLoading => _loading;
  bool get isSaving => _saving;
  bool get isDemoOnly => _api == null && _demoEnabled && _subject != null;
  String get loadError =>
      _loadError ?? 'Wishlist is unavailable until your account is connected.';
  String get actionError => _actionError ?? '';

  @override
  Future<void> loadForCurrentUser() async {
    final api = _api;
    final subject = _subject;
    if (api == null || subject == null) {
      // A signed-in development-demo account can still use its isolated local
      // wishlist without an API transport. In that mode an empty local list is
      // a real empty state, not a failed live-wishlist load.
      if (_demoEnabled && subject != null) {
        _loadError = null;
        notifyListeners();
        return;
      }
      _loadError = 'Wishlist is unavailable until your account is connected.';
      notifyListeners();
      return;
    }
    final generation = _generation;
    _loading = true;
    _loadError = null;
    notifyListeners();
    try {
      final page = await _page(api, 0);
      if (!_current(subject, generation)) return;
      _entries
        ..clear()
        ..addAll(page.items);
      _nextOffset = page.nextOffset;
    } catch (error) {
      if (_current(subject, generation)) _loadError = _message(error);
    } finally {
      if (_current(subject, generation)) {
        _loading = false;
        notifyListeners();
      }
    }
  }

  Future<void> loadMore() async {
    final offset = _nextOffset;
    if (offset == null || _loading) return;
    final api = _requireApi();
    final subject = _subject!;
    final generation = _generation;
    _loading = true;
    _loadError = null;
    notifyListeners();
    try {
      final page = await _page(api, offset);
      if (!_current(subject, generation)) return;
      final ids = _entries.map((entry) => entry.id).toSet();
      _entries.addAll(page.items.where((entry) => ids.add(entry.id)));
      _nextOffset = page.nextOffset;
    } catch (error) {
      if (_current(subject, generation)) _loadError = _message(error);
    } finally {
      if (_current(subject, generation)) {
        _loading = false;
        notifyListeners();
      }
    }
  }

  Future<void> toggle(WishlistItem item) async {
    if (item.isPlaceholder) {
      if (!_demoEnabled || _subject == null) {
        return Future<void>.error(
          StateError(
            'Sign in to save this preview to your account-scoped demo wishlist.',
          ),
        );
      }
      final subject = _subject!;
      await _demoRestoreWork;
      if (_subject != subject || !_demoEnabled) return;
      if (_demoEntries.remove(item.id) == null) _demoEntries[item.id] = item;
      notifyListeners();
      _demoWriteWork = _persistDemoItems(
        subject,
        List<WishlistItem>.unmodifiable(_demoEntries.values),
      );
      await _demoWriteWork;
      return;
    }
    final catalogueId = item.catalogueId;
    if (catalogueId == null) {
      throw ArgumentError('A catalogue offering ID is required.');
    }
    return isSaved(catalogueId) ? remove(catalogueId) : add(item);
  }

  @override
  Future<void> add(WishlistItem item) async {
    final catalogueId = item.catalogueId;
    if (catalogueId == null || !isUuid(catalogueId)) {
      throw ArgumentError('A catalogue offering UUID is required.');
    }
    final id = requireLiveId(catalogueId, name: 'catalogueId');
    if (item.isPlaceholder) {
      throw ArgumentError('Only a live catalogue offering can be saved.');
    }
    if (_pending.contains(id) || isSaved(id)) return;
    await _write(
      id,
      removeLocally: false,
      action: () async {
        await _requireApi().request<Object?>('PUT', [
          'customer',
          'wishlist',
          id,
        ], decode: (json) => json);
      },
    );
  }

  @override
  Future<void> remove(String id) async {
    final subject = _subject;
    if (_demoEnabled && subject != null) {
      await _demoRestoreWork;
      if (_subject != subject || !_demoEnabled) return;
    }
    final local = _demoEntries.remove(id);
    if (local != null) {
      if (subject != null && _demoEnabled) {
        _demoWriteWork = _persistDemoItems(
          subject,
          List<WishlistItem>.unmodifiable(_demoEntries.values),
        );
        await _demoWriteWork;
      }
      notifyListeners();
      return;
    }
    if (id.startsWith('venue_') ||
        id.startsWith('event_') ||
        id.startsWith('plan_')) {
      return;
    }
    requireLiveId(id, name: 'catalogueId');
    if (!isUuid(id)) throw ArgumentError.value(id, 'catalogueId');
    if (_pending.contains(id)) return;
    await _write(
      id,
      removeLocally: true,
      action: () async {
        await _requireApi().request<Object?>('DELETE', [
          'customer',
          'wishlist',
          id,
        ], decode: (json) => json);
      },
    );
  }

  Future<void> _write(
    String id, {
    required bool removeLocally,
    required Future<void> Function() action,
  }) async {
    final subject = _subject;
    if (subject == null || _api == null) {
      _actionError = 'Wishlist is unavailable until your account is connected.';
      notifyListeners();
      return;
    }
    final generation = _generation;
    _pending.add(id);
    _saving = true;
    _actionError = null;
    notifyListeners();
    try {
      await action();
      if (!_current(subject, generation)) return;
      if (removeLocally) {
        _entries.removeWhere((entry) => entry.id == id);
      } else {
        await loadForCurrentUser(); // obtain server's authoritative offering data
      }
    } catch (error) {
      if (_current(subject, generation)) _actionError = _message(error);
    } finally {
      if (_current(subject, generation)) {
        _pending.remove(id);
        _saving = _pending.isNotEmpty;
        notifyListeners();
      }
    }
  }

  Future<CustomerPage<CustomerWishlistEntry>> _page(
    AuthenticatedCustomerTransport api,
    int offset,
  ) => api.request(
    'GET',
    ['customer', 'wishlist'],
    queryParameters: {'limit': '20', 'offset': '$offset'},
    decode: (json) => decodeCustomerPage(
      json,
      CustomerWishlistEntry.fromJson,
      requestedOffset: offset,
      idOf: (entry) => entry.id,
    ),
  );
  AuthenticatedCustomerTransport _requireApi() =>
      _api ??
      (throw StateError(
        'Wishlist API is not configured for the current account.',
      ));
  bool _current(String subject, int generation) =>
      _subject == subject && _generation == generation;
  String _message(Object error) => error is CustomerApiError
      ? error.message
      : 'Could not update your wishlist. Please try again.';
}

import 'package:flutter/foundation.dart';

import '../../../../core/customer_api/customer_api.dart';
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
  final List<CustomerWishlistEntry> _entries = [];
  int? _nextOffset;
  int _generation = 0;
  bool _loading = false;
  bool _saving = false;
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
      _nextOffset = null;
      _loadError = null;
      _actionError = null;
      _pending.clear();
      _loading = false;
      _saving = false;
    }
    _subject = subject;
    _api = api;
    notifyListeners();
  }

  /// Immediately drops cached entries and transport ownership at logout or
  /// account switching. Late responses from the prior generation are ignored.
  void clearAccount() {
    _generation++;
    _subject = null;
    _api = null;
    _entries.clear();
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
  List<WishlistItem> get items =>
      List.unmodifiable(_entries.map(WishlistItem.fromCustomerEntry));
  Set<String> get savedIds => _entries.map((entry) => entry.id).toSet();
  bool isSaved(String catalogueId) => savedIds.contains(catalogueId);
  int? get nextOffset => _nextOffset;
  bool get isLoading => _loading;
  bool get isSaving => _saving;
  String get loadError =>
      _loadError ?? 'Wishlist is unavailable until your account is connected.';
  String get actionError => _actionError ?? '';

  @override
  Future<void> loadForCurrentUser() async {
    final api = _api;
    final subject = _subject;
    if (api == null || subject == null) {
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

  Future<void> toggle(WishlistItem item) {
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

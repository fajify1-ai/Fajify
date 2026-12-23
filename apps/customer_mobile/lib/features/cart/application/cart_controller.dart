import 'package:flutter/foundation.dart';

import '../../../core/customer_api/customer_api.dart' show requireLiveId;
import '../data/cart_models.dart';
import '../data/cart_repository.dart';
import '../data/customer_api_transport.dart';

enum CartLoadState { idle, loading, loaded, saving, failed }

class CartController extends ChangeNotifier {
  CartController(this.repository);
  final CustomerCartRepository repository;
  CustomerCart? cart;
  String? subject;
  String? errorMessage;
  CartLoadState state = CartLoadState.idle;
  int _generation = 0;

  Future<void> load(String accountSubject) async {
    final generation = ++_generation;
    subject = accountSubject;
    cart = null;
    errorMessage = null;
    state = CartLoadState.loading;
    notifyListeners();
    try {
      final result = await repository.load(accountSubject);
      if (generation != _generation || subject != accountSubject) return;
      cart = result;
      state = CartLoadState.loaded;
    } catch (error) {
      if (generation != _generation) return;
      errorMessage = _message(error);
      state = CartLoadState.failed;
    }
    notifyListeners();
  }

  Future<void> add(String catalogueId, {int quantity = 1}) => _change((
    base,
    items,
  ) {
    final liveId = requireLiveId(catalogueId, name: 'catalogueId');
    if (!isUuid(liveId)) {
      throw const CustomerApiException(
        CustomerApiFailureKind.validation,
        'Choose a valid live product before adding it.',
      );
    }
    final index = items.indexWhere((line) => line.catalogueId == liveId);
    if (index < 0) {
      items.add(CartLine(catalogueId: liveId, quantity: quantity));
    } else {
      final updated = items[index].quantity + quantity;
      items[index] = CartLine(catalogueId: catalogueId, quantity: updated);
    }
  });
  Future<void> remove(String catalogueId) => setQuantity(catalogueId, 0);
  /// Remove the currently quoted lines for this branch in one revisioned save.
  /// A concurrent update must not silently delete newly added catalogue IDs.
  Future<void> removeBranch(String branchId) async {
    final snapshot = cart;
    if (snapshot == null) return;
    final selected = snapshot.quotes
        .where((quote) => quote.branchId == branchId)
        .map((quote) => quote.catalogueId)
        .toSet();
    if (selected.isEmpty) return;
    await _change((base, items) {
      items.removeWhere((line) => selected.contains(line.catalogueId));
    });
  }

  Future<void> setQuantity(String catalogueId, int quantity) => _change((
    base,
    items,
  ) {
    if (quantity < 0 || quantity > 100) {
      throw const CustomerApiException(
        CustomerApiFailureKind.validation,
        'Quantity must be between 0 and 100.',
      );
    }
    final index = items.indexWhere((line) => line.catalogueId == catalogueId);
    if (quantity == 0) {
      if (index >= 0) items.removeAt(index);
    } else if (index >= 0) {
      items[index] = CartLine(catalogueId: catalogueId, quantity: quantity);
    } else {
      final liveId = requireLiveId(catalogueId, name: 'catalogueId');
      if (!isUuid(liveId)) {
        throw const CustomerApiException(
          CustomerApiFailureKind.validation,
          'Choose a valid live product before adding it.',
        );
      }
      items.add(CartLine(catalogueId: liveId, quantity: quantity));
    }
  });

  Future<void> _change(
    void Function(CustomerCart, List<CartLine>) mutate,
  ) async {
    final account = subject, initial = cart;
    if (account == null || initial == null || state == CartLoadState.saving) {
      return;
    }
    final generation = _generation;
    state = CartLoadState.saving;
    errorMessage = null;
    notifyListeners();
    try {
      var base = initial;
      for (var attempt = 0; attempt < 2; attempt++) {
        final next = [...base.items];
        mutate(base, next);
        try {
          final saved = await repository.save(
            account,
            revision: base.revision,
            items: next,
          );
          if (generation != _generation || subject != account) return;
          cart = saved;
          state = CartLoadState.loaded;
          notifyListeners();
          return;
        } on CustomerApiException catch (error) {
          if (error.kind == CustomerApiFailureKind.network) {
            // A PUT may have committed before the connection failed. Read the
            // authoritative cart and do not replay an additive intent blindly.
            final refreshed = await repository.load(account);
            if (generation != _generation || subject != account) return;
            cart = refreshed;
            state = CartLoadState.loaded;
            errorMessage = 'Cart refreshed after a connection interruption. Review it before trying again.';
            notifyListeners();
            return;
          }
          if (error.kind != CustomerApiFailureKind.conflict || attempt == 1) {
            rethrow;
          }
          base = await repository.load(account);
          if (generation != _generation || subject != account) return;
        }
      }
    } catch (error) {
      if (generation != _generation) return;
      errorMessage = _message(error);
      state = CartLoadState.failed;
    }
    notifyListeners();
  }

  /// Clear all in-memory account data when sign-out or account switching starts.
  void clearAccount() {
    ++_generation;
    subject = null;
    cart = null;
    errorMessage = null;
    state = CartLoadState.idle;
    notifyListeners();
  }

  String _message(Object error) => error is CustomerApiException
      ? error.message
      : 'Cart is temporarily unavailable.';
}

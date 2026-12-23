import 'package:flutter/foundation.dart';

import '../../cart/data/customer_api_transport.dart';
import '../../cart/data/cart_models.dart' show isUuid;
import '../data/order_models.dart';
import '../data/orders_repository.dart';

class OrdersController extends ChangeNotifier {
  OrdersController(this.repository);
  final CustomerOrdersRepository repository;
  String? subject;
  List<CustomerOrder> history = const [];
  int? nextOffset;
  String? errorMessage;
  bool busy = false;
  int _generation = 0;
  final Set<String> _submissions = {};
  CreateOrderRequest? pendingRequest;

  Future<CustomerOrderDetail?> submit(
    String accountSubject,
    CreateOrderRequest request,
  ) async {
    request.validate();
    _bindAccount(accountSubject);
    final pending = pendingRequest;
    if (pending != null &&
        (pending.requestKey != request.requestKey ||
            !_sameOperation(pending, request))) {
      throw const CustomerApiException(
        CustomerApiFailureKind.conflict,
        'An earlier order submission has an unknown outcome. Retry that exact request before starting another.',
      );
    }
    if (_submissions.contains(request.requestKey)) return null;
    final generation = _generation;
    _submissions.add(request.requestKey);
    busy = true;
    errorMessage = null;
    notifyListeners();
    try {
      final result = await repository.create(accountSubject, request);
      if (generation != _generation || subject != accountSubject) return null;
      if (pendingRequest?.requestKey == request.requestKey) {
        pendingRequest = null;
      }
      return result;
    } catch (error) {
      if (generation == _generation) {
        errorMessage = _message(error);
        if (error is CustomerApiException &&
            error.kind == CustomerApiFailureKind.network) {
          pendingRequest = request;
        } else if (pendingRequest?.requestKey == request.requestKey) {
          pendingRequest = null;
        }
      }
      rethrow; // A timeout is ambiguous; caller must reconcile/retry using the same request key.
    } finally {
      _submissions.remove(request.requestKey);
      if (generation == _generation) {
        busy = false;
        notifyListeners();
      }
    }
  }

  Future<void> loadHistory(
    String accountSubject, {
    int limit = 20,
    int offset = 0,
  }) async {
    _bindAccount(accountSubject);
    final generation = ++_generation;
    busy = true;
    errorMessage = null;
    notifyListeners();
    try {
      final page = await repository.history(
        accountSubject,
        limit: limit,
        offset: offset,
      );
      if (generation != _generation || subject != accountSubject) return;
      final combined = offset == 0 ? <CustomerOrder>[] : [...history];
      final seen = combined.map((item) => item.id).toSet();
      combined.addAll(page.items.where((item) => seen.add(item.id)));
      history = List.unmodifiable(combined);
      nextOffset = page.nextOffset;
    } catch (error) {
      if (generation == _generation) errorMessage = _message(error);
    }
    if (generation == _generation) {
      busy = false;
      notifyListeners();
    }
  }

  Future<CustomerOrderDetail?> detail(
    String accountSubject,
    String orderId,
  ) async {
    if (!isUuid(orderId)) throw const FormatException('Invalid order id');
    _bindAccount(accountSubject);
    final generation = _generation;
    final value = await repository.detail(accountSubject, orderId);
    return generation == _generation && subject == accountSubject
        ? value
        : null;
  }

  Future<CustomerOrderDetail?> cancel(
    String accountSubject,
    String orderId,
  ) async {
    if (!isUuid(orderId)) throw const FormatException('Invalid order id');
    _bindAccount(accountSubject);
    final generation = _generation;
    final value = await repository.cancel(accountSubject, orderId);
    return generation == _generation && subject == accountSubject
        ? value
        : null;
  }

  void clearAccount() {
    ++_generation;
    subject = null;
    history = const [];
    nextOffset = null;
    errorMessage = null;
    busy = false;
    _submissions.clear();
    pendingRequest = null;
    notifyListeners();
  }

  void _bindAccount(String accountSubject) {
    if (subject != null && subject != accountSubject) {
      ++_generation;
      history = const [];
      nextOffset = null;
      errorMessage = null;
      busy = false;
      _submissions.clear();
      pendingRequest = null;
    }
    subject = accountSubject;
  }

  String _message(Object error) => error is CustomerApiException
      ? error.message
      : 'Orders are temporarily unavailable.';

  bool _sameOperation(CreateOrderRequest a, CreateOrderRequest b) {
    if (a.branchId.toLowerCase() != b.branchId.toLowerCase() ||
        a.cartRevision != b.cartRevision ||
        a.deliveryAddress != b.deliveryAddress ||
        a.items.length != b.items.length) {
      return false;
    }
    final aItems = [...a.items]
      ..sort((x, y) => x.catalogueId.compareTo(y.catalogueId));
    final bItems = [...b.items]
      ..sort((x, y) => x.catalogueId.compareTo(y.catalogueId));
    for (var i = 0; i < aItems.length; i++) {
      if (aItems[i].catalogueId.toLowerCase() !=
              bItems[i].catalogueId.toLowerCase() ||
          aItems[i].quantity != bItems[i].quantity ||
          aItems[i].expectedPriceMinor != bItems[i].expectedPriceMinor) {
        return false;
      }
    }
    return true;
  }
}

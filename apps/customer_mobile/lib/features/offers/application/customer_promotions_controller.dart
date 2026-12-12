import 'package:flutter/foundation.dart';

import '../../../core/customer_api/customer_api.dart';
import '../data/models/customer_promotion.dart';
import '../data/repositories/customer_promotions_repository.dart';

class CustomerPromotionsController extends ChangeNotifier {
  CustomerPromotionsController(this.repository);
  final CustomerPromotionsRepository repository;
  final List<CustomerPromotion> promotions = [];
  String? subject;
  int _generation = 0;
  int? nextOffset;
  bool loading = false;
  String? error;
  void switchAccount(String? next) {
    if (subject == next) return;
    subject = next;
    _generation++;
    promotions.clear();
    nextOffset = null;
    loading = false;
    error = null;
    notifyListeners();
  }

  Future<void> load({bool more = false}) async {
    final owner = subject;
    if (owner == null || loading) return;
    final generation = _generation;
    final offset = more ? (nextOffset ?? 0) : 0;
    loading = true;
    error = null;
    notifyListeners();
    try {
      final page = await repository.list(offset: offset);
      if (!_active(owner, generation)) return;
      if (!more) promotions.clear();
      final ids = promotions.map((item) => item.id).toSet();
      promotions.addAll(page.items.where((item) => ids.add(item.id)));
      nextOffset = page.nextOffset;
    } catch (e) {
      if (_active(owner, generation)) {
        error = e is CustomerApiError ? e.message : 'Unable to load offers.';
      }
    } finally {
      if (_active(owner, generation)) {
        loading = false;
        notifyListeners();
      }
    }
  }

  bool _active(String owner, int generation) =>
      subject == owner && _generation == generation;
}

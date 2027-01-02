import 'package:flutter/foundation.dart';

import '../data/models/package_models.dart';
import '../data/repositories/package_discovery_repository.dart';
export 'planning_preferences.dart';

enum PlansLoadState { idle, loading, data, empty, error }

/// Shared state for Browse Plans. A generation token prevents older requests
/// from replacing the latest filter result.
class BrowsePlansController extends ChangeNotifier {
  BrowsePlansController(this.repository);
  final PackageDiscoveryRepository repository;
  PlansLoadState state = PlansLoadState.idle;
  List<PlanPackage> packages = const [];
  Object? error;
  int? nextOffset;
  int _generation = 0;
  PlanSearchFilters filters = const PlanSearchFilters();
  Future<void> search(PlanSearchFilters value) async {
    final generation = ++_generation;
    filters = value;
    packages = const [];
    nextOffset = null;
    state = PlansLoadState.loading;
    error = null;
    notifyListeners();
    try {
      final page = await repository.search(value);
      if (generation != _generation) return;
      packages = List.unmodifiable(
        page.items.where((p) => _matchesBudget(p, value)),
      );
      nextOffset = page.nextOffset;
      state = packages.isEmpty ? PlansLoadState.empty : PlansLoadState.data;
      notifyListeners();
    } catch (e) {
      if (generation != _generation) return;
      error = e;
      packages = const [];
      nextOffset = null;
      state = PlansLoadState.error;
      notifyListeners();
    }
  }

  Future<void> loadNextPage() async {
    final offset = nextOffset;
    if (offset == null || state == PlansLoadState.loading) return;
    final generation = _generation;
    state = PlansLoadState.loading;
    notifyListeners();
    try {
      final page = await repository.search(_withOffset(filters, offset));
      if (generation != _generation) return;
      final ids = packages.map((p) => p.id).toSet();
      packages = List.unmodifiable([
        ...packages,
        ...page.items.where((p) => _matchesBudget(p, filters) && ids.add(p.id)),
      ]);
      nextOffset = page.nextOffset;
      state = packages.isEmpty ? PlansLoadState.empty : PlansLoadState.data;
      notifyListeners();
    } catch (e) {
      if (generation != _generation) return;
      error = e;
      state = PlansLoadState.error;
      notifyListeners();
    }
  }

  void clearForAccountSwitch() {
    _generation++;
    packages = const [];
    nextOffset = null;
    error = null;
    state = PlansLoadState.idle;
    notifyListeners();
  }

  // Server applies an inclusive minor-unit maximum. Guard against stale or
  // inconsistent results using the actual group total, not the per-person price.
  static bool _matchesBudget(PlanPackage p, PlanSearchFilters f) =>
      p.currency == f.currency &&
      (f.minimumBudgetMinor == null ||
          p.groupTotalMinor >= f.minimumBudgetMinor!) &&
      (f.maximumBudgetMinor == null ||
          p.groupTotalMinor <= f.maximumBudgetMinor!);

  static PlanSearchFilters _withOffset(PlanSearchFilters f, int offset) =>
      PlanSearchFilters(
        query: f.query,
        location: f.location,
        branchId: f.branchId,
        latitude: f.latitude,
        longitude: f.longitude,
        radiusKm: f.radiusKm,
        minimumBudgetMinor: f.minimumBudgetMinor,
        maximumBudgetMinor: f.maximumBudgetMinor,
        currency: f.currency,
        guests: f.guests,
        startsAt: f.startsAt,
        offset: offset,
        limit: f.limit,
      );
}

enum QuoteLoadState { idle, loading, ready, stale, error }

class PackageSelectionController extends ChangeNotifier {
  PackageSelectionController(this.repository);
  final PackageDiscoveryRepository repository;
  PlanPackage? package;
  List<PackageAddon> availableAddons = const [];
  int guests = 1;
  DateTime? startsAt;
  final Map<String, int> selectedAddons = {};
  PackageQuote? quote;
  QuoteLoadState state = QuoteLoadState.idle;
  Object? error;
  int _generation = 0;
  void clearForAccountSwitch() {
    _generation++;
    package = null;
    availableAddons = const [];
    guests = 1;
    startsAt = null;
    selectedAddons.clear();
    quote = null;
    error = null;
    state = QuoteLoadState.idle;
    notifyListeners();
  }

  void selectPackage(
    PlanPackage value, {
    List<PackageAddon> addons = const [],
  }) {
    _generation++;
    package = value;
    availableAddons = List.unmodifiable(addons);
    guests = value.minGuests;
    startsAt = null;
    selectedAddons.clear();
    quote = null;
    error = null;
    state = QuoteLoadState.idle;
    notifyListeners();
  }

  void setGuests(int value) {
    if (package == null ||
        value < package!.minGuests ||
        value > package!.maxGuests) {
      throw ArgumentError.value(value, 'guests');
    }
    if (guests != value) {
      guests = value;
      _invalidate();
    }
  }

  void setDate(DateTime? value) {
    if (value != null && !value.isAfter(DateTime.now())) {
      throw ArgumentError.value(value, 'startsAt');
    }
    startsAt = value;
    _invalidate();
  }

  void setAddonQuantity(String catalogueId, int quantity) {
    final a = availableAddons
        .where((v) => v.catalogueId == catalogueId)
        .firstOrNull;
    if (a == null || quantity < 0 || quantity > a.maxQuantity) {
      throw ArgumentError.value(quantity, 'quantity');
    }
    if (quantity == 0) {
      selectedAddons.remove(catalogueId);
    } else {
      selectedAddons[catalogueId] = quantity;
    }
    _invalidate();
  }

  void _invalidate() {
    _generation++;
    quote = null;
    state = QuoteLoadState.stale;
    error = null;
    notifyListeners();
  }

  Future<void> refreshQuote() async {
    final p = package;
    if (p == null) throw StateError('Select a package first.');
    final generation = ++_generation;
    state = QuoteLoadState.loading;
    error = null;
    notifyListeners();
    try {
      final q = await repository.quote(
        p.id,
        PackageQuoteRequest(
          guests: guests,
          startsAt: startsAt,
          addOns: Map.unmodifiable(selectedAddons),
        ),
        package: p,
        availableAddons: availableAddons,
      );
      if (generation != _generation) return;
      quote = q;
      state = QuoteLoadState.ready;
      notifyListeners();
    } catch (e) {
      if (generation != _generation) return;
      quote = null;
      error = e;
      state = QuoteLoadState.error;
      notifyListeners();
    }
  }
}

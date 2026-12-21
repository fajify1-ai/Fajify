import 'dart:async';
import 'business_push.dart';
import 'package:flutter/foundation.dart';
import 'package:faji_flutter_core/better_auth.dart';

import 'business_api.dart';
import 'models.dart';
import 'services.dart';
import 'branch_services.dart';
import 'better_auth_identity_service.dart';

enum SessionStatus { signedOut, merchant, denied }

enum SessionRestoreState { idle, checking, unavailable }

class BusinessController extends ChangeNotifier {
  BusinessController({
    BusinessRepository? repository,
    IdentityService? identity,
    this.push,
  }) : repository = repository ?? MockBusinessRepository(),
       identity = identity ?? MockIdentityService();
  final BusinessRepository repository;
  final IdentityService identity;
  final BusinessPush? push;
  SessionStatus session = SessionStatus.signedOut;
  SessionRestoreState sessionRestore = SessionRestoreState.idle;
  Future<void>? _restoreRequest;

  final draftChecks = <bool Function()>{};
  bool get hasDraft => draftChecks.any((check) => check());
  Future<bool>? _leavePrompt;

  Future<bool> checkDraft(Future<bool> Function() prompt) {
    if (session != SessionStatus.merchant || !hasDraft) return Future.value(true);
    return _leavePrompt ??= prompt().whenComplete(() => _leavePrompt = null);
  }
  String businessId = '';
  String? selectedBranchId;
  bool refreshFailed = false;
  bool? get openNow {
    final live = repository;
    if (isSample) return true;
    if (refreshFailed || !canTransact || selectedBranch?.active != true ||
        live is! BusinessApiRepository || live.selectedBranchId != selectedBranchId) {
      return null;
    }
    return live.openNow;
  }

  MerchantBranch? get selectedBranch {
    for (final branch in branches) {
      if (branch.id == selectedBranchId && branch.businessId == businessId) return branch;
    }
    return null;
  }

  final _names = <String,String>{};
  int _nameRequest = 0;

  String businessLabel(String id) {
    final ids = account?.businessMemberships.toList() ?? <String>[];
    ids.sort();
    return _names[id] ?? 'Business ${ids.indexOf(id) + 1}';
  }

  Future<void> loadBusinessNames() async {
    final live = repository;
    final owner = account?.subject;
    if (live is! BusinessApiRepository || owner == null) return;
    final request = ++_nameRequest;
    final memberships = account!.businessMemberships.toList();
    _names.removeWhere((id, _) => !memberships.contains(id));
    for (final id in memberships) {
      if (request != _nameRequest || _disposed || account?.subject != owner) return;
      if (_names.containsKey(id)) continue;
      try {
        final row = await live.api.get(['business','onboarding',id,'workspace']);
        if (request != _nameRequest || _disposed || account?.subject != owner) return;
        final name = row is Map ? row['display_name'] : null;
        if (name is String && name.trim().isNotEmpty && account!.businessMemberships.contains(id)) {
          _names[id] = name.trim();
          _emit();
        }
      } on Exception {
        // Keep branch access available when a workspace name is unavailable.
      }
    }
  }

  String get businessName {
    if (hasBusinessScope && _names.containsKey(businessId)) return _names[businessId]!;
    final selected = branches.where((branch) => branch.id == selectedBranchId);
    if (selected.isNotEmpty) return selected.first.name;
    if (repository is BusinessApiRepository) return 'Business workspace';
    return businessId == 'demo-island' ? 'Demo Island' : 'Demo Lagos';
  }

  bool get isSample => repository is MockBusinessRepository;
  bool get hasBusinessScope =>
      businessId.isNotEmpty &&
      (isSample || account?.businessMemberships.contains(businessId) == true);
  bool get needsBusinessSetup =>
      repository is BusinessApiRepository &&
      account?.businessMemberships.isEmpty == true;
  String? get businessApproval => account?.membershipStatuses[businessId];
  bool get canTransact => isSample || businessApproval == 'approved';
  String? get membershipRole => account?.membershipRoles[businessId];
  bool get canManageBusiness =>
      isSample || membershipRole == 'owner' || membershipRole == 'manager';
  bool get isBusinessOwner => isSample || membershipRole == 'owner';
  List<MerchantAvailability> get availabilityRecords =>
      repository is BusinessApiRepository
      ? (repository as BusinessApiRepository).lastAvailability
      : const [];
  LoadState state = LoadState.loading;
  BusinessSnapshot data = BusinessSnapshot.empty;
  List<MerchantBranch> branches = const [];
  MerchantOverview? overview;
  BusinessIdentity? account;
  String? error;
  bool busy = false;
  bool signingIn = false;
  int _generation = 0;
  int _authGeneration = 0;
  bool _disposed = false;
  String? _lastValidatedDestination;
  Future<bool>? _accessCheck;
  int? _accessCheckGeneration;
  final Set<String> checkedIn = {};
  final Set<String> verifiedOrders = {};
  final inboxRevision = ValueNotifier<int>(0);
  String profileContact = 'merchant@example.test';
  int _menuSequence = 100;
  DateTime calendarMonth = DateTime(2026, 8);
  DateTime selectedDate = DateTime(2026, 8, 30);
  bool calendarView = true;
  String orderFilter = 'Active';

  void _emit() {
    if (!_disposed) notifyListeners();
  }

  void _clearBusinessScope() {
    refreshFailed = false;
    businessId = '';
    selectedBranchId = null;
    branches = const [];
    overview = null;
    data = BusinessSnapshot.empty;
    state = LoadState.empty;
    busy = false;
    checkedIn.clear();
    verifiedOrders.clear();
    final live = repository;
    if (live is BusinessApiRepository) {
      live.seatingAccount = null;
      live.selectBranch(null);
    }
  }

  Future<void> _activateBusiness(BusinessIdentity identity) async {
    _names.clear();
    _nameRequest++;
    account = identity;
    if (!identity.canAccessBusiness) {
      _clearBusinessScope();
      session = SessionStatus.denied;
      error = 'A Business account is required.';
      return;
    }
    session = SessionStatus.merchant;
    unawaited(push?.resume(identity.subject));
    unawaited(loadBusinessNames());
    final available = identity.businessMemberships.toList()..sort();
    if (available.isEmpty) {
      _clearBusinessScope();
      _emit();
      return;
    }
    final selected = available.contains(businessId)
        ? businessId
        : available.first;
    if (repository is BusinessApiRepository) {
      final now = lagosClock(DateTime.now());
      calendarMonth = DateTime(now.year, now.month);
      selectedDate = DateTime(now.year, now.month, now.day);
      await selectBusiness(selected);
      return;
    }
    businessId = selected;
    await reload();
  }

  Future<void> restoreSession() {
    if (_disposed || signingIn || session == SessionStatus.merchant) {
      return Future.value();
    }
    return _restoreRequest ??=
        _restoreSavedSession().whenComplete(() {
          _restoreRequest = null;
        });
  }

  Future<void> _restoreSavedSession() async {
    final generation = ++_authGeneration;
    _generation++;
    sessionRestore = SessionRestoreState.checking;
    error = null;
    _emit();
    try {
      // The whole restore is bounded, including secure-storage reads and
      // both server validations. A late result never opens the workspace.
      final restored = await identity.restoreSession().timeout(
        const Duration(seconds: 18),
      );
      if (_disposed || generation != _authGeneration) return;
      sessionRestore = SessionRestoreState.idle;
      if (restored == null) {
        _emit();
        return;
      }
      _lastValidatedDestination = null;
      await _activateBusiness(restored);
      _emit();
    } on Exception catch (exception) {
      if (_disposed || generation != _authGeneration) return;
      sessionRestore = _retryableIdentityFailure(exception)
          ? SessionRestoreState.unavailable
          : SessionRestoreState.idle;
      error = _identityError(exception);
      _emit();
    }
  }

  bool _retryableIdentityFailure(Exception exception) =>
      exception is TimeoutException ||
      exception is FajiAuthException &&
          const {
            FajiAuthFailureKind.network,
            FajiAuthFailureKind.unavailable,
            FajiAuthFailureKind.rateLimited,
            FajiAuthFailureKind.invalidResponse,
            FajiAuthFailureKind.storage,
          }.contains(exception.kind);

  Future<void> signIn() => _authenticate();

  Future<void> _authenticate() async {
    if (signingIn || sessionRestore == SessionRestoreState.checking) return;
    sessionRestore = SessionRestoreState.idle;
    signingIn = true;
    error = null;
    final generation = ++_authGeneration;
    _generation++;
    _emit();
    try {
      final authenticated = await identity.signIn();
      if (_disposed || generation != _authGeneration) return;
      _lastValidatedDestination = null;
      await _activateBusiness(authenticated);
    } on IdentityCancelled {
      error = null;
    } on Exception catch (exception) {
      if (_disposed || generation != _authGeneration) return;
      error = _identityError(exception);
    } finally {
      if (!_disposed && generation == _authGeneration) {
        signingIn = false;
        _emit();
      }
    }
  }

  Future<void> enterDemo({bool merchant = true}) async {
    if (signingIn) return;
    signingIn = true;
    error = null;
    final generation = ++_generation;
    _authGeneration++;
    _emit();
    try {
      final authenticated = await identity.signIn();
      if (_disposed || generation != _generation) return;
      account = authenticated;
      businessId = 'demo-lagos';
      session = merchant ? SessionStatus.merchant : SessionStatus.denied;
    } on Exception catch (exception) {
      if (_disposed || generation != _generation) return;
      error = _identityError(exception);
    } finally {
      if (!_disposed && generation == _generation) {
        signingIn = false;
        _emit();
      }
    }
    if (session == SessionStatus.merchant) await reload();
  }

  Future<void> logout() async {
    _names.clear();
    _nameRequest++;
    _generation++;
    _authGeneration++;
    refreshFailed = false;
    sessionRestore = SessionRestoreState.idle;
    session = SessionStatus.signedOut;
    data = BusinessSnapshot.empty;
    state = LoadState.loading;
    busy = false;
    signingIn = false;
    error = null;
    _lastValidatedDestination = null;
    businessId = '';
    selectedBranchId = null;
    branches = const [];
    overview = null;
    profileContact = 'merchant@example.test';
    account = null;
    calendarMonth = DateTime(2026, 8);
    selectedDate = DateTime(2026, 8, 30);
    calendarView = true;
    orderFilter = 'Active';
    checkedIn.clear();
    verifiedOrders.clear();
    if (repository is MockBusinessRepository) {
      (repository as MockBusinessRepository).reset();
    }
    if (repository is BusinessApiRepository) {
      (repository as BusinessApiRepository).selectBranch(null);
    }
    _emit();
    try {
      await push?.signOut();
      await identity.signOut();
    } on Exception catch (exception) {
      error = _identityError(exception);
      _emit();
    }
  }

  Future<bool> revalidateBusinessAccess({
    String? destination,
    bool force = false,
  }) async {
    if (session != SessionStatus.merchant) return false;
    if (!force &&
        destination != null &&
        destination == _lastValidatedDestination) {
      return true;
    }
    final authGeneration = _authGeneration;
    final existingCheck = _accessCheck;
    if (existingCheck != null && _accessCheckGeneration == authGeneration) {
      return existingCheck;
    }

    final check = _performAccessCheck(destination, authGeneration);
    _accessCheck = check;
    _accessCheckGeneration = authGeneration;
    try {
      return await check;
    } finally {
      if (identical(_accessCheck, check)) {
        _accessCheck = null;
        _accessCheckGeneration = null;
      }
    }
  }

  Future<bool> _performAccessCheck(
    String? destination,
    int authGeneration,
  ) async {
    try {
      final validated = await identity.validateSession().timeout(
        const Duration(seconds: 18),
      );
      if (_disposed ||
          authGeneration != _authGeneration ||
          session != SessionStatus.merchant) {
        return false;
      }
      if (validated == null) {
        _generation++;
        _clearBusinessScope();
        account = null;
        session = SessionStatus.signedOut;
        unawaited(push?.signOut());
        error = 'Your session is no longer valid. Please sign in again.';
        _emit();
        return false;
      }
      if (!validated.canAccessBusiness ||
          validated.subject != account?.subject) {
        _generation++;
        _clearBusinessScope();
        account = null;
        session = SessionStatus.denied;
        unawaited(push?.signOut());
        error = 'Your Business session is no longer available.';
        _emit();
        return false;
      }
      final changed = !setEquals(account?.businessMemberships.toSet(), validated.businessMemberships.toSet());
      final previousApproval = businessApproval;
      final previousRole = membershipRole;
      account = validated;
      if (changed) unawaited(loadBusinessNames());
      if (businessId.isNotEmpty && !hasBusinessScope) {
        _generation++;
        _clearBusinessScope();
        _emit();
      } else if (hasBusinessScope &&
          (previousApproval != businessApproval ||
              previousRole != membershipRole)) {
        await selectBusiness(businessId);
      }
      if (_disposed ||
          authGeneration != _authGeneration ||
          session != SessionStatus.merchant) {
        return false;
      }
      _lastValidatedDestination = destination;
      return true;
    } on Exception catch (exception) {
      if (!_disposed &&
          authGeneration == _authGeneration &&
          session == SessionStatus.merchant) {
        final retryable = _retryableIdentityFailure(exception);
        session = retryable ? SessionStatus.signedOut : SessionStatus.denied;
        sessionRestore = retryable
            ? SessionRestoreState.unavailable
            : SessionRestoreState.idle;
        error = _identityError(exception);
        _generation++;
        _clearBusinessScope();
        account = null;
        _emit();
      }
      return false;
    }
  }

  Future<void> refreshWorkspace({String? preferredBusiness}) async {
    if (!await revalidateBusinessAccess(force: true)) return;
    final available = account?.businessMemberships.toList() ?? [];
    if (available.isEmpty) return;
    available.sort();
    if (preferredBusiness != null && available.contains(preferredBusiness)) {
      await selectBusiness(preferredBusiness);
    } else if (!hasBusinessScope) {
      await selectBusiness(available.first);
    }
  }

  Future<void> selectBusiness(String id) async {
    if (session != SessionStatus.merchant) return;
    if (repository is BusinessApiRepository) {
      if (account?.businessMemberships.contains(id) != true) return;
      orderFilter = 'Active';
      calendarView = true;
      final generation = ++_generation;
      refreshFailed = false;
      businessId = id;
      selectedBranchId = null;
      branches = const [];
      overview = null;
      busy = false;
      data = BusinessSnapshot.empty;
      state = LoadState.loading;
      error = null;
      checkedIn.clear();
      verifiedOrders.clear();
      final live = repository as BusinessApiRepository;
      live.seatingAccount = account?.subject;
      live.selectBranch(null);
      _emit();
      try {
        final loadedBranches = await live.loadBranches(id);
        if (_disposed || generation != _generation || id != businessId) return;
        branches = loadedBranches;
        selectedBranchId = live.selectedBranchId;
        if (selectedBranchId == null) {
          final loadedOverview = canManageBusiness
              ? await live.dashboardOverview(id)
              : null;
          if (_disposed || generation != _generation || id != businessId) {
            return;
          }
          overview = loadedOverview;
          state = LoadState.empty;
          error = 'This business has no active branches yet.';
          _emit();
          return;
        }
        await reload();
      } on Exception catch (exception) {
        if (!_disposed && generation == _generation) {
          state = LoadState.error;
          await _handleRepositoryFailure(exception);
          _emit();
        }
      }
      return;
    }
    if (!['demo-lagos', 'demo-island'].contains(id)) return;
    _generation++;
    businessId = id;
    data = BusinessSnapshot.empty;
    busy = false;
    checkedIn.clear();
    verifiedOrders.clear();
    profileContact = 'merchant@example.test';
    await reload();
  }

  Future<void> selectBranch(String branchId) async {
    if (busy || branchId == selectedBranchId) return;
    if (session != SessionStatus.merchant ||
        repository is! BusinessApiRepository ||
        !branches.any((branch) => branch.businessId == businessId &&
            branch.id == branchId && branch.active)) {
      return;
    }
    final live = repository as BusinessApiRepository;
    refreshFailed = false;
    live.selectBranch(branchId);
    selectedBranchId = branchId;
    overview = null;
    busy = false;
    orderFilter = 'Active';
    calendarView = true;
    data = BusinessSnapshot.empty;
    checkedIn.clear();
    verifiedOrders.clear();
    await reload();
  }

  Future<BusinessSnapshot> _loadWorkspace(String id) {
    final live = repository;
    if (live is BusinessApiRepository) {
      if (membershipRole == 'staff') return live.loadStaffWorkspace(id);
      if (!canTransact) return live.loadSetup(id);
    }
    return repository.load(id);
  }

  bool _refreshing = false;

  Future<void> refreshCommerce() async {
    if (_disposed || _refreshing || busy || isSample || !canTransact ||
        selectedBranchId == null || session != SessionStatus.merchant ||
        !hasBusinessScope || (state != LoadState.data && state != LoadState.empty)) {
      return;
    }
    _refreshing = true;
    try {
      await _reload(background: true);
    } finally {
      _refreshing = false;
    }
  }

  Future<void> reload() => _reload(background: false);

  Future<void> _reload({required bool background}) async {
    if (busy || session != SessionStatus.merchant || !hasBusinessScope) {
      return;
    }
    final generation = ++_generation;
    final id = businessId;
    if (!background) {
      state = LoadState.loading;
      error = null;
      _emit();
    }
    try {
      final snapshot = await _loadWorkspace(id);
      if (_disposed || generation != _generation || id != businessId) return;
      refreshFailed = false;
      data = snapshot;
      if (repository is BusinessApiRepository) {
        overview = (repository as BusinessApiRepository).lastOverview;
      }
      state =
          snapshot.reservations.isEmpty &&
              snapshot.menu.isEmpty &&
              snapshot.orders.isEmpty &&
              snapshot.services.isEmpty
          ? LoadState.empty
          : LoadState.data;
    } on Exception catch (exception) {
      if (_disposed || generation != _generation) return;
      if (background && !(exception is BusinessApiFailure &&
          (exception.statusCode == 401 || exception.statusCode == 403))) {
        refreshFailed = true;
        _emit();
        return;
      }
      refreshFailed = false;
      overview = null;
      data = BusinessSnapshot.empty;
      state = LoadState.error;
      await _handleRepositoryFailure(exception);
    }
    if (generation == _generation) _emit();
  }

  Future<bool> _write(Future<void> Function(String) action) async {
    if (busy ||
        session != SessionStatus.merchant ||
        !hasBusinessScope ||
        state == LoadState.loading) {
      return false;
    }
    final generation = ++_generation;
    final id = businessId;
    busy = true;
    error = null;
    _emit();
    try {
      await action(id);
      if (_disposed || generation != _generation || id != businessId) {
        return false;
      }
      final snapshot = await _loadWorkspace(id);
      if (_disposed || generation != _generation || id != businessId) {
        return false;
      }
      refreshFailed = false;
      data = snapshot;
      if (repository is BusinessApiRepository) {
        overview = (repository as BusinessApiRepository).lastOverview;
      }
      state = LoadState.data;
      return true;
    } on Exception catch (exception) {
      if (generation == _generation) {
        await _handleRepositoryFailure(exception);
      }
      return false;
    } finally {
      if (!_disposed && generation == _generation) {
        busy = false;
        _emit();
      }
    }
  }

  Future<bool> advance(String id) => canTransact &&
      !data.orders.any((order) => order.id == id && order.paymentBlocked)
      ? _write((business) async {
          await repository.advanceOrder(business, id);
        })
      : Future.value(false);

  Future<bool> admitGuest(String id, String? token) {
    final live = repository;
    if (!canTransact || live is! BusinessApiRepository ||
        selectedBranchId == null || selectedBranchId != live.selectedBranchId) {
      return Future.value(false);
    }
    return _write((business) => live.admitGuest(business, id, token));
  }

  Future<bool> verifyRecipient(String id, String code) {
    final live = repository;
    if (!canTransact || live is! BusinessApiRepository ||
        selectedBranchId == null ||
        !data.orders.any((order) => order.id == id && order.needsProof && !order.paymentBlocked)) {
      return Future.value(false);
    }
    return _write((business) => live.verifyRecipient(business, id, code));
  }

  Future<bool> cancelOrder(String id, {String? reason}) {
    if (!canTransact ||
        repository is! BusinessApiRepository ||
        selectedBranchId == null) {
      return Future.value(false);
    }
    return _write(
      (business) async => (repository as BusinessApiRepository).setOrderStatus(
        business,
        selectedBranchId!,
        id,
        'cancelled',
        cancellationReason: reason,
      ),
    );
  }

  Future<bool> saveMenu(MenuItem item) => _write((business) async {
    final live = repository;
    if (live is BusinessApiRepository) {
      await live.saveMenu(business, item, canPublish: canTransact);
    } else {
      await repository.saveMenu(business, item);
    }
  });
  Future<bool> setService(String id, bool enabled) => enabled && !canTransact
      ? Future.value(false)
      : _write((business) => repository.setService(business, id, enabled));

  bool get hasActiveBranchServices {
    final live = repository;
    return !_disposed &&
        session == SessionStatus.merchant &&
        hasBusinessScope &&
        live is BusinessApiRepository &&
        selectedBranch?.active == true &&
        live.selectedBranchId == selectedBranchId;
  }

  bool get canChangeBranchServices =>
      hasActiveBranchServices && canManageBusiness && canTransact && !busy;

  Future<BranchServicesSettings> loadBranchServices() async {
    if (!hasActiveBranchServices) {
      throw const BusinessApiFailure(409, 'Select a branch to view services.');
    }
    final live = repository as BusinessApiRepository;
    final authGeneration = _authGeneration;
    final business = businessId;
    final branch = selectedBranchId!;
    try {
      return await live.branchServices(business, branch);
    } on BusinessApiFailure catch (failure) {
      // A response from the previous branch or account must not sign out
      // the current workspace after the user switches scope.
      if (failure.statusCode == 401 && !_disposed &&
          _authGeneration == authGeneration &&
          businessId == business && selectedBranchId == branch) {
        await logout();
      }
      rethrow;
    }
  }

  Future<BranchServicesSettings?> saveBranchService(
    BranchService service,
    bool enabled,
  ) async {
    if (!canChangeBranchServices || state == LoadState.loading) return null;
    final live = repository as BusinessApiRepository;
    final business = businessId;
    final branch = selectedBranchId!;
    final generation = ++_generation;
    busy = true;
    _emit();
    try {
      final settings = await live.changeBranchService(business, branch, service, enabled);
      if (_disposed || generation != _generation || business != businessId ||
          branch != selectedBranchId) {
        return null;
      }
      return settings;
    } on BusinessApiFailure catch (failure) {
      if (failure.statusCode == 401 && !_disposed && generation == _generation) {
        await logout();
      }
      rethrow;
    } finally {
      if (!_disposed && generation == _generation) {
        busy = false;
        _emit();
      }
    }
  }

  Map<String, dynamic>? get calendarSettings {
    final live = repository;
    return live is BusinessApiRepository ? live.calendar : null;
  }

  Future<bool> saveCalendar(Map<String, Object?> input) {
    final live = repository;
    if (!canManageBusiness || !canTransact || live is! BusinessApiRepository ||
        selectedBranchId == null || selectedBranchId != live.selectedBranchId) {
      return Future.value(false);
    }
    return _write((business) => live.saveCalendar(business, input));
  }

  Future<bool> addWalkIn(String key, String name, Map<String, int> quantities) {
    final live = repository;
    if (!canTransact || live is! BusinessApiRepository ||
        selectedBranchId == null || selectedBranchId != live.selectedBranchId ||
        quantities.isEmpty || quantities.length > 100 || name.trim().length > 100 ||
        quantities.values.any((q) => q < 1 || q > 10000)) {
      return Future.value(false);
    }
    final products = data.menu.where((i) => i.kind == 'product' && i.active &&
        i.available && quantities.containsKey(i.id));
    if (products.length != quantities.length ||
        products.map((i) => i.currency).toSet().length != 1) {
      return Future.value(false);
    }
    return _write((business) => live.addWalkIn(business, key, name, quantities));
  }

  Future<bool> setReservationStatus(String id, String status, {bool fullSimulatedRefund = false}) {
    if ((fullSimulatedRefund && !canManageBusiness) || !canTransact || repository is! BusinessApiRepository) {
      return Future.value(false);
    }
    final live = repository as BusinessApiRepository;
    return _write((business) async {
      await live.setReservation(business, id, status, fullSimulatedRefund: fullSimulatedRefund);
    });
  }

  Future<bool> setAvailabilityActive(String id, bool active) {
    if (!canManageBusiness || (active && !canTransact) || repository is! BusinessApiRepository) {
      return Future.value(false);
    }
    final live = repository as BusinessApiRepository;
    return _write((business) async {
      await live.setSlot(business, id, active);
    });
  }

  Future<bool> saveBranchHours(List<BranchHour> hours) {
    if (!canManageBusiness || repository is! BusinessApiRepository) return Future.value(false);
    final live = repository as BusinessApiRepository;
    return _write((business) async {
      await live.saveHours(business, hours);
    });
  }

  Future<bool> createAvailability(Map<String, Object?> input) {
    if (!canManageBusiness || repository is! BusinessApiRepository) return Future.value(false);
    final live = repository as BusinessApiRepository;
    return _write((business) async {
      final branchId = selectedBranchId;
      if (branchId == null) {
        throw const BusinessApiFailure(
          409,
          'Select an active branch before creating availability.',
        );
      }
      await live.createAvailability(business, branchId, input);
    });
  }

  Future<bool> changeBranchArchive(String branch, {required bool restore}) {
    final live = repository;
    if (!isBusinessOwner || live is! BusinessApiRepository || busy ||
        (!restore && (branches.length < 2 || !branches.any((b) =>
            b.businessId == businessId && b.id == branch && !b.isDefault)))) {
      return Future.value(false);
    }
    final scope = businessId;
    final epoch = _generation;
    return _liveMutation(() async {
      final result = await live.api.post(
        ['businesses', scope, 'branches', branch, restore ? 'restore' : 'archive'],
        restore ? <String, Object?>{} : {'confirmed': true},
      );
      if (result is! Map || (restore ? result['id'] != branch : result['archived'] != true)) {
        throw const BusinessApiFailure(502, 'Could not confirm the branch change.');
      }
      if (_disposed || epoch != _generation || scope != businessId) return null;
      final updated = await live.loadBranches(scope);
      if (_disposed || epoch != _generation || scope != businessId) return null;
      branches = updated;
      selectedBranchId = live.selectedBranchId;
      if (!restore) data = BusinessSnapshot.empty;
      return null;
    });
  }

  Future<bool> updateBranch(Map<String, Object?> input, {String? target}) async {
    final branchId = target ?? selectedBranchId;
    if (repository is! BusinessApiRepository || !canManageBusiness || branchId == null ||
        !branches.any((branch) => branch.id == branchId && branch.businessId == businessId)) {
      return false;
    }
    final live = repository as BusinessApiRepository;
    return _liveMutation(() async {
      await live.updateBranch(businessId, branchId, input);
      branches = await live.loadBranches(businessId);
      selectedBranchId = live.selectedBranchId;
      return null;
    });
  }

  Future<bool> createBranch(Map<String, Object?> input) async {
    if (!canManageBusiness || repository is! BusinessApiRepository) return false;
    final live = repository as BusinessApiRepository;
    return _liveMutation(() async {
      final created = await live.createLocatedBranch(businessId, input);
      branches = await live.loadBranches(businessId);
      if (created.active) live.selectBranch(created.id);
      selectedBranchId = live.selectedBranchId;
      return null;
    });
  }

  Future<bool> submitBranchLocation(Map<String, Object?> input) async {
    if (!canManageBusiness || repository is! BusinessApiRepository || selectedBranchId == null) {
      return false;
    }
    final live = repository as BusinessApiRepository;
    final branchId = selectedBranchId!;
    return _liveMutation(() async {
      await live.submitBranchLocation(businessId, branchId, input);
      return null;
    });
  }

  Future<List<MerchantStaffGrant>> loadStaff() async {
    if (!canManageBusiness || repository is! BusinessApiRepository) return const [];
    try {
      return await (repository as BusinessApiRepository).staff(businessId);
    } on Exception catch (exception) {
      await _handleRepositoryFailure(exception);
      _emit();
      rethrow;
    }
  }

  Future<bool> setTicketCapacity(String itemId, int capacity) {
    final repo = repository;
    final business = businessId;
    final branch = selectedBranchId;
    if (repo is! BusinessApiRepository || branch == null ||
        !canManageBusiness || !canTransact || capacity < 1 || capacity > 1000000) {
      return Future.value(false);
    }
    return _liveMutation(() => repo.api.post([
      'businesses', business, 'branches', branch, 'events', itemId, 'inventory',
    ], {'capacity': capacity}));
  }

  Future<MerchantEventConfig> loadEventConfig(String itemId) async {
    final branchId = selectedBranchId;
    if (repository is! BusinessApiRepository || branchId == null) {
      throw const BusinessApiFailure(409, 'Select an active branch first.');
    }
    try {
      return await (repository as BusinessApiRepository).event(
        businessId,
        branchId,
        itemId,
      );
    } on Exception catch (exception) {
      if (exception is! BusinessApiFailure || exception.statusCode != 404) {
        await _handleRepositoryFailure(exception);
        _emit();
      }
      rethrow;
    }
  }

  Future<bool> configureEvent(String itemId, Map<String, Object?> input) {
    final branchId = selectedBranchId;
    if (repository is! BusinessApiRepository || branchId == null) {
      return Future.value(false);
    }
    return _liveMutation(
      () => (repository as BusinessApiRepository).configureEvent(
        businessId,
        branchId,
        itemId,
        input,
      ),
    );
  }

  Future<List<MerchantPackageComponent>> loadPackageComponents(
    String itemId,
  ) async {
    final branchId = selectedBranchId;
    if (repository is! BusinessApiRepository || branchId == null) {
      throw const BusinessApiFailure(409, 'Select an active branch first.');
    }
    try {
      return await (repository as BusinessApiRepository).packageComponents(
        businessId,
        branchId,
        itemId,
      );
    } on Exception catch (exception) {
      await _handleRepositoryFailure(exception);
      _emit();
      rethrow;
    }
  }

  Future<bool> savePackageComponents(
    String itemId,
    List<Map<String, Object>> components,
  ) {
    final branchId = selectedBranchId;
    if (repository is! BusinessApiRepository || branchId == null) {
      return Future.value(false);
    }
    return _liveMutation(
      () => (repository as BusinessApiRepository).replacePackageComponents(
        businessId,
        branchId,
        itemId,
        components,
      ),
    );
  }

  Future<bool> grantStaff({
    required String email,
    required String role,
    String? branchId,
  }) {
    if (!isBusinessOwner || !canTransact || repository is! BusinessApiRepository) {
      return Future.value(false);
    }
    return _liveMutation(
      () => (repository as BusinessApiRepository).grantStaff(
        businessId,
        email: email,
        role: role,
        branchId: branchId,
      ),
    );
  }

  Future<bool> revokeStaff({
    required String subject,
    required String role,
    String? branchId,
  }) {
    if (!isBusinessOwner || repository is! BusinessApiRepository) {
      return Future.value(false);
    }
    return _liveMutation(
      () => (repository as BusinessApiRepository).revokeStaff(
        businessId,
        subject: subject,
        role: role,
        branchId: branchId,
      ),
    );
  }

  Future<bool> _liveMutation(Future<Object?> Function() action) async {
    if (busy ||
        session != SessionStatus.merchant ||
        repository is! BusinessApiRepository ||
        !hasBusinessScope) {
      return false;
    }
    final generation = ++_generation;
    final id = businessId;
    busy = true;
    error = null;
    _emit();
    try {
      await action();
      if (_disposed || generation != _generation || id != businessId) {
        return false;
      }
      final snapshot = await _loadWorkspace(id);
      if (_disposed || generation != _generation || id != businessId) {
        return false;
      }
      refreshFailed = false;
      data = snapshot;
      final live = repository as BusinessApiRepository;
      overview = live.lastOverview;
      state =
          snapshot.menu.isEmpty &&
              snapshot.reservations.isEmpty &&
              snapshot.orders.isEmpty &&
              snapshot.services.isEmpty
          ? LoadState.empty
          : LoadState.data;
      return true;
    } on Exception catch (exception) {
      if (generation == _generation) {
        await _handleRepositoryFailure(exception);
      }
      return false;
    } finally {
      if (!_disposed && generation == _generation) {
        busy = false;
        _emit();
      }
    }
  }

  Future<List<BranchHour>> loadBranchHours() async {
    if (repository is! BusinessApiRepository) return const [];
    try {
      return await (repository as BusinessApiRepository).loadHours(businessId);
    } on Exception catch (exception) {
      await _handleRepositoryFailure(exception);
      _emit();
      rethrow;
    }
  }

  String nextMenuId() => 'menu-local-${_menuSequence++}';

  Future<void> scenario(DemoScenario scenario) async {
    if (busy) return;
    final repo = repository;
    if (repo is MockBusinessRepository) {
      repo.scenario = scenario;
      await reload();
    }
  }

  Future<void> reset() async {
    if (busy) return;
    if (repository is MockBusinessRepository) {
      (repository as MockBusinessRepository).reset();
    }
    checkedIn.clear();
    verifiedOrders.clear();
    await reload();
  }

  String scan({required bool order, required String code}) {
    if (session != SessionStatus.merchant || state != LoadState.data) {
      return 'Sample session unavailable.';
    }
    if (code == 'FAIL') return 'Sample scanner unavailable. Try again.';
    if (code == 'USED') return 'This sample code has already been used.';
    final exists = order
        ? data.orders.any((o) => o.id == code)
        : data.reservations.any((r) => r.id == code);
    if (!exists) return 'Invalid sample code for this business and scan type.';
    final used = order ? verifiedOrders : checkedIn;
    if (!used.add('$businessId:$code')) {
      return 'This sample code has already been used.';
    }
    _emit();
    return order
        ? 'Demo recipient verified locally. No live order was fulfilled.'
        : 'Demo guest checked in locally. No real admission was recorded.';
  }

  @override
  void dispose() {
    _disposed = true;
    _generation++;
    push?.dispose();
    inboxRevision.dispose();
    super.dispose();
  }

  String _identityError(Exception exception) => exception is IdentityFailure
      ? exception.message
      : 'Authentication could not be completed. Please try again.';
  String _repositoryError(Exception exception) =>
      exception is BusinessApiFailure
      ? exception.message
      : 'The Business request failed. Please retry.';

  Future<void> _handleRepositoryFailure(Exception exception) async {
    if (exception is BusinessApiFailure && exception.statusCode == 401) {
      await logout();
      return;
    }
    error = _repositoryError(exception);
  }
}

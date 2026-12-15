import 'dart:async';

import 'package:flutter/foundation.dart';

import '../domain/auth_repository.dart';
import '../domain/auth_input.dart';
import '../domain/auth_session.dart';
import '../../profile/domain/customer_profile.dart';
import '../domain/deferred_auth_features.dart';
import '../data/better_auth_repository.dart';

import 'package:faji_flutter_core/better_auth.dart';

/// Owns client session state; providers own credential/token verification.
class AuthController extends ChangeNotifier {
  AuthController(this._repository, {DateTime Function()? clock})
    : _clock = clock ?? DateTime.now {
    _subscription = _repository.sessionChanges.listen(
      (session) {
        if (_listenEnabled && !_busy && !_disposed) _accept(session);
      },
      onError: (Object error) {
        if (_listenEnabled && !_busy && !_disposed) _fail(error);
      },
    );
  }

  final CustomerAuthRepository _repository;
  final DateTime Function() _clock;

  late final StreamSubscription<AuthSession?> _subscription;
  Timer? _expiry;
  Timer? _refreshTimer;
  int _generation = 0;
  bool _disposed = false;
  bool _busy = false;
  bool _isRevalidating = false;
  bool _listenEnabled = false;
  AuthState _state = const AuthState(AuthStatus.restoring);
  AuthState get state => _state;
  bool get canAccessCustomer =>
      !_disposed && _state.allowsCustomerAccess(_clock());

  Future<void> restore() =>
      _run(AuthStatus.restoring, _repository.restoreSession);
  Future<void> refresh() =>
      _run(AuthStatus.restoring, _repository.refreshSession);

  bool get isBusy => _busy;
  bool get isRevalidating => _isRevalidating;

  CustomerProfileRepository? get customerProfileRepository =>
      _repository is CustomerProfileRepository
      ? _repository as CustomerProfileRepository
      : null;

  /// The feature composition reuses this exact Customer session client.
  FajiAuthClient? get customerApiAuthClient =>
      _repository is BetterAuthRepository ? _repository.client : null;

  Future<String> loadCustomerDisplayName() async {
    final provider = _repository;
    final session = _state.session;
    if (!canAccessCustomer || provider is! CustomerProfileAccess) {
      throw const AuthFailure(
        AuthErrorCode.providerUnavailable,
        'Please sign in to load your profile.',
      );
    }
    final name = await (provider as CustomerProfileAccess)
        .loadCustomerDisplayName();
    if (!canAccessCustomer || !identical(session, _state.session)) {
      throw const AuthFailure(
        AuthErrorCode.operationFailed,
        'The signed-in account changed.',
      );
    }
    return name;
  }

  bool get needsSecondFactor =>
      _repository is CustomerSecondFactor &&
      (_repository as CustomerSecondFactor).challengePending;
  Future<void> verifySecondFactor(String code, {bool backup = false}) => _run(
    AuthStatus.authenticating,
    () => (_repository as CustomerSecondFactor).verifySecondFactor(
      code,
      backup: backup,
    ),
  );

  void cancelSecondFactor() {
    final provider = _repository;
    if (provider is CustomerSecondFactor) {
      (provider as CustomerSecondFactor).cancelSecondFactor();
    }
  }

  Future<void> signIn(String email, String password) async {
    final provider = _repository;
    if (provider is! CustomerPasswordSignIn) {
      _fail(
        const AuthFailure(
          AuthErrorCode.providerUnavailable,
          'Account sign-in is not configured.',
        ),
      );
      return;
    }
    await _run(
      AuthStatus.authenticating,
      () => (provider as CustomerPasswordSignIn).signIn(
        provider is LegacyPasswordAuth
            ? AuthInput.normalizeEmail(email)
            : email.trim(),
        password,
      ),
    );
  }

  Future<void> register(LegacyRegistration registration) async {
    final provider = _repository;
    if (provider is! CustomerPasswordRegistration) {
      _fail(
        const AuthFailure(
          AuthErrorCode.providerUnavailable,
          'Account registration is not configured.',
        ),
      );
      return;
    }
    await _run(
      AuthStatus.authenticating,
      () => (provider as CustomerPasswordRegistration).register(registration),
    );
  }

  Future<void> _run(
    AuthStatus pending,
    Future<AuthSession?> Function() operation,
  ) async {
    if (_disposed || (_busy && _state.status != AuthStatus.signingOut)) return;
    final generation = ++_generation;
    final preserveAccessDuringCheck =
        pending == AuthStatus.restoring && canAccessCustomer;
    _busy = true;
    if (preserveAccessDuringCheck) {
      _isRevalidating = true;
      notifyListeners();
    } else {
      _set(AuthState(pending));
    }
    try {
      final session = await operation();
      if (!_disposed && generation == _generation) _accept(session);
    } catch (error) {
      if (!_disposed && generation == _generation) {
        final currentSession = _state.session;
        final temporaryFailure =
            preserveAccessDuringCheck &&
            error is AuthFailure &&
            (error.code == AuthErrorCode.network ||
                error.code == AuthErrorCode.rateLimited) &&
            currentSession != null &&
            !currentSession.isExpired(_clock());
        if (temporaryFailure) {
          _isRevalidating = false;
          _set(
            AuthState(
              AuthStatus.authenticated,
              session: currentSession,
              failure: error,
            ),
          );
        } else {
          _fail(error);
        }
      }
    } finally {
      if (generation == _generation && _isRevalidating) {
        _isRevalidating = false;
        notifyListeners();
      }
      if (generation == _generation) _busy = false;
    }
  }

  /// Remove protected access immediately, even if remote logout fails.
  Future<void> signOut() async {
    if (_disposed) return;
    final generation = ++_generation;
    _busy = true;
    _isRevalidating = false;
    _listenEnabled = false;
    _set(const AuthState(AuthStatus.signingOut));
    try {
      final result = await _repository.signOut();
      if (!_disposed && generation == _generation) {
        final failure = !result.localCredentialsRemoved
            ? const AuthFailure(
                AuthErrorCode.storageUnavailable,
                'Customer access is closed, but this device could not remove the saved sign-in. Retry secure sign-out before using this device again.',
              )
            : !result.remoteRevocationConfirmed
            ? const AuthFailure(
                AuthErrorCode.logoutUnconfirmed,
                'You are signed out on this device, but server-side sign-out could not be confirmed. Connect to the internet and retry sign-out.',
              )
            : null;
        _set(
          AuthState(
            failure == null
                ? AuthStatus.signedOut
                : AuthStatus.logoutUnconfirmed,
            failure: failure,
          ),
        );
      }
    } catch (error) {
      if (!_disposed && generation == _generation) {
        final failure = error is AuthFailure
            ? error
            : const AuthFailure(
                AuthErrorCode.logoutUnconfirmed,
                'You are signed out on this device, but server-side revocation could not be confirmed. This device will not restore that saved session.',
              );
        _set(AuthState(AuthStatus.logoutUnconfirmed, failure: failure));
      }
    } finally {
      if (generation == _generation) _busy = false;
    }
  }

  /// Missing recovery integration is explicit and does not mutate a session.
  Future<AuthFailure?> requestRecovery([String email = '']) async {
    if (!DeferredAuthFeatures.enabled) {
      return const AuthFailure(
        AuthErrorCode.providerUnavailable,
        'Password recovery is temporarily unavailable during development.',
      );
    }
    const unavailable = AuthFailure(
      AuthErrorCode.providerUnavailable,
      'Password recovery is awaiting the shared identity integration.',
    );
    final provider = _repository;
    if (provider is CustomerPasswordRecovery) {
      try {
        await (provider as CustomerPasswordRecovery).recover(email);
        return null;
      } catch (_) {
        return const AuthFailure(
          AuthErrorCode.operationFailed,
          'Unable to send recovery email. Please retry.',
        );
      }
    }
    return unavailable;
  }

  /// Also used on app resume: timers may have paused in the background.
  void checkExpiry() {
    final session = _state.session;
    if (session != null && session.isExpired(_clock())) {
      _set(const AuthState(AuthStatus.expired));
    }
  }

  /// Drops Customer access after an authenticated API response invalidates the
  /// shared Better Auth session.
  void invalidateSession() {
    if (_state.session != null) _set(const AuthState(AuthStatus.expired));
  }

  void _accept(AuthSession? session) {
    _isRevalidating = false;
    _listenEnabled = true;
    if (session == null) {
      _set(const AuthState(AuthStatus.signedOut));
    } else if (session.subject.isEmpty || session.isExpired(_clock())) {
      _set(const AuthState(AuthStatus.expired));
    } else {
      _set(AuthState(AuthStatus.authenticated, session: session));
      _expiry = Timer(session.expiresAt.difference(_clock()), checkExpiry);
      final untilRefresh =
          session.expiresAt.difference(_clock()) - const Duration(seconds: 30);
      if (session.customerAccess &&
          session.provider == IdentityProvider.betterAuth &&
          untilRefresh > Duration.zero) {
        _refreshTimer = Timer(untilRefresh, () => unawaited(refresh()));
      }
    }
  }

  void _fail(Object error) {
    _isRevalidating = false;
    _listenEnabled = false;
    final status = error is AuthFailure
        ? switch (error.code) {
            AuthErrorCode.verificationRequired =>
              AuthStatus.verificationRequired,
            AuthErrorCode.accessDenied => AuthStatus.accessDenied,
            AuthErrorCode.sessionInvalid => AuthStatus.expired,
            _ => AuthStatus.failure,
          }
        : AuthStatus.failure;
    _set(
      AuthState(
        status,
        failure: error is AuthFailure
            ? error
            : const AuthFailure(
                AuthErrorCode.operationFailed,
                'We could not complete authentication. Please try again.',
              ),
      ),
    );
  }

  void _set(AuthState state) {
    if (_disposed) return;
    _isRevalidating = false;
    _expiry?.cancel();
    _expiry = null;
    _refreshTimer?.cancel();
    _refreshTimer = null;
    _state = state;
    notifyListeners();
  }

  @override
  void dispose() {
    _disposed = true;
    ++_generation;
    _expiry?.cancel();
    _refreshTimer?.cancel();
    unawaited(_subscription.cancel());
    super.dispose();
  }
}

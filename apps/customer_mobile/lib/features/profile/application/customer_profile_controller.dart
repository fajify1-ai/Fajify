import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:faji_flutter_core/better_auth.dart';

import '../../auth/application/auth_controller.dart';
import '../domain/customer_profile.dart';
import 'customer_avatar_store.dart';

enum CustomerProfileStatus { loading, loaded, failure }

class CustomerProfileController extends ChangeNotifier {
  CustomerProfileController(this.auth, this.repository) {
    auth.addListener(_authChanged);
    _bindIdentity();
  }

  final AuthController auth;
  final CustomerProfileRepository? repository;
  String? _subject;
  int _generation = 0;
  bool _disposed = false;
  bool _saving = false;
  CustomerProfile? profile;
  CustomerProfileStatus status = CustomerProfileStatus.loading;
  String? errorMessage;
  bool get isSaving => _saving;

  void _authChanged() {
    final nextSubject = auth.canAccessCustomer
        ? auth.state.session?.subject
        : null;
    if (nextSubject != _subject) {
      _subject = nextSubject;
      ++_generation;
      profile = null;
      errorMessage = null;
      _saving = false;
      if (nextSubject == null) {
        status = CustomerProfileStatus.failure;
        errorMessage = 'Sign in to view your profile.';
        notifyListeners();
      } else {
        unawaited(load());
      }
      return;
    }
    if (nextSubject == null) {
      profile = null;
      status = CustomerProfileStatus.failure;
      notifyListeners();
    }
  }

  void _bindIdentity() {
    _subject = auth.canAccessCustomer ? auth.state.session?.subject : null;
    if (_subject == null) {
      status = CustomerProfileStatus.failure;
      errorMessage = 'Sign in to view your profile.';
    } else {
      unawaited(load());
    }
  }

  Future<void> load() async {
    final subject = _subject;
    final source = repository;
    if (_disposed) return;
    if (subject == null || source == null || !auth.canAccessCustomer) {
      profile = null;
      status = CustomerProfileStatus.failure;
      errorMessage = source == null
          ? 'Profile service is not configured.'
          : 'Sign in to view your profile.';
      notifyListeners();
      return;
    }
    final generation = ++_generation;
    profile = null;
    status = CustomerProfileStatus.loading;
    errorMessage = null;
    notifyListeners();
    try {
      final result = await source.load(expectedSubject: subject);
      if (!_isCurrent(generation, subject)) return;
      profile = result;
      status = CustomerProfileStatus.loaded;
    } catch (error) {
      if (!_isCurrent(generation, subject)) return;
      status = CustomerProfileStatus.failure;
      errorMessage = _safeMessage(error);
      _revalidateIfAuthorizationLost(error);
    }
    if (!_disposed && _isCurrent(generation, subject)) notifyListeners();
  }

  Future<bool> updateDisplayName(String value) async {
    final issue = validateCustomerDisplayName(value);
    if (issue != null) {
      errorMessage = issue;
      notifyListeners();
      return false;
    }
    final subject = _subject;
    final source = repository;
    final before = profile;
    if (_disposed ||
        _saving ||
        before == null ||
        subject == null ||
        source == null) {
      return false;
    }
    final generation = _generation;
    _saving = true;
    errorMessage = null;
    notifyListeners();
    try {
      final updated = await source.updateDisplayName(
        expectedSubject: subject,
        displayName: value.trim(),
      );
      if (!_isCurrent(generation, subject)) return false;
      profile = updated;
      errorMessage = null;
      CustomerAvatarStore.instance.notifyProfileChanged();
      return true;
    } catch (error) {
      if (!_isCurrent(generation, subject)) return false;
      // Keep the last confirmed backend profile; never optimistically replace it.
      profile = before;
      errorMessage = _safeMessage(error);
      _revalidateIfAuthorizationLost(error);
      return false;
    } finally {
      if (!_disposed && _isCurrent(generation, subject)) {
        _saving = false;
        notifyListeners();
      }
    }
  }

  bool _isCurrent(int generation, String subject) =>
      !_disposed &&
      generation == _generation &&
      _subject == subject &&
      auth.canAccessCustomer &&
      auth.state.session?.subject == subject;

  void _revalidateIfAuthorizationLost(Object error) {
    if (error is FajiAuthException &&
        (error.kind == FajiAuthFailureKind.invalidSession ||
            error.kind == FajiAuthFailureKind.forbidden)) {
      unawaited(auth.refresh());
    }
  }

  String _safeMessage(Object error) {
    if (error is FajiAuthException) {
      return switch (error.kind) {
        FajiAuthFailureKind.network =>
          'Check your connection and retry loading your profile.',
        FajiAuthFailureKind.invalidSession =>
          'Your session expired. Sign in again to view your profile.',
        FajiAuthFailureKind.invalidCredentials =>
          'Sign in again to view your profile.',
        FajiAuthFailureKind.forbidden =>
          'This account cannot access the Customer profile.',
        FajiAuthFailureKind.validation =>
          'Check the display name and try again.',
        FajiAuthFailureKind.unavailable =>
          'The profile service is unavailable. Please try again.',
        FajiAuthFailureKind.invalidResponse =>
          'The profile service returned unexpected data. Please retry.',
        FajiAuthFailureKind.rateLimited =>
          'Too many profile changes. Wait a moment and retry.',
        FajiAuthFailureKind.storage =>
          'Secure session storage is unavailable. Please retry.',
        FajiAuthFailureKind.logoutIncomplete =>
          'Sign out could not be completed. Please retry.',
        FajiAuthFailureKind.other =>
          'We could not load your profile. Please retry.',
      };
    }
    return 'We could not load your profile. Please retry.';
  }

  @override
  void dispose() {
    _disposed = true;
    ++_generation;
    auth.removeListener(_authChanged);
    super.dispose();
  }
}

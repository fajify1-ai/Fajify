import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:faji_flutter_core/better_auth.dart';

import '../domain/auth_repository.dart';
import '../domain/auth_input.dart';
import '../domain/auth_session.dart';
import '../../profile/data/customer_profile_repository.dart';
import '../../profile/domain/customer_profile.dart';

class BetterAuthRepository
    implements
        CustomerAuthRepository,
        CustomerPasswordSignIn,
        CustomerPasswordRegistration,
        CustomerProfileAccess,
        CustomerProfileRepository,
        CustomerPasswordRecovery,
        CustomerSecondFactor {
  BetterAuthRepository(this.client) {
    if (client.accountType != 'customer') {
      throw ArgumentError.value(
        client.accountType,
        'client.accountType',
        'Customer authentication requires the customer audience.',
      );
    }
  }
  final FajiAuthClient client;
  late final BetterAuthCustomerProfileRepository _profiles =
      BetterAuthCustomerProfileRepository(client);

  @override
  Future<CustomerProfile> load({required String expectedSubject}) =>
      _profiles.load(expectedSubject: expectedSubject);

  @override
  Future<CustomerProfile> updateDisplayName({
    required String expectedSubject,
    required String displayName,
  }) => _profiles.updateDisplayName(
    expectedSubject: expectedSubject,
    displayName: displayName,
  );
  @override
  bool get challengePending => client.challengePending;
  @override
  void cancelSecondFactor() => client.cancelChallenge();
  @override
  Future<AuthSession> verifySecondFactor(
    String code, {
    bool backup = false,
  }) async {
    if (!client.challengePending) {
      throw const AuthFailure(
        AuthErrorCode.sessionInvalid,
        'Your sign-in challenge expired. Please sign in again.',
      );
    }
    try {
      await client.verifyMfa(code, backup: backup);
      return await _authenticated();
    } on FajiAuthException catch (error) {
      throw _failure(error);
    }
  }

  @override
  Stream<AuthSession?> get sessionChanges => const Stream.empty();
  @override
  Future<AuthSession?> restoreSession() async {
    try {
      final result = await client.session();
      _diagnostic(
        'session_restore',
        result != null,
        result == null ? 'no active session returned' : 'session returned',
      );
      if (result == null) return null;
      final identity = await client.identity();
      final rawUser = result['user'];
      final rawSession = result['session'];
      if (rawUser is! Map<String, dynamic> ||
          rawSession is! Map<String, dynamic> ||
          rawUser['id'] is! String ||
          rawSession['expiresAt'] is! String) {
        throw const AuthFailure(
          AuthErrorCode.operationFailed,
          'The authentication service returned an unexpected session.',
        );
      }
      if (identity['accountType'] != 'customer') {
        _diagnostic(
          'customer_account_type_validation',
          false,
          'identity is not a Customer account',
        );
        // This token was restored into the Customer context but belongs to a
        // different audience. Revoke it and remove it from secure storage.
        try {
          await client.signOut();
        } on FajiAuthException catch (error) {
          _diagnostic(
            'wrong_audience_cleanup',
            false,
            'secure logout incomplete: ${error.kind.name}',
          );
        }
        throw const AuthFailure(
          AuthErrorCode.accessDenied,
          'This identity is not a Customer account. Use the Business app instead.',
        );
      }
      final sessionSubject = rawUser['id'] as String;
      if (identity['subject'] != sessionSubject) {
        _diagnostic(
          'customer_subject_validation',
          false,
          'identity and Better Auth session subjects differ',
        );
        try {
          await client.signOut();
        } on FajiAuthException catch (error) {
          _diagnostic(
            'subject_mismatch_cleanup',
            false,
            'secure logout incomplete: ${error.kind.name}',
          );
        }
        throw const AuthFailure(
          AuthErrorCode.sessionInvalid,
          'The signed-in account changed. Please sign in again.',
        );
      }
      final expiresAt = DateTime.parse(rawSession['expiresAt'] as String);
      final expiryValid = expiresAt.isAfter(DateTime.now());
      final roles = identity['roles'];
      final customerRoleValid = roles is List && roles.contains('customer');
      _diagnostic(
        'session_validation',
        expiryValid,
        expiryValid
            ? 'session expiry is in the future'
            : 'session expiry is not in the future',
      );
      _diagnostic(
        'customer_role_validation',
        customerRoleValid,
        customerRoleValid
            ? 'customer role present'
            : 'customer role missing or malformed',
      );
      return AuthSession(
        subject: sessionSubject,
        provider: IdentityProvider.betterAuth,
        expiresAt: expiresAt,
        emailVerified: rawUser['emailVerified'] == true,
        customerAccess: customerRoleValid,
      );
    } on FajiAuthException catch (error) {
      throw _failure(error);
    }
  }

  void _diagnostic(String stage, bool passed, String reason) {
    if (!kDebugMode) return;
    debugPrint('FAJI_AUTH_DIAG stage=$stage passed=$passed reason=$reason');
  }

  Future<AuthSession> _authenticated() async {
    final session = await restoreSession();
    if (session == null) {
      throw const AuthFailure(
        AuthErrorCode.sessionInvalid,
        'No active session was returned. Please sign in again.',
      );
    }
    return session;
  }

  @override
  Future<AuthSession?> refreshSession() => restoreSession();
  @override
  Future<AuthSession> signIn(String identifier, String password) async {
    try {
      await client.signIn(identifier, password);
      return await _authenticated();
    } on FajiAuthException catch (error) {
      throw _failure(error);
    }
  }

  @override
  Future<AuthSession> register(LegacyRegistration input) async {
    if (!input.termsAccepted) {
      throw const AuthFailure(
        AuthErrorCode.invalidInput,
        'Accept the terms to continue.',
      );
    }
    final username = input.username.trim();
    final phoneInput = input.phone.trim();
    final phone = AuthInput.normalizeRegistrationPhone(phoneInput);
    final dateInput = input.dateOfBirth.trim();
    final birthday = AuthInput.normalizeRegistrationDate(dateInput);
    final address = input.homeAddress.trim();
    if (AuthInput.username(username) != null ||
        (phoneInput.isNotEmpty && phone == null) ||
        (dateInput.isNotEmpty && birthday == null) ||
        AuthInput.registrationDateOfBirth(dateInput) != null ||
        AuthInput.registrationAddress(address) != null) {
      throw const AuthFailure(
        AuthErrorCode.invalidInput,
        'Check your profile details and try again.',
      );
    }
    try {
      await client.register(
        input.fullName.trim(),
        AuthInput.normalizeEmail(input.email),
        input.password,
        profile: {
          'username': ?(username.isEmpty ? null : username),
          'phoneNumber': ?phone,
          'dateOfBirth': ?birthday,
          'homeAddress': ?(address.isEmpty ? null : address),
          'termsAccepted': input.termsAccepted,
        },
      );
      final session = await restoreSession();
      if (session == null) {
        throw const AuthFailure(
          AuthErrorCode.operationFailed,
          'Registration did not establish a sign-in session. Please try signing in.',
        );
      }
      return session;
    } on FajiAuthException catch (error) {
      if (error.kind == FajiAuthFailureKind.network ||
          error.kind == FajiAuthFailureKind.storage ||
          error.kind == FajiAuthFailureKind.rateLimited ||
          error.kind == FajiAuthFailureKind.forbidden ||
          error.kind == FajiAuthFailureKind.invalidSession) {
        throw _failure(error);
      }
      if (error.message.startsWith('Too many attempts')) {
        throw const AuthFailure(
          AuthErrorCode.rateLimited,
          'Too many registration attempts. Please wait and try again.',
        );
      }
      throw const AuthFailure(
        AuthErrorCode.operationFailed,
        'We could not complete registration. Check your details and try again.',
      );
    } on TimeoutException {
      throw const AuthFailure(
        AuthErrorCode.network,
        'The registration service took too long to respond. Check your connection and retry.',
      );
    }
  }

  @override
  Future<String> loadCustomerDisplayName() async {
    final session = await client.session();
    return (session?['user'] as Map<String, dynamic>)['name'] as String;
  }

  @override
  Future<AuthLogoutResult> signOut() async {
    try {
      return _logoutResult(await client.signOutWithResult());
    } on FajiAuthException catch (error) {
      if (error.signOutResult != null) {
        return _logoutResult(error.signOutResult!);
      }
      throw _failure(error);
    }
  }

  AuthLogoutResult _logoutResult(FajiSignOutResult result) => AuthLogoutResult(
    localCredentialsRemoved: result.localCredentialsRemoved,
    restartRestoreBlocked: result.restartRestoreBlocked,
    remoteRevocationConfirmed: result.remoteRevocationConfirmed,
  );

  @override
  Future<void> recover(String email) => client.recover(email);

  AuthFailure _failure(FajiAuthException error) => switch (error.kind) {
    FajiAuthFailureKind.invalidCredentials => AuthFailure(
      AuthErrorCode.invalidCredentials,
      error.message,
    ),
    FajiAuthFailureKind.network => AuthFailure(
      AuthErrorCode.network,
      error.message,
    ),
    FajiAuthFailureKind.invalidSession => AuthFailure(
      AuthErrorCode.sessionInvalid,
      error.message,
    ),
    FajiAuthFailureKind.forbidden => AuthFailure(
      AuthErrorCode.accessDenied,
      error.message,
    ),
    FajiAuthFailureKind.rateLimited => AuthFailure(
      AuthErrorCode.rateLimited,
      'Too many attempts. Please wait and try again.',
    ),
    FajiAuthFailureKind.storage => AuthFailure(
      AuthErrorCode.storageUnavailable,
      error.message,
    ),
    FajiAuthFailureKind.logoutIncomplete => AuthFailure(
      AuthErrorCode.logoutUnconfirmed,
      error.message,
    ),
    FajiAuthFailureKind.validation => AuthFailure(
      AuthErrorCode.invalidInput,
      error.message,
    ),
    FajiAuthFailureKind.unavailable => AuthFailure(
      AuthErrorCode.network,
      error.message,
    ),
    FajiAuthFailureKind.invalidResponse => AuthFailure(
      AuthErrorCode.operationFailed,
      error.message,
    ),
    FajiAuthFailureKind.other => AuthFailure(
      AuthErrorCode.operationFailed,
      error.message,
    ),
  };
}

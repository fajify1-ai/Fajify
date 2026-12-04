import 'dart:async';

import 'package:faji_app/features/auth/domain/auth_repository.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/profile/domain/customer_profile.dart';

/// Explicit test double; never used by application composition.
class FakeAuthRepository
    implements
        CustomerAuthRepository,
        LegacyPasswordAuth,
        CustomerProfileRepository,
        CustomerPasswordRecovery {
  final changes = StreamController<AuthSession?>.broadcast(sync: true);
  AuthSession? session;
  Object? failure;
  Completer<AuthSession?>? pendingRestore;
  int logoutCalls = 0;
  AuthLogoutResult logoutResult = const AuthLogoutResult(
    localCredentialsRemoved: true,
    restartRestoreBlocked: true,
    remoteRevocationConfirmed: true,
  );
  Completer<AuthLogoutResult>? pendingLogout;
  int refreshCalls = 0;
  int signInCalls = 0;
  String? receivedEmail;
  String? receivedPassword;
  Completer<AuthSession>? pendingSignIn;
  LegacyRegistration? receivedRegistration;
  int profileLoadCalls = 0;
  int profileUpdateCalls = 0;
  int recoveryCalls = 0;
  Object? profileFailure;
  String? updatedDisplayName;

  @override
  Stream<AuthSession?> get sessionChanges => changes.stream;
  @override
  Future<AuthSession?> restoreSession() async {
    if (failure != null) throw failure!;
    return pendingRestore != null ? pendingRestore!.future : session;
  }

  @override
  Future<AuthSession?> refreshSession() {
    refreshCalls++;
    return restoreSession();
  }

  @override
  Future<AuthSession> signIn(String email, String password) async {
    signInCalls++;
    receivedEmail = email;
    receivedPassword = password;
    if (failure != null) throw failure!;
    if (pendingSignIn != null) return pendingSignIn!.future;
    return session!;
  }

  @override
  Future<AuthSession> register(LegacyRegistration registration) {
    receivedRegistration = registration;
    return signIn(registration.email, registration.password);
  }

  @override
  Future<AuthLogoutResult> signOut() async {
    logoutCalls++;
    if (failure != null) throw failure!;
    session = null;
    if (pendingLogout != null) return pendingLogout!.future;
    return logoutResult;
  }

  @override
  Future<void> recover(String email) async {
    recoveryCalls++;
  }

  @override
  Future<CustomerProfile> load({required String expectedSubject}) async {
    profileLoadCalls++;
    if (profileFailure != null) throw profileFailure!;
    return CustomerProfile(
      displayName: 'Customer $expectedSubject',
      createdAt: DateTime.utc(2024, 5, 2),
      email: '$expectedSubject@example.test',
    );
  }

  @override
  Future<CustomerProfile> updateDisplayName({
    required String expectedSubject,
    required String displayName,
  }) async {
    profileUpdateCalls++;
    if (profileFailure != null) throw profileFailure!;
    updatedDisplayName = displayName;
    return CustomerProfile(
      displayName: displayName,
      createdAt: DateTime.utc(2024, 5, 2),
      email: '$expectedSubject@example.test',
    );
  }
}

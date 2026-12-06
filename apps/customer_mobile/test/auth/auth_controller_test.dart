import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';

import 'fake_auth_repository.dart';

void main() {
  final now = DateTime.utc(2026, 1, 1);
  AuthSession session({bool verified = true, bool access = true}) =>
      AuthSession(
        subject: 'test-subject',
        provider: IdentityProvider.external,
        expiresAt: now.add(const Duration(minutes: 5)),
        emailVerified: verified,
        customerAccess: access,
      );

  late FakeAuthRepository repository;
  late AuthController controller;

  setUp(() {
    repository = FakeAuthRepository();
    controller = AuthController(repository, clock: () => now);
  });
  tearDown(() async {
    controller.dispose();
    await repository.changes.close();
  });

  testWidgets(
    'Better Auth refresh starts before expiry and failure removes access',
    (tester) async {
      var time = now;
      final timed = AuthController(repository, clock: () => time);
      addTearDown(timed.dispose);
      repository.session = AuthSession(
        subject: 'fixture-subject',
        provider: IdentityProvider.betterAuth,
        expiresAt: now.add(const Duration(minutes: 5)),
        emailVerified: true,
        customerAccess: true,
      );
      await timed.restore();
      repository.failure = StateError('private refresh diagnostics');
      time = now.add(const Duration(minutes: 4, seconds: 30));
      await tester.pump(const Duration(minutes: 4, seconds: 30));
      await tester.pump();
      expect(repository.refreshCalls, 1);
      expect(timed.canAccessCustomer, isFalse);
      expect(timed.state.failure!.message, isNot(contains('private')));
    },
  );

  test('restoration starts denied and restores an existing session', () async {
    expect(controller.canAccessCustomer, isFalse);
    repository.session = session();
    await controller.restore();
    expect(controller.state.status, AuthStatus.authenticated);
    expect(controller.canAccessCustomer, isTrue);
  });

  test('missing and expired sessions never grant access', () async {
    await controller.restore();
    expect(controller.state.status, AuthStatus.signedOut);
    repository.session = AuthSession(
      subject: 'test',
      provider: IdentityProvider.external,
      expiresAt: now,
      emailVerified: true,
      customerAccess: true,
    );
    await controller.restore();
    expect(controller.state.status, AuthStatus.expired);
    expect(controller.canAccessCustomer, isFalse);
  });

  test('legacy login normalizes email and keeps failures typed', () async {
    repository.session = session();
    await controller.signIn(' Test@Example.invalid ', 'test-only');
    expect(repository.receivedEmail, 'test@example.invalid');
    expect(controller.canAccessCustomer, isTrue);
    repository.failure = const AuthFailure(
      AuthErrorCode.invalidCredentials,
      'Incorrect email or password.',
    );
    await controller.signIn('test@example.invalid', 'test-only');
    expect(controller.state.failure?.code, AuthErrorCode.invalidCredentials);
    expect(controller.canAccessCustomer, isFalse);
  });

  test('customer authorization decision is required', () async {
    repository.session = session(access: false);
    await controller.restore();
    expect(controller.canAccessCustomer, isFalse);
  });

  test('customer access never requires email verification', () async {
    repository.session = session(verified: false);
    await controller.restore();
    expect(controller.state.status, AuthStatus.authenticated);
    expect(controller.state.session!.emailVerified, isFalse);
    expect(controller.canAccessCustomer, isTrue);
  });

  test('logout invalidates a restoration which completes late', () async {
    repository.pendingRestore = Completer<AuthSession?>();
    final restore = controller.restore();
    await controller.signOut();
    repository.pendingRestore!.complete(session());
    await restore;
    expect(controller.state.status, AuthStatus.signedOut);
    expect(repository.logoutCalls, 1);
    expect(controller.canAccessCustomer, isFalse);
  });

  test(
    'failed logout remains denied even after provider emits a session',
    () async {
      repository.session = session();
      await controller.restore();
      repository.failure = StateError('test-only failure');
      await controller.signOut();
      repository.changes.add(session());
      expect(controller.canAccessCustomer, isFalse);
      expect(controller.state.status, AuthStatus.logoutUnconfirmed);
      expect(controller.state.failure?.code, AuthErrorCode.logoutUnconfirmed);
    },
  );

  test(
    'unconfirmed remote logout keeps local Customer access closed',
    () async {
      repository.session = session();
      await controller.restore();
      repository.logoutResult = const AuthLogoutResult(
        localCredentialsRemoved: true,
        restartRestoreBlocked: true,
        remoteRevocationConfirmed: false,
      );
      await controller.signOut();
      expect(controller.state.status, AuthStatus.logoutUnconfirmed);
      expect(controller.state.failure?.code, AuthErrorCode.logoutUnconfirmed);
      expect(controller.canAccessCustomer, isFalse);
    },
  );

  test('new sign-in wins over a late logout response', () async {
    repository.session = session();
    await controller.restore();
    final pendingLogout = Completer<AuthLogoutResult>();
    repository.pendingLogout = pendingLogout;
    final logout = controller.signOut();
    expect(controller.canAccessCustomer, isFalse);

    repository.failure = null;
    repository.session = session();
    await controller.signIn('test@example.invalid', 'test-only');
    expect(controller.canAccessCustomer, isTrue);

    pendingLogout.complete(
      const AuthLogoutResult(
        localCredentialsRemoved: true,
        restartRestoreBlocked: true,
        remoteRevocationConfirmed: false,
      ),
    );
    await logout;
    expect(controller.canAccessCustomer, isTrue);
    expect(controller.state.status, AuthStatus.authenticated);
  });

  testWidgets(
    'expiry removes access without waiting for a new provider event',
    (tester) async {
      var time = now;
      final timed = AuthController(repository, clock: () => time);
      addTearDown(timed.dispose);
      repository.session = session();
      await timed.restore();
      time = now.add(const Duration(minutes: 5));
      await tester.pump(const Duration(minutes: 5));
      expect(timed.state.status, AuthStatus.expired);
      expect(timed.canAccessCustomer, isFalse);
    },
  );

  test(
    'refresh failure removes access and does not expose provider errors',
    () async {
      repository.session = session();
      await controller.restore();
      repository.failure = StateError('must not reach UI');
      await controller.refresh();
      expect(controller.canAccessCustomer, isFalse);
      expect(
        controller.state.failure?.message,
        isNot(contains('must not reach UI')),
      );
    },
  );

  test(
    'refresh keeps an unexpired session visible while provider work is pending',
    () async {
      repository.session = session();
      await controller.restore();
      repository.pendingRestore = Completer<AuthSession?>();
      final refresh = controller.refresh();
      expect(controller.canAccessCustomer, isTrue);
      expect(controller.isRevalidating, isTrue);
      repository.pendingRestore!.complete(session());
      await refresh;
      expect(controller.canAccessCustomer, isTrue);
      expect(controller.isRevalidating, isFalse);
    },
  );

  test('temporary refresh outage does not masquerade as revocation', () async {
    repository.session = session();
    await controller.restore();
    repository.failure = const AuthFailure(
      AuthErrorCode.network,
      'The service is temporarily unavailable.',
    );

    await controller.refresh();

    expect(controller.state.status, AuthStatus.authenticated);
    expect(controller.state.failure?.code, AuthErrorCode.network);
    expect(controller.canAccessCustomer, isTrue);
    expect(controller.isRevalidating, isFalse);
  });

  test('concurrent refresh requests share one backend validation', () async {
    repository.session = session();
    await controller.restore();
    repository.pendingRestore = Completer<AuthSession?>();
    final first = controller.refresh();
    final second = controller.refresh();
    expect(repository.refreshCalls, 1);
    repository.pendingRestore!.complete(session());
    await Future.wait([first, second]);
    expect(controller.canAccessCustomer, isTrue);
    expect(repository.refreshCalls, 1);
  });

  test('provider sign-out invalidates the current customer session', () async {
    repository.session = session();
    await controller.restore();
    repository.changes.add(null);
    expect(controller.state.status, AuthStatus.signedOut);
    expect(controller.canAccessCustomer, isFalse);
  });

  test('a pending restoration cannot update a disposed controller', () async {
    final disposable = AuthController(repository, clock: () => now);
    repository.pendingRestore = Completer<AuthSession?>();
    final restore = disposable.restore();
    disposable.dispose();
    repository.pendingRestore!.complete(session());
    await restore;
    expect(disposable.canAccessCustomer, isFalse);
  });

  test(
    'deferred recovery does not call the provider or change a valid session',
    () async {
      repository.session = session();
      await controller.restore();
      final failure = await controller.requestRecovery();
      expect(failure?.code, AuthErrorCode.providerUnavailable);
      expect(repository.recoveryCalls, 0);
      expect(controller.canAccessCustomer, isTrue);
    },
  );

  test(
    'customer sign-in accepts unverified email without inventing verification',
    () async {
      repository.session = AuthSession(
        subject: 'fixture-better_auth-subject',
        provider: IdentityProvider.betterAuth,
        expiresAt: now.add(const Duration(minutes: 5)),
        emailVerified: false,
        customerAccess: true,
      );
      await controller.restore();
      expect(controller.state.status, AuthStatus.authenticated);
      expect(controller.state.session!.emailVerified, isFalse);
      expect(controller.canAccessCustomer, isTrue);
    },
  );

  test('disposed controllers no longer grant access', () async {
    final disposable = AuthController(repository, clock: () => now);
    repository.session = session();
    await disposable.restore();
    disposable.dispose();
    expect(disposable.canAccessCustomer, isFalse);
  });
}

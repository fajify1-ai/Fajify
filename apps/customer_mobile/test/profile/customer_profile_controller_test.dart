import 'dart:async';

import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/profile/application/customer_profile_controller.dart';
import 'package:faji_app/features/profile/domain/customer_profile.dart';
import 'package:flutter_test/flutter_test.dart';

import '../auth/fake_auth_repository.dart';

void main() {
  final now = DateTime.utc(2026, 1, 1);
  AuthSession session(String subject) => AuthSession(
    subject: subject,
    provider: IdentityProvider.betterAuth,
    expiresAt: now.add(const Duration(hours: 1)),
    emailVerified: true,
    customerAccess: true,
  );

  late FakeAuthRepository authRepository;
  late AuthController auth;
  late _FakeProfileRepository profiles;

  setUp(() async {
    authRepository = FakeAuthRepository()..session = session('customer-a');
    auth = AuthController(authRepository, clock: () => now);
    await auth.restore();
    profiles = _FakeProfileRepository();
  });
  tearDown(() async {
    auth.dispose();
    await authRepository.changes.close();
  });

  test(
    'loads backend profile and shows only confirmed display name and email',
    () async {
      final controller = CustomerProfileController(auth, profiles);
      addTearDown(controller.dispose);
      await Future<void>.delayed(Duration.zero);

      expect(profiles.lastSubject, 'customer-a');
      expect(controller.status, CustomerProfileStatus.loaded);
      expect(controller.profile?.displayName, 'Customer customer-a');
      expect(controller.profile?.email, 'customer-a@example.test');
    },
  );

  test('display name validation follows the 1–120 character contract', () {
    expect(validateCustomerDisplayName('   '), isNotNull);
    expect(validateCustomerDisplayName('a' * 121), isNotNull);
    expect(validateCustomerDisplayName('  Ada  '), isNull);
    expect(validateCustomerDisplayName('😊' * 120), isNull);
  });

  test(
    'validates names and prevents duplicate updates until server responds',
    () async {
      final controller = CustomerProfileController(auth, profiles);
      addTearDown(controller.dispose);
      await Future<void>.delayed(Duration.zero);

      expect(await controller.updateDisplayName('   '), isFalse);
      expect(profiles.updateCalls, 0);

      final pending = Completer<CustomerProfile>();
      profiles.pendingUpdate = pending;
      final first = controller.updateDisplayName('New Customer Name');
      expect(controller.isSaving, isTrue);
      expect(await controller.updateDisplayName('Duplicate Tap'), isFalse);
      expect(profiles.updateCalls, 1);
      expect(controller.profile?.displayName, 'Customer customer-a');

      pending.complete(
        _profile('customer-a', displayName: 'New Customer Name'),
      );
      expect(await first, isTrue);
      expect(controller.profile?.displayName, 'New Customer Name');
      expect(controller.isSaving, isFalse);
    },
  );

  test('failed update retains the last backend-confirmed profile', () async {
    final controller = CustomerProfileController(auth, profiles);
    addTearDown(controller.dispose);
    await Future<void>.delayed(Duration.zero);
    profiles.updateFailure = StateError('private backend details');

    expect(await controller.updateDisplayName('Unconfirmed Name'), isFalse);
    expect(controller.profile?.displayName, 'Customer customer-a');
    expect(controller.errorMessage, isNot(contains('private')));
  });

  test(
    'old account responses are discarded and old profile is cleared on switch',
    () async {
      final oldResponse = Completer<CustomerProfile>();
      final newResponse = Completer<CustomerProfile>();
      profiles.pendingLoads['customer-a'] = oldResponse;
      profiles.pendingLoads['customer-b'] = newResponse;
      final controller = CustomerProfileController(auth, profiles);
      addTearDown(controller.dispose);
      expect(controller.profile, isNull);

      authRepository.session = session('customer-b');
      authRepository.changes.add(authRepository.session);
      expect(controller.profile, isNull);
      await Future<void>.delayed(Duration.zero);
      expect(profiles.lastSubject, 'customer-b');

      oldResponse.complete(_profile('customer-a'));
      await Future<void>.delayed(Duration.zero);
      expect(controller.profile, isNull);

      newResponse.complete(_profile('customer-b'));
      await Future<void>.delayed(Duration.zero);
      expect(controller.status, CustomerProfileStatus.loaded);
      expect(controller.profile?.displayName, 'Customer customer-b');
      expect(controller.profile?.displayName, isNot('Customer customer-a'));
    },
  );

  test('logout clears profile state immediately', () async {
    final controller = CustomerProfileController(auth, profiles);
    addTearDown(controller.dispose);
    await Future<void>.delayed(Duration.zero);
    expect(controller.profile, isNotNull);

    await auth.signOut();
    expect(controller.profile, isNull);
    expect(controller.status, CustomerProfileStatus.failure);
  });
}

CustomerProfile _profile(String subject, {String? displayName}) =>
    CustomerProfile(
      displayName: displayName ?? 'Customer $subject',
      createdAt: DateTime.utc(2024, 5, 2),
      email: '$subject@example.test',
    );

class _FakeProfileRepository implements CustomerProfileRepository {
  String? lastSubject;
  int updateCalls = 0;
  Object? updateFailure;
  Completer<CustomerProfile>? pendingUpdate;
  final Map<String, Completer<CustomerProfile>> pendingLoads = {};

  @override
  Future<CustomerProfile> load({required String expectedSubject}) {
    lastSubject = expectedSubject;
    return pendingLoads[expectedSubject]?.future ??
        Future.value(_profile(expectedSubject));
  }

  @override
  Future<CustomerProfile> updateDisplayName({
    required String expectedSubject,
    required String displayName,
  }) {
    updateCalls++;
    if (updateFailure != null) return Future.error(updateFailure!);
    return pendingUpdate?.future ??
        Future.value(_profile(expectedSubject, displayName: displayName));
  }
}

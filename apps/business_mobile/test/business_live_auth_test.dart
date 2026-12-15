import 'dart:convert';
import 'dart:io';

import 'package:faji_business/core/better_auth_identity_service.dart';
import 'package:faji_business/core/business_api.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_flutter_core/better_auth.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  final fixturePath = Platform.environment['FAJI_DISPOSABLE_BUSINESS_FIXTURE'];
  test(
    'Business Web and native client share unverified accounts and setup data',
    () async {
      final fixture = File(fixturePath!);
      final data =
          jsonDecode(await fixture.readAsString()) as Map<String, dynamic>;
      final api = Uri.parse(data['api'] as String);
      expect(api.scheme, 'http');
      expect(api.host, anyOf('localhost', '127.0.0.1'));
      final base = api.resolve('/api/v1').toString();
      final config = BusinessConfig(
        useMocks: false,
        apiBaseUrl: base,
        allowedLiveAuthApiOrigin: api.origin,
      );
      final storage = _TestStorage();
      final client = FajiAuthClient(
        baseUrl: base,
        accountType: 'business',
        tokenStorage: storage,
      );
      addTearDown(client.client.close);
      final identity = BetterAuthIdentityService(config, client: client);
      final repository = BusinessApiRepository(
        BusinessApiClient.withBetterAuth(config, authClient: client),
      );
      final controller = BusinessController(
        identity: identity,
        repository: repository,
      );
      addTearDown(controller.dispose);

      final web = data['webAccount'] as Map<String, dynamic>;
      final mobile = data['mobileAccount'] as Map<String, dynamic>;
      await client.signIn(web['email'] as String, web['password'] as String);
      await controller.restoreSession();
      expect(controller.session, SessionStatus.merchant);
      expect(controller.account?.subject, web['subject']);
      expect(controller.hasBusinessScope, isFalse);
      expect((await client.session())?['user']['emailVerified'], isFalse);
      final oldBearer =
          storage.values['faji.better_auth.${api.origin}.session']!;
      await controller.logout();
      expect(await client.session(), isNull);
      await expectLater(
        client.request(
          '/api/v1/auth/me',
          bearerOverride: oldBearer,
          useBearerOverride: true,
        ),
        throwsA(isA<FajiAuthException>()),
      );

      await client.register(
        'Native acceptance',
        mobile['email'] as String,
        mobile['password'] as String,
        profile: const {'termsAccepted': true},
      );
      final nativeSignup = await client.identity();
      expect(nativeSignup['memberships'], isEmpty);
      expect((await client.session())?['user']['emailVerified'], isFalse);
      await client.signOut();
      await client.signIn(
        mobile['email'] as String,
        mobile['password'] as String,
      );
      await controller.signIn();
      expect(controller.session, SessionStatus.merchant);
      expect(controller.account?.subject, nativeSignup['subject']);
      expect(controller.hasBusinessScope, isFalse);

      final application = await client.request(
        '/api/v1/business/onboarding',
        body: {'displayName': 'Native shared workspace'},
      );
      final id = application!['id'] as String;
      expect(application['status'], 'pending');
      final branch = await repository.createBranch(id, {
        'name': 'Initial branch',
      });
      await repository.updateBranch(id, branch.id, {
        'name': 'Shared branch',
        'contactEmail': 'branch@example.test',
      });
      await controller.refreshWorkspace();
      expect(controller.selectedBranch?.name, 'Shared branch');
      expect(controller.businessApproval, 'pending');
      expect(controller.canTransact, isFalse);
      expect(await controller.advance('unavailable-order'), isFalse);
      await expectLater(
        repository.orders(data['foreignBusinessId'] as String, branch.id),
        throwsA(
          isA<BusinessApiFailure>().having(
            (error) => error.statusCode,
            'status',
            403,
          ),
        ),
      );
      const syntheticOrder = '00000000-0000-4000-8000-000000000001';
      await expectLater(
        repository.setOrderStatus(id, branch.id, syntheticOrder, 'accepted'),
        throwsA(
          isA<BusinessApiFailure>().having(
            (error) => error.statusCode,
            'status',
            403,
          ),
        ),
      );
      mobile.addAll({
        'subject': nativeSignup['subject'],
        'businessId': id,
        'branchId': branch.id,
      });
      await fixture.writeAsString(jsonEncode(data), flush: true);
      await controller.logout();
    },
    skip: fixturePath == null
        ? 'Requires an authorized loopback test fixture'
        : false,
  );
}

class _TestStorage implements FajiSessionTokenStorage {
  final values = <String, String>{};

  @override
  Future<void> delete(String key) async {
    values.remove(key);
  }

  @override
  Future<String?> read(String key) async => values[key];

  @override
  Future<void> write(String key, String value) async {
    values[key] = value;
  }
}

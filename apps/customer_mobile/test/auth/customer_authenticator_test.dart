import 'dart:convert';

import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/data/better_auth_repository.dart';
import 'package:faji_app/features/auth/data/customer_authenticator_repository.dart';
import 'package:faji_app/features/auth/presentation/auth_scope.dart';
import 'package:faji_app/features/auth/presentation/screens/customer_authenticator_screen.dart';
import 'package:faji_flutter_core/better_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

const _storageKey = 'faji.better_auth.https://api.example.test.session';
const _secret = 'JBSWY3DPEHPK3PXP';
const _backup = 'fixture-backup1';
const _password = 'test-password-123';

class _Server {
  bool enabled = false,
      invalidCode = false,
      malformed = false,
      denyStep = false;
  bool active = true;
  String subject = 'customer-a', token = 'old-session';
  final mutations = <String>[];
  void Function()? afterStep;
  http.Response json(
    Object? value, {
    int status = 200,
    Map<String, String> headers = const {},
  }) => http.Response(
    jsonEncode(value),
    status,
    headers: {'content-type': 'application/json', ...headers},
  );
  FajiAuthClient client() => FajiAuthClient(
    baseUrl: 'https://api.example.test',
    client: MockClient((request) async {
      expect(request.headers['x-faji-auth-audience'], 'customer');
      expect(request.headers['authorization'], 'Bearer $token');
      final path = request.url.path;
      if (path == '/api/auth/get-session') {
        return json({
          'user': {
            'id': subject,
            'emailVerified': true,
            'twoFactorEnabled': enabled,
          },
          'session': {
            'expiresAt': DateTime.now()
                .add(const Duration(hours: 1))
                .toUtc()
                .toIso8601String(),
          },
        });
      }
      if (path == '/api/v1/auth/me') {
        return json({
          'subject': subject,
          'accountType': 'customer',
          'roles': ['customer'],
        });
      }
      mutations.add(path);
      final body = jsonDecode(request.body);
      switch (path) {
        case '/api/auth/two-factor/enable':
          expect(body, {'password': _password});
          return json({
            'totpURI': malformed
                ? 'https://evil.test/key'
                : 'otpauth://totp/Faji:test?secret=$_secret&issuer=Faji',
            'backupCodes': [_backup],
          });
        case '/api/auth/two-factor/verify-totp':
          expect(body, {'code': '123456', 'trustDevice': false});
          if (invalidCode) return json({'code': 'INVALID_CODE'}, status: 400);
          enabled = true;
          token = 'body-rotated-session';
          return json({'token': token});
        case '/api/auth/faji/step-up':
          expect(body['password'], _password);
          expect(
            body['code'] == '123456' || body['backupCode'] == _backup,
            isTrue,
          );
          afterStep?.call();
          return json({'verified': !denyStep}, status: 201);
        case '/api/auth/two-factor/generate-backup-codes':
          expect(body, {'password': _password});
          return json({
            'backupCodes': ['replacement-code1'],
          });
        case '/api/auth/two-factor/disable':
          expect(body, {'password': _password});
          enabled = false;
          token = 'header-rotated-session';
          return json({'status': true}, headers: {'set-auth-token': token});
        default:
          throw StateError('Unexpected endpoint');
      }
    }),
  );
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(
    () =>
        FlutterSecureStorage.setMockInitialValues({_storageKey: 'old-session'}),
  );

  test('optional enrollment, body rotation, step-up, backup generation and header rotation', () async {
    final server = _Server();
    final repository = CustomerAuthenticatorRepository(
      server.client(),
      server.subject,
      () => server.active,
    );
    expect(await repository.status(), isFalse);
    final setup = await repository.enroll(_password);
    expect(setup.setupKey, _secret);
    expect(setup.recoveryCodes, [_backup]);
    expect(await repository.status(), isFalse);
    await repository.verify('123456');
    expect(await repository.status(), isTrue);
    expect(
      await const FlutterSecureStorage().read(key: _storageKey),
      'body-rotated-session',
    );
    expect(await repository.replaceCodes(_password, '', _backup), [
      'replacement-code1',
    ]);
    await repository.disable(_password, '123456', '');
    expect(await repository.status(), isFalse);
    expect(server.mutations, [
      '/api/auth/two-factor/enable',
      '/api/auth/two-factor/verify-totp',
      '/api/auth/faji/step-up',
      '/api/auth/two-factor/generate-backup-codes',
      '/api/auth/faji/step-up',
      '/api/auth/two-factor/disable',
    ]);
    final saved = await const FlutterSecureStorage().readAll();
    expect(saved, {_storageKey: 'header-rotated-session'});
  });

  test('expired/invalid verification and malformed provisioning never confirm enrollment', () async {
    final server = _Server()..malformed = true;
    final repository = CustomerAuthenticatorRepository(
      server.client(),
      server.subject,
      () => server.active,
    );
    await expectLater(
      repository.enroll(_password),
      throwsA(isA<FajiAuthException>()),
    );
    server.malformed = false;
    await repository.enroll(_password);
    server.invalidCode = true;
    await expectLater(
      repository.verify('123456'),
      throwsA(isA<FajiAuthException>()),
    );
    expect(await repository.status(), isFalse);
    expect(
      await const FlutterSecureStorage().read(key: _storageKey),
      'old-session',
    );
  });

  test('wrong subject, unconfirmed recent proof and background during step-up cannot change MFA', () async {
    final server = _Server()..enabled = true;
    final repository = CustomerAuthenticatorRepository(
      server.client(),
      server.subject,
      () => server.active,
    );
    server.subject = 'customer-b';
    await expectLater(
      repository.disable(_password, '123456', ''),
      throwsA(isA<FajiAuthException>()),
    );
    expect(server.mutations, isEmpty);
    server.subject = 'customer-a';
    server.denyStep = true;
    await expectLater(
      repository.disable(_password, '123456', ''),
      throwsA(isA<FajiAuthException>()),
    );
    expect(server.mutations, ['/api/auth/faji/step-up']);
    server.denyStep = false;
    server.afterStep = () => server.active = false;
    await expectLater(
      repository.replaceCodes(_password, '123456', ''),
      throwsA(isA<FajiAuthException>()),
    );
    expect(server.mutations, [
      '/api/auth/faji/step-up',
      '/api/auth/faji/step-up',
    ]);
    expect(server.enabled, isTrue);
  });

  testWidgets(
    'Customer screen only displays optional setup while active; background clears setup and codes',
    (tester) async {
      final server = _Server();
      final auth = AuthController(BetterAuthRepository(server.client()));
      await auth.restore();
      await tester.pumpWidget(
        AuthScope(
          controller: auth,
          child: const MaterialApp(home: CustomerAuthenticatorScreen()),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Authenticator not enabled'), findsOneWidget);
      expect(find.text('Send phone OTP'), findsNothing);
      await tester.enterText(find.byType(TextField).first, _password);
      await tester.tap(find.text('Enroll authenticator'));
      await tester.pumpAndSettle();
      expect(find.text(_secret), findsOneWidget);
      expect(find.text(_backup), findsOneWidget);
      expect(server.enabled, isFalse);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      await tester.pump();
      expect(find.text(_secret), findsNothing);
      expect(find.text(_backup), findsNothing);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.paused);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      for (var i = 0; i < 10; i++) {
        await tester.pump(const Duration(milliseconds: 100));
      }
      await tester.pumpAndSettle();
      expect(find.text('Authenticator not enabled'), findsOneWidget);
      expect(find.text(_secret), findsNothing);
      expect(find.text(_backup), findsNothing);
      await tester.enterText(find.byType(TextField).first, _password);
      await tester.tap(find.text('Enroll authenticator'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancel enrollment'));
      await tester.pumpAndSettle();
      expect(find.text(_secret), findsNothing);
      expect(find.text(_backup), findsNothing);
      expect(server.mutations, [
        '/api/auth/two-factor/enable',
        '/api/auth/two-factor/enable',
      ]);
      await tester.pumpWidget(const SizedBox.shrink());
      auth.dispose();
    },
  );

  testWidgets(
    'enrollment verifies server state and account switch clears replacement codes',
    (tester) async {
      final server = _Server();
      final auth = AuthController(BetterAuthRepository(server.client()));
      await auth.restore();
      await tester.pumpWidget(
        AuthScope(
          controller: auth,
          child: const MaterialApp(home: CustomerAuthenticatorScreen()),
        ),
      );
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).first, _password);
      await tester.tap(find.text('Enroll authenticator'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('I saved my codes'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).last, '123456');
      await tester.tap(find.text('Verify enrollment'));
      await tester.pumpAndSettle();
      expect(find.text('Authenticator enabled'), findsOneWidget);
      expect(find.text(_secret), findsNothing);
      expect(find.text(_backup), findsNothing);
      await tester.enterText(find.byType(TextField).at(0), _password);
      await tester.enterText(find.byType(TextField).at(1), '123456');
      await tester.tap(find.text('Replace recovery codes'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Continue'));
      await tester.pumpAndSettle();
      expect(find.text('replacement-code1'), findsOneWidget);
      server.subject = 'customer-b';
      await auth.refresh();
      await tester.pumpAndSettle();
      expect(find.text('replacement-code1'), findsNothing);
      await tester.pumpWidget(const SizedBox.shrink());
      auth.dispose();
    },
  );

  testWidgets('cancelling optional removal sends no step-up or disable', (
    tester,
  ) async {
    final server = _Server()..enabled = true;
    final auth = AuthController(BetterAuthRepository(server.client()));
    await auth.restore();
    await tester.pumpWidget(
      AuthScope(
        controller: auth,
        child: const MaterialApp(home: CustomerAuthenticatorScreen()),
      ),
    );
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).at(0), _password);
    await tester.enterText(find.byType(TextField).at(1), '123456');
    await tester.tap(find.text('Disable authenticator'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(server.mutations, isEmpty);
    expect(server.enabled, isTrue);
    await tester.pumpWidget(const SizedBox.shrink());
    auth.dispose();
  });
}

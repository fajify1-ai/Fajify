import 'dart:async';
import 'dart:convert';

import 'package:faji_business/app/business_app.dart';
import 'package:faji_business/core/better_auth_identity_service.dart';
import 'package:faji_business/core/business_api.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/core/services.dart';
import 'package:faji_flutter_core/better_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

const config = BusinessConfig(
  useMocks: false,
  apiBaseUrl: 'https://business-session.example.invalid/api/v1',
  allowedLiveAuthApiOrigin: 'https://business-session.example.invalid',
);
const tokenKey = 'faji.better_auth.https://business-session.example.invalid.session';
const fixtureToken = 'synthetic-business-session-fixture';

class MemoryStorage implements FajiSessionTokenStorage {
  final values = <String, String>{};

  @override
  Future<String?> read(String key) async => values[key];

  @override
  Future<void> write(String key, String value) async {
    values[key] = value;
  }

  @override
  Future<void> delete(String key) async {
    values.remove(key);
  }
}

class Fixture {
  final storage = MemoryStorage();
  final calls = <String>[];
  bool offline = false;
  bool expired = false;

  http.Response json(Object? value, [int status = 200]) =>
      http.Response(jsonEncode(value), status, headers: {'content-type':'application/json'});

  FajiAuthClient client() {
    final transport = MockClient((request) async {
      final path = request.url.path;
      calls.add(path);
      if (offline) throw http.ClientException('Disposable offline fixture');
      if (path == '/api/auth/sign-in/email') {
        return json({'token': fixtureToken});
      }
      expect(request.headers['authorization'], 'Bearer $fixtureToken');
      if (path == '/api/auth/sign-out') return json({'success': true});
      if (expired) return json({'code': 'UNAUTHENTICATED'}, 401);
      if (path == '/api/auth/get-session') return json({'session': {'id': 'test-session'}});
      if (path == '/api/v1/auth/me') {
        return json({'subject': 'local-merchant', 'accountType': 'business', 'roles': ['merchant']});
      }
      throw StateError('Unexpected fixture request: $path');
    });
    addTearDown(transport.close);
    return FajiAuthClient(
      baseUrl: config.apiBaseUrl,
      accountType: 'business',
      tokenStorage: storage,
      client: transport,
    );
  }

  BusinessController controller(FajiAuthClient client, {IdentityService? identity}) {
    final result = BusinessController(
      identity: identity ?? BetterAuthIdentityService(config, client: client),
      repository: BusinessApiRepository(
        BusinessApiClient.withBetterAuth(config, authClient: client),
      ),
    );
    addTearDown(result.dispose);
    return result;
  }
}

class PendingIdentity extends MockIdentityService {
  final future = Completer<BusinessIdentity?>();
  @override
  Future<BusinessIdentity?> restoreSession() => future.future;
}

void main() {
  test('fresh client restores the opaque token after app process recreation', () async {
    final fixture = Fixture();
    final initial = fixture.client();
    await initial.signIn('tester@example.invalid', 'synthetic-password');
    expect(fixture.storage.values[tokenKey], fixtureToken);

    final reopened = fixture.controller(fixture.client());
    await reopened.restoreSession();
    expect(reopened.session, SessionStatus.merchant);
    expect(reopened.account?.subject, 'local-merchant');
    expect(reopened.sessionRestore, SessionRestoreState.idle);
    expect(fixture.calls, ['/api/auth/sign-in/email', '/api/auth/get-session', '/api/v1/auth/me']);
  });

  test('no token is an immediate unauthenticated launch without HTTP', () async {
    final fixture = Fixture();
    final reopened = fixture.controller(fixture.client());
    await reopened.restoreSession();
    expect(reopened.session, SessionStatus.signedOut);
    expect(reopened.sessionRestore, SessionRestoreState.idle);
    expect(fixture.calls, isEmpty);
  });

  test('explicit logout clears local storage and does not restore on restart', () async {
    final fixture = Fixture();
    final initial = fixture.client();
    await initial.signIn('tester@example.invalid', 'synthetic-password');
    final firstApp = fixture.controller(initial);
    await firstApp.restoreSession();
    await firstApp.logout();
    expect(fixture.storage.values, isEmpty);
    expect(fixture.calls.last, '/api/auth/sign-out');

    final count = fixture.calls.length;
    final reopened = fixture.controller(fixture.client());
    await reopened.restoreSession();
    expect(reopened.session, SessionStatus.signedOut);
    expect(fixture.calls, hasLength(count));
  });

  test('expired or revoked server token is deleted rather than retried', () async {
    final fixture = Fixture()..expired = true;
    fixture.storage.values[tokenKey] = fixtureToken;
    final reopened = fixture.controller(fixture.client());
    await reopened.restoreSession();
    expect(reopened.session, SessionStatus.signedOut);
    expect(reopened.sessionRestore, SessionRestoreState.idle);
    expect(fixture.storage.values, isEmpty);
    expect(fixture.calls, ['/api/auth/get-session']);
  });

  test('offline startup cannot open the workspace and retry reuses stored token', () async {
    final fixture = Fixture()..offline = true;
    fixture.storage.values[tokenKey] = fixtureToken;
    final reopened = fixture.controller(fixture.client());
    await reopened.restoreSession();
    expect(reopened.account, isNull);
    expect(reopened.session, SessionStatus.signedOut);
    expect(reopened.sessionRestore, SessionRestoreState.unavailable);
    expect(fixture.storage.values[tokenKey], fixtureToken);

    fixture.offline = false;
    await reopened.restoreSession();
    expect(reopened.session, SessionStatus.merchant);
    expect(reopened.sessionRestore, SessionRestoreState.idle);
    expect(fixture.calls.where((path) => path.contains('sign-in')), isEmpty);
  });

  testWidgets('startup gate is bounded and an unverified deep link stays blocked', (tester) async {
    final fixture = Fixture();
    final identity = PendingIdentity();
    final controller = fixture.controller(fixture.client(), identity: identity);
    await tester.pumpWidget(BusinessApp(
      controller: controller,
      config: config,
      initialLocation: '/orders',
    ));
    await tester.pump();
    expect(find.text('Checking your session'), findsOneWidget);
    expect(find.byType(LinearProgressIndicator), findsOneWidget);
    expect(controller.session, SessionStatus.signedOut);

    await tester.pump(const Duration(seconds: 18));
    await tester.pumpAndSettle();
    expect(find.text('Could not check your session'), findsOneWidget);
    expect(find.widgetWithText(FilledButton, 'Try again'), findsOneWidget);
    expect(controller.session, SessionStatus.signedOut);

    identity.future.complete(const BusinessIdentity(subject: 'late-unverified', roles: {}));
    await tester.pump();
    expect(controller.account, isNull);
    expect(find.text('Could not check your session'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
  });
}

import 'dart:convert';

import 'package:faji_flutter_core/better_auth.dart';
import 'package:faji_business/core/better_auth_identity_service.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/business_api.dart';
import 'package:faji_business/app/business_app.dart';
import 'package:faji_business/features/business_auth_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

const _baseUrl = 'https://api.example.test/api/v1';
const _sessionKey = 'faji.better_auth.https://api.example.test.session';

void main() {
  testWidgets('auth tabs and password visibility work at 320 pixels', (tester) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(320, 600);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    final client = _authClient((_) async => http.Response('{}', 500));
    await tester.pumpWidget(MaterialApp(home: BusinessAuthScreen(
      client: client, onAuthenticated: () {},
    )));
    await tester.pumpAndSettle();
    expect(find.text('Welcome back'), findsOneWidget);
    await tester.tap(find.byTooltip('Show password'));
    await tester.pumpAndSettle();
    expect(find.byTooltip('Hide password'), findsOneWidget);
    await tester.ensureVisible(find.text('Register'));
    await tester.tap(find.text('Register'));
    await tester.pumpAndSettle();
    expect(find.text('Create a Business account'), findsOneWidget);
    expect(find.byKey(const ValueKey('business-auth-confirm-password')), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('registration requires consent and submits Business audience', (
    tester,
  ) async {
    final requests = <http.Request>[];
    final client = _authClient((request) async {
      requests.add(request);
      if (request.url.path == '/api/auth/sign-up/email') {
        return http.Response('{"token":"business-session"}', 200);
      }
      if (request.url.path == '/api/v1/auth/me') {
        return http.Response(jsonEncode(_identity('business')), 200);
      }
      return http.Response('Not found', 404);
    });
    var authenticated = false;

    await tester.pumpWidget(
      MaterialApp(
        home: BusinessAuthScreen(
          client: client,
          initialMode: 'register',
          onAuthenticated: () => authenticated = true,
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('business-auth-name')),
      'Demo Business',
    );
    await tester.enterText(
      find.byKey(const ValueKey('business-auth-email')),
      'owner@example.test',
    );
    await tester.enterText(
      find.byKey(const ValueKey('business-auth-password')),
      'strong-example-password',
    );
    await tester.enterText(
      find.byKey(const ValueKey('business-auth-confirm-password')),
      'strong-example-password',
    );
    await tester.ensureVisible(
      find.byKey(const ValueKey('business-auth-submit')),
    );
    await tester.tap(find.byKey(const ValueKey('business-auth-submit')));
    await tester.pump();

    expect(requests, isEmpty);
    expect(
      find.text('Accept the Terms & Conditions to register.'),
      findsOneWidget,
    );

    await tester.ensureVisible(
      find.byKey(const ValueKey('business-auth-terms')),
    );
    await tester.tap(find.byKey(const ValueKey('business-auth-terms')));
    await tester.pump();
    await tester.ensureVisible(
      find.byKey(const ValueKey('business-auth-submit')),
    );
    await tester.tap(find.byKey(const ValueKey('business-auth-submit')));
    await tester.pumpAndSettle();

    expect(authenticated, isTrue);
    expect(requests, hasLength(2));
    final registration = requests.first;
    expect(registration.method, 'POST');
    expect(registration.url.path, '/api/auth/sign-up/email');
    expect(registration.headers['x-faji-auth-audience'], 'business');
    expect(jsonDecode(registration.body), {
      'name': 'Demo Business',
      'email': 'owner@example.test',
      'password': 'strong-example-password',
      'accountType': 'business',
      'termsAccepted': true,
    });
    final identityRequest = requests.last;
    expect(identityRequest.url.path, '/api/v1/auth/me');
    expect(identityRequest.headers['authorization'], 'Bearer business-session');
    expect(identityRequest.headers['x-faji-auth-audience'], 'business');
    client.client.close();
  });

  for (final step in [5, 7]) {
    testWidgets('restored Business session opens saved step $step', (
      tester,
    ) async {
      Map<String, dynamic>? saved;
      final storage = _MemorySessionTokenStorage()
        ..values[_sessionKey] = 'business-session';
      final client = MockClient((request) async {
        if (request.url.path == '/api/auth/get-session') {
          return http.Response(
            '{"session":{"id":"session-1"},"user":{"id":"business-user","emailVerified":false}}',
            200,
          );
        }
        if (request.url.path == '/api/v1/auth/me') {
          return http.Response(
            jsonEncode({..._identity('business'), 'memberships': []}),
            200,
          );
        }
        if (request.url.path.endsWith('/account/kyc')) {
          return http.Response('{"data":{"status":"pending"}}', 200);
        }
        if (request.url.path.endsWith('/draft/current')) {
          if (request.method == 'PUT') {
            saved = jsonDecode(request.body) as Map<String, dynamic>;
            return http.Response('{"data":{"revision":5}}', 200);
          }
          return http.Response(
            jsonEncode({
              'data': {
                'revision': 4,
                'data': {
                  'step': step,
                  'businessName': 'Draft Kitchen',
                  'fields': jsonEncode({
                    'bizAddr': '12 Test Street',
                    if (step == 7) ...{
                      'latitude': 6.5,
                      'longitude': 3.4,
                      'lga': 'Ikeja',
                      'city': 'Lagos',
                    },
                  }),
                },
              },
            }),
            200,
          );
        }
        throw StateError('Unexpected scoped request: ${request.url.path}');
      });
      const config = BusinessConfig(
        useMocks: false,
        apiBaseUrl: _baseUrl,
        allowedLiveAuthApiOrigin: 'https://api.example.test',
      );
      final auth = FajiAuthClient(
        baseUrl: _baseUrl,
        accountType: 'business',
        tokenStorage: storage,
        client: client,
      );
      final controller = BusinessController(
        identity: BetterAuthIdentityService(config, client: auth),
        repository: BusinessApiRepository(
          BusinessApiClient(
            config,
            accessToken: () async => 'business-session',
            client: client,
          ),
        ),
      );
      await controller.restoreSession();
      await tester.pumpWidget(
        BusinessApp(
          controller: controller,
          config: config,
          initialLocation: '/orders',
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Set up your business'), findsOneWidget);
      if (step == 7) {
        await tester.ensureVisible(find.text('Enter address manually'));
        await tester.tap(find.text('Enter address manually'));
        await tester.pumpAndSettle();
        await tester.enterText(
          find.byKey(const ValueKey('bizAddr')),
          '24 Manual Street',
        );
        await tester.ensureVisible(find.text('Continue'));
        await tester.tap(find.text('Continue'));
        await tester.pumpAndSettle();
        expect(saved?['step'], 8);
        final fields =
            jsonDecode(saved!['fields'] as String) as Map<String, dynamic>;
        expect(fields['bizAddr'], '24 Manual Street');
        expect(fields.containsKey('latitude'), isFalse);
        expect(fields.containsKey('longitude'), isFalse);
        expect(fields['landmark'], '');
        expect(fields['regNum'], '');
      } else {
        expect(find.text('Step 5 of 8 · Business details'), findsOneWidget);
        expect(find.text('Draft Kitchen'), findsOneWidget);
        expect(find.text('Business address'), findsNothing);
      }
      expect(find.text('Dashboard'), findsNothing);
      expect(controller.account?.subject, 'business-user');
      expect(controller.hasBusinessScope, isFalse);
      expect(await controller.advance('foreign-order'), isFalse);
      await tester.pumpWidget(const SizedBox());
      controller.dispose();
      client.close();
    });
  }
  testWidgets('login refuses an identity returned for another account type', (
    tester,
  ) async {
    final requests = <http.Request>[];
    final client = _authClient((request) async {
      requests.add(request);
      if (request.url.path == '/api/auth/sign-in/email') {
        return http.Response('{"token":"business-session"}', 200);
      }
      if (request.url.path == '/api/v1/auth/me') {
        return http.Response(jsonEncode(_identity('customer')), 200);
      }
      return http.Response('Not found', 404);
    });
    var authenticated = false;

    await tester.pumpWidget(
      MaterialApp(
        home: BusinessAuthScreen(
          client: client,
          onAuthenticated: () => authenticated = true,
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.enterText(
      find.byKey(const ValueKey('business-auth-email')),
      'owner@example.test',
    );
    await tester.enterText(
      find.byKey(const ValueKey('business-auth-password')),
      'business-password',
    );
    await tester.ensureVisible(
      find.byKey(const ValueKey('business-auth-submit')),
    );
    await tester.tap(find.byKey(const ValueKey('business-auth-submit')));
    await tester.pumpAndSettle();

    expect(authenticated, isFalse);
    expect(
      find.text(
        'This identity is not a Business account. Use the Customer app instead.',
      ),
      findsOneWidget,
    );
    expect(requests.first.url.path, '/api/auth/sign-in/email');
    expect(requests.first.headers['x-faji-auth-audience'], 'business');
    expect(jsonDecode(requests.first.body), {
      'email': 'owner@example.test',
      'password': 'business-password',
    });
    client.client.close();
  });

  test(
    'session restore and logout use the Business identity and secure token',
    () async {
      final storage = _MemorySessionTokenStorage()
        ..values[_sessionKey] = 'business-session';
      final requests = <http.Request>[];
      final httpClient = MockClient((request) async {
        requests.add(request);
        if (request.url.path == '/api/auth/get-session') {
          return http.Response(
            '{"session":{"id":"session-1"},"user":{"id":"business-user"}}',
            200,
          );
        }
        if (request.url.path == '/api/v1/auth/me') {
          return http.Response(jsonEncode(_identity('business')), 200);
        }
        if (request.url.path == '/api/auth/sign-out') {
          return http.Response('{}', 200);
        }
        return http.Response('Not found', 404);
      });
      final service = BetterAuthIdentityService(
        const BusinessConfig(apiBaseUrl: _baseUrl),
        client: FajiAuthClient(
          baseUrl: _baseUrl,
          accountType: 'business',
          tokenStorage: storage,
          client: httpClient,
        ),
      );

      final identity = await service.restoreSession();

      expect(identity?.subject, 'business-user');
      expect(identity?.canAccessBusiness, isTrue);
      expect(requests[0].url.path, '/api/auth/get-session');
      expect(requests[0].headers['x-faji-auth-audience'], 'business');
      expect(requests[1].url.path, '/api/v1/auth/me');
      expect(requests[1].headers['authorization'], 'Bearer business-session');

      await service.signOut();
      expect(requests.last.url.path, '/api/auth/sign-out');
      expect(requests.last.headers['authorization'], 'Bearer business-session');
      expect(storage.values, isEmpty);
      httpClient.close();
    },
  );

  test('session restore rejects a Customer identity', () async {
    final storage = _MemorySessionTokenStorage()
      ..values[_sessionKey] = 'customer-session';
    final httpClient = MockClient((request) async {
      if (request.url.path == '/api/auth/get-session') {
        return http.Response(
          '{"session":{"id":"session-1"},"user":{"id":"customer-user"}}',
          200,
        );
      }
      if (request.url.path == '/api/v1/auth/me') {
        return http.Response(jsonEncode(_identity('customer')), 200);
      }
      return http.Response('Not found', 404);
    });
    final service = BetterAuthIdentityService(
      const BusinessConfig(apiBaseUrl: _baseUrl),
      client: FajiAuthClient(
        baseUrl: _baseUrl,
        accountType: 'business',
        tokenStorage: storage,
        client: httpClient,
      ),
    );

    await expectLater(
      service.restoreSession(),
      throwsA(isA<IdentityFailure>()),
    );
    httpClient.close();
  });
}

FajiAuthClient _authClient(
  Future<http.Response> Function(http.Request) handler,
) => FajiAuthClient(
  baseUrl: _baseUrl,
  accountType: 'business',
  tokenStorage: _MemorySessionTokenStorage(),
  client: MockClient(handler),
);

Map<String, Object> _identity(String accountType) => {
  'subject': '$accountType-user',
  'accountType': accountType,
  'roles': ['merchant'],
  'memberships': [
    {
      'resourceType': 'business',
      'resourceId': 'business-1',
      'role': 'owner',
      'status': 'approved',
    },
  ],
};

class _MemorySessionTokenStorage implements FajiSessionTokenStorage {
  final Map<String, String> values = {};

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

import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:faji_flutter_core/better_auth.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUp(() => FlutterSecureStorage.setMockInitialValues({}));
  const key = 'faji.better_auth.https://api.example.test.session';
  test('requestData accepts list-shaped API responses', () async {
    final store = const FlutterSecureStorage();
    await store.write(key: key, value: 'opaque-session');
    final auth = FajiAuthClient(
      baseUrl: 'https://api.example.test',
      storage: store,
      client: MockClient((request) async {
        expect(request.headers['authorization'], 'Bearer opaque-session');
        expect(request.headers['x-faji-auth-audience'], 'customer');
        if (request.url.path == '/api/v1/object') {
          return http.Response(
            jsonEncode({'id': 'object'}),
            200,
            headers: {'content-type': 'application/json'},
          );
        }
        return http.Response(
          jsonEncode([
            {'id': 'first'},
            {'id': 'second'},
          ]),
          200,
          headers: {'content-type': 'application/json'},
        );
      }),
    );

    final data = await auth.requestData('/api/v1/list');
    expect(data, isA<List<dynamic>>());
    expect((data as List<dynamic>).length, 2);

    final object = await auth.requestData('/api/v1/object');
    expect(object, {'id': 'object'});
  });
  test(
    'credentials stay in the request and only opaque session token is stored',
    () async {
      final store = const FlutterSecureStorage();
      final auth = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        storage: store,
        client: MockClient((request) async {
          expect(request.url.path, '/api/auth/sign-in/email');
          expect(request.headers.containsKey('authorization'), false);
          expect(request.headers['x-faji-auth-audience'], 'customer');
          expect(jsonDecode(request.body), {
            'email': 'user@example.test',
            'password': 'private-password-123',
          });
          return http.Response(
            jsonEncode({
              'token': 'opaque-session',
              'user': {'id': 'subject'},
            }),
            200,
          );
        }),
      );
      await auth.signIn(' user@example.test ', 'private-password-123');
      expect(await store.readAll(), {key: 'opaque-session'});
    },
  );
  test('Business audience is sent in headers and account type registration body', () async {
    final auth = FajiAuthClient(
      baseUrl: 'https://api.example.test',
      accountType: 'business',
      client: MockClient((request) async {
        expect(request.url.path, '/api/auth/sign-up/email');
        expect(request.headers['x-faji-auth-audience'], 'business');
        expect(jsonDecode(request.body), {
          'name': 'Merchant',
          'email': 'merchant@example.test',
          'password': 'safe-password',
          'accountType': 'business',
        });
        return http.Response(jsonEncode({'token': 'business-session'}), 200);
      }),
    );
    await auth.register('Merchant', 'merchant@example.test', 'safe-password');
  });
  test(
    'restoration validates saved token and drops it on unauthorized response',
    () async {
      final store = const FlutterSecureStorage();
      await store.write(key: key, value: 'expired-session');
      final auth = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        storage: store,
        client: MockClient((request) async {
          expect(request.headers['authorization'], 'Bearer expired-session');
          return http.Response('{}', 401);
        }),
      );
      await expectLater(
        auth.session(),
        throwsA(isA<FajiAuthException>().having(
          (error) => error.kind,
          'kind',
          FajiAuthFailureKind.invalidSession,
        )),
      );
      expect(await store.read(key: key), null);
    },
  );
  test('stale 401 cannot invalidate a newer signed-in session', () async {
    final store = const FlutterSecureStorage();
    await store.write(key: key, value: 'old-session');
    final requestStarted = Completer<void>();
    final staleResponse = Completer<http.Response>();
    final auth = FajiAuthClient(
      baseUrl: 'https://api.example.test',
      storage: store,
      client: MockClient((request) async {
        if (request.url.path == '/api/v1/customer/profile') {
          requestStarted.complete();
          return staleResponse.future;
        }
        if (request.url.path == '/api/auth/sign-in/email') {
          return http.Response(
            jsonEncode({'token': 'new-session'}),
            200,
            headers: {'content-type': 'application/json'},
          );
        }
        throw StateError('Unexpected request path.');
      }),
    );
    final pending = auth.request('/api/v1/customer/profile');
    await requestStarted.future;
    await auth.signIn('new@example.test', 'safe-new-password');
    staleResponse.complete(http.Response(
      jsonEncode({'error': {'code': 'SESSION_EXPIRED'}}),
      401,
      headers: {'content-type': 'application/json'},
    ));
    await expectLater(
      pending,
      throwsA(isA<FajiAuthException>()
          .having((error) => error.kind, 'kind', FajiAuthFailureKind.other)
          .having((error) => error.code, 'code', 'ACCOUNT_CHANGED')),
    );
    expect(await store.read(key: key), 'new-session');
  });
  test('recognized password rejection is invalid credentials',
      () async {
    final auth = FajiAuthClient(
      baseUrl: 'https://api.example.test',
      client: MockClient((request) async {
        expect(request.url.path, '/api/auth/sign-in/email');
        expect(request.headers['authorization'], isNull);
        return http.Response(
          jsonEncode({'code': 'INVALID_EMAIL_OR_PASSWORD', 'message': 'Invalid email or password'}),
          401,
          headers: {'content-type': 'application/json'},
        );
      }),
    );
    await expectLater(
      auth.signIn('person@example.test', 'safe-test-password'),
      throwsA(
        isA<FajiAuthException>()
            .having((error) => error.kind, 'kind',
                FajiAuthFailureKind.invalidCredentials)
            .having((error) => error.message, 'message',
                contains('Email or password is incorrect')),
      ),
    );
  });
  test('account audience rejection is not mislabeled as bad credentials', () async {
    final auth = FajiAuthClient(
      baseUrl: 'https://api.example.test',
      client: MockClient((_) async => http.Response(
            jsonEncode({'code': 'UNAUTHORIZED', 'message': 'Invalid email or password for this experience'}),
            401,
            headers: {'content-type': 'application/json'},
          )),
    );
    await expectLater(
      auth.signIn('person@example.test', 'safe-test-password'),
      throwsA(isA<FajiAuthException>()
          .having((error) => error.kind, 'kind', FajiAuthFailureKind.forbidden)),
    );
  });
  test('unauthenticated 401 on registration is not labeled invalid credentials', () async {
    final auth = FajiAuthClient(
      baseUrl: 'https://api.example.test',
      client: MockClient((request) async {
        expect(request.url.path, '/api/auth/sign-up/email');
        return http.Response(
          jsonEncode({'code': 'UNAUTHORIZED', 'message': 'Registration blocked'}),
          401,
          headers: {'content-type': 'application/json'},
        );
      }),
    );
    await expectLater(
      auth.register('New User', 'new@example.test', 'safe-test-password'),
      throwsA(isA<FajiAuthException>()
          .having((error) => error.kind, 'kind', FajiAuthFailureKind.other)
          .having((error) => error.message, 'message',
              isNot(contains('session is no longer valid')))),
    );
  });
  test('error diagnostics parse non-JSON content type safely and include customer audience', () async {
    final logs = <String>[];
    final originalDebugPrint = debugPrint;
    debugPrint = (String? message, {int? wrapWidth}) {
      if (message != null) logs.add(message);
    };
    try {
      final auth = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        client: MockClient((request) async {
          expect(request.url.path, '/api/auth/sign-up/email');
          expect(request.headers['x-faji-auth-audience'], 'customer');
          return http.Response(
            jsonEncode({
              'code': 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL',
              'requestId': 'req-test-42',
              'message': 'User already exists. Contact: private@example.test',
            }),
            422,
            headers: {'content-type': 'text/plain; charset=utf-8'},
          );
        }),
      );
      await expectLater(
        auth.register('Safe Test', 'private@example.test', 'safe-test-password'),
        throwsA(isA<FajiAuthException>()),
      );
    } finally {
      debugPrint = originalDebugPrint;
    }
    final responseDiagnostic = logs.singleWhere((line) => line.contains('stage=response'));
    expect(responseDiagnostic, contains('contentType=text/plain'));
    expect(responseDiagnostic, contains('backendCode=USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL'));
    expect(responseDiagnostic, contains('requestId=req-test-42'));
    expect(responseDiagnostic, contains('classification=account_already_exists'));
    expect(responseDiagnostic, contains('audience=customer'));
    expect(responseDiagnostic, isNot(contains('private@example.test')));
    expect(responseDiagnostic, isNot(contains('safe-test-password')));
  });
  test(
    'logout removes local token before requesting server revocation',
    () async {
      final store = const FlutterSecureStorage();
      await store.write(key: key, value: 'session');
      final auth = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        storage: store,
        client: MockClient((request) async {
          expect(await store.read(key: key), null);
          expect(request.url.path, '/api/auth/sign-out');
          expect(request.headers['authorization'], 'Bearer session');
          return http.Response('{}', 200);
        }),
      );
      await auth.signOut();
      expect(await store.read(key: key), null);
    },
  );
  test(
    'failed remote logout clears credentials and cannot restore after restart',
    () async {
      final store = const FlutterSecureStorage();
      await store.write(key: key, value: 'session');
      final auth = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        storage: store,
        client: MockClient((request) async => http.Response('{}', 503)),
      );
      final result = await auth.signOutWithResult();
      expect(result.localCredentialsRemoved, true);
      expect(result.restartRestoreBlocked, true);
      expect(result.remoteRevocationConfirmed, false);
      expect(await store.read(key: key), null);

      var requestCount = 0;
      final restarted = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        storage: store,
        client: MockClient((_) async {
          requestCount++;
          return http.Response('{}', 200);
        }),
      );
      expect(await restarted.session(), null);
      expect(requestCount, 0);
    },
  );

  test(
    'shared signOut throws on unconfirmed revocation after local cleanup',
    () async {
      final store = const FlutterSecureStorage();
      await store.write(key: key, value: 'session');
      final auth = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        storage: store,
        client: MockClient((_) async => http.Response('{}', 503)),
      );
      await expectLater(
        auth.signOut(),
        throwsA(
          isA<FajiAuthException>()
              .having(
                (error) => error.signOutResult,
                'logout result',
                isNotNull,
              )
              .having(
                (error) => error.signOutResult!.localCredentialsRemoved,
                'local credentials removed',
                true,
              )
              .having(
                (error) => error.signOutResult!.remoteRevocationConfirmed,
                'remote revocation confirmed',
                false,
              ),
        ),
      );
      expect(await store.read(key: key), null);
    },
  );

  test('failed local deletion leaves a non-secret restore block', () async {
    final tokenStore = _MemoryTokenStorage({'$key': 'session'})
      ..failDelete = true;
    final auth = FajiAuthClient(
      baseUrl: 'https://api.example.test',
      tokenStorage: tokenStore,
      client: MockClient((request) async {
        expect(request.url.path, '/api/auth/sign-out');
        expect(request.headers['authorization'], 'Bearer session');
        return http.Response('{}', 200);
      }),
    );
    final result = await auth.signOutWithResult();
    expect(result.localCredentialsRemoved, false);
    expect(result.restartRestoreBlocked, true);
    expect(result.remoteRevocationConfirmed, true);
    expect(tokenStore.values['$key'], 'session');

    tokenStore.failDelete = false;
    var requestCount = 0;
    final restarted = FajiAuthClient(
      baseUrl: 'https://api.example.test',
      tokenStorage: tokenStore,
      client: MockClient((_) async {
        requestCount++;
        return http.Response('{}', 200);
      }),
    );
    expect(await restarted.session(), null);
    expect(requestCount, 0);
    expect(tokenStore.values, isEmpty);
  });

  test('double secure-storage failure cannot guarantee restart logout',
      () async {
    final tokenStore = _MemoryTokenStorage({'$key': 'session'})
      ..failWrite = true
      ..failDelete = true;
    final auth = FajiAuthClient(
      baseUrl: 'https://api.example.test',
      tokenStorage: tokenStore,
      client: MockClient((_) async => http.Response('{}', 503)),
    );

    final result = await auth.signOutWithResult();

    expect(result.localCredentialsRemoved, false);
    expect(result.restartRestoreBlocked, false);
    expect(result.remoteRevocationConfirmed, false);
    expect(tokenStore.values[key], 'session');
  });

  test(
    'storage read failure denies restoration without an API request',
    () async {
      final tokenStore = _MemoryTokenStorage({'$key': 'session'})
        ..failRead = true;
      var requestCount = 0;
      final auth = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        tokenStorage: tokenStore,
        client: MockClient((_) async {
          requestCount++;
          return http.Response('{}', 200);
        }),
      );
      await expectLater(
        auth.session(),
        throwsA(
          isA<FajiAuthException>().having(
            (error) => error.kind,
            'kind',
            FajiAuthFailureKind.storage,
          ),
        ),
      );
      expect(requestCount, 0);
    },
  );

  test('session token rotation is saved securely', () async {
    final store = const FlutterSecureStorage();
    await store.write(key: key, value: 'old-token');
    final auth = FajiAuthClient(
      baseUrl: 'https://api.example.test',
      storage: store,
      client: MockClient((request) async {
        expect(request.headers['authorization'], 'Bearer old-token');
        return http.Response('{}', 200, headers: {'set-auth-token': 'rotated'});
      }),
    );
    await auth.session();
    expect(await store.read(key: key), 'rotated');
  });

  test(
    'stale refresh rotation cannot overwrite logout or a later sign-in',
    () async {
      final store = const FlutterSecureStorage();
      await store.write(key: key, value: 'old-token');
      final refreshResponse = Completer<http.Response>();
      final auth = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        storage: store,
        client: MockClient((request) async {
          if (request.url.path.endsWith('/get-session')) {
            return refreshResponse.future;
          }
          if (request.url.path.endsWith('/sign-out'))
            return http.Response('{}', 200);
          if (request.url.path.endsWith('/sign-in/email')) {
            return http.Response(jsonEncode({'token': 'new-token'}), 200);
          }
          throw StateError('Unexpected request');
        }),
      );
      final refresh = auth.session();
      await Future<void>.delayed(Duration.zero);
      final logout = auth.signOutWithResult();
      final logoutResult = await logout;
      expect(logoutResult.remoteRevocationConfirmed, true);
      await auth.signIn('user@example.test', 'safe-test-password');
      refreshResponse.complete(
        http.Response('{}', 200, headers: {'set-auth-token': 'stale-rotation'}),
      );
      await refresh;
      expect(await store.read(key: key), 'new-token');
    },
  );
  test(
      'password reset sends token and new password without creating a local session',
      () async {
    final store = const FlutterSecureStorage();
    final auth = FajiAuthClient(
      baseUrl: 'https://api.example.test',
      storage: store,
      client: MockClient((request) async {
        expect(request.url.path, '/api/auth/reset-password');
        expect(jsonDecode(request.body), {
          'token': 'single-use-token',
          'newPassword': 'new-password-123',
        });
        return http.Response('{}', 200);
      }),
    );
    await auth.reset('single-use-token', 'new-password-123');
    expect(await store.readAll(), isEmpty);
  });
  test('native authentication rejects insecure remote endpoints', () {
    expect(
      () => FajiAuthClient(baseUrl: 'http://api.example.test'),
      throwsA(isA<FajiAuthException>()),
    );
  });
  test(
      'MFA challenge stays in memory until successful verification; old session is removed',
      () async {
    const store = FlutterSecureStorage();
    await store.write(key: key, value: 'old-session');
    final auth = FajiAuthClient(
      baseUrl: 'https://api.example.test',
      storage: store,
      client: MockClient((request) async {
        if (request.url.path == '/api/auth/sign-in/email')
          return http.Response(
            jsonEncode({'twoFactorRedirect': true}),
            200,
            headers: {
              'set-cookie':
                  'better-auth.two_factor=challenge; HttpOnly; Secure; SameSite=Lax',
            },
          );
        expect(request.url.path, '/api/auth/two-factor/verify-totp');
        expect(request.headers['cookie'], 'better-auth.two_factor=challenge');
        expect(request.headers['authorization'], null);
        return http.Response(jsonEncode({'token': 'new-session'}), 200);
      }),
    );
    await expectLater(
      auth.signIn('user@example.test', 'password'),
      throwsA(
        isA<FajiAuthException>().having(
          (e) => e.mfaRequired,
          'mfaRequired',
          true,
        ),
      ),
    );
    expect(auth.challengePending, true);
    expect(await store.readAll(), isEmpty);
    await auth.verifyMfa('123456');
    expect(auth.challengePending, false);
    expect(await store.read(key: key), 'new-session');
  });
  test(
    'expired get-session response drops saved token without granting access',
    () async {
      const store = FlutterSecureStorage();
      await store.write(key: key, value: 'expired');
      final auth = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        storage: store,
        client: MockClient((_) async => http.Response('null', 200)),
      );
      expect(await auth.session(), null);
      expect(await store.readAll(), isEmpty);
    },
  );
  test(
    'transport failure preserves a session for a later restore attempt',
    () async {
      const store = FlutterSecureStorage();
      await store.write(key: key, value: 'valid');
      final auth = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        storage: store,
        client: MockClient(
          (_) async => throw http.ClientException('network unavailable'),
        ),
      );
      await expectLater(
        auth.session(),
        throwsA(
          isA<FajiAuthException>().having(
            (error) => error.kind,
            'kind',
            FajiAuthFailureKind.network,
          ),
        ),
      );
      expect(await store.read(key: key), 'valid');
    },
  );
}

class _MemoryTokenStorage implements FajiSessionTokenStorage {
  _MemoryTokenStorage([Map<String, String>? initial])
      : values = Map<String, String>.of(initial ?? const {});

  final Map<String, String> values;
  bool failRead = false;
  bool failWrite = false;
  bool failDelete = false;

  @override
  Future<String?> read(String key) async {
    if (failRead) throw StateError('private storage failure');
    return values[key];
  }

  @override
  Future<void> write(String key, String value) async {
    if (failWrite) throw StateError('private storage failure');
    values[key] = value;
  }

  @override
  Future<void> delete(String key) async {
    if (failDelete) throw StateError('private storage failure');
    values.remove(key);
  }
}

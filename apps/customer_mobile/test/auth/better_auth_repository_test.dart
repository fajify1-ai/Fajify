import 'dart:async';
import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:faji_flutter_core/better_auth.dart';
import 'package:faji_app/features/auth/data/better_auth_repository.dart';
import 'package:faji_app/features/auth/domain/auth_repository.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  test('optional backup challenge validates the new Customer identity, and switching accounts clears old proof', () async {
    FlutterSecureStorage.setMockInitialValues({});
    var attempts = 0;
    var factorCalls = 0;
    final repository = BetterAuthRepository(
      FajiAuthClient(
        baseUrl: 'https://api.example.test',
        client: MockClient((request) async {
          switch (request.url.path) {
            case '/api/auth/sign-in/email':
              attempts++;
              return http.Response(
                jsonEncode({'twoFactorRedirect': true}),
                200,
                headers: {
                  'set-cookie':
                      'better-auth.two_factor=challenge-$attempts; HttpOnly; Secure; SameSite=Lax',
                },
              );
            case '/api/auth/two-factor/verify-backup-code':
              factorCalls++;
              expect(
                request.headers['cookie'],
                'better-auth.two_factor=challenge-2',
              );
              expect(request.headers['authorization'], isNull);
              expect(jsonDecode(request.body), {
                'code': 'backup-fixture',
                'trustDevice': false,
              });
              return http.Response(jsonEncode({'token': 'fresh-session'}), 200);
            case '/api/auth/get-session':
              expect(request.headers['authorization'], 'Bearer fresh-session');
              return http.Response(
                jsonEncode({
                  'user': {'id': 'new-account', 'emailVerified': true},
                  'session': {
                    'expiresAt': DateTime.now()
                        .add(const Duration(hours: 1))
                        .toUtc()
                        .toIso8601String(),
                  },
                }),
                200,
              );
            case '/api/v1/auth/me':
              return http.Response(
                jsonEncode({
                  'subject': 'new-account',
                  'accountType': 'customer',
                  'roles': ['customer'],
                }),
                200,
              );
            default:
              throw StateError('Unexpected request');
          }
        }),
      ),
    );
    await expectLater(
      repository.signIn('old@example.test', 'test-password'),
      throwsA(isA<AuthFailure>()),
    );
    expect(repository.challengePending, isTrue);
    expect(await repository.restoreSession(), isNull);
    repository.cancelSecondFactor();
    await expectLater(
      repository.verifySecondFactor('backup-fixture', backup: true),
      throwsA(isA<AuthFailure>()),
    );
    expect(factorCalls, 0);
    await expectLater(
      repository.signIn('new@example.test', 'test-password'),
      throwsA(isA<AuthFailure>()),
    );
    final session = await repository.verifySecondFactor(
      'backup-fixture',
      backup: true,
    );
    expect(session.subject, 'new-account');
    expect(session.emailVerified, isTrue);
    expect(session.customerAccess, isTrue);
    expect(repository.challengePending, isFalse);
    expect(factorCalls, 1);
  });

  test(
    'expired server challenge never stores a token or grants Customer access',
    () async {
      FlutterSecureStorage.setMockInitialValues({});
      var calls = 0;
      final repository = BetterAuthRepository(
        FajiAuthClient(
          baseUrl: 'https://api.example.test',
          client: MockClient((request) async {
            if (request.url.path == '/api/auth/sign-in/email') {
              return http.Response(
                jsonEncode({'twoFactorRedirect': true}),
                200,
                headers: {
                  'set-cookie': 'better-auth.two_factor=expired; HttpOnly; Secure; SameSite=Lax',
                },
              );
            }
            expect(request.url.path, '/api/auth/two-factor/verify-totp');
            calls++;
            return http.Response(
              jsonEncode({'code': 'INVALID_TWO_FACTOR_COOKIE'}),
              400,
            );
          }),
        ),
      );
      await expectLater(
        repository.signIn('customer@example.test', 'test-password'),
        throwsA(isA<AuthFailure>()),
      );
      await expectLater(
        repository.verifySecondFactor('123456'),
        throwsA(isA<AuthFailure>()),
      );
      expect(await repository.restoreSession(), isNull);
      repository.cancelSecondFactor();
      expect(repository.challengePending, isFalse);
      await expectLater(
        repository.verifySecondFactor('123456'),
        throwsA(isA<AuthFailure>()),
      );
      expect(calls, 1);
      expect(await const FlutterSecureStorage().readAll(), isEmpty);
    },
  );

  test(
    'Customer repository preserves invalid credential classification',
    () async {
      FlutterSecureStorage.setMockInitialValues({});
      final repository = BetterAuthRepository(
        FajiAuthClient(
          baseUrl: 'https://api.example.test',
          client: MockClient((request) async {
            expect(request.url.path, '/api/auth/sign-in/email');
            return http.Response(
              jsonEncode({
                'code': 'INVALID_EMAIL_OR_PASSWORD',
                'message': 'Invalid email or password',
              }),
              401,
              headers: {'content-type': 'application/json'},
            );
          }),
        ),
      );
      await expectLater(
        repository.signIn('person@example.test', 'safe-test-password'),
        throwsA(
          isA<AuthFailure>().having(
            (failure) => failure.code,
            'code',
            AuthErrorCode.invalidCredentials,
          ),
        ),
      );
    },
  );
  test('native registration normalizes form profile and verifies backend access before opening home', () async {
    FlutterSecureStorage.setMockInitialValues({});
    final paths = <String>[];
    final client = FajiAuthClient(
      baseUrl: 'https://api.example.test',
      client: MockClient((request) async {
        paths.add(request.url.path);
        switch (request.url.path) {
          case '/api/auth/sign-up/email':
            final body = jsonDecode(request.body) as Map<String, dynamic>;
            expect(body.keys.toSet(), {
              'name',
              'email',
              'password',
              'accountType',
              'username',
              'phoneNumber',
              'dateOfBirth',
              'homeAddress',
              'termsAccepted',
            });
            expect(body['accountType'], 'customer');
            expect(body['phoneNumber'], '+2348012345678');
            expect(body['dateOfBirth'], '1998-01-02');
            expect(body['termsAccepted'], true);
            expect(body['username'], 'ada');
            expect(body['homeAddress'], 'Test address');
            expect(body['email'], 'ada@example.test');
            expect(body.containsKey('confirmPassword'), isFalse);
            expect(body.containsKey('roles'), isFalse);
            return http.Response(jsonEncode({'token': 'opaque-session'}), 200);
          case '/api/auth/get-session':
            expect(request.headers['authorization'], 'Bearer opaque-session');
            return http.Response(
              jsonEncode({
                'user': {'id': 'subject', 'emailVerified': false},
                'session': {
                  'expiresAt': DateTime.now()
                      .add(const Duration(days: 7))
                      .toUtc()
                      .toIso8601String(),
                },
              }),
              200,
            );
          case '/api/v1/auth/me':
            expect(request.headers['authorization'], 'Bearer opaque-session');
            return http.Response(
              jsonEncode({
                'subject': 'subject',
                'accountType': 'customer',
                'roles': ['customer'],
              }),
              200,
            );
          default:
            throw StateError('Unexpected request');
        }
      }),
    );
    final session = await BetterAuthRepository(client).register(
      const LegacyRegistration(
        email: 'ada@example.test',
        password: 'test-password-123',
        fullName: 'Ada Okafor',
        username: ' ada ',
        phone: '08012345678',
        dateOfBirth: '02/01/1998',
        homeAddress: ' Test address ',
        termsAccepted: true,
      ),
    );
    expect(session.subject, 'subject');
    expect(session.customerAccess, true);
    expect(paths, [
      '/api/auth/sign-up/email',
      '/api/auth/get-session',
      '/api/v1/auth/me',
    ]);
  });

  test('optional profile fields are omitted and registration without session stays denied', () async {
    FlutterSecureStorage.setMockInitialValues({});
    final paths = <String>[];
    final client = FajiAuthClient(
      baseUrl: 'https://api.example.test',
      client: MockClient((request) async {
        paths.add(request.url.path);
        if (request.url.path == '/api/auth/sign-up/email') {
          final body = jsonDecode(request.body) as Map<String, dynamic>;
          expect(body.keys.toSet(), {
            'name',
            'email',
            'password',
            'accountType',
            'termsAccepted',
          });
          expect(body['accountType'], 'customer');
          expect(body['termsAccepted'], isTrue);
          expect(body.containsKey('confirmPassword'), isFalse);
          expect(body.containsKey('roles'), isFalse);
          return http.Response(jsonEncode({'token': 'opaque-session'}), 200);
        }
        if (request.url.path == '/api/auth/get-session') {
          return http.Response('null', 200);
        }
        throw StateError('Unexpected request');
      }),
    );

    await expectLater(
      BetterAuthRepository(client).register(
        const LegacyRegistration(
          email: 'ada@example.test',
          password: 'test-password-123',
          fullName: 'Ada Okafor',
          username: '',
          phone: '',
          dateOfBirth: '',
          homeAddress: '',
          termsAccepted: true,
        ),
      ),
      throwsA(
        isA<AuthFailure>()
            .having(
              (failure) => failure.code,
              'code',
              AuthErrorCode.operationFailed,
            )
            .having(
              (failure) => failure.message,
              'message',
              contains('sign-in session'),
            ),
      ),
    );
    expect(paths, ['/api/auth/sign-up/email', '/api/auth/get-session']);
  });

  test(
    'Customer repository rejects a client configured for Business audience',
    () {
      final client = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        accountType: 'business',
      );
      expect(() => BetterAuthRepository(client), throwsArgumentError);
    },
  );

  test(
    'Business identity restored into Customer context is revoked and denied',
    () async {
      FlutterSecureStorage.setMockInitialValues({
        'faji.better_auth.https://api.example.test.session': 'business-session',
      });
      final paths = <String>[];
      final client = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        accountType: 'customer',
        client: MockClient((request) async {
          paths.add(request.url.path);
          expect(request.headers['x-faji-auth-audience'], 'customer');
          switch (request.url.path) {
            case '/api/auth/get-session':
              return http.Response(
                jsonEncode({
                  'user': {'id': 'business-subject'},
                  'session': {
                    'expiresAt': DateTime.now()
                        .add(const Duration(hours: 1))
                        .toUtc()
                        .toIso8601String(),
                  },
                }),
                200,
              );
            case '/api/v1/auth/me':
              return http.Response(
                jsonEncode({
                  'subject': 'business-subject',
                  'accountType': 'business',
                  'roles': ['merchant'],
                }),
                200,
              );
            case '/api/auth/sign-out':
              expect(
                request.headers['authorization'],
                'Bearer business-session',
              );
              return http.Response('{}', 200);
            default:
              throw StateError('Unexpected request ${request.url.path}');
          }
        }),
      );
      await expectLater(
        BetterAuthRepository(client).restoreSession(),
        throwsA(
          isA<AuthFailure>().having(
            (failure) => failure.code,
            'code',
            AuthErrorCode.accessDenied,
          ),
        ),
      );
      expect(paths, [
        '/api/auth/get-session',
        '/api/v1/auth/me',
        '/api/auth/sign-out',
      ]);
      expect(
        await const FlutterSecureStorage().read(
          key: 'faji.better_auth.https://api.example.test.session',
        ),
        isNull,
      );
    },
  );

  test('suspended identity response denies restored Customer access', () async {
    FlutterSecureStorage.setMockInitialValues({
      'faji.better_auth.https://api.example.test.session': 'opaque-session',
    });
    final client = FajiAuthClient(
      baseUrl: 'https://api.example.test',
      client: MockClient((request) async {
        if (request.url.path == '/api/auth/get-session') {
          return http.Response(
            jsonEncode({
              'user': {'id': 'suspended-subject'},
              'session': {
                'expiresAt': DateTime.now()
                    .add(const Duration(hours: 1))
                    .toUtc()
                    .toIso8601String(),
              },
            }),
            200,
          );
        }
        if (request.url.path == '/api/v1/auth/me') {
          return http.Response('{}', 403);
        }
        throw StateError('Unexpected request');
      }),
    );
    await expectLater(
      BetterAuthRepository(client).restoreSession(),
      throwsA(
        isA<AuthFailure>().having(
          (failure) => failure.code,
          'code',
          AuthErrorCode.accessDenied,
        ),
      ),
    );
    expect(
      await const FlutterSecureStorage().read(
        key: 'faji.better_auth.https://api.example.test.session',
      ),
      'opaque-session',
    );
  });

  test(
    'unsupported profile values are rejected before the registration request',
    () async {
      FlutterSecureStorage.setMockInitialValues({});
      var requests = 0;
      final client = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        client: MockClient((_) async {
          requests++;
          throw StateError('Request must not be sent');
        }),
      );
      await expectLater(
        BetterAuthRepository(client).register(
          const LegacyRegistration(
            email: 'ada@example.test',
            password: 'test-password-123',
            fullName: 'Ada Okafor',
            username: 'invalid username',
            phone: 'not a number',
            dateOfBirth: '31/02/1998',
            homeAddress: 'x',
            termsAccepted: true,
          ),
        ),
        throwsA(
          isA<AuthFailure>().having(
            (failure) => failure.code,
            'code',
            AuthErrorCode.invalidInput,
          ),
        ),
      );
      expect(requests, 0);
    },
  );

  test(
    'registration rate limits and provider diagnostics are safely mapped',
    () async {
      FlutterSecureStorage.setMockInitialValues({});
      final limitedClient = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        client: MockClient(
          (_) async => http.Response(
            jsonEncode({'message': 'private provider response'}),
            429,
          ),
        ),
      );
      await expectLater(
        BetterAuthRepository(limitedClient).register(_registration()),
        throwsA(
          isA<AuthFailure>()
              .having(
                (failure) => failure.code,
                'code',
                AuthErrorCode.rateLimited,
              )
              .having(
                (failure) => failure.message,
                'message',
                contains('wait'),
              ),
        ),
      );

      FlutterSecureStorage.setMockInitialValues({});
      final invalidClient = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        client: MockClient(
          (_) async => http.Response(
            jsonEncode({'message': 'database host and SQL details'}),
            400,
          ),
        ),
      );
      await expectLater(
        BetterAuthRepository(invalidClient).register(_registration()),
        throwsA(
          isA<AuthFailure>()
              .having(
                (failure) => failure.code,
                'code',
                AuthErrorCode.operationFailed,
              )
              .having(
                (failure) => failure.message,
                'message',
                isNot(contains('database')),
              ),
        ),
      );

      FlutterSecureStorage.setMockInitialValues({});
      final unavailableClient = FajiAuthClient(
        baseUrl: 'https://api.example.test',
        client: MockClient(
          (_) async => throw TimeoutException('private timeout details'),
        ),
      );
      await expectLater(
        BetterAuthRepository(unavailableClient).register(_registration()),
        throwsA(
          isA<AuthFailure>()
              .having((failure) => failure.code, 'code', AuthErrorCode.network)
              .having(
                (failure) => failure.message,
                'message',
                isNot(contains('private')),
              ),
        ),
      );
    },
  );
}

LegacyRegistration _registration() => const LegacyRegistration(
  email: 'ada@example.test',
  password: 'test-password-123',
  fullName: 'Ada Okafor',
  username: '',
  phone: '',
  dateOfBirth: '',
  homeAddress: '',
  termsAccepted: true,
);

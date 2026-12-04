import 'dart:convert';

import 'package:faji_app/features/profile/data/customer_profile_repository.dart';
import 'package:faji_flutter_core/better_auth.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  const tokenKey = 'faji.better_auth.https://api.example.test.session';
  const subject = 'subject-a';
  const profile = {
    'displayName': 'Ada Okafor',
    'createdAt': '2024-06-12T10:00:00.000Z',
  };

  setUp(() => FlutterSecureStorage.setMockInitialValues({}));

  Future<FajiAuthClient> clientWith(MockClient client) async {
    final storage = const FlutterSecureStorage();
    await storage.write(key: tokenKey, value: 'opaque-customer-session');
    return FajiAuthClient(
      baseUrl: 'https://api.example.test',
      storage: storage,
      client: client,
    );
  }

  http.Response sessionResponse() => http.Response(
    jsonEncode({
      'user': {'id': subject, 'email': 'ada@example.test'},
      'session': {'expiresAt': '2027-01-01T00:00:00.000Z'},
    }),
    200,
  );

  http.Response accessResponse([List<String> roles = const ['customer']]) =>
      http.Response(jsonEncode({'subject': subject, 'roles': roles}), 200);

  test(
    'GET loads only the authenticated profile and parses exact API fields',
    () async {
      final requests = <http.Request>[];
      final client = await clientWith(
        MockClient((request) async {
          requests.add(request);
          if (request.url.path == '/api/auth/get-session') {
            return sessionResponse();
          }
          if (request.url.path == '/api/v1/auth/me') {
            return accessResponse();
          }
          expect(request.url.path, '/api/v1/customer/profile');
          expect(request.method, 'GET');
          expect(
            request.headers['authorization'],
            'Bearer opaque-customer-session',
          );
          return http.Response(jsonEncode(profile), 200);
        }),
      );

      final result = await BetterAuthCustomerProfileRepository(client)
          .load(expectedSubject: subject);

      expect(result.displayName, 'Ada Okafor');
      expect(result.createdAt, DateTime.parse(profile['createdAt']!));
      expect(result.email, 'ada@example.test');
      expect(requests.map((request) => request.url.path), [
        '/api/auth/get-session',
        '/api/v1/auth/me',
        '/api/v1/customer/profile',
      ]);
    },
  );

  test(
    'PATCH sends only displayName and returns backend-confirmed profile',
    () async {
      final updated = {
        'displayName': 'Ada A. Okafor',
        'createdAt': profile['createdAt'],
      };
      final client = await clientWith(
        MockClient((request) async {
          if (request.url.path == '/api/auth/get-session') {
            return sessionResponse();
          }
          if (request.url.path == '/api/v1/auth/me') {
            return accessResponse();
          }
          expect(request.url.path, '/api/v1/customer/profile');
          expect(request.method, 'PATCH');
          expect(
            request.headers['authorization'],
            'Bearer opaque-customer-session',
          );
          expect(jsonDecode(request.body), {'displayName': 'Ada A. Okafor'});
          return http.Response(jsonEncode(updated), 200);
        }),
      );

      final result = await BetterAuthCustomerProfileRepository(client)
          .updateDisplayName(
            expectedSubject: subject,
            displayName: 'Ada A. Okafor',
          );
      expect(result.displayName, 'Ada A. Okafor');
    },
  );

  test(
    'client refuses profile calls when the Better Auth identity changed',
    () async {
      final client = await clientWith(
        MockClient((request) async {
          expect(request.url.path, '/api/auth/get-session');
          return http.Response(
            jsonEncode({
              'user': {'id': 'subject-b'},
              'session': {},
            }),
            200,
          );
        }),
      );

      await expectLater(
        BetterAuthCustomerProfileRepository(client)
            .load(expectedSubject: subject),
        throwsA(
          isA<FajiAuthException>().having(
            (error) => error.kind,
            'kind',
            FajiAuthFailureKind.invalidSession,
          ),
        ),
      );
    },
  );

  test('client refuses profile calls for a non-Customer role', () async {
    var profileRequested = false;
    final client = await clientWith(
      MockClient((request) async {
        if (request.url.path == '/api/auth/get-session') {
          return sessionResponse();
        }
        if (request.url.path == '/api/v1/auth/me') {
          return accessResponse(['business']);
        }
        profileRequested = true;
        return http.Response(jsonEncode(profile), 200);
      }),
    );
    await expectLater(
      BetterAuthCustomerProfileRepository(client)
          .load(expectedSubject: subject),
      throwsA(
        isA<FajiAuthException>().having(
          (error) => error.kind,
          'kind',
          FajiAuthFailureKind.forbidden,
        ),
      ),
    );
    expect(profileRequested, isFalse);
  });

  test('unauthorized and forbidden profile responses stay typed', () async {
    for (final (status, kind) in [
      (401, FajiAuthFailureKind.invalidSession),
      (403, FajiAuthFailureKind.forbidden),
      (422, FajiAuthFailureKind.validation),
      (503, FajiAuthFailureKind.unavailable),
    ]) {
      final client = await clientWith(
        MockClient((request) async {
          if (request.url.path == '/api/auth/get-session') {
            return sessionResponse();
          }
          if (request.url.path == '/api/v1/auth/me') {
            return accessResponse();
          }
          return http.Response('{}', status);
        }),
      );
      await expectLater(
        BetterAuthCustomerProfileRepository(client)
            .load(expectedSubject: subject),
        throwsA(
          isA<FajiAuthException>().having((error) => error.kind, 'kind', kind),
        ),
      );
    }
  });

  test('malformed profile response is not accepted as account data', () async {
    final client = await clientWith(
      MockClient((request) async {
        if (request.url.path == '/api/auth/get-session') {
          return sessionResponse();
        }
        if (request.url.path == '/api/v1/auth/me') {
          return accessResponse();
        }
        return http.Response('{"displayName":"Ada"}', 200);
      }),
    );
    await expectLater(
      BetterAuthCustomerProfileRepository(client)
          .load(expectedSubject: subject),
      throwsA(
        isA<FajiAuthException>().having(
          (error) => error.kind,
          'kind',
          FajiAuthFailureKind.invalidResponse,
        ),
      ),
    );
  });

  test(
    'malformed JSON and network failures are reported without raw data',
    () async {
      final malformed = await clientWith(
        MockClient((request) async {
          if (request.url.path == '/api/auth/get-session') {
            return sessionResponse();
          }
          if (request.url.path == '/api/v1/auth/me') {
            return accessResponse();
          }
          return http.Response('not-json', 200);
        }),
      );
      await expectLater(
        BetterAuthCustomerProfileRepository(malformed)
            .load(expectedSubject: subject),
        throwsA(
          isA<FajiAuthException>().having(
            (error) => error.kind,
            'kind',
            FajiAuthFailureKind.invalidResponse,
          ),
        ),
      );

      final offline = await clientWith(
        MockClient((request) async {
          if (request.url.path == '/api/auth/get-session') {
            return sessionResponse();
          }
          if (request.url.path == '/api/v1/auth/me') {
            return accessResponse();
          }
          throw http.ClientException('private transport details');
        }),
      );
      await expectLater(
        BetterAuthCustomerProfileRepository(offline)
            .load(expectedSubject: subject),
        throwsA(
          isA<FajiAuthException>().having(
            (error) => error.kind,
            'kind',
            FajiAuthFailureKind.network,
          ),
        ),
      );
    },
  );
}

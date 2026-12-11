import 'dart:async';
import 'dart:convert';

import 'package:faji_app/core/customer_api/customer_api.dart';
import 'package:faji_flutter_core/better_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

const _tokenKey = 'faji.better_auth.https://api.example.test.session';

class _MemoryTokens implements FajiSessionTokenStorage {
  final values = <String, String>{_tokenKey: 'opaque-session-secret'};
  @override
  Future<void> delete(String key) async => values.remove(key);
  @override
  Future<String?> read(String key) async => values[key];
  @override
  Future<void> write(String key, String value) async => values[key] = value;
}

CustomerApiClient _api(
  Future<http.Response> Function(http.Request) handler, {
  CustomerSessionExpired? onSessionExpired,
  CustomerAccountIdentity? accountIdentity,
  Duration timeout = const Duration(seconds: 3),
}) {
  return CustomerApiClient(
    authClient: FajiAuthClient(
      baseUrl: 'https://api.example.test',
      tokenStorage: _MemoryTokens(),
      client: MockClient(handler),
    ),
    timeout: timeout,
    onSessionExpired: onSessionExpired,
    accountIdentity: accountIdentity,
  );
}

Map<String, dynamic> _object(Object? value) => value! as Map<String, dynamic>;

void main() {
  group('CustomerApiClient', () {
    test(
      'uses secure Better Auth credentials, exact API prefix and unwraps data',
      () async {
        final api = _api((request) async {
          expect(request.url.path, '/api/v1/customer/profile');
          expect(
            request.headers['authorization'],
            'Bearer opaque-session-secret',
          );
          expect(request.headers['x-faji-auth-audience'], 'customer');
          return http.Response(
            jsonEncode({
              'data': {'id': 'live-id'},
              'meta': {},
            }),
            200,
            headers: {'content-type': 'application/json'},
          );
        });
        final result = await api.get([
          'api',
          'v1',
          'customer',
          'profile',
        ], decode: _object);
        expect(result['id'], 'live-id');
      },
    );

    test(
      'supports GET, POST, PUT, PATCH and DELETE with JSON and query encoding',
      () async {
        final calls = <String>[];
        final api = _api((request) async {
          calls.add(
            '${request.method} ${request.url.path}?${request.url.query}',
          );
          if (request.method != 'GET') {
            expect(jsonDecode(request.body), {'name': 'Ada'});
          }
          return http.Response(
            '{}',
            200,
            headers: {'content-type': 'application/json'},
          );
        });
        const decode = _object;
        await api.get(
          ['customer', 'things'],
          queryParameters: {'q': 'a b', 'limit': '10'},
          decode: decode,
        );
        await api.post(
          ['customer', 'things'],
          body: {'name': 'Ada'},
          decode: decode,
        );
        await api.put(
          ['customer', 'things', 'resource'],
          body: {'name': 'Ada'},
          decode: decode,
        );
        await api.patch(
          ['customer', 'things', 'resource'],
          body: {'name': 'Ada'},
          decode: decode,
        );
        await api.delete(
          ['customer', 'things', 'resource'],
          body: {'name': 'Ada'},
          decode: decode,
        );
        expect(calls.map((call) => call.split(' ').first), [
          'GET',
          'POST',
          'PUT',
          'PATCH',
          'DELETE',
        ]);
        expect(calls.first, contains('q=a+b'));
      },
    );

    test('accepts empty responses through a nullable decoder', () async {
      final api = _api((_) async => http.Response('', 204));
      expect(
        await api.delete<String?>([
          'customer',
          'resource',
        ], decode: (_) => null),
        isNull,
      );
    });

    test('maps malformed JSON and invalid schemas to safe errors', () async {
      final malformed = _api(
        (_) async => http.Response(
          '{oops',
          200,
          headers: {'content-type': 'application/json'},
        ),
      );
      await expectLater(
        malformed.get(['customer', 'x'], decode: _object),
        throwsA(
          isA<CustomerApiError>().having(
            (e) => e.kind,
            'kind',
            CustomerApiErrorKind.invalidResponse,
          ),
        ),
      );
      final invalidSchema = _api(
        (_) async => http.Response(
          '[]',
          200,
          headers: {'content-type': 'application/json'},
        ),
      );
      await expectLater(
        invalidSchema.get(['customer', 'x'], decode: _object),
        throwsA(
          isA<CustomerApiError>().having(
            (e) => e.kind,
            'kind',
            CustomerApiErrorKind.invalidResponse,
          ),
        ),
      );
      final unsupported = _api(
        (_) async => http.Response(
          '{"id":"one"}',
          200,
          headers: {'content-type': 'text/plain'},
        ),
      );
      await expectLater(
        unsupported.get(['customer', 'x'], decode: _object),
        throwsA(
          isA<CustomerApiError>().having(
            (e) => e.kind,
            'kind',
            CustomerApiErrorKind.invalidResponse,
          ),
        ),
      );
    });

    test('handles expired session and signals auth boundary on 401', () async {
      var expired = 0;
      final api = _api(
        (_) async => http.Response(
          jsonEncode({
            'error': {
              'code': 'SESSION_EXPIRED',
              'message': 'secret detail',
              'requestId': 'req-1',
            },
          }),
          401,
          headers: {'content-type': 'application/json'},
        ),
        onSessionExpired: () => expired++,
      );
      await expectLater(
        api.get(['customer', 'profile'], decode: _object),
        throwsA(
          isA<CustomerApiError>()
              .having(
                (e) => e.kind,
                'kind',
                CustomerApiErrorKind.authenticationRequired,
              )
              .having((e) => e.code, 'code', 'SESSION_EXPIRED')
              .having((e) => e.requestId, 'requestId', 'req-1')
              .having((e) => e.message, 'message', isNot(contains('secret'))),
        ),
      );
      expect(expired, 1);
    });

    test('maps 403 without treating it as expiration', () async {
      var expired = false;
      final api = _api(
        (_) async => http.Response('{}', 403),
        onSessionExpired: () => expired = true,
      );
      await expectLater(
        api.get(['customer', 'profile'], decode: _object),
        throwsA(
          isA<CustomerApiError>().having(
            (e) => e.kind,
            'kind',
            CustomerApiErrorKind.accessDenied,
          ),
        ),
      );
      expect(expired, isFalse);
    });

    test(
      'maps not found, conflict, validation, rate limit and service errors',
      () async {
        for (final entry in {
          404: CustomerApiErrorKind.notFound,
          409: CustomerApiErrorKind.conflict,
          422: CustomerApiErrorKind.validation,
          429: CustomerApiErrorKind.rateLimited,
          503: CustomerApiErrorKind.unavailable,
          500: CustomerApiErrorKind.server,
        }.entries) {
          final api = _api((_) async => http.Response('{}', entry.key));
          await expectLater(
            api.get(['customer', 'x'], decode: _object),
            throwsA(
              isA<CustomerApiError>().having(
                (e) => e.kind,
                'kind',
                entry.value,
              ),
            ),
          );
        }
      },
    );

    test('maps network failures and timeout', () async {
      final offline = _api(
        (_) async => throw http.ClientException('secret host info'),
      );
      await expectLater(
        offline.get(['customer', 'x'], decode: _object),
        throwsA(
          isA<CustomerApiError>().having(
            (e) => e.kind,
            'kind',
            CustomerApiErrorKind.network,
          ),
        ),
      );
      final slow = _api((_) async {
        await Completer<http.Response>().future;
        return http.Response('{}', 200);
      }, timeout: const Duration(milliseconds: 20));
      await expectLater(
        slow.get(['customer', 'x'], decode: _object),
        throwsA(
          isA<CustomerApiError>().having(
            (e) => e.kind,
            'kind',
            CustomerApiErrorKind.timeout,
          ),
        ),
      );
    });

    test('diagnostics redact query values', () async {
      final originalDebugPrint = debugPrint;
      final diagnostics = <String>[];
      debugPrint = (message, {wrapWidth}) {
        if (message != null) diagnostics.add(message);
      };
      try {
        final api = _api(
          (_) async => http.Response(
            '{}',
            200,
            headers: {'content-type': 'application/json'},
          ),
        );
        await api.get(
          ['customer', 'search'],
          queryParameters: {'email': 'sensitive@example.test'},
          decode: _object,
        );
      } finally {
        debugPrint = originalDebugPrint;
      }
      expect(diagnostics.join('\n'), isNot(contains('sensitive@example.test')));
    });

    test('single-flights same keyed writes and rejects key reuse with changed payload', () async {
      var calls = 0;
      final gate = Completer<http.Response>();
      final api = _api((_) {
        calls++;
        return gate.future;
      });
      final first = api.post(
        ['customer', 'orders'],
        body: {'amount': 10},
        requestKey: 'request_key_1',
        decode: _object,
      );
      final second = api.post(
        ['customer', 'orders'],
        body: {'amount': 10},
        requestKey: 'request_key_1',
        decode: _object,
      );
      await Future<void>.delayed(Duration.zero);
      expect(calls, 1);
      await expectLater(
        api.post(
          ['customer', 'orders'],
          body: {'amount': 11},
          requestKey: 'request_key_1',
          decode: _object,
        ),
        throwsA(
          isA<CustomerApiError>().having(
            (e) => e.kind,
            'kind',
            CustomerApiErrorKind.conflict,
          ),
        ),
      );
      gate.complete(
        http.Response(
          '{"id":"order"}',
          201,
          headers: {'content-type': 'application/json'},
        ),
      );
      expect((await first)['id'], 'order');
      expect((await second)['id'], 'order');
    });

    test(
      'keeps a timed out write single-flighted until its transport settles',
      () async {
        var calls = 0;
        final gate = Completer<http.Response>();
        final api = _api((_) {
          calls++;
          return gate.future;
        }, timeout: const Duration(milliseconds: 20));
        final first = api.post(
          ['customer', 'orders'],
          body: {'amount': 10},
          requestKey: 'request_key_2',
          decode: _object,
        );
        await expectLater(
          first,
          throwsA(
            isA<CustomerApiError>().having(
              (error) => error.kind,
              'kind',
              CustomerApiErrorKind.timeout,
            ),
          ),
        );
        await expectLater(
          api.post(
            ['customer', 'orders'],
            body: {'amount': 10},
            requestKey: 'request_key_2',
            decode: _object,
          ),
          throwsA(
            isA<CustomerApiError>().having(
              (error) => error.kind,
              'kind',
              CustomerApiErrorKind.timeout,
            ),
          ),
        );
        expect(calls, 1);
        gate.complete(
          http.Response(
            '{"id":"order"}',
            201,
            headers: {'content-type': 'application/json'},
          ),
        );
        await Future<void>.delayed(Duration.zero);
      },
    );

    test('isolates keyed writes by account and operation identity', () async {
      var calls = 0;
      final responses = List.generate(3, (_) => Completer<http.Response>());
      final identities = [
        'customer-a',
        'customer-b',
        'customer-a',
        'customer-a',
        'customer-b',
        'customer-a',
      ];
      var identityIndex = 0;
      final api = _api((_) {
        final index = calls++;
        return responses[index].future;
      }, accountIdentity: () async => identities[identityIndex++]);
      final body = {'availabilityId': 'live-slot'};
      final customerAOrder = api.post(
        ['customer', 'orders'],
        body: body,
        requestKey: 'shared_key_1',
        decode: _object,
      );
      final customerBOrder = api.post(
        ['customer', 'orders'],
        body: body,
        requestKey: 'shared_key_1',
        decode: _object,
      );
      final customerAReservation = api.post(
        ['customer', 'reservations'],
        body: body,
        requestKey: 'shared_key_1',
        decode: _object,
      );
      await Future<void>.delayed(Duration.zero);
      expect(calls, 3);
      for (final response in responses) {
        response.complete(
          http.Response(
            '{"id":"live-result"}',
            201,
            headers: {'content-type': 'application/json'},
          ),
        );
      }
      expect((await customerAOrder)['id'], 'live-result');
      expect((await customerBOrder)['id'], 'live-result');
      expect((await customerAReservation)['id'], 'live-result');
      expect(identityIndex, 6);
    });

    test('rejects demo paths and customer audience mismatch', () {
      expect(
        () =>
            _api((_) async => http.Response('{}', 200))
                .uri(['customer', 'demo-order']),
        throwsArgumentError,
      );
      expect(
        () => CustomerApiClient(
          authClient: FajiAuthClient(
            baseUrl: 'https://api.example.test',
            accountType: 'business',
            tokenStorage: _MemoryTokens(),
          ),
        ),
        throwsA(isA<CustomerApiError>()),
      );
    });

    test(
      'rejects demo resource IDs and local fixture objects in payloads',
      () async {
        final api = _api(
          (_) async => http.Response(
            '{}',
            200,
            headers: {'content-type': 'application/json'},
          ),
        );
        await expectLater(
          api.post(
            ['customer', 'orders'],
            body: {'branchId': 'demo-branch', 'items': const []},
            requestKey: 'request_key_3',
            decode: _object,
          ),
          throwsArgumentError,
        );
        await expectLater(
          api.post(
            ['customer', 'orders'],
            body: {'isPlaceholder': true},
            requestKey: 'request_key_4',
            decode: _object,
          ),
          throwsArgumentError,
        );
      },
    );

    test(
      'prevents a response from crossing a changed account identity',
      () async {
        var identityCalls = 0;
        final api = _api(
          (_) async => http.Response(
            '{"id":"previous-account"}',
            200,
            headers: {'content-type': 'application/json'},
          ),
          accountIdentity: () async =>
              ++identityCalls == 1 ? 'customer-a' : 'customer-b',
        );
        await expectLater(
          api.get(['customer', 'profile'], decode: _object),
          throwsA(
            isA<CustomerApiError>().having(
              (e) => e.kind,
              'kind',
              CustomerApiErrorKind.authenticationRequired,
            ),
          ),
        );
      },
    );
  });

  group('Customer API contract utilities', () {
    test('validates live IDs, UUIDs and creates valid request keys', () {
      expect(isUuid('550e8400-e29b-41d4-a716-446655440000'), isTrue);
      expect(isUuid('demo-123'), isFalse);
      expect(() => requireLiveId('demo-item'), throwsArgumentError);
      expect(
        validateRequestKey(createRequestKey()),
        matches(RegExp(r'^[A-Za-z0-9_-]{8,100}$')),
      );
    });

    test(
      'decodes pages, removes duplicates and rejects non-advancing offsets',
      () {
        final page = decodeCustomerPage<Map<String, dynamic>>(
          {
            'items': [
              {'id': 'a'},
              {'id': 'a'},
              {'id': 'b'},
            ],
            'nextOffset': 2,
          },
          (value) => value! as Map<String, dynamic>,
          requestedOffset: 0,
          idOf: (item) => item['id'] as String,
        );
        expect(page.items, hasLength(2));
        expect(page.nextOffset, 2);
        expect(
          () => decodeCustomerPage<Object>(
            {'items': [], 'nextOffset': 0},
            (value) => value!,
            requestedOffset: 0,
          ),
          throwsFormatException,
        );
      },
    );

    test('preserves minor-unit precision and timezone offsets', () {
      final amount =
          MinorAmount.parse('9007199254740993', 'NGN') +
          MinorAmount.parse('2', 'NGN');
      expect(amount.minor, BigInt.parse('9007199254740995'));
      expect(() => amount + MinorAmount.parse(1, 'USD'), throwsArgumentError);
      expect(
        parseApiDateTime('2026-12-11T10:00:00+01:00'),
        DateTime.utc(2026, 12, 11, 9),
      );
      expect(
        () => parseApiDateTime('2026-12-11 10:00:00'),
        throwsFormatException,
      );
      expect(requireCurrencyCode('NGN'), 'NGN');
      expect(() => requireCurrencyCode('naira'), throwsFormatException);
    });
  });
}

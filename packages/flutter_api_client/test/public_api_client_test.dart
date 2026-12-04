import 'dart:io';

import 'package:faji_flutter_api_client/faji_flutter_api_client.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

void main() {
  test('constructs versioned URI once with encoded path and query', () async {
    late http.Request captured;
    final client = PublicApiClient(
      baseUrl: 'https://api.fajify.com/api/v1',
      client: MockClient((request) async {
        captured = request;
        return http.Response('{}', 200,
            headers: {'content-type': 'application/json'});
      }),
    );

    await client.getJson(
      ['api', 'v1', 'discovery', 'venues', 'id/with space'],
      queryParameters: {'q': 'fish & chips', 'location': 'Lekki/Phase 1'},
    );

    expect(captured.url.path, '/api/v1/discovery/venues/id%2Fwith%20space');
    expect(captured.url.queryParameters, {
      'q': 'fish & chips',
      'location': 'Lekki/Phase 1',
    });
    expect(captured.followRedirects, isFalse);
    expect(captured.headers['accept'], 'application/json');
    expect(captured.headers.keys, isNot(contains('authorization')));
    expect(captured.headers.keys, isNot(contains('cookie')));
  });

  test('decodes successful JSON and accepts vendor JSON content type',
      () async {
    final client = PublicApiClient(
      baseUrl: 'https://api.fajify.com',
      client: MockClient((_) async => http.Response(
            '{"items":[]}',
            200,
            headers: {'content-type': 'application/vnd.fajify+json'},
          )),
    );
    expect(await client.getJson(['discovery', 'venues']), {'items': []});
  });

  test('maps structured HTTP failures without exposing response body',
      () async {
    final client = PublicApiClient(
      baseUrl: 'https://api.fajify.com',
      client: MockClient((_) async => http.Response(
            '{"error":{"code":"NOT_FOUND","message":"private detail","requestId":"req-123"}}',
            404,
            headers: {'content-type': 'application/json'},
          )),
    );
    try {
      await client.getJson(['discovery', 'venues', 'id']);
      fail('Expected ApiFailure');
    } on ApiFailure catch (error) {
      expect(error.kind, ApiFailureKind.http);
      expect(error.statusCode, 404);
      expect(error.code, 'NOT_FOUND');
      expect(error.requestId, 'req-123');
      expect(error.toString(), isNot(contains('private detail')));
    }
  });

  test('distinguishes rate limits and blocks redirects', () async {
    final rateLimited = PublicApiClient(
      baseUrl: 'https://api.fajify.com',
      client: MockClient((_) async => http.Response(
            '{"error":{"code":"RATE_LIMITED"}}',
            429,
            headers: {'content-type': 'application/json'},
          )),
    );
    await expectLater(
      rateLimited.getJson(['discovery', 'categories']),
      throwsA(isA<ApiFailure>()
          .having((error) => error.kind, 'kind', ApiFailureKind.rateLimited)),
    );
    final redirect = PublicApiClient(
      baseUrl: 'https://api.fajify.com',
      client: MockClient((_) async => http.Response('', 302)),
    );
    await expectLater(
      redirect.getJson(['discovery', 'categories']),
      throwsA(isA<ApiFailure>()
          .having((error) => error.kind, 'kind', ApiFailureKind.redirect)),
    );
  });

  test('reports unsupported content type and malformed JSON', () async {
    for (final response in [
      http.Response('<html/>', 200, headers: {'content-type': 'text/html'}),
      http.Response('{not json}', 200,
          headers: {'content-type': 'application/json'}),
    ]) {
      final client = PublicApiClient(
        baseUrl: 'https://api.fajify.com',
        client: MockClient((_) async => response),
      );
      await expectLater(
        client.getJson(['discovery', 'categories']),
        throwsA(isA<ApiFailure>().having(
            (error) => error.kind, 'kind', ApiFailureKind.invalidResponse)),
      );
    }
  });

  test('maps timeout, network, and TLS failures', () async {
    final timeout = PublicApiClient(
      baseUrl: 'https://api.fajify.com',
      timeout: const Duration(milliseconds: 5),
      client: MockClient((_) async {
        await Future<void>.delayed(const Duration(milliseconds: 40));
        return http.Response('{}', 200,
            headers: {'content-type': 'application/json'});
      }),
    );
    await expectLater(
      timeout.getJson(['discovery', 'categories']),
      throwsA(isA<ApiFailure>()
          .having((error) => error.kind, 'kind', ApiFailureKind.timeout)),
    );

    for (final record in [
      (SocketException('offline'), ApiFailureKind.network),
      (HandshakeException('certificate validation failed'), ApiFailureKind.tls),
    ]) {
      final client = PublicApiClient(
        baseUrl: 'https://api.fajify.com',
        client: MockClient((_) async => throw record.$1),
      );
      await expectLater(
        client.getJson(['discovery', 'categories']),
        throwsA(
          isA<ApiFailure>().having(
            (error) => error.kind,
            'kind',
            record.$2,
          ),
        ),
      );
    }
  });

  test('rejects unsafe base URLs and permits explicit local development HTTP',
      () {
    expect(
      () => PublicApiClient(baseUrl: 'http://api.fajify.com'),
      throwsA(isA<ApiFailure>()),
    );
    expect(
      PublicApiClient(baseUrl: 'http://10.0.2.2:3000', debugMode: true)
          .uri(['discovery', 'categories']).scheme,
      'http',
    );
  });
}

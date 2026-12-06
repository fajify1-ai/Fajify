import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;

enum ApiFailureKind {
  configuration,
  timeout,
  network,
  tls,
  http,
  rateLimited,
  unavailable,
  invalidResponse,
  redirect,
}

/// A sanitized, machine-readable API failure. Raw response bodies are omitted.
class ApiFailure implements Exception {
  const ApiFailure(
    this.kind, {
    required this.message,
    this.statusCode,
    this.code,
    this.requestId,
  });

  final ApiFailureKind kind;
  final String message;
  final int? statusCode;
  final String? code;
  final String? requestId;

  @override
  String toString() => 'ApiFailure($kind, ${statusCode ?? 'no status'})';
}

/// Public read-only JSON transport. It never attaches cookies or auth tokens.
class PublicApiClient {
  PublicApiClient({
    required String baseUrl,
    http.Client? client,
    this.timeout = const Duration(seconds: 15),
    bool? debugMode,
  }) : _client = client ?? http.Client() {
    final parsed = Uri.tryParse(baseUrl.trim());
    if (parsed == null ||
        parsed.host.isEmpty ||
        parsed.userInfo.isNotEmpty ||
        parsed.hasQuery ||
        parsed.hasFragment ||
        (parsed.path.isNotEmpty &&
            parsed.path != '/' &&
            parsed.path != '/api/v1') ||
        (parsed.scheme != 'https' &&
            !((debugMode ?? kDebugMode) &&
                parsed.scheme == 'http' &&
                const {'localhost', '127.0.0.1', '10.0.2.2'}.contains(
                  parsed.host,
                )))) {
      throw const ApiFailure(
        ApiFailureKind.configuration,
        message: 'A valid HTTPS API_BASE_URL is required.',
      );
    }
    _origin = Uri(
        scheme: parsed.scheme,
        host: parsed.host,
        port: parsed.hasPort ? parsed.port : null);
  }

  final http.Client _client;
  final Duration timeout;
  late final Uri _origin;

  Uri uri(
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
  }) {
    if (pathSegments.any(
        (segment) => segment.isEmpty || segment == '.' || segment == '..')) {
      throw ArgumentError.value(pathSegments, 'pathSegments');
    }
    final prefix = <String>['api', 'v1'];
    final relative = pathSegments
        .where((segment) => segment.isNotEmpty)
        .toList(growable: false);
    // Callers pass endpoint segments without the API version prefix. Accept
    // an accidental leading prefix once, so the final URI can never duplicate it.
    final segments =
        relative.length >= 2 && relative[0] == 'api' && relative[1] == 'v1'
            ? relative.sublist(2)
            : relative;
    return _origin.replace(
      pathSegments: [...prefix, ...segments],
      queryParameters: queryParameters.isEmpty ? null : queryParameters,
    );
  }

  Future<Object?> getJson(
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
  }) async {
    final requestUri = uri(pathSegments, queryParameters: queryParameters);
    try {
      return await _getJson(requestUri).timeout(timeout);
    } on ApiFailure {
      rethrow;
    } on TimeoutException {
      throw const ApiFailure(
        ApiFailureKind.timeout,
        message: 'The discovery request timed out.',
      );
    } on HandshakeException {
      throw const ApiFailure(
        ApiFailureKind.tls,
        message: 'A secure connection to discovery could not be verified.',
      );
    } on SocketException {
      throw const ApiFailure(
        ApiFailureKind.network,
        message: 'Discovery could not connect to the network.',
      );
    } on http.ClientException {
      throw const ApiFailure(
        ApiFailureKind.network,
        message: 'Discovery could not connect to the network.',
      );
    } on TlsException {
      throw const ApiFailure(
        ApiFailureKind.tls,
        message: 'A secure connection to discovery could not be verified.',
      );
    }
  }

  Future<Object?> _getJson(Uri requestUri) async {
    final request = http.Request('GET', requestUri)
      ..followRedirects = false
      ..headers['Accept'] = 'application/json';
    final streamed = await _client.send(request);
    final response = await http.Response.fromStream(streamed);
    if (response.statusCode >= 300 && response.statusCode < 400) {
      throw ApiFailure(
        ApiFailureKind.redirect,
        message: 'The API returned a redirect; it was not followed.',
        statusCode: response.statusCode,
      );
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw _httpFailure(response);
    }
    final contentType = response.headers['content-type']?.toLowerCase() ?? '';
    if (!contentType.contains('application/json') &&
        !contentType.contains('+json')) {
      throw ApiFailure(
        ApiFailureKind.invalidResponse,
        message: 'The API returned an unsupported response format.',
        statusCode: response.statusCode,
        code: 'UNSUPPORTED_CONTENT_TYPE',
      );
    }
    try {
      return jsonDecode(utf8.decode(response.bodyBytes));
    } on FormatException {
      throw ApiFailure(
        ApiFailureKind.invalidResponse,
        message: 'The API returned malformed JSON.',
        statusCode: response.statusCode,
        code: 'MALFORMED_JSON',
      );
    }
  }

  ApiFailure _httpFailure(http.Response response) {
    String? code;
    String? requestId;
    if ((response.headers['content-type'] ?? '')
        .toLowerCase()
        .contains('json')) {
      try {
        final decoded = jsonDecode(utf8.decode(response.bodyBytes));
        if (decoded is Map && decoded['error'] is Map) {
          final error = decoded['error'] as Map;
          code = error['code'] is String ? error['code'] as String : null;
          requestId = error['requestId'] is String
              ? error['requestId'] as String
              : null;
        }
      } on FormatException {
        // Status is still actionable even if the error body is malformed.
      }
    }
    final kind = response.statusCode == 429
        ? ApiFailureKind.rateLimited
        : response.statusCode == 503 || response.statusCode >= 500
            ? ApiFailureKind.unavailable
            : ApiFailureKind.http;
    return ApiFailure(
      kind,
      message: switch (kind) {
        ApiFailureKind.rateLimited => 'Discovery is temporarily rate limited.',
        ApiFailureKind.unavailable => 'Discovery is temporarily unavailable.',
        _ => 'Discovery request failed.',
      },
      statusCode: response.statusCode,
      code: code,
      requestId: requestId,
    );
  }

  void close() => _client.close();
}

import 'dart:async';
import 'dart:convert';

import 'package:faji_flutter_core/better_auth.dart';

import 'customer_api_error.dart';
import 'customer_api_models.dart';

typedef CustomerJsonDecoder<T> = T Function(Object? json);
typedef CustomerSessionExpired = void Function();
typedef CustomerAccountIdentity = Future<String?> Function();

/// Minimal seam for injecting authenticated Customer transport into feature
/// repositories and other worktrees.
abstract interface class AuthenticatedCustomerTransport {
  Future<T> request<T>(
    String method,
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  });
}

/// Authenticated, injectable transport for Customer feature repositories.
/// Credentials remain owned by [FajiAuthClient]; this class never reads or
/// stores a bearer token. Writes are sent once and are never automatically
/// retried.
class CustomerApiClient implements AuthenticatedCustomerTransport {
  CustomerApiClient({
    required FajiAuthClient authClient,
    this.timeout = const Duration(seconds: 15),
    this.onSessionExpired,
    this.accountIdentity,
  }) : _auth = authClient {
    if (_auth.accountType != 'customer') {
      throw const CustomerApiError(
        CustomerApiErrorKind.configuration,
        message: 'Customer API requires a Customer account session.',
      );
    }
    if (timeout <= Duration.zero || timeout > const Duration(seconds: 15)) {
      throw ArgumentError.value(
        timeout,
        'timeout',
        'Must be between 0 and 15 seconds.',
      );
    }
  }

  final FajiAuthClient _auth;
  final Duration timeout;
  final CustomerSessionExpired? onSessionExpired;

  /// Optional identity guard. When supplied, the signed-in subject is checked
  /// before and after each request so an old response cannot cross accounts.
  final CustomerAccountIdentity? accountIdentity;

  final Map<String, ({String fingerprint, Future<Object?> future})> _writes =
      {};

  Uri uri(
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
  }) {
    if (pathSegments.isEmpty ||
        pathSegments.any(
          (segment) =>
              segment.isEmpty ||
              segment == '.' ||
              segment == '..' ||
              segment.toLowerCase().startsWith('demo-') ||
              segment.toLowerCase().startsWith('mock-') ||
              segment.toLowerCase().startsWith('fixture-') ||
              segment.toLowerCase().startsWith('sample-') ||
              segment.toLowerCase().startsWith('simulated-') ||
              segment.toLowerCase().startsWith('local-'),
        )) {
      throw ArgumentError.value(
        pathSegments,
        'pathSegments',
        'Invalid live API path.',
      );
    }
    final segments =
        pathSegments.length >= 2 &&
            pathSegments[0] == 'api' &&
            pathSegments[1] == 'v1'
        ? pathSegments.sublist(2)
        : pathSegments;
    if (segments.isEmpty) {
      throw ArgumentError.value(pathSegments, 'pathSegments');
    }
    return _auth.base.replace(
      pathSegments: ['api', 'v1', ...segments],
      queryParameters: queryParameters.isEmpty ? null : queryParameters,
    );
  }

  Future<T> get<T>(
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    required CustomerJsonDecoder<T> decode,
  }) => request(
    'GET',
    pathSegments,
    queryParameters: queryParameters,
    decode: decode,
  );

  Future<T> post<T>(
    List<String> pathSegments, {
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) => request(
    'POST',
    pathSegments,
    body: body,
    requestKey: requestKey,
    decode: decode,
  );

  Future<T> put<T>(
    List<String> pathSegments, {
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) => request(
    'PUT',
    pathSegments,
    body: body,
    requestKey: requestKey,
    decode: decode,
  );

  Future<T> patch<T>(
    List<String> pathSegments, {
    Map<String, dynamic>? body,
    required CustomerJsonDecoder<T> decode,
  }) => request('PATCH', pathSegments, body: body, decode: decode);

  Future<T> delete<T>(
    List<String> pathSegments, {
    Map<String, dynamic>? body,
    required CustomerJsonDecoder<T> decode,
  }) => request('DELETE', pathSegments, body: body, decode: decode);

  /// `requestKey` follows the backend's established JSON body contract. It is
  /// only accepted for POST/PUT and the request is single-flighted locally for
  /// that method, path and key. Reusing a key with changed input is rejected.
  @override
  Future<T> request<T>(
    String method,
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    const methods = {'GET', 'POST', 'PUT', 'PATCH', 'DELETE'};
    if (!methods.contains(method)) throw ArgumentError.value(method, 'method');
    ensureLiveRequestBody(body);
    if (requestKey != null) {
      if (method != 'POST' && method != 'PUT') {
        throw ArgumentError(
          'Request keys are only supported for POST and PUT.',
        );
      }
      if (!RegExp(r'^[A-Za-z0-9_-]{8,100}$').hasMatch(requestKey)) {
        throw ArgumentError.value(requestKey, 'requestKey');
      }
      if (body == null ||
          (body.containsKey('requestKey') &&
              body['requestKey'] != requestKey)) {
        throw ArgumentError(
          'A matching JSON request body is required with requestKey.',
        );
      }
      body = {...body, 'requestKey': requestKey};
    }
    final requestUri = uri(pathSegments, queryParameters: queryParameters);
    final identity = accountIdentity == null ? null : await accountIdentity!();
    if (identity == null && accountIdentity != null) {
      throw const CustomerApiError(
        CustomerApiErrorKind.authenticationRequired,
        message: 'Your session is no longer valid. Please sign in again.',
      );
    }
    final scopedKey = requestKey == null
        ? null
        : '$identity $method ${requestUri.toString()} $requestKey';
    final fingerprint = jsonEncode(body);
    if (scopedKey != null) {
      final previous = _writes[scopedKey];
      if (previous != null) {
        if (previous.fingerprint != fingerprint) {
          throw const CustomerApiError(
            CustomerApiErrorKind.conflict,
            message:
                'This request key was already used with different details.',
          );
        }
        try {
          final raw = await previous.future.timeout(timeout);
          if (accountIdentity != null && await accountIdentity!() != identity) {
            throw const CustomerApiError(
              CustomerApiErrorKind.authenticationRequired,
              message: 'The signed-in account changed. Reload and try again.',
            );
          }
          return decode(raw);
        } on TimeoutException {
          throw const CustomerApiError(
            CustomerApiErrorKind.timeout,
            message:
                'The request timed out. Check your connection and try again.',
          );
        }
      }
    }
    final rawFuture = _send(method, requestUri, body);
    if (scopedKey != null) {
      _writes[scopedKey] = (fingerprint: fingerprint, future: rawFuture);
      rawFuture.then<void>(
        (_) => _removeWrite(scopedKey, rawFuture),
        onError: (Object _, StackTrace _) => _removeWrite(scopedKey, rawFuture),
      );
    }
    try {
      final raw = await rawFuture.timeout(timeout);
      if (accountIdentity != null && await accountIdentity!() != identity) {
        throw const CustomerApiError(
          CustomerApiErrorKind.authenticationRequired,
          message: 'The signed-in account changed. Reload and try again.',
        );
      }
      return decode(raw);
    } on CustomerApiError {
      rethrow;
    } on FormatException {
      throw const CustomerApiError(
        CustomerApiErrorKind.invalidResponse,
        message:
            'The service returned an unexpected response. Please try again.',
      );
    } on TimeoutException {
      throw const CustomerApiError(
        CustomerApiErrorKind.timeout,
        message: 'The request timed out. Check your connection and try again.',
      );
    }
  }

  void _removeWrite(String? key, Future<Object?> future) {
    if (key != null && identical(_writes[key]?.future, future)) {
      _writes.remove(key);
    }
  }

  Future<Object?> _send(
    String method,
    Uri uri,
    Map<String, dynamic>? body,
  ) async {
    try {
      final response = await _auth.request(
        uri.toString(),
        method: method,
        body: body,
        requireCurrentSession: true,
      );
      if (response == null) return null;
      if (response.containsKey('data') &&
          (response.keys.toSet().difference({
            'data',
            'meta',
            'requestId',
          }).isEmpty)) {
        return response['data'];
      }
      return response;
    } on FajiAuthException catch (error) {
      final mapped = _mapAuthError(error);
      if (mapped.kind == CustomerApiErrorKind.authenticationRequired &&
          mapped.code != 'ACCOUNT_CHANGED' &&
          mapped.code != 'SESSION_CHANGED') {
        onSessionExpired?.call();
      }
      throw mapped;
    }
  }

  CustomerApiError _mapAuthError(FajiAuthException error) {
    final status = error.statusCode;
    final kind =
        error.code == 'ACCOUNT_CHANGED' || error.code == 'SESSION_CHANGED'
        ? CustomerApiErrorKind.authenticationRequired
        : status == 401 || error.kind == FajiAuthFailureKind.invalidSession
        ? CustomerApiErrorKind.authenticationRequired
        : status == 403 || error.kind == FajiAuthFailureKind.forbidden
        ? CustomerApiErrorKind.accessDenied
        : status == 400 ||
              status == 422 ||
              error.kind == FajiAuthFailureKind.validation
        ? CustomerApiErrorKind.validation
        : status == 404
        ? CustomerApiErrorKind.notFound
        : status == 409
        ? CustomerApiErrorKind.conflict
        : status == 429 || error.kind == FajiAuthFailureKind.rateLimited
        ? CustomerApiErrorKind.rateLimited
        : error.isTimeout
        ? CustomerApiErrorKind.timeout
        : error.kind == FajiAuthFailureKind.network
        ? CustomerApiErrorKind.network
        : error.kind == FajiAuthFailureKind.invalidResponse
        ? CustomerApiErrorKind.invalidResponse
        : status == 503
        ? CustomerApiErrorKind.unavailable
        : status != null && status >= 500
        ? CustomerApiErrorKind.server
        : error.kind == FajiAuthFailureKind.unavailable
        ? CustomerApiErrorKind.unavailable
        : CustomerApiErrorKind.unknown;
    return CustomerApiError(
      kind,
      message: _message(kind),
      statusCode: status,
      code: error.code,
      requestId: error.requestId,
    );
  }

  static String _message(CustomerApiErrorKind kind) => switch (kind) {
    CustomerApiErrorKind.authenticationRequired =>
      'Your session is no longer valid. Please sign in again.',
    CustomerApiErrorKind.accessDenied =>
      'This account cannot access this resource.',
    CustomerApiErrorKind.validation => 'Check the information and try again.',
    CustomerApiErrorKind.notFound => 'This item could not be found.',
    CustomerApiErrorKind.conflict =>
      'This request conflicts with the current account state.',
    CustomerApiErrorKind.rateLimited =>
      'Too many requests. Please wait and try again.',
    CustomerApiErrorKind.network =>
      'Could not connect to the service. Check your connection.',
    CustomerApiErrorKind.timeout =>
      'The request timed out. Check your connection and try again.',
    CustomerApiErrorKind.invalidResponse =>
      'The service returned an unexpected response. Please try again.',
    CustomerApiErrorKind.unavailable =>
      'The service is temporarily unavailable. Please try again later.',
    CustomerApiErrorKind.server =>
      'The service could not complete the request. Please try again later.',
    CustomerApiErrorKind.configuration => 'Customer API is not configured.',
    CustomerApiErrorKind.unknown =>
      'Unable to complete the request. Please try again.',
  };
}

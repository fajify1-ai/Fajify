import 'dart:async';
import 'dart:convert';

import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:http/http.dart' as http;

class FajiAuthException implements Exception {
  const FajiAuthException(
    this.message, {
    this.mfaRequired = false,
    this.kind = FajiAuthFailureKind.other,
    this.signOutResult,
    this.statusCode,
    this.code,
    this.requestId,
    this.isTimeout = false,
  });
  final bool mfaRequired;
  final String message;
  final FajiAuthFailureKind kind;
  final FajiSignOutResult? signOutResult;
  final int? statusCode;
  final String? code;
  final String? requestId;
  final bool isTimeout;
  @override
  String toString() => message;
}

enum FajiAuthFailureKind {
  network,
  invalidSession,
  invalidCredentials,
  forbidden,
  rateLimited,
  validation,
  unavailable,
  invalidResponse,
  storage,
  logoutIncomplete,
  other,
}

abstract interface class FajiSessionTokenStorage {
  Future<String?> read(String key);
  Future<void> write(String key, String value);
  Future<void> delete(String key);
}

class FlutterSecureSessionTokenStorage implements FajiSessionTokenStorage {
  const FlutterSecureSessionTokenStorage(this._storage);
  final FlutterSecureStorage _storage;

  @override
  Future<String?> read(String key) => _storage.read(key: key);
  @override
  Future<void> write(String key, String value) =>
      _storage.write(key: key, value: value);
  @override
  Future<void> delete(String key) => _storage.delete(key: key);
}

class FajiSignOutResult {
  const FajiSignOutResult({
    required this.localCredentialsRemoved,
    required this.restartRestoreBlocked,
    required this.remoteRevocationConfirmed,
  });

  final bool localCredentialsRemoved;
  final bool restartRestoreBlocked;
  final bool remoteRevocationConfirmed;
}

/// Opaque, revocable Better Auth session tokens. No JWT decoding or browser flow.
class FajiAuthClient {
  FajiAuthClient({
    required String baseUrl,
    this.accountType = 'customer',
    FlutterSecureStorage? storage,
    FajiSessionTokenStorage? tokenStorage,
    http.Client? client,
  })  : base = Uri.parse(baseUrl),
        storage = storage ?? const FlutterSecureStorage(),
        _tokenStorage = tokenStorage ??
            FlutterSecureSessionTokenStorage(
              storage ?? const FlutterSecureStorage(),
            ),
        client = client ?? http.Client() {
    if (kIsWeb ||
        !['customer', 'business'].contains(accountType) ||
        base.host.isEmpty ||
        base.userInfo.isNotEmpty ||
        base.hasQuery ||
        base.hasFragment ||
        (base.scheme != 'https' &&
            !(kDebugMode &&
                base.scheme == 'http' &&
                ['localhost', '127.0.0.1', '10.0.2.2'].contains(base.host)))) {
      throw const FajiAuthException(
        'Configure an HTTPS API_BASE_URL for the native app.',
      );
    }
  }
  int _generation = 0;
  Future<void> _storageQueue = Future<void>.value();
  bool challengePending = false;
  final Map<String, String> _challengeCookies = {};
  final Uri base;
  final String accountType;
  final FlutterSecureStorage storage;
  final FajiSessionTokenStorage _tokenStorage;
  final http.Client client;
  String get _key => 'faji.better_auth.${base.origin}.session';
  String get _logoutBlockKey => '$_key.logout_pending';

  Future<T> _withStorage<T>(Future<T> Function() operation) {
    final result = Completer<T>();
    _storageQueue = _storageQueue.then((_) async {
      try {
        result.complete(await operation());
      } catch (error, stack) {
        result.completeError(error, stack);
      }
    });
    return result.future;
  }

  Future<T> _secure<T>(Future<T> Function() operation) async {
    try {
      return await _withStorage(operation);
    } on FajiAuthException {
      rethrow;
    } catch (_) {
      _authDiagnostic('secure_storage', '-', '-', null,
          storageSucceeded: false, reason: 'secure storage operation failed');
      throw const FajiAuthException(
        'Secure sign-in storage is unavailable. Please try again.',
        kind: FajiAuthFailureKind.storage,
      );
    }
  }

  Future<String?> _readUsableToken() => _secure(() async {
        if (await _tokenStorage.read(_logoutBlockKey) == '1') {
          _authDiagnostic('restore_block', 'GET', '/api/auth/get-session', null,
              tokenReceived: false,
              reason: 'logout marker consumed; restoration blocked');
          await _tokenStorage.delete(_key);
          await _tokenStorage.delete(_logoutBlockKey);
          return null;
        }
        final token = await _tokenStorage.read(_key);
        _authDiagnostic(
            'secure_storage_read', 'GET', '/api/auth/get-session', null,
            tokenReceived: token != null,
            storageSucceeded: true,
            reason:
                token == null ? 'no saved session token' : 'saved token read');
        return token;
      });

  Future<void> _prepareForAuthentication(int epoch) => _secure(() async {
        if (epoch != _generation) return;
        await _tokenStorage.delete(_key);
        if (epoch != _generation) return;
        await _tokenStorage.delete(_logoutBlockKey);
        _authDiagnostic(
          'authentication_prepare',
          '-',
          '-',
          null,
          tokenReceived: false,
          storageSucceeded: true,
          reason: 'previous token and restore-block marker cleared',
        );
      });

  Future<void> _save(Map<String, dynamic>? result, int epoch) async {
    final token = result?['token'];
    if (token is! String || token.isEmpty) {
      throw const FajiAuthException('No authenticated session was returned.');
    }
    await _secure(() async {
      if (epoch != _generation) return;
      await _tokenStorage.delete(_logoutBlockKey);
      if (epoch != _generation) return;
      await _tokenStorage.write(_key, token);
      if (epoch != _generation && await _tokenStorage.read(_key) == token) {
        await _tokenStorage.delete(_key);
      }
    });
    _authDiagnostic('token_storage', 'POST', '/api/auth/*', null,
        tokenReceived: true,
        storageSucceeded: true,
        reason: 'opaque session token stored');
    if (epoch != _generation) return;
    challengePending = false;
    _challengeCookies.clear();
  }

  Future<void> _rotateToken(String current, String rotated, int epoch) =>
      _secure(() async {
        if (epoch != _generation || await _tokenStorage.read(_key) != current)
          return;
        await _tokenStorage.write(_key, rotated);
      });

  Future<bool> _deleteTokenIfCurrent(String? token, int epoch) =>
      _secure(() async {
        if (token == null) return true;
        if (epoch != _generation) return false;
        if (await _tokenStorage.read(_key) != token) return false;
        await _tokenStorage.delete(_key);
        return true;
      });
  Future<Map<String, dynamic>?> request(
    String path, {
    Map<String, dynamic>? body,
    String? method,
    bool authenticated = true,
    String? bearerOverride,
    bool useBearerOverride = false,
    bool requireCurrentSession = false,
  }) async {
    final response = await _requestJson(
      path,
      body: body,
      method: method,
      authenticated: authenticated,
      bearerOverride: bearerOverride,
      useBearerOverride: useBearerOverride,
      requireCurrentSession: requireCurrentSession,
    );
    if (response == null || response is Map<String, dynamic>) {
      return response as Map<String, dynamic>?;
    }
    throw const FajiAuthException(
      'The service returned an unexpected response. Please try again.',
      kind: FajiAuthFailureKind.invalidResponse,
    );
  }

  Future<Object?> requestData(
    String path, {
    Map<String, dynamic>? body,
    String? method,
    bool requireCurrentSession = false,
  }) => _requestJson(
        path,
        body: body,
        method: method,
        requireCurrentSession: requireCurrentSession,
      );

  Future<Object?> _requestJson(
    String path, {
    Map<String, dynamic>? body,
    String? method,
    bool authenticated = true,
    String? bearerOverride,
    bool useBearerOverride = false,
    bool requireCurrentSession = false,
  }) async {
    final requestGeneration = _generation;
    final token = useBearerOverride
        ? bearerOverride
        : authenticated
            ? await _readUsableToken()
            : null;
    if (authenticated &&
        !useBearerOverride &&
        requestGeneration != _generation) {
      throw const FajiAuthException(
        'The account session changed. Please try again.',
        kind: FajiAuthFailureKind.invalidSession,
      );
    }
    final headers = {
      'content-type': 'application/json',
      'x-faji-auth-audience': accountType,
      if (token != null) 'authorization': 'Bearer $token',
      if (_challengeCookies.isNotEmpty &&
          !authenticated &&
          path.startsWith('/api/auth/two-factor/'))
        'cookie': _challengeCookies.entries
            .map((e) => '${e.key}=${e.value}')
            .join('; '),
    };
    final requestMethod = method ?? (body == null ? 'GET' : 'POST');
    if (!const {
      'GET',
      'POST',
      'PUT',
      'PATCH',
      'DELETE',
    }.contains(requestMethod)) {
      throw const FajiAuthException('Unsupported request method.');
    }
    final req = http.Request(requestMethod, base.resolve(path))
      ..headers.addAll(headers)
      ..followRedirects = false;
    if (body != null) req.body = jsonEncode(body);
    late final http.Response response;
    _authDiagnostic('request', requestMethod, path, null,
        audience: headers['x-faji-auth-audience'],
        tokenReceived: token != null,
        reason: 'request started');
    try {
      response = await (() async => http.Response.fromStream(
                await client.send(req),
              ))()
          .timeout(const Duration(seconds: 15));
    } on TimeoutException {
      throw const FajiAuthException(
        'The authentication service is taking too long to respond. Check your connection and try again.',
        kind: FajiAuthFailureKind.network,
        isTimeout: true,
      );
    } on http.ClientException {
      throw const FajiAuthException(
        'The authentication service is temporarily unavailable. Check your connection and try again.',
        kind: FajiAuthFailureKind.network,
      );
    }
    if (authenticated &&
        requireCurrentSession &&
        requestGeneration != _generation) {
      throw const FajiAuthException(
        'The signed-in account changed. Reload and try again.',
        kind: FajiAuthFailureKind.other,
        code: 'ACCOUNT_CHANGED',
      );
    }
    final cookies = response.headers['set-cookie'];
    if (cookies != null && requestGeneration == _generation) {
      for (final cookie in cookies.split(RegExp(r',(?=[^;,]+=)'))) {
        final pair = cookie.split(';').first;
        final i = pair.indexOf('=');
        if (i > 0) {
          final key = pair.substring(0, i).trim();
          if (key.contains('better-auth.') && !key.contains('session_token'))
            _challengeCookies[key] = pair.substring(i + 1);
        }
      }
    }
    final rotated = response.headers['set-auth-token'];
    String? backendCode;
    String? requestId;
    String? backendMessage;
    var responseTokenReceived = false;
    final responseContentType = _diagnosticContentType(
      response.headers['content-type'],
    );
    if (response.bodyBytes.length <= 32768) {
      try {
        final decodedError = jsonDecode(response.body);
        if (decodedError is Map && decodedError['token'] is String) {
          responseTokenReceived = (decodedError['token'] as String).isNotEmpty;
        }
        if (decodedError is Map) {
          final error = decodedError['error'];
          final errorObject = error is Map ? error : decodedError;
          final message = errorObject['message'] ?? decodedError['message'];
          final messageCode = message is String &&
                  RegExp(r'^[A-Z0-9_]{3,80}$').hasMatch(message)
              ? message
              : null;
          backendCode = _diagnosticValue(
            errorObject['code'] ??
                decodedError['code'] ??
                decodedError['errorCode'] ??
                (error is String ? error : null) ??
                messageCode,
            RegExp(r'^[A-Za-z0-9_.-]{1,80}$'),
          );
          requestId = _diagnosticValue(
                errorObject['requestId'] ??
                    decodedError['requestId'] ??
                    response.headers['request-id'] ??
                    response.headers['x-request-id'] ??
                    response.headers['x-correlation-id'],
                RegExp(r'^[A-Za-z0-9_.:-]{1,96}$'),
              ) ??
              'unavailable';
          backendMessage = message is String ? message : null;
        }
      } on FormatException {
        // Do not retain or log response bodies.
      }
    }
    requestId ??= _diagnosticValue(
          response.headers['x-request-id'] ??
              response.headers['request-id'] ??
              response.headers['x-correlation-id'],
          RegExp(r'^[A-Za-z0-9_.:-]{1,96}$'),
        ) ??
        'unavailable';
    final safeBackendCode = backendCode == null
        ? 'unavailable'
        : _diagnosticValue(backendCode, RegExp(r'^[A-Za-z0-9_.-]{1,80}$')) ??
            'unrecognized';
    final classification = _safeErrorClassification(
      response.statusCode,
      path,
      authenticated,
      responseContentType,
      safeBackendCode,
      backendMessage,
    );
    _authDiagnostic('response', requestMethod, path, response.statusCode,
        contentType: responseContentType,
        backendCode: safeBackendCode,
        requestId: requestId,
        classification: classification,
        audience: headers['x-faji-auth-audience'],
        tokenReceived: responseTokenReceived,
        reason: response.statusCode == 401 && !authenticated
            ? 'unauthenticated request rejected; not a session invalidation'
            : 'response received');
    if (response.statusCode >= 200 &&
        response.statusCode < 300 &&
        rotated != null &&
        authenticated &&
        !useBearerOverride &&
        token != null &&
        requestGeneration == _generation) {
      await _rotateToken(token, rotated, requestGeneration);
    }
    if (response.statusCode == 401 &&
        !authenticated &&
        path == '/api/auth/sign-in/email') {
      final normalizedMessage = backendMessage?.trim().toLowerCase();
      if (normalizedMessage?.contains('for this experience') == true) {
        throw const FajiAuthException(
          'This account belongs to a different app experience.',
          kind: FajiAuthFailureKind.forbidden,
        );
      }
      final credentialRejection =
          backendCode == 'INVALID_EMAIL_OR_PASSWORD' ||
          backendCode == 'INVALID_CREDENTIALS' ||
          normalizedMessage == 'invalid email or password' ||
          normalizedMessage == 'email or password is incorrect';
      if (credentialRejection) {
        throw const FajiAuthException(
          'Email or password is incorrect. Check your details and try again.',
          kind: FajiAuthFailureKind.invalidCredentials,
        );
      }
    }
    if (response.statusCode == 401 && authenticated) {
      var sessionInvalidated = true;
      if (!useBearerOverride) {
        sessionInvalidated =
            await _deleteTokenIfCurrent(token, requestGeneration);
      }
      if (!sessionInvalidated || requestGeneration != _generation) {
        throw FajiAuthException(
          'The signed-in session changed. Reload and try again.',
          kind: FajiAuthFailureKind.other,
          code: requestGeneration == _generation
              ? 'SESSION_CHANGED'
              : 'ACCOUNT_CHANGED',
        );
      }
      _authDiagnostic('rejected', requestMethod, path, response.statusCode,
          backendCode: backendCode,
          requestId: requestId,
          tokenReceived: token != null,
          reason: 'authenticated request returned 401');
      throw FajiAuthException(
        'Your session is no longer valid. Please sign in again.',
        kind: FajiAuthFailureKind.invalidSession,
        statusCode: 401,
        code: _diagnosticValue(
              backendCode,
              RegExp(r'^[A-Za-z0-9_.-]{1,80}$'),
            ) ??
            'UNAUTHENTICATED',
        requestId: requestId == 'unavailable' ? null : requestId,
      );
    }
    if (response.statusCode < 200 || response.statusCode >= 300) {
      throw FajiAuthException(
        response.statusCode == 429
            ? 'Too many attempts. Please try later.'
            : response.statusCode == 403
                ? 'This account cannot access this resource.'
                : 'Unable to complete authentication. Check your details and retry.',
        kind: response.statusCode == 429
            ? FajiAuthFailureKind.rateLimited
            : response.statusCode == 403
                ? FajiAuthFailureKind.forbidden
                : response.statusCode == 400 || response.statusCode == 422
                    ? FajiAuthFailureKind.validation
                    : response.statusCode >= 500
                        ? FajiAuthFailureKind.unavailable
                        : FajiAuthFailureKind.other,
        statusCode: response.statusCode,
        code: _diagnosticValue(
          backendCode,
          RegExp(r'^[A-Za-z0-9_.-]{1,80}$'),
        ),
        requestId: requestId == 'unavailable' ? null : requestId,
      );
    }
    if (response.headers.containsKey('content-type') &&
        response.bodyBytes.isNotEmpty &&
        !responseContentType.contains('json')) {
      throw const FajiAuthException(
        'The service returned an unsupported response format. Please try again.',
        kind: FajiAuthFailureKind.invalidResponse,
        statusCode: 200,
        code: 'UNSUPPORTED_CONTENT_TYPE',
      );
    }
    if (response.body.isEmpty || response.body == 'null') return null;
    dynamic decoded;
    try {
      decoded = jsonDecode(response.body);
    } on FormatException {
      throw const FajiAuthException(
        'The service returned an unexpected response. Please try again.',
        kind: FajiAuthFailureKind.invalidResponse,
      );
    }
    if (decoded is Map<String, dynamic> && rotated != null) {
      decoded['token'] = rotated;
    }
    return decoded;
  }

  void _authDiagnostic(
    String stage,
    String method,
    String path,
    int? status, {
    String? backendCode,
    String? requestId,
    String? contentType,
    String? classification,
    String? audience,
    bool? tokenReceived,
    bool? storageSucceeded,
    String? reason,
  }) {
    if (!kDebugMode) return;
    final endpoint = path.split('?').first.split('#').first;
    debugPrint('FAJI_AUTH_DIAG stage=$stage method=$method endpoint=$endpoint '
        'contentType=${contentType ?? '-'} '
        'status=${status ?? '-'} backendCode=${backendCode ?? '-'} '
        'requestId=${requestId ?? '-'} classification=${classification ?? '-'} '
        'audience=${audience ?? '-'} '
        'tokenReceived=${tokenReceived ?? '-'} '
        'secureStorageSucceeded=${storageSucceeded ?? '-'} reason=${reason ?? '-'}');
  }

  static String _diagnosticContentType(String? value) {
    final mediaType = value?.split(';').first.trim().toLowerCase();
    return mediaType != null &&
            RegExp(r'^[a-z0-9!#$&^_.+-]+/[a-z0-9!#$&^_.+-]+$')
                .hasMatch(mediaType)
        ? mediaType
        : 'missing-or-unrecognized';
  }

  static String? _diagnosticValue(Object? value, RegExp allowed) {
    if (value is! String) return null;
    final normalized = value.trim();
    return allowed.hasMatch(normalized) ? normalized : null;
  }

  static String _safeErrorClassification(
    int status,
    String path,
    bool authenticated,
    String contentType,
    String backendCode,
    String? backendMessage,
  ) {
    if (backendCode == 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL') {
      return 'account_already_exists';
    }
    if (status == 401 && authenticated) return 'authenticated_session_rejected';
    if (status == 401 &&
        !authenticated &&
        path == '/api/auth/sign-in/email' &&
        backendMessage?.toLowerCase().contains('for this experience') == true) {
      return 'account_audience_rejected';
    }
    if (status == 401 &&
        !authenticated &&
        path == '/api/auth/sign-in/email' &&
        (backendCode == 'INVALID_EMAIL_OR_PASSWORD' ||
            backendCode == 'INVALID_CREDENTIALS')) {
      return 'invalid_credentials';
    }
    if (status == 401) return 'unauthenticated_request_rejected';
    if (status == 422) return 'validation_rejected';
    if (status == 403) return 'forbidden';
    if (status == 429) return 'rate_limited';
    if (status >= 500) return 'server_error';
    if (status >= 400 &&
        !contentType.contains('json') &&
        backendCode == 'unavailable') {
      return 'non_json_error_response';
    }
    if (status >= 400) return 'client_error';
    return 'success';
  }

  Future<void> signIn(String email, String password) async {
    final epoch = ++_generation;
    challengePending = false;
    _challengeCookies.clear();
    await _prepareForAuthentication(epoch);
    final result = await request(
      '/api/auth/sign-in/email',
      body: {'email': email.trim(), 'password': password},
      authenticated: false,
    );
    if (epoch != _generation) return;
    if (result?['twoFactorRedirect'] == true) {
      challengePending = true;
      throw const FajiAuthException(
        'Enter your authenticator or recovery code.',
        mfaRequired: true,
      );
    }
    if (epoch == _generation) await _save(result, epoch);
  }

  Future<void> register(
    String name,
    String email,
    String password, {
    Map<String, dynamic> profile = const {},
  }) async {
    final epoch = ++_generation;
    await _prepareForAuthentication(epoch);
    final result = await request(
      '/api/auth/sign-up/email',
      body: {
        ...profile,
        'name': name.trim(),
        'email': email.trim(),
        'password': password,
        'accountType': accountType,
      },
      authenticated: false,
    );
    if (epoch == _generation) await _save(result, epoch);
  }

  Future<Map<String, dynamic>?> session() async {
    final epoch = _generation;
    final token = await _readUsableToken();
    if (token == null) return null;
    final result = await request('/api/auth/get-session');
    if (result == null) {
      await _deleteTokenIfCurrent(token, epoch);
      return null;
    }
    return result;
  }

  Future<Map<String, dynamic>> identity() async =>
      (await request('/api/v1/auth/me'))!;
  Future<void> recover(String email) async {
    const target = String.fromEnvironment('FAJI_RECOVERY_URL');
    if (!target.startsWith('https://'))
      throw const FajiAuthException(
        'Configure FAJI_RECOVERY_URL with the trusted web reset page.',
      );
    await request(
      '/api/auth/request-password-reset',
      body: {'email': email.trim(), 'redirectTo': target},
      authenticated: false,
    );
  }

  Future<void> reset(String token, String password) async {
    await request(
      '/api/auth/reset-password',
      body: {'token': token, 'newPassword': password},
      authenticated: false,
    );
  }

  Future<void> recoverPhone(String phone) async {
    await request(
      '/api/auth/phone-number/request-password-reset',
      body: {'phoneNumber': phone},
      authenticated: false,
    );
  }

  Future<void> resetPhone(String phone, String code, String password) async {
    await request(
      '/api/auth/phone-number/reset-password',
      body: {'phoneNumber': phone, 'otp': code, 'newPassword': password},
      authenticated: false,
    );
  }

  void cancelChallenge() {
    ++_generation;
    challengePending = false;
    _challengeCookies.clear();
  }

  Future<void> verifyMfa(String code, {bool backup = false}) async {
    final epoch = _generation;
    final result = await request(
      '/api/auth/two-factor/${backup ? 'verify-backup-code' : 'verify-totp'}',
      body: {'code': code, 'trustDevice': false},
      authenticated: false,
    );
    if (epoch == _generation) await _save(result, epoch);
  }

  Future<void> sendPhoneOtp(String phone) async {
    await request(
      '/api/auth/phone-number/send-otp',
      body: {'phoneNumber': phone},
      authenticated: false,
    );
  }

  Future<void> phoneLogin(String phone, String code) async {
    final epoch = ++_generation;
    await _prepareForAuthentication(epoch);
    final result = await request(
      '/api/auth/phone-number/verify',
      body: {'phoneNumber': phone, 'code': code},
      authenticated: false,
    );
    if (epoch == _generation) await _save(result, epoch);
  }

  Future<Map<String, dynamic>?> security(
    String action, {
    required String password,
    String code = '',
    String phone = '',
    String backupCode = '',
  }) {
    switch (action) {
      case 'step-up':
        return request(
          '/api/auth/faji/step-up',
          body: {
            'password': password,
            if (code.isNotEmpty) 'code': code,
            if (backupCode.isNotEmpty) 'backupCode': backupCode,
          },
        );
      case 'enable':
        return request(
          '/api/auth/two-factor/enable',
          body: {'password': password},
        );
      case 'verify':
        return request(
          '/api/auth/two-factor/verify-totp',
          body: {'code': code, 'trustDevice': false},
        );
      case 'disable':
        return request(
          '/api/auth/two-factor/disable',
          body: {'password': password},
        );
      case 'codes':
        return request(
          '/api/auth/two-factor/generate-backup-codes',
          body: {'password': password},
        );
      case 'verify-phone':
        return request(
          '/api/auth/phone-number/verify',
          body: {
            'phoneNumber': phone,
            'code': code,
            'updatePhoneNumber': true,
            'disableSession': true,
          },
        );
      default:
        return request('/api/auth/faji/unlink-phone', body: {});
    }
  }

  /// Customer authenticator administration is separate from delivery features.
  /// Keep opaque rotation tokens inside the existing secure-storage client.
  Future<Map<String, dynamic>?> customerAuthenticatorRequest(
    String action, {
    required String expectedSubject,
    required bool Function() stillActive,
    String password = '',
    String code = '',
    String backupCode = '',
  }) async {
    if (accountType != 'customer') {
      throw const FajiAuthException(
        'Customer account required.',
        kind: FajiAuthFailureKind.forbidden,
      );
    }
    final epoch = _generation;
    final session = await request(
      '/api/auth/get-session',
      requireCurrentSession: true,
    );
    final user = session?['user'];
    final identity = await request(
      '/api/v1/auth/me',
      requireCurrentSession: true,
    );
    final roles = identity?['roles'];
    final token = await _readUsableToken();
    if (!stillActive() ||
        token == null ||
        epoch != _generation ||
        user is! Map ||
        user['id'] != expectedSubject ||
        identity?['subject'] != expectedSubject ||
        identity?['accountType'] != 'customer' ||
        roles is! List ||
        !roles.contains('customer')) {
      throw const FajiAuthException(
        'Sign in again.',
        kind: FajiAuthFailureKind.invalidSession,
      );
    }
    final (path, body) = switch (action) {
      'step-up' => (
        '/api/auth/faji/step-up',
        <String, dynamic>{
          'password': password,
          if (code.isNotEmpty) 'code': code,
          if (backupCode.isNotEmpty) 'backupCode': backupCode,
        },
      ),
      'enable' => (
        '/api/auth/two-factor/enable',
        <String, dynamic>{'password': password},
      ),
      'verify' => (
        '/api/auth/two-factor/verify-totp',
        <String, dynamic>{'code': code, 'trustDevice': false},
      ),
      'disable' => (
        '/api/auth/two-factor/disable',
        <String, dynamic>{'password': password},
      ),
      'codes' => (
        '/api/auth/two-factor/generate-backup-codes',
        <String, dynamic>{'password': password},
      ),
      _ => throw ArgumentError('Unsupported authenticator action.'),
    };
    final result = await request(path, body: body, requireCurrentSession: true);
    if (epoch != _generation) {
      throw const FajiAuthException(
        'The account changed. Sign in again.',
        kind: FajiAuthFailureKind.invalidSession,
      );
    }
    // Better Auth may return a rotated token in the header or response body.
    // The request transport already handles the header. Rotate body-only
    // tokens only while the exact old token/generation still owns the session.
    final rotated = result?['token'];
    if (rotated is String && rotated.isNotEmpty && rotated != token) {
      await _rotateToken(token, rotated, epoch);
    }
    if (epoch != _generation) {
      throw const FajiAuthException(
        'The account changed. Sign in again.',
        kind: FajiAuthFailureKind.invalidSession,
      );
    }
    return result == null
        ? null
        : (Map<String, dynamic>.of(result)..remove('token'));
  }

  Future<void> signOut() async {
    final result = await signOutWithResult();
    if (!result.localCredentialsRemoved ||
        !result.restartRestoreBlocked ||
        !result.remoteRevocationConfirmed) {
      throw FajiAuthException(
        result.restartRestoreBlocked
            ? 'Sign-out could not be fully confirmed.'
            : 'Secure sign-out could not be guaranteed on this device.',
        kind: FajiAuthFailureKind.logoutIncomplete,
        signOutResult: result,
      );
    }
  }

  Future<FajiSignOutResult> signOutWithResult() async {
    final epoch = ++_generation;
    challengePending = false;
    _challengeCookies.clear();
    final local = await _secure(() async {
      String? token;
      var readSucceeded = true;
      try {
        token = await _tokenStorage.read(_key);
      } catch (_) {
        readSucceeded = false;
      }

      var restartBlocked = false;
      try {
        await _tokenStorage.write(_logoutBlockKey, '1');
        restartBlocked = true;
      } catch (_) {
        // Token deletion below is still attempted; if both fail, report that
        // local logout cannot be guaranteed across an application restart.
      }
      if (epoch != _generation) {
        return (
          token: token,
          readSucceeded: readSucceeded,
          removed: false,
          restartBlocked: restartBlocked,
        );
      }
      var removed = false;
      try {
        await _tokenStorage.delete(_key);
        removed = true;
      } catch (_) {
        // A persistent non-secret marker still prevents session restoration.
      }
      if (removed && restartBlocked) {
        try {
          await _tokenStorage.delete(_logoutBlockKey);
        } catch (_) {
          // Retaining the marker is safe; the next restore retries cleanup.
        }
      }
      return (
        token: token,
        readSucceeded: readSucceeded,
        removed: removed,
        restartBlocked: restartBlocked || removed,
      );
    });

    var remoteConfirmed = local.readSucceeded && local.token == null;
    if (local.token != null) {
      try {
        await request(
          '/api/auth/sign-out',
          body: {},
          bearerOverride: local.token,
          useBearerOverride: true,
        );
        remoteConfirmed = true;
      } catch (_) {
        remoteConfirmed = false;
      }
    }
    return FajiSignOutResult(
      localCredentialsRemoved: local.removed,
      restartRestoreBlocked: local.restartBlocked,
      remoteRevocationConfirmed: remoteConfirmed,
    );
  }
}

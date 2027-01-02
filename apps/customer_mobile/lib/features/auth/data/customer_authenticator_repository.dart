import 'package:faji_flutter_core/better_auth.dart';

class AuthenticatorProvisioning {
  const AuthenticatorProvisioning(this.setupKey, this.recoveryCodes);
  final String setupKey;
  final List<String> recoveryCodes;
}

/// Authenticator-only native account security. No email, phone, or OTP
/// delivery endpoints and no new credential store.
class CustomerAuthenticatorRepository {
  const CustomerAuthenticatorRepository(
    this.client,
    this.subject,
    this.stillActive,
  );
  final bool Function() stillActive;
  final FajiAuthClient client;
  final String subject;

  Future<bool> status() async {
    final session = await client.request(
      '/api/auth/get-session',
      requireCurrentSession: true,
    );
    final user = session?['user'];
    final identity = await client.request(
      '/api/v1/auth/me',
      requireCurrentSession: true,
    );
    if (!stillActive() ||
        user is! Map ||
        user['id'] != subject ||
        identity?['subject'] != subject ||
        identity?['accountType'] != 'customer' ||
        identity?['roles'] is! List ||
        !(identity?['roles'] as List).contains('customer')) {
      throw const FajiAuthException(
        'Sign in again to manage this account.',
        kind: FajiAuthFailureKind.invalidSession,
      );
    }
    if (user['twoFactorEnabled'] is! bool) {
      throw const FajiAuthException(
        'Authenticator status is unavailable.',
        kind: FajiAuthFailureKind.invalidResponse,
      );
    }
    return user['twoFactorEnabled'] as bool;
  }

  List<String> _codes(Object? value) {
    if (value is! List ||
        value.isEmpty ||
        value.length > 30 ||
        value.any(
          (code) =>
              code is! String ||
              !RegExp(r'^[A-Za-z0-9_-]{6,128}$').hasMatch(code),
        )) {
      throw const FajiAuthException(
        'Recovery codes were not returned correctly.',
        kind: FajiAuthFailureKind.invalidResponse,
      );
    }
    return List<String>.unmodifiable(value.cast<String>());
  }

  Future<AuthenticatorProvisioning> enroll(String password) async {
    if (await status()) {
      throw const FajiAuthException('Authenticator already enabled.');
    }
    final result = await client.customerAuthenticatorRequest(
      'enable',
      expectedSubject: subject,
      stillActive: stillActive,
      password: password,
    );
    final raw = result?['totpURI'];
    final uri = raw is String ? Uri.tryParse(raw) : null;
    final setup = uri?.queryParameters['secret'];
    if (uri?.scheme != 'otpauth' ||
        uri?.host != 'totp' ||
        setup == null ||
        !RegExp(r'^[A-Z2-7]{16,256}$', caseSensitive: false).hasMatch(setup)) {
      throw const FajiAuthException(
        'Authenticator setup key was not returned correctly.',
        kind: FajiAuthFailureKind.invalidResponse,
      );
    }
    final codes = _codes(result?['backupCodes']);
    if (await status()) {
      throw const FajiAuthException(
        'Authenticator state changed. Refresh before continuing.',
      );
    }
    return AuthenticatorProvisioning(setup, codes);
  }

  Future<void> verify(String code) async {
    if (await status()) {
      throw const FajiAuthException('Authenticator already enabled.');
    }
    await client.customerAuthenticatorRequest(
      'verify',
      expectedSubject: subject,
      stillActive: stillActive,
      code: code,
    );
    if (!await status()) {
      throw const FajiAuthException(
        'Enrollment has not been confirmed. Refresh before trying again.',
      );
    }
  }

  Future<void> reauthenticate(
    String password,
    String code,
    String backup,
  ) async {
    final enabled = await status();
    if (enabled && (code.isEmpty == backup.isEmpty)) {
      throw const FajiAuthException(
        'Enter one authenticator or recovery code.',
      );
    }
    final response = await client.customerAuthenticatorRequest(
      'step-up',
      expectedSubject: subject,
      stillActive: stillActive,
      password: password,
      code: code,
      backupCode: backup,
    );
    if (response?['verified'] != true) {
      throw const FajiAuthException('Reauthentication was not confirmed.');
    }
  }

  Future<void> disable(String password, String code, String backup) async {
    if (!await status()) {
      throw const FajiAuthException('Authenticator is not enabled.');
    }
    await reauthenticate(password, code, backup);
    await client.customerAuthenticatorRequest(
      'disable',
      expectedSubject: subject,
      stillActive: stillActive,
      password: password,
    );
    if (await status()) {
      throw const FajiAuthException(
        'Authenticator removal has not been confirmed.',
      );
    }
  }

  Future<List<String>> replaceCodes(
    String password,
    String code,
    String backup,
  ) async {
    if (!await status()) {
      throw const FajiAuthException('Authenticator is not enabled.');
    }
    await reauthenticate(password, code, backup);
    final response = await client.customerAuthenticatorRequest(
      'codes',
      expectedSubject: subject,
      stillActive: stillActive,
      password: password,
    );
    final codes = _codes(response?['backupCodes']);
    if (!await status()) {
      throw const FajiAuthException(
        'Authenticator state changed. Refresh before continuing.',
      );
    }
    return codes;
  }
}

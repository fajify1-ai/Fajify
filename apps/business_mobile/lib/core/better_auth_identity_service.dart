
import 'package:faji_flutter_core/better_auth.dart';
import 'config.dart';
import 'services.dart';

class IdentityFailure implements Exception {
  const IdentityFailure(this.message);

  final String message;

  @override
  String toString() => message;
}

class IdentityCancelled implements Exception {
  const IdentityCancelled();
}

class BetterAuthIdentityService implements IdentityService {
  BetterAuthIdentityService(this.config, {FajiAuthClient? client})
    : client =
          client ??
          FajiAuthClient(
            baseUrl: config.apiBaseUrl,
            accountType: 'business',
          );

  final BusinessConfig config;
  final FajiAuthClient client;

  @override
  Future<BusinessIdentity?> restoreSession() async {
    if (config.problem != null) return null;
    if (await client.session() == null) return null;

    final identity = await client.identity();

    if (identity['accountType'] != 'business') {
      throw const IdentityFailure(
        'This identity is not a Business account. Use the Customer app instead.',
      );
    }

    try {
      return BusinessIdentity.fromAuthResponse(identity);
    } on FormatException {
      throw const IdentityFailure(
        'The identity service returned an invalid response.',
      );
    }
  }

  @override
  Future<BusinessIdentity?> validateSession() => restoreSession();

  @override
  Future<BusinessIdentity> signIn() async {
    final result = await restoreSession();

    if (result == null) {
      throw const IdentityFailure(
        'Sign in with your email and password.',
      );
    }

    return result;
  }

  @override
  Future<void> signOut() async {
    if (config.problem == null) {
      await client.signOut();
    }
  }
}

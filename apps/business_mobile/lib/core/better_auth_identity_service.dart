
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
    late final Map<String, dynamic> identity;
    try {
      if (await client.session() == null) return null;
      final validated = await client.request('/api/v1/auth/me');
      if (validated == null) {
        throw const FajiAuthException(
          'The identity service returned an invalid response.',
          kind: FajiAuthFailureKind.invalidResponse,
        );
      }
      identity = validated;
    } on FajiAuthException catch (error) {
      // The client deletes the matching saved credential on a server 401.
      // Transient failures are retried without replacing or exposing it.
      if (error.kind == FajiAuthFailureKind.invalidSession &&
          error.statusCode == 401) {
        return null;
      }
      rethrow;
    }

    if (identity['accountType'] != 'business') {
      throw const IdentityFailure(
        'This identity is not a Business account. Use the Customer app instead.',
      );
    }

    try {
      return BusinessIdentity.fromAuthResponse(identity);
    } on FormatException {
      throw const FajiAuthException(
        'The identity service returned an invalid response.',
        kind: FajiAuthFailureKind.invalidResponse,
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

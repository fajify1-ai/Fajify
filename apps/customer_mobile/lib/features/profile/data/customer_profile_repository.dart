import 'package:faji_flutter_core/better_auth.dart';

import '../domain/customer_profile.dart';

/// Customer account profile calls share Better Auth's secure session client.
/// The API determines the account from its bearer identity; no subject is sent.
class BetterAuthCustomerProfileRepository implements CustomerProfileRepository {
  const BetterAuthCustomerProfileRepository(this.client);

  final FajiAuthClient client;

  @override
  Future<CustomerProfile> load({required String expectedSubject}) async {
    final identity = await _identity(expectedSubject);
    final response = await client.request('/api/v1/customer/profile');
    return _profile(response, expectedSubject, identity.email);
  }

  @override
  Future<CustomerProfile> updateDisplayName({
    required String expectedSubject,
    required String displayName,
  }) async {
    final identity = await _identity(expectedSubject);
    final response = await client.request(
      '/api/v1/customer/profile',
      method: 'PATCH',
      body: {'displayName': displayName},
    );
    return _profile(response, expectedSubject, identity.email);
  }

  Future<({String email})> _identity(String expectedSubject) async {
    final session = await client.session();
    final user = session?['user'];
    if (user is! Map<String, dynamic> || user['id'] is! String) {
      throw const FajiAuthException(
        'Your session is no longer valid. Please sign in again.',
        kind: FajiAuthFailureKind.invalidSession,
      );
    }
    if (user['id'] != expectedSubject) {
      throw const FajiAuthException(
        'The signed-in account changed. Reload your profile.',
        kind: FajiAuthFailureKind.invalidSession,
      );
    }
    final access = await client.identity();
    final roles = access['roles'];
    if (access['subject'] != expectedSubject) {
      throw const FajiAuthException(
        'The signed-in account changed. Reload your profile.',
        kind: FajiAuthFailureKind.invalidSession,
      );
    }
    if (roles is! List || !roles.contains('customer')) {
      throw const FajiAuthException(
        'This account cannot access the Customer profile.',
        kind: FajiAuthFailureKind.forbidden,
      );
    }
    return (email: user['email'] is String ? user['email'] as String : '');
  }

  CustomerProfile _profile(
    Map<String, dynamic>? response,
    String expectedSubject,
    String email,
  ) {
    if (response == null ||
        response['displayName'] is! String ||
        response['createdAt'] is! String) {
      throw const FajiAuthException(
        'The service returned an unexpected profile. Please retry.',
        kind: FajiAuthFailureKind.invalidResponse,
      );
    }
    try {
      final createdAt = DateTime.parse(response['createdAt'] as String);
      if (createdAt.year < 1970 || expectedSubject.isEmpty) {
        throw const FormatException();
      }
      return CustomerProfile(
        displayName: response['displayName'] as String,
        createdAt: createdAt,
        email: email.isEmpty ? null : email,
      );
    } on FormatException {
      throw const FajiAuthException(
        'The service returned an unexpected profile. Please retry.',
        kind: FajiAuthFailureKind.invalidResponse,
      );
    }
  }
}

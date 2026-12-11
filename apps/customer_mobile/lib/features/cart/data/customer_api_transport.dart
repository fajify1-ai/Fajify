import 'package:faji_flutter_core/better_auth.dart';

enum CustomerApiFailureKind {
  unauthenticated,
  forbidden,
  notFound,
  conflict,
  validation,
  network,
  unavailable,
  malformed,
  other,
}

class CustomerApiException implements Exception {
  const CustomerApiException(this.kind, this.message, {this.statusCode});
  final CustomerApiFailureKind kind;
  final String message;
  final int? statusCode;
  @override
  String toString() => message;
}

/// The orders/cart feature depends on this narrow authenticated boundary.
abstract interface class CustomerApiTransport {
  Future<Map<String, dynamic>> send({
    required String expectedSubject,
    required String method,
    required String path,
    Map<String, dynamic>? body,
  });
}

/// Adapter for the existing Better Auth client. The foundation transport can
/// replace this adapter while retaining the same feature repository contract.
class FajiAuthCustomerTransport implements CustomerApiTransport {
  FajiAuthCustomerTransport(this.client);
  final FajiAuthClient client;

  @override
  Future<Map<String, dynamic>> send({
    required String expectedSubject,
    required String method,
    required String path,
    Map<String, dynamic>? body,
  }) async {
    try {
      final identity = await client.identity();
      if (identity['accountType'] != 'customer' ||
          identity['subject'] != expectedSubject) {
        throw const CustomerApiException(
          CustomerApiFailureKind.unauthenticated,
          'The signed-in account changed.',
        );
      }
      final result = await client.request(path, method: method, body: body);
      final current = await client.identity();
      if (current['accountType'] != 'customer' ||
          current['subject'] != expectedSubject) {
        throw const CustomerApiException(
          CustomerApiFailureKind.unauthenticated,
          'The signed-in account changed.',
        );
      }
      if (result == null) return const {};
      return result;
    } on CustomerApiException {
      rethrow;
    } on FajiAuthException catch (error) {
      final kind = switch (error.kind) {
        FajiAuthFailureKind.invalidSession =>
          CustomerApiFailureKind.unauthenticated,
        FajiAuthFailureKind.forbidden => CustomerApiFailureKind.forbidden,
        FajiAuthFailureKind.validation => CustomerApiFailureKind.validation,
        FajiAuthFailureKind.network => CustomerApiFailureKind.network,
        FajiAuthFailureKind.unavailable => CustomerApiFailureKind.unavailable,
        FajiAuthFailureKind.invalidResponse => CustomerApiFailureKind.malformed,
        _ => CustomerApiFailureKind.other,
      };
      throw CustomerApiException(kind, error.message);
    }
  }
}

Map<String, dynamic> requireObject(dynamic value) {
  if (value is Map<String, dynamic>) return value;
  if (value is Map) return value.cast<String, dynamic>();
  throw const CustomerApiException(
    CustomerApiFailureKind.malformed,
    'The service returned malformed data.',
  );
}

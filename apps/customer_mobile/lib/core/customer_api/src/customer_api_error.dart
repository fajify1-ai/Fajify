enum CustomerApiErrorKind {
  configuration,
  authenticationRequired,
  accessDenied,
  validation,
  notFound,
  conflict,
  rateLimited,
  network,
  timeout,
  invalidResponse,
  unavailable,
  server,
  unknown,
}

/// Safe error information suitable for feature-level handling and display.
/// Raw backend messages and response bodies are intentionally not retained.
class CustomerApiError implements Exception {
  const CustomerApiError(
    this.kind, {
    required this.message,
    this.statusCode,
    this.code,
    this.requestId,
  });

  final CustomerApiErrorKind kind;
  final String message;
  final int? statusCode;
  final String? code;
  final String? requestId;

  @override
  String toString() => 'CustomerApiError($kind, ${statusCode ?? 'no status'})';
}

import 'dart:async';
import 'dart:convert';

import 'package:faji_flutter_core/better_auth.dart';

import '../../../home/data/repositories/home_business_repository.dart';
import '../models/customer_reservation.dart';

/// Small authenticated transport seam. Production uses the existing
/// FajiAuthClient; tests and the API foundation adapter can inject their own.
abstract interface class ReservationTransport {
  Future<void> requireCustomer(String expectedSubject);
  Future<Map<String, Object?>?> request(
    String path, {
    String method = 'GET',
    Map<String, Object?>? body,
  });
}

class FajiAuthReservationTransport implements ReservationTransport {
  const FajiAuthReservationTransport(this.client);
  final FajiAuthClient client;

  @override
  Future<void> requireCustomer(String expectedSubject) async {
    final session = await client.session();
    final user = session?['user'];
    final identity = await client.identity();
    if (user is! Map<String, dynamic> ||
        user['id'] != expectedSubject ||
        identity['subject'] != expectedSubject) {
      throw const FajiAuthException(
        'The signed-in account changed. Reload reservations.',
        kind: FajiAuthFailureKind.invalidSession,
      );
    }
    if (client.accountType != 'customer' ||
        identity['accountType'] != 'customer' ||
        identity['roles'] is! List ||
        !(identity['roles'] as List).contains('customer')) {
      throw const FajiAuthException(
        'This account cannot access Customer reservations.',
        kind: FajiAuthFailureKind.forbidden,
      );
    }
  }

  @override
  Future<Map<String, Object?>?> request(
    String path, {
    String method = 'GET',
    Map<String, Object?>? body,
  }) => client.request(path, method: method, body: body);
}

class ReservationFailure implements Exception {
  const ReservationFailure(
    this.message, {
    this.code,
    this.statusCode,
    this.ambiguous = false,
  });
  final String message;
  final String? code;
  final int? statusCode;

  /// True means the server may have committed the operation. Retry with the
  /// identical request key and body; never mint a new key automatically.
  final bool ambiguous;
  @override
  String toString() => message;
}

/// Optional typed error for an API-foundation transport that retains HTTP
/// response status. The current FajiAuthClient adapter uses its existing
/// sanitized FajiAuthException classifications instead.
class ReservationTransportException implements Exception {
  const ReservationTransportException({
    required this.statusCode,
    this.code,
    this.message = 'Reservation request failed.',
    this.ambiguous = false,
  });

  final int statusCode;
  final String? code;
  final String message;
  final bool ambiguous;
}

abstract interface class CustomerReservationRepository {
  Future<ReservationRecord> create({
    required String subject,
    required ReservationRequest request,
  });
  Future<ReservationPage> history({
    required String subject,
    int offset = 0,
    int limit = 20,
  });
  Future<List<ReservationRecord>> allHistory({
    required String subject,
    int limit = 50,
  });
  Future<ReservationRecord> detail({
    required String subject,
    required String id,
  });
  Future<CancellationResult> cancel({
    required String subject,
    required String id,
  });
  Future<ReservationAvailabilityPage> availability(
    String offeringId, {
    int offset = 0,
    int limit = 20,
  });
  void clearAccount(String subject);
}

class ApiCustomerReservationRepository
    implements CustomerReservationRepository {
  ApiCustomerReservationRepository({
    required this._transport,
    required this._discovery,
  });

  final ReservationTransport _transport;
  final HomeBusinessRepository _discovery;
  final Map<String, Future<ReservationRecord>> _submissions = {};
  final Map<String, String> _submissionFingerprints = {};
  final Set<String> _cancellations = {};
  final Map<String, int> _accountEpochs = {};

  String _accountKey(String subject) => subject;
  int _epoch(String subject) => _accountEpochs[_accountKey(subject)] ?? 0;

  Future<void> _check(String subject, int epoch) async {
    await _transport.requireCustomer(subject);
    if (epoch != _epoch(subject)) {
      throw const ReservationFailure(
        'The signed-in account changed. Reload reservations.',
        code: 'STALE_ACCOUNT',
      );
    }
  }

  Future<Map<String, Object?>> _protected(
    String subject,
    int epoch,
    String path, {
    String method = 'GET',
    Map<String, Object?>? body,
  }) async {
    try {
      await _check(subject, epoch);
      final result = await _transport.request(path, method: method, body: body);
      await _check(subject, epoch);
      if (result == null) throw const FormatException('Empty API response');
      return result;
    } on FajiAuthException catch (error) {
      throw ReservationFailure(
        error.message,
        code: error.kind.name,
        ambiguous:
            error.kind == FajiAuthFailureKind.network ||
            error.kind == FajiAuthFailureKind.unavailable,
      );
    } on ReservationTransportException catch (error) {
      final code = error.statusCode == 409
          ? 'CONFLICT'
          : error.statusCode == 404
          ? 'NOT_FOUND'
          : error.statusCode == 401
          ? 'AUTH_REQUIRED'
          : error.statusCode == 403
          ? 'FORBIDDEN'
          : error.statusCode == 422 || error.statusCode == 400
          ? 'INVALID_REQUEST'
          : error.statusCode == 429
          ? 'RATE_LIMITED'
          : error.statusCode >= 500
          ? 'SERVICE_UNAVAILABLE'
          : 'HTTP_ERROR';
      throw ReservationFailure(
        error.message,
        code: error.code ?? code,
        statusCode: error.statusCode,
        ambiguous: error.ambiguous || error.statusCode >= 500,
      );
    } on FormatException {
      throw const ReservationFailure(
        'The server returned an unexpected reservation response.',
        code: 'INVALID_RESPONSE',
        ambiguous: true,
      );
    }
  }

  @override
  Future<ReservationRecord> create({
    required String subject,
    required ReservationRequest request,
  }) {
    final invalid = request.validate();
    if (invalid != null) {
      return Future.error(ReservationFailure(invalid, code: 'INVALID_REQUEST'));
    }
    final key = '$subject:${request.requestKey}';
    final fingerprint = jsonEncode(request.toJson());
    final previousFingerprint = _submissionFingerprints[key];
    if (previousFingerprint != null && previousFingerprint != fingerprint) {
      return Future.error(
        const ReservationFailure(
          'This request key was already used for different reservation details.',
          code: 'IDEMPOTENCY_CONFLICT',
        ),
      );
    }
    final existing = _submissions[key];
    if (existing != null) return existing;
    _submissionFingerprints[key] = fingerprint;
    final epoch = _epoch(subject);
    final pending =
        _protected(
              subject,
              epoch,
              '/api/v1/customer/reservations',
              method: 'POST',
              body: request.toJson(),
            )
            .then((json) {
              try {
                return ReservationRecord.fromJson(json);
              } on FormatException {
                throw const ReservationFailure(
                  'The server returned an invalid reservation response.',
                  code: 'INVALID_RESPONSE',
                  ambiguous: true,
                );
              }
            })
            .then((record) {
              if (!record.isConfirmed) {
                throw const ReservationFailure(
                  'The server did not confirm this reservation.',
                  code: 'NOT_CONFIRMED',
                  ambiguous: true,
                );
              }
              return record;
            });
    _submissions[key] = pending;
    pending.then<void>(
      (_) {},
      onError: (Object _) {
        // Retain fingerprint after a failure so a retry can only replay the same operation.
        _submissions.remove(key);
      },
    );
    return pending;
  }

  @override
  Future<ReservationPage> history({
    required String subject,
    int offset = 0,
    int limit = 20,
  }) async {
    _validatePage(offset, limit);
    final json = await _protected(
      subject,
      _epoch(subject),
      '/api/v1/customer/reservations?limit=$limit&offset=$offset',
    );
    try {
      return ReservationPage.fromJson(json);
    } on FormatException {
      throw const ReservationFailure(
        'The server returned invalid reservation history.',
        code: 'INVALID_RESPONSE',
      );
    }
  }

  @override
  Future<List<ReservationRecord>> allHistory({
    required String subject,
    int limit = 50,
  }) async {
    if (limit < 1 || limit > 50) {
      throw const ReservationFailure(
        'Page size must be between 1 and 50.',
        code: 'INVALID_PAGE',
      );
    }
    final records = <String, ReservationRecord>{};
    var offset = 0;
    while (true) {
      final page = await history(
        subject: subject,
        offset: offset,
        limit: limit,
      );
      for (final record in page.items) {
        records.putIfAbsent(record.id, () => record);
      }
      final next = page.nextOffset;
      if (next == null) break;
      if (next <= offset || next > 10000) {
        throw const ReservationFailure(
          'The server returned invalid pagination metadata.',
          code: 'INVALID_PAGINATION',
        );
      }
      offset = next;
    }
    return records.values.toList(growable: false);
  }

  @override
  Future<ReservationRecord> detail({
    required String subject,
    required String id,
  }) async {
    if (!isUuid(id)) {
      throw const ReservationFailure(
        'Invalid reservation identifier.',
        code: 'INVALID_ID',
      );
    }
    final json = await _protected(
      subject,
      _epoch(subject),
      '/api/v1/customer/reservations/$id',
    );
    try {
      return ReservationRecord.fromJson(json);
    } on FormatException {
      throw const ReservationFailure(
        'The server returned invalid reservation details.',
        code: 'INVALID_RESPONSE',
      );
    }
  }

  @override
  Future<CancellationResult> cancel({
    required String subject,
    required String id,
  }) async {
    if (!isUuid(id)) {
      throw const ReservationFailure(
        'Invalid reservation identifier.',
        code: 'INVALID_ID',
      );
    }
    final operationKey = '$subject:$id';
    if (!_cancellations.add(operationKey)) {
      throw const ReservationFailure(
        'Cancellation is already in progress.',
        code: 'DUPLICATE_CANCELLATION',
      );
    }
    try {
      final json = await _protected(
        subject,
        _epoch(subject),
        '/api/v1/customer/reservations/$id/cancellation',
        method: 'POST',
      );
      final returned = ReservationRecord.fromJson(json);
      // Re-read so all fields reflect current server state after cancellation.
      final refreshed = await detail(subject: subject, id: id);
      if (returned.id != refreshed.id) {
        throw const ReservationFailure(
          'Cancellation response did not match the reservation.',
          code: 'INVALID_RESPONSE',
        );
      }
      if (refreshed.status != ReservationStatus.cancelled) {
        throw const ReservationFailure(
          'The server has not confirmed cancellation. Refresh reservation details before retrying.',
          code: 'CANCELLATION_UNCONFIRMED',
          ambiguous: true,
        );
      }
      return CancellationResult(refreshed);
    } on FormatException {
      throw const ReservationFailure(
        'The server returned an invalid cancellation response.',
        code: 'INVALID_RESPONSE',
      );
    } finally {
      _cancellations.remove(operationKey);
    }
  }

  @override
  Future<ReservationAvailabilityPage> availability(
    String offeringId, {
    int offset = 0,
    int limit = 20,
  }) async {
    _validatePage(offset, limit);
    if (!isUuid(offeringId) || offeringId.startsWith('demo-')) {
      throw const ReservationFailure(
        'Demonstration or invalid offerings cannot be booked.',
        code: 'DEMO_ID_NOT_ALLOWED',
      );
    }
    try {
      final page = await _discovery.loadOfferingAvailability(
        offeringId,
        offset: offset,
        limit: limit,
      );
      return ReservationAvailabilityPage(
        items: page.items
            .map(
              (slot) => ReservationAvailability(
                id: slot.id,
                catalogueId: slot.catalogueId,
                startsAt: slot.startsAt,
                endsAt: slot.endsAt,
                remaining: slot.remaining,
              ),
            )
            .toList(growable: false),
        nextOffset: page.nextOffset,
      );
    } catch (error) {
      throw ReservationFailure(
        'Availability could not be refreshed: $error',
        code: 'AVAILABILITY_REFRESH_FAILED',
      );
    }
  }

  @override
  void clearAccount(String subject) {
    _accountEpochs[subject] = _epoch(subject) + 1;
    _submissions.removeWhere((key, _) => key.startsWith('$subject:'));
    _submissionFingerprints.removeWhere(
      (key, _) => key.startsWith('$subject:'),
    );
    _cancellations.removeWhere((key) => key.startsWith('$subject:'));
  }

  void _validatePage(int offset, int limit) {
    if (offset < 0 || offset > 10000 || limit < 1 || limit > 50) {
      throw const ReservationFailure(
        'Invalid reservation page request.',
        code: 'INVALID_PAGE',
      );
    }
  }
}

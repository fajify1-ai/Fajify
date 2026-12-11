import 'dart:async';

import 'package:faji_app/features/bookings/data/models/customer_reservation.dart';
import 'package:faji_app/features/bookings/data/repositories/customer_reservation_repository.dart';
import 'package:faji_app/features/home/data/repositories/home_business_repository.dart';
import 'package:faji_flutter_core/better_auth.dart';
import 'package:flutter_test/flutter_test.dart';

const reservationId = '11111111-1111-4111-8111-111111111111';
const availabilityId = '22222222-2222-4222-8222-222222222222';

void main() {
  test(
    'valid create submits the exact API fields and confirms server state',
    () async {
      final transport = _Transport((path, method, body) async {
        expect(path, '/api/v1/customer/reservations');
        expect(method, 'POST');
        expect(body, {
          'requestKey': 'retry_key_1',
          'availabilityId': availabilityId,
          'guests': 2,
          'guestName': 'Ada Guest',
        });
        return _recordJson();
      });
      final repository = _repository(transport);
      final record = await repository.create(
        subject: 'customer-1',
        request: _request(),
      );
      expect(record.id, reservationId);
      expect(record.businessId, 'business-server-id');
      expect(record.branchId, 'branch-server-id');
      expect(record.availabilityId, availabilityId);
      expect(
        record.catalogueId,
        isNull,
      ); // Current reservation contract omits it.
      expect(record.status, ReservationStatus.confirmed);
    },
  );

  test('invalid and demonstration identifiers never reach the API', () async {
    var sent = false;
    final repository = _repository(
      _Transport((_, _, _) async {
        sent = true;
        return _recordJson();
      }),
    );
    await expectLater(
      repository.create(
        subject: 'customer-1',
        request: _request(availability: 'demo-slot'),
      ),
      throwsA(isA<ReservationFailure>()),
    );
    await expectLater(
      repository.availability('demo-offering'),
      throwsA(isA<ReservationFailure>()),
    );
    expect(sent, isFalse);
  });

  test('guest information is validated locally', () async {
    final repository = _repository(
      _Transport((_, _, _) async => _recordJson()),
    );
    for (final request in [
      _request(guests: 0),
      _request(guests: 10001),
      _request(name: '   '),
      _request(name: List.filled(121, 'x').join()),
    ]) {
      await expectLater(
        repository.create(subject: 'customer-1', request: request),
        throwsA(isA<ReservationFailure>()),
      );
    }
  });

  test('duplicate concurrent submissions share one request and key input is immutable', () async {
    final gate = Completer<Map<String, Object?>>();
    var calls = 0;
    final repository = _repository(
      _Transport((_, _, _) {
        calls++;
        return gate.future;
      }),
    );
    final a = repository.create(subject: 'customer-1', request: _request());
    final b = repository.create(subject: 'customer-1', request: _request());
    await expectLater(
      repository.create(subject: 'customer-1', request: _request(guests: 3)),
      throwsA(isA<ReservationFailure>()),
    );
    gate.complete(_recordJson());
    expect((await a).id, reservationId);
    expect((await b).id, reservationId);
    expect(calls, 1);
  });

  test('unknown server status is never mapped to confirmed', () async {
    final json = _recordJson()..['status'] = 'awaiting_review';
    final repository = _repository(_Transport((_, _, _) async => json));
    await expectLater(
      repository.create(subject: 'customer-1', request: _request()),
      throwsA(isA<ReservationFailure>()),
    );
  });

  test('network timeout is marked ambiguous and authentication failure is preserved', () async {
    final timedOut = _repository(
      _Transport((_, _, _) async {
        throw const FajiAuthException(
          'Timed out',
          kind: FajiAuthFailureKind.network,
        );
      }),
    );
    await expectLater(
      timedOut.create(subject: 'customer-1', request: _request()),
      throwsA(
        isA<ReservationFailure>().having(
          (e) => e.ambiguous,
          'ambiguous',
          isTrue,
        ),
      ),
    );
    final denied = _repository(
      _Transport((_, _, _) async {
        throw const FajiAuthException(
          'Denied',
          kind: FajiAuthFailureKind.forbidden,
        );
      }),
    );
    await expectLater(
      denied.history(subject: 'customer-1'),
      throwsA(
        isA<ReservationFailure>().having((e) => e.code, 'code', 'forbidden'),
      ),
    );
  });

  test('availability eligibility rejects expired and full slots', () {
    final now = DateTime.utc(2026, 12, 11);
    final base = ReservationAvailability(
      id: availabilityId,
      catalogueId: '33333333-3333-4333-8333-333333333333',
      startsAt: now.add(const Duration(hours: 1)),
      endsAt: now.add(const Duration(hours: 2)),
      remaining: 2,
    );
    expect(base.canFit(2, now: now), isTrue);
    expect(base.canFit(3, now: now), isFalse);
    expect(base.canFit(1, now: now.add(const Duration(hours: 1))), isFalse);
  });

  test(
    'slot conflict response remains a conflict, never a confirmed booking',
    () async {
      final repository = _repository(
        _Transport((_, _, _) async {
          throw const ReservationTransportException(
            statusCode: 409,
            message: 'Slot unavailable or capacity exhausted',
          );
        }),
      );
      await expectLater(
        repository.create(subject: 'customer-1', request: _request()),
        throwsA(
          isA<ReservationFailure>()
              .having((failure) => failure.code, 'code', 'CONFLICT')
              .having((failure) => failure.statusCode, 'statusCode', 409),
        ),
      );
    },
  );

  test('history validates pagination and keeps server records', () async {
    var call = 0;
    final repository = _repository(
      _Transport((path, _, _) async {
        expect(path, contains('/api/v1/customer/reservations?'));
        call++;
        if (call == 1) {
          return {
            'items': [_recordJson()],
            'nextOffset': 1,
          };
        }
        return {
          'items': [_recordJson()],
          'nextOffset': null,
        };
      }),
    );
    final page = await repository.history(subject: 'customer-1');
    expect(page.items.single.id, reservationId);
    final all = await repository.allHistory(subject: 'customer-1', limit: 1);
    expect(all, hasLength(1));
    expect(call, 2);
  });

  test(
    'detail and cancellation use authenticated routes and refresh detail',
    () async {
      final paths = <String>[];
      final repository = _repository(
        _Transport((path, method, _) async {
          paths.add('$method $path');
          if (path.endsWith('/cancellation')) {
            return _recordJson(status: 'cancelled');
          }
          return _recordJson(status: 'cancelled');
        }),
      );
      final result = await repository.cancel(
        subject: 'customer-1',
        id: reservationId,
      );
      expect(result.confirmed, isTrue);
      expect(paths, [
        'POST /api/v1/customer/reservations/$reservationId/cancellation',
        'GET /api/v1/customer/reservations/$reservationId',
      ]);
    },
  );

  test('stale account response is rejected after account clear', () async {
    final gate = Completer<Map<String, Object?>>();
    final repository = _repository(_Transport((_, _, _) => gate.future));
    final pending = repository.create(
      subject: 'customer-1',
      request: _request(),
    );
    await Future<void>.delayed(Duration.zero);
    repository.clearAccount('customer-1');
    gate.complete(_recordJson());
    await expectLater(pending, throwsA(isA<ReservationFailure>()));
  });

  test('reservation decoder rejects incomplete server payloads', () {
    expect(
      () => ReservationRecord.fromJson({'id': reservationId}),
      throwsFormatException,
    );
    expect(
      () => ReservationPage.fromJson({'items': [], 'nextOffset': 'bad'}),
      throwsFormatException,
    );
  });
}

ReservationRequest _request({
  String? availability,
  int guests = 2,
  String? name,
}) => ReservationRequest(
  requestKey: 'retry_key_1',
  availabilityId: availability ?? availabilityId,
  guests: guests,
  guestName: name ?? 'Ada Guest',
);

Map<String, Object?> _recordJson({String status = 'confirmed'}) => {
  'id': reservationId,
  'businessId': 'business-server-id',
  'branchId': 'branch-server-id',
  'availabilityId': availabilityId,
  'guests': 2,
  'guestName': 'Ada Guest',
  'status': status,
  'createdAt': '2026-12-10T10:00:00Z',
};

ApiCustomerReservationRepository _repository(_Transport transport) =>
    ApiCustomerReservationRepository(
      transport: transport,
      discovery: _Discovery(),
    );

class _Transport implements ReservationTransport {
  _Transport(this.handler);
  final Future<Map<String, Object?>?> Function(
    String,
    String,
    Map<String, Object?>?,
  )
  handler;
  @override
  Future<void> requireCustomer(String expectedSubject) async {
    if (expectedSubject != 'customer-1') throw StateError('unexpected account');
  }

  @override
  Future<Map<String, Object?>?> request(
    String path, {
    String method = 'GET',
    Map<String, Object?>? body,
  }) => handler(path, method, body);
}

class _Discovery extends HomeBusinessRepository {
  _Discovery() : super(baseUrl: 'https://api.fajify.com');
}

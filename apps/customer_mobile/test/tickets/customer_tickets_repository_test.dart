import 'package:flutter_test/flutter_test.dart';
import 'package:faji_app/features/payments/data/customer_payments_repository.dart';
import 'package:faji_app/features/tickets/data/customer_tickets_repository.dart';

const _ticketId = '11111111-1111-4111-8111-111111111111';
const _holdId = '22222222-2222-4222-8222-222222222222';
const _eventId = '33333333-3333-4333-8333-333333333333';

class _TicketTransport {
  Map<String, dynamic> response = const {};
  int calls = 0;

  Future<T> request<T>(
    String method,
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    calls++;
    return decode(response);
  }
}

void main() {
  test(
    'retrieves owned ticket pages with backend issued opaque credential',
    () async {
      final transport = _TicketTransport()
        ..response = {
          'items': [
            {
              'id': _ticketId,
              'holdId': _holdId,
              'eventId': _eventId,
              'status': 'issued',
              'startsAt': '2026-12-20T10:00:00Z',
              'endsAt': '2026-12-20T12:00:00Z',
              'redeemedAt': null,
              'qrToken': 'backend-signed-opaque-token',
            },
            {
              'id': _ticketId,
              'holdId': _holdId,
              'eventId': _eventId,
              'status': 'issued',
              'startsAt': '2026-12-20T10:00:00Z',
              'endsAt': '2026-12-20T12:00:00Z',
              'redeemedAt': null,
              'qrToken': 'backend-signed-opaque-token',
            },
          ],
          'nextOffset': 1,
        };
      final repository = CustomerTicketsRepository(
        request: transport.request,
        accountIdentity: () async => 'subject-1',
      );

      final page = await repository.list(limit: 1, offset: 0);
      expect(page.items, hasLength(1));
      expect(page.items.single.id, _ticketId);
      expect(
        page.items.single.backendIssuedCredential,
        'backend-signed-opaque-token',
      );
      expect(page.nextOffset, 1);
      expect(transport.calls, 1);
    },
  );

  test(
    'rejects invalid page cursor, unknown state and absent account',
    () async {
      final transport = _TicketTransport()
        ..response = {'items': [], 'nextOffset': 0};
      final repository = CustomerTicketsRepository(
        request: transport.request,
        accountIdentity: () async => 'subject-1',
      );
      await expectLater(repository.list(offset: 0), throwsFormatException);
      expect(transport.calls, 1);

      transport.response = {
        'items': [
          {
            'id': _ticketId,
            'holdId': _holdId,
            'eventId': _eventId,
            'status': 'expired',
            'startsAt': '2026-12-20T10:00:00Z',
            'endsAt': '2026-12-20T12:00:00Z',
            'redeemedAt': null,
          },
        ],
        'nextOffset': null,
      };
      await expectLater(repository.list(), throwsFormatException);

      final signedOut = CustomerTicketsRepository(
        request: transport.request,
        accountIdentity: () async => null,
      );
      await expectLater(signedOut.list(), throwsStateError);
      expect(transport.calls, 2);
    },
  );
}

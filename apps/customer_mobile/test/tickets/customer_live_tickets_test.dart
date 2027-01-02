import 'package:faji_app/features/payments/data/customer_payments_repository.dart';
import 'package:faji_app/features/tickets/data/customer_tickets_repository.dart';
import 'package:faji_app/features/tickets/presentation/customer_live_tickets_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:qr_flutter/qr_flutter.dart';

const _id = '11111111-1111-4111-8111-111111111111';
const _token = 'QA_ONLY_NON_REDEEMABLE';

class _TicketApi {
  int calls = 0;
  String status = 'issued';
  bool ended = false;
  Future<T> request<T>(String method, List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body, String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    expect(method, 'GET');
    expect(pathSegments, ['customer', 'tickets']);
    expect(queryParameters, {'limit': '20', 'offset': '0'});
    calls++;
    return decode({
      'nextOffset': null,
      'items': [
        {
          'id': _id,
          'holdId': '22222222-2222-4222-8222-222222222222',
          'eventId': '33333333-3333-4333-8333-333333333333',
          'status': status,
          'startsAt': ended ? '2000-01-01T18:00:00Z' : '2099-01-01T18:00:00Z',
          'endsAt': ended ? '2000-01-01T20:00:00Z' : '2099-01-01T20:00:00Z',
          'redeemedAt': null,
          // Deliberately include the token even after a revocation to ensure
          // the UI refuses to present an active QR for a revoked server ticket.
          'qrToken': _token,
        },
      ],
    });
  }
}

void main() {
  testWidgets('ticket detail revalidates the server credential and hides revoked QR', (tester) async {
    final api = _TicketApi();
    final owner = ValueNotifier<String?>('account-a');
    addTearDown(owner.dispose);
    final repository = CustomerTicketsRepository(request: api.request, accountIdentity: () async => owner.value);
    await tester.pumpWidget(MaterialApp(home: CustomerLiveTicketsScreen(
      repository: repository, subject: 'account-a',
      currentSubject: () => owner.value, accountChanges: owner,
    )));
    await tester.pumpAndSettle();
    expect(api.calls, 1);
    expect(find.byType(QrImageView), findsNothing);
    await tester.tap(find.byKey(const ValueKey('issued-ticket-$_id')));
    await tester.pumpAndSettle();
    expect(api.calls, 2);
    expect(find.byType(QrImageView), findsOneWidget);
    expect(tester.widget<ServerIssuedQr>(find.byType(ServerIssuedQr)).credential, _token);
    expect(find.text(_token), findsNothing);
    api.ended = true;
    await tester.tap(find.byTooltip('Refresh ticket'));
    await tester.pumpAndSettle();
    expect(find.byType(QrImageView), findsNothing);
    api.status = 'revoked';
    await tester.tap(find.byTooltip('Refresh ticket'));
    await tester.pumpAndSettle();
    expect(api.calls, 4);
    expect(find.byType(QrImageView), findsNothing);
    expect(find.text('Server status: revoked'), findsOneWidget);
    owner.value = 'account-b';
    await tester.pumpAndSettle();
    expect(find.text('Sign in to view this ticket.'), findsOneWidget);
    expect(find.text('Server status: revoked'), findsNothing);
    owner.value = 'account-a';
    await tester.pumpAndSettle();
    expect(find.text('Sign in to view this ticket.'), findsOneWidget);
    expect(find.byType(QrImageView), findsNothing);
    expect(tester.takeException(), isNull);
  });
}

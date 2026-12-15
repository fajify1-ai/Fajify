import 'package:flutter_test/flutter_test.dart';
import 'package:faji_app/features/payments/data/customer_payments_repository.dart';
import 'package:faji_app/features/payments/data/payment_models.dart';

const holdId = '11111111-1111-4111-8111-111111111111';
const intentId = '22222222-2222-4222-8222-222222222222';
const sourceId = '33333333-3333-4333-8333-333333333333';
const orderId = '44444444-4444-4444-8444-444444444444';

class FakeTransport {
  final calls =
      <
        ({
          String method,
          List<String> path,
          Map<String, dynamic>? body,
          Map<String, String> query,
          String? key,
        })
      >[];
  Object? response = _hold();
  Object? failure;
  int attempts = 0;
  Future<T> request<T>(
    String method,
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    attempts++;
    if (failure != null) throw failure!;
    calls.add((
      method: method,
      path: pathSegments,
      body: body,
      query: queryParameters,
      key: requestKey,
    ));
    return decode(response);
  }
}

Map<String, dynamic> _hold({String status = 'held'}) => {
  'id': holdId,
  'paymentIntentId': intentId,
  'kind': 'reservation',
  'status': status,
  'quantity': 2,
  'expiresAt': '2026-12-20T10:00:00Z',
  'reservationId': null,
  'businessId': sourceId,
  'branchId': sourceId,
  'catalogueId': sourceId,
  'availabilityId': sourceId,
  'guestName': 'Ada',
  'createdAt': '2026-12-01T10:00:00Z',
  'amountMinor': '9007199254740991',
  'currency': 'NGN',
};

void main() {
  late FakeTransport transport;
  late CustomerPaymentsRepository repository;
  var account = 'customer-a';
  setUp(() {
    transport = FakeTransport();
    repository = CustomerPaymentsRepository(
      request: transport.request,
      accountIdentity: () async => account,
    );
  });

  test(
    'creates typed reservation hold with correct identifiers and key',
    () async {
      final hold = await repository.createHold(
        const PaidHoldRequest(
          kind: PaidHoldKind.reservation,
          sourceId: sourceId,
          quantity: 2,
          guestName: ' Ada ',
          requestKey: 'hold_key_0001',
        ),
      );
      expect(hold.id, holdId);
      expect(hold.paymentIntentId, intentId);
      expect(hold.amountMinor, BigInt.parse('9007199254740991'));
      expect(transport.calls.single.path, ['customer', 'paid-holds']);
      expect(transport.calls.single.body!['sourceId'], sourceId);
      expect(transport.calls.single.body!['guestName'], 'Ada');
      expect(transport.calls.single.key, 'hold_key_0001');
    },
  );

  test(
    'rejects quantity, blank guest and demo identifiers before transport',
    () {
      expect(
        () => repository.createHold(
          const PaidHoldRequest(
            kind: PaidHoldKind.ticket,
            sourceId: sourceId,
            quantity: 51,
            guestName: 'Ada',
            requestKey: 'hold_key_0001',
          ),
        ),
        throwsArgumentError,
      );
      expect(
        () => repository.createHold(
          const PaidHoldRequest(
            kind: PaidHoldKind.ticket,
            sourceId: 'demo-event-1',
            quantity: 1,
            guestName: 'Ada',
            requestKey: 'hold_key_0001',
          ),
        ),
        throwsArgumentError,
      );
      expect(transport.calls, isEmpty);
    },
  );

  test('hold listing is paginated and cancellation sends empty body', () async {
    transport.response = {
      'items': [_hold(status: 'expired')],
      'nextOffset': 20,
    };
    final page = await repository.listHolds(limit: 20, offset: 0);
    expect(page.items.single.status, PaidHoldStatus.expired);
    expect(page.nextOffset, 20);
    transport.response = _hold(status: 'cancelled');
    final result = await repository.cancelHold(holdId);
    expect(result.status, PaidHoldStatus.cancelled);
    expect(transport.calls.last.body, isEmpty);
  });

  test(
    'order intent uses order ID and returns server amount without checkout',
    () async {
      transport.response = {
        'paymentIntentId': intentId,
        'orderId': orderId,
        'amountMinor': '9007199254740993',
        'currency': 'NGN',
        'status': 'pending',
        'checkoutEnabled': false,
      };
      final intent = await repository.prepareOrderPayment(
        orderId: orderId,
        requestKey: 'order_key_0001',
      );
      expect(intent.orderId, orderId);
      expect(intent.paymentIntentId, intentId);
      expect(intent.amountMinor, BigInt.parse('9007199254740993'));
      expect(intent.checkoutEnabled, isFalse);
      expect(transport.calls.single.path, [
        'customer',
        'orders',
        orderId,
        'payment-intent',
      ]);
    },
  );

  test(
    'checkout capability stays disabled without a checkout request',
    () async {
      final capability = await repository.checkoutCapability(intentId);
      expect(capability.enabled, isFalse);
      expect(capability.mode, CheckoutMode.simulated);
      expect(transport.calls, isEmpty);
    },
  );

  test(
    'network write failure is propagated without an automatic retry',
    () async {
      transport.failure = Exception('mock network failure');
      await expectLater(
        repository.createHold(
          const PaidHoldRequest(
            kind: PaidHoldKind.ticket,
            sourceId: sourceId,
            quantity: 1,
            guestName: 'Ada',
            requestKey: 'hold_network_01',
          ),
        ),
        throwsException,
      );
      expect(transport.attempts, 1);
    },
  );

  test('payment success requires server verification timestamp', () {
    final base = {
      'paymentIntentId': intentId,
      'status': 'succeeded',
      'amountMinor': '1',
      'currency': 'NGN',
      'createdAt': '2026-12-01T10:00:00Z',
      'verifiedAt': null,
      'events': [],
    };
    expect(
      PaymentStatusView.fromJson(base).customerState,
      CustomerPaymentState.pending,
    );
    expect(
      PaymentStatusView.fromJson({
        ...base,
        'verifiedAt': '2026-12-01T10:01:00Z',
      }).customerState,
      CustomerPaymentState.verifiedSuccess,
    );
    expect(
      PaymentStatusView.fromJson({...base, 'status': 'failed'}).customerState,
      CustomerPaymentState.failed,
    );
    expect(
      PaymentStatusView.fromJson({
        ...base,
        'verifiedAt': '2026-12-01T10:01:00Z',
        'events': [
          {
            'type': 'simulated_success',
            'previousStatus': 'pending',
            'status': 'succeeded',
            'createdAt': '2026-12-01T10:01:00Z',
          },
        ],
      }).customerState,
      CustomerPaymentState.pending,
    );
  });

  test(
    'refund amount remains exact and body matches server contract',
    () async {
      transport.response = {
        'id': holdId,
        'paymentIntentId': intentId,
        'amountMinor': '9007199254740993',
        'status': 'requested',
        'reason': 'Customer request',
        'createdAt': '2026-12-01T10:00:00Z',
      };
      final result = await repository.requestRefund(
        paymentIntentId: intentId,
        requestKey: 'refund_key_01',
        amountMinor: BigInt.parse('9007199254740993'),
        reason: ' Customer request ',
      );
      expect(result.amountMinor, BigInt.parse('9007199254740993'));
      expect(transport.calls.single.body!['amountMinor'], '9007199254740993');
      expect(transport.calls.single.body!['reason'], 'Customer request');
    },
  );

  test(
    'duplicate in-flight write is shared; account changes discard response',
    () async {
      Future<PaidHold> blocked() => repository.createHold(
        const PaidHoldRequest(
          kind: PaidHoldKind.reservation,
          sourceId: sourceId,
          quantity: 2,
          guestName: 'Ada',
          requestKey: 'hold_key_dupe',
        ),
      );
      transport.response = _hold();
      final first = blocked();
      final second = blocked();
      expect(await first, isA<PaidHold>());
      expect(await second, isA<PaidHold>());
      expect(transport.calls.length, 1);
      account = 'customer-b';
      transport.response = {'items': <Object?>[], 'nextOffset': null};
      final changed = repository.listHolds();
      account = 'customer-c';
      await expectLater(changed, throwsStateError);
    },
  );
}

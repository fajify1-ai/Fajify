import 'package:faji_app/features/orders/data/order_models.dart';
import 'package:faji_app/features/payments/application/payment_controller.dart';
import 'package:faji_app/features/payments/data/customer_payments_repository.dart';
import 'package:faji_app/features/payments/data/payment_models.dart';
import 'package:faji_app/features/payments/presentation/customer_order_payment_panel.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const orderId = '11111111-1111-4111-8111-111111111111';
const intentId = '22222222-2222-4222-8222-222222222222';
const foreignId = '33333333-3333-4333-8333-333333333333';
const verifiedAt = '2026-12-23T10:01:00Z';

Map<String, dynamic> payment({
  String id = intentId,
  String status = 'succeeded',
  String amount = '250',
  String? verified = verifiedAt,
}) => {
  'paymentIntentId': id,
  'status': status,
  'amountMinor': amount,
  'currency': 'NGN',
  'createdAt': '2026-12-23T10:00:00Z',
  'verifiedAt': verified,
  'events': [],
};
Map<String, dynamic> receipt({
  String id = intentId,
  String amount = '250',
  String? mode = 'live',
  String verified = verifiedAt,
}) => {
  'id': id,
  'amount_minor': amount,
  'currency': 'NGN',
  'verified_at': verified,
  'payment_mode': ?mode,
  'filename': 'receipt.txt',
  'contentType': 'text/plain',
  'content': 'Server receipt fixture',
};
CustomerOrderDetail order({String status = 'placed', String total = '250'}) =>
    CustomerOrderDetail.fromJson({
      'id': orderId,
      'businessId': foreignId,
      'branchId': foreignId,
      'status': status,
      'totalMinor': total,
      'currency': 'NGN',
      'createdAt': '2026-12-23T09:00:00Z',
      'items': [
        {'catalogueId': foreignId, 'quantity': 2, 'unitPriceMinor': '125'},
      ],
    });

class _Api {
  bool linked = true, submitted = false, failWrite = false, failRead = false;
  String mode = 'legacy', status = 'succeeded';
  Map<String, dynamic> response = payment(), receiptResponse = receipt();
  final calls = <String>[];
  final keys = <String?>[];
  Future<T> request<T>(
    String method,
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    calls.add('$method ${pathSegments.join('/')}');
    if (method == 'POST') {
      expect(pathSegments, ['customer', 'orders', orderId, 'payment-intent']);
      keys.add(requestKey);
      if (failWrite) throw StateError('fixture timeout');
      linked = true;
      return decode({
        'orderId': orderId,
        'paymentIntentId': intentId,
        'amountMinor': '250',
        'currency': 'NGN',
        'status': 'pending',
        'checkoutEnabled': false,
      });
    }
    if (failRead) throw StateError('fixture access denied');
    if (pathSegments.last == 'payment-state') {
      expect(pathSegments, ['customer', 'orders', orderId, 'payment-state']);
      return decode({
        'paymentIntentId': linked ? intentId : null,
        'status': linked ? status : null,
        'mode': linked ? mode : null,
        'submitted': linked && submitted,
        'delivery': false,
      });
    }
    if (pathSegments.last == 'receipt') {
      expect(pathSegments, ['customer', 'payments', intentId, 'receipt']);
      return decode(receiptResponse);
    }
    expect(pathSegments, ['customer', 'payments', intentId]);
    return decode(response);
  }
}

Future<void> _mount(
  WidgetTester tester,
  _Api api,
  ValueNotifier<String?> account, {
  CustomerOrderDetail? detail,
}) async {
  final controller = PaymentController(
    CustomerPaymentsRepository(
      request: api.request,
      accountIdentity: () async => account.value,
    ),
  );
  addTearDown(controller.dispose);
  await tester.pumpWidget(
    MaterialApp(
      home: Scaffold(
        body: SingleChildScrollView(
          child: CustomerOrderPaymentPanel(
            detail: detail ?? order(),
            payments: controller,
            subject: 'owner',
            currentSubject: () => account.value,
            accountChanges: account,
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
}

void main() {
  testWidgets(
    'reopens linked payment, matches receipt mode/time, clears prior proof on tampered response or session change',
    (tester) async {
      final api = _Api();
      final owner = ValueNotifier<String?>('owner');
      await _mount(tester, api, owner);
      expect(api.keys, isEmpty);
      expect(find.text('Payment verified by server'), findsOneWidget);
      await tester.tap(find.text('View server receipt'));
      await tester.pumpAndSettle();
      expect(find.text('Server receipt fixture'), findsOneWidget);
      for (final invalid in [
        receipt(id: foreignId),
        receipt(amount: '999'),
        receipt(verified: '2026-12-23T10:04:00Z'),
        receipt(mode: null),
        receipt(mode: 'test'),
        receipt(mode: 'simulated'),
      ]) {
        api.receiptResponse = invalid;
        await tester.tap(find.text('Refresh payment status'));
        await tester.pumpAndSettle();
        expect(find.text('Payment verified by server'), findsNothing);
        expect(find.text('View server receipt'), findsNothing);
      }
      api.receiptResponse = receipt();
      api.response = payment(id: foreignId);
      await tester.tap(find.text('Refresh payment status'));
      await tester.pumpAndSettle();
      expect(find.text('Payment verified by server'), findsNothing);
      api.response = payment();
      await tester.tap(find.text('Refresh payment status'));
      await tester.pumpAndSettle();
      expect(find.text('Payment verified by server'), findsOneWidget);
      api.failRead = true;
      await tester.tap(find.text('Refresh payment status'));
      await tester.pumpAndSettle();
      expect(find.text('Payment verified by server'), findsNothing);
      expect(find.text('View server receipt'), findsNothing);
      owner.value = null;
      await tester.pumpAndSettle();
      owner.value = 'owner';
      await tester.pumpAndSettle();
      expect(find.text('Sign in to review payment.'), findsOneWidget);
      await tester.pumpWidget(const SizedBox());
      owner.dispose();
    },
  );

  testWidgets(
    'pending, processing, failed and cancelled are not success and cannot prepare a second intent',
    (tester) async {
      final api = _Api()
        ..status = 'pending'
        ..response = payment(status: 'pending', verified: null);
      final owner = ValueNotifier<String?>('owner');
      await _mount(tester, api, owner);
      expect(find.text('Payment not verified'), findsOneWidget);
      api.submitted = true;
      await tester.tap(find.text('Refresh payment status'));
      await tester.pumpAndSettle();
      expect(find.text('Payment processing (not verified)'), findsOneWidget);
      for (final state in ['failed', 'cancelled']) {
        api.status = state;
        api.response = payment(status: state, verified: null);
        await tester.tap(find.text('Refresh payment status'));
        await tester.pumpAndSettle();
        expect(find.text('Payment $state'), findsOneWidget);
        expect(find.text('Prepare payment intent'), findsNothing);
        expect(find.text('View server receipt'), findsNothing);
      }
      expect(api.keys, isEmpty);
      await tester.pumpWidget(const SizedBox());
      owner.dispose();
    },
  );

  testWidgets(
    'same-key preparation retry requires fresh link check, and recovered linked intent prevents a duplicate POST',
    (tester) async {
      final api = _Api()
        ..linked = false
        ..failWrite = true;
      final owner = ValueNotifier<String?>('owner');
      await _mount(tester, api, owner);
      await tester.tap(find.text('Prepare payment intent'));
      await tester.pumpAndSettle();
      expect(find.textContaining('outcome is unknown'), findsOneWidget);
      expect(find.text('Retry same payment preparation'), findsNothing);
      await tester.tap(find.text('Refresh payment status'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Retry same payment preparation'));
      await tester.pumpAndSettle();
      expect(api.keys.length, 2);
      expect(api.keys.first, api.keys.last);
      api.linked = true; // server later reconciles the first attempt
      await tester.tap(find.text('Refresh payment status'));
      await tester.pumpAndSettle();
      expect(find.text('Retry same payment preparation'), findsNothing);
      expect(api.keys.length, 2);
      await tester.pumpWidget(const SizedBox());
      owner.dispose();
    },
  );

  testWidgets('inconsistent order itemization cannot initiate payment', (
    tester,
  ) async {
    final api = _Api()..linked = false;
    final owner = ValueNotifier<String?>('owner');
    await _mount(tester, api, owner, detail: order(total: '100'));
    expect(find.textContaining('itemization does not match'), findsOneWidget);
    expect(find.text('Prepare payment intent'), findsNothing);
    expect(api.keys, isEmpty);
    await tester.pumpWidget(const SizedBox());
    owner.dispose();
  });

  test('success timestamp before intent creation is never verified', () {
    final status = PaymentStatusView.fromJson(
      payment(verified: '2026-12-23T09:00:00Z'),
    );
    expect(status.customerState, CustomerPaymentState.pending);
    expect(
      CustomerReceipt.fromJson(receipt(verified: '2026-12-23T09:00:00Z'))
          .matches(status),
      isFalse,
    );
  });
}

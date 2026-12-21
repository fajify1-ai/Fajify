import 'dart:convert';

import 'package:faji_business/core/business_api.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/core/services.dart';
import 'package:faji_business/features/account.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

class _Fixture {
  final kinds = <String?>[];
  bool failFinance = false;
  String? environment = 'simulated';
  bool recipient = true;
  String eligible = '675000';
  String? payable = '1575000';

  Future<http.Response> call(http.Request request) async {
    expect(request.method, 'GET', reason: 'Tests must not submit payments or payouts.');
    if (request.url.path.endsWith('/settlement-summary')) {
      return http.Response(jsonEncode({
        'environment': environment, 'recipient': recipient, 'eligibleMinor': eligible,
      }), 200);
    }
    expect(request.url.path, '/api/v1/businesses/fixture/finance');
    final kind = request.url.queryParameters['kind'];
    kinds.add(kind);
    if (failFinance) return http.Response('{"message":"Fixture finance unavailable"}', 503);
    return http.Response(jsonEncode({
      if (payable != null) 'payableMinor': payable,
      'recoveryDebtMinor': '1000',
      'policy': {'commissionBps': 1000},
      'payments': [
        if (kind != 'withdrawals')
          {'id': 'payment-reference', 'status': 'succeeded', 'amount_minor': '1750000',
            'created_at': '2026-12-21T09:30:00Z', 'commission_minor': '175000',
            'merchant_minor': '1575000', 'gateway_fee_minor': '5000'},
      ],
      'batches': [
        if (kind != 'payments')
          {'id': 'payout-reference', 'status': 'pending', 'amountMinor': '100000',
            'createdAt': '2026-12-21T11:00:00Z'},
      ],
    }), 200);
  }
}

BusinessController _controller(_Fixture fixture, {String role = 'owner'}) =>
    BusinessController(repository: BusinessApiRepository(BusinessApiClient(
      const BusinessConfig(apiBaseUrl: 'https://bank-design-fixture.invalid', useMocks: false),
      accessToken: () async => 'synthetic',
      client: MockClient(fixture.call),
    )))
      ..session = SessionStatus.merchant
      ..businessId = 'fixture'
      ..account = BusinessIdentity(
        subject: 'merchant', roles: {}, businessMemberships: {'fixture'},
        membershipRoles: {'fixture': role}, membershipStatuses: {'fixture': 'approved'},
      );

Widget _screen(BusinessController controller, Brightness brightness) => MaterialApp(
  theme: ThemeData(brightness: brightness, useMaterial3: true),
  home: Scaffold(body: EarningsPage(controller: controller)),
);

Finder _card(String name) => find.byKey(ValueKey('bank-payout-$name'));
Finder _textIn(String name, String text) =>
    find.descendant(of: _card(name), matching: find.text(text));

void main() {
  for (final device in <(Size, Brightness)>[
    (const Size(320, 800), Brightness.dark),
    (const Size(900, 1050), Brightness.light),
  ]) {
    testWidgets('Bank page separates amounts and controls at ${device.$1.width} in ${device.$2}',
      (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = device.$1;
      addTearDown(tester.view.resetDevicePixelRatio);
      addTearDown(tester.view.resetPhysicalSize);
      final fixture = _Fixture();
      final controller = _controller(fixture);
      addTearDown(controller.dispose);
      await tester.pumpWidget(_screen(controller, device.$2));
      await tester.pumpAndSettle();
      expect(find.text('Bank and payout'), findsOneWidget);
      expect(_textIn('payable', 'Ledger payable'), findsOneWidget);
      expect(_textIn('payable', '₦15,750'), findsOneWidget);
      expect(_textIn('eligible', 'Eligible for payout'), findsOneWidget);
      expect(_textIn('eligible', '₦6,750'), findsOneWidget);
      expect(_textIn('bank-details', 'Simulation account'), findsOneWidget);
      expect(_textIn('action', 'Payout controls'), findsOneWidget);
      expect(_textIn('action', 'Simulation only. No bank transfer will be sent.'), findsOneWidget);
      expect(find.text('Recovery debt'), findsOneWidget);
      expect(find.text('Gateway fee'), findsOneWidget);
      expect(find.text('Transaction history'), findsOneWidget);
      final ledger = tester.getTopLeft(_card('payable'));
      final eligible = tester.getTopLeft(_card('eligible'));
      if (device.$1.width < 600) {
        expect(eligible.dx, closeTo(ledger.dx, 1));
        expect(eligible.dy, greaterThan(ledger.dy));
      } else {
        expect(eligible.dy, closeTo(ledger.dy, 1));
        expect(eligible.dx, greaterThan(ledger.dx));
      }
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('Bank status distinguishes real zero ledger from unavailable eligibility; managers cannot withdraw',
    (tester) async {
    final fixture = _Fixture()
      ..environment = null
      ..recipient = false
      ..eligible = '0'
      ..payable = '0';
    final controller = _controller(fixture, role: 'manager');
    addTearDown(controller.dispose);
    await tester.pumpWidget(_screen(controller, Brightness.light));
    await tester.pumpAndSettle();
    expect(_textIn('payable', '₦0'), findsOneWidget);
    expect(_textIn('eligible', '—'), findsOneWidget);
    expect(_textIn('bank-details', 'Live payouts unavailable'), findsOneWidget);
    expect(_textIn('action', 'Only the owner can withdraw here.'), findsOneWidget);
    expect(find.text('Simulate withdrawal'), findsNothing);
  });

  testWidgets('Finance error stays unknown and retries; Payments and Withdrawals preserve server filters',
    (tester) async {
    final fixture = _Fixture()..failFinance = true;
    final controller = _controller(fixture);
    addTearDown(controller.dispose);
    await tester.pumpWidget(_screen(controller, Brightness.light));
    await tester.pumpAndSettle();
    expect(find.text('Unable to load Bank and payout.'), findsOneWidget);
    expect(_textIn('payable', '—'), findsOneWidget);
    expect(_textIn('eligible', '—'), findsOneWidget);
    expect(find.text('Simulate withdrawal'), findsNothing);
    fixture.failFinance = false;
    final retry = find.text('Retry');
    await tester.ensureVisible(retry);
    await tester.tap(retry);
    await tester.pumpAndSettle();
    expect(_textIn('payable', '₦15,750'), findsOneWidget);
    expect(_textIn('eligible', '₦6,750'), findsOneWidget);
    for (final item in ['Payments', 'Withdrawals']) {
      final chip = find.widgetWithText(ChoiceChip, item);
      await tester.ensureVisible(chip);
      await tester.pumpAndSettle();
      await tester.tap(chip);
      await tester.pumpAndSettle();
      expect(fixture.kinds.last, item.toLowerCase());
      expect(find.text(item == 'Payments' ? 'Settlement withdrawal' : 'Customer payment'), findsNothing);
    }
    expect(tester.takeException(), isNull);
  });
}

import 'package:faji_business/core/business_api.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/core/services.dart';
import 'package:faji_business/features/account.dart';
import 'package:faji_business/shared/business_language.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

BusinessController _liveController({String approval = 'approved'}) {
  final repository = BusinessApiRepository(BusinessApiClient(
    const BusinessConfig(apiBaseUrl: 'https://bank-copy-fixture.invalid', useMocks: false),
    accessToken: () async => 'synthetic',
    client: MockClient((request) async {
      expect(request.method, 'GET');
      return switch (request.url.path) {
        '/api/v1/businesses/vendor/settlement-summary' =>
          http.Response('{"eligibleMinor":"675000","environment":"simulated","recipient":true}', 200),
        '/api/v1/businesses/vendor/finance' =>
          http.Response('{"payableMinor":"1575000","recoveryDebtMinor":"1000","payments":[],"batches":[]}', 200),
        _ => throw StateError('Unexpected fixture request: ${request.url.path}'),
      };
    }),
  ));
  return BusinessController(repository: repository)
    ..session = SessionStatus.merchant
    ..businessId = 'vendor'
    ..account = BusinessIdentity(
      subject: 'owner',
      roles: {},
      businessMemberships: {'vendor'},
      membershipStatuses: {'vendor': approval},
      membershipRoles: {'vendor': 'owner'},
    );
}

void main() {
  testWidgets('Bank and payout uses the exact title and equivalent web payout copy', (tester) async {
    final controller = _liveController();
    addTearDown(controller.dispose);
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: EarningsPage(controller: controller))));
    await tester.pumpAndSettle();
    expect(find.text('Bank and payout'), findsOneWidget);
    expect(find.text('Earnings'), findsNothing);
    expect(find.text('Eligible for payout'), findsOneWidget);
    expect(find.text('₦6,750'), findsOneWidget);
    final ledgerCard = find.byKey(const ValueKey('bank-payout-payable'));
    expect(find.descendant(of: ledgerCard, matching: find.text('Ledger payable')), findsOneWidget);
    expect(find.descendant(of: ledgerCard, matching: find.text('₦15,750')), findsOneWidget);
    expect(find.text('Simulation only. No bank transfer will be sent.'), findsOneWidget);
    expect(find.text('Refresh balances'), findsOneWidget);
    final amount = find.byType(TextField).first;
    await tester.ensureVisible(amount);
    await tester.enterText(amount, '25');
    final simulate = find.text('Simulate withdrawal');
    await tester.ensureVisible(simulate);
    await tester.pumpAndSettle();
    await tester.tap(simulate);
    await tester.pumpAndSettle();
    expect(find.text('Simulate withdrawal of ₦25?'), findsOneWidget);
    expect(find.text('Confirm simulated payout'), findsOneWidget);
    expect(find.text('This deducts the amount from your simulated balance. No real money moves.'),
      findsOneWidget);
  });

  testWidgets('Pending Bank and payout title follows all four saved locales', (tester) async {
    final controller = _liveController(approval: 'pending');
    addTearDown(controller.dispose);
    const titles = {
      'pcm': 'Bank and payout',
      'yo': 'Báńkì àti ìsanwó',
      'ig': 'Ụlọ akụ na mwepụ ego',
      'ha': 'Banki da fitar da kuɗi',
    };
    for (final entry in titles.entries) {
      await tester.pumpWidget(MaterialApp(home: BusinessLanguage(
        code: entry.key, choose: (_) {},
        child: Scaffold(body: EarningsPage(controller: controller)),
      )));
      await tester.pumpAndSettle();
      expect(find.text(entry.value), findsOneWidget, reason: entry.key);
      expect(find.text('Earnings'), findsNothing);
    }
  });

  testWidgets('Sample finance has the same title without changing its mock disclaimer', (tester) async {
    final controller = BusinessController();
    addTearDown(controller.dispose);
    await tester.pumpWidget(MaterialApp(home: Scaffold(body: EarningsPage(controller: controller))));
    await tester.pumpAndSettle();
    expect(find.text('Bank and payout'), findsOneWidget);
    expect(find.text('Demonstration amount, not a payable balance.'), findsOneWidget);
    expect(find.text('Earnings'), findsNothing);
  });
}

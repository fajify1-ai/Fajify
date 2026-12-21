import 'dart:convert';

import 'package:faji_business/core/business_api.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/core/models.dart';
import 'package:faji_business/core/services.dart';
import 'package:faji_business/features/dashboard.dart';
import 'package:faji_business/shared/business_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

class _FinanceFixture {
  Object? payable = '1575000';
  int overviewStatus = 403;
  int counts = 0;
  int settlementReads = 0;
  bool fail = false;

  Future<http.Response> request(http.Request request) async {
    expect(request.method, 'GET');
    if (request.url.path == '/api/v1/businesses/merchant/finance') {
      counts++;
      expect(request.url.queryParameters['offset'], '0');
      expect(request.url.queryParameters['limit'], isNotEmpty);
      if (fail) return http.Response('{"message":"Finance unavailable"}', 503);
      return http.Response(jsonEncode({
        if (payable != null) 'payableMinor': payable,
        'recoveryDebtMinor': '0',
        'payments': [],
        'batches': [],
      }), 200);
    }
    if (request.url.path == '/api/v1/businesses/merchant/overview') {
      return http.Response('{"message":"Overview not available"}', overviewStatus);
    }
    if (request.url.path.startsWith('/api/v1/businesses/merchant/branches/branch-2/')) {
      final records = switch (request.url.pathSegments.last) {
        'availability' || 'catalogue' => [],
        'orders' => [{
          'id': 'branch-order', 'customer_subject': 'customer', 'status': 'placed',
          'total_minor': '1750000', 'currency': 'NGN', 'created_at': '2026-12-21T09:30:00Z',
        }],
        'reservations' => [{
          'id': 'branch-reservation', 'availability_id': 'test-slot',
          'customer_subject': 'customer', 'guests': 2, 'status': 'confirmed',
          'created_at': '2026-12-21T10:30:00Z',
        }],
        _ => throw StateError('Unexpected branch path: ${request.url.path}'),
      };
      return http.Response(jsonEncode(records), 200);
    }
    expect(request.url.path, '/api/v1/businesses/merchant/settlement-summary');
    settlementReads++;
    return http.Response('{"eligibleMinor":"675000","recipient":true,"environment":"simulated"}', 200);
  }
}

const _branch = MerchantBranch(
  id: 'branch-2', businessId: 'merchant', name: 'Branch 2', active: true,
  timezone: 'Africa/Lagos',
);

MerchantOverview _overview({bool withDailyCollections = true}) {
  final today = lagosClock(DateTime.now()).toIso8601String().substring(0, 10);
  return MerchantOverview(
    branches: 2,
    catalogueItems: 5,
    reservations: 2,
    orders: 6,
    fulfilledOrderTotalMinor: 2500000,
    collections: withDailyCollections ? {today: 1750000} : {},
  );
}

BusinessController _controller(_FinanceFixture fixture) {
  final repository = BusinessApiRepository(BusinessApiClient(
    const BusinessConfig(apiBaseUrl: 'https://finance-fixture.invalid', useMocks: false),
    accessToken: () async => 'synthetic',
    client: MockClient(fixture.request),
  ))..selectBranch(_branch.id);
  return BusinessController(repository: repository)
    ..session = SessionStatus.merchant
    ..businessId = 'merchant'
    ..selectedBranchId = _branch.id
    ..state = LoadState.empty
    ..branches = [_branch]
    ..overview = _overview()
    ..account = const BusinessIdentity(
      subject: 'owner',
      roles: {},
      businessMemberships: {'merchant'},
      membershipStatuses: {'merchant': 'approved'},
      membershipRoles: {'merchant': 'owner'},
    );
}

Widget _dashboard(BusinessController controller) => MaterialApp(
  home: Scaffold(body: DashboardPage(controller: controller)),
);

Finder _card(String label) => find.ancestor(
  of: find.text(label),
  matching: find.byType(Panel),
).first;

void main() {
  testWidgets('Branch 2 dashboard matches ledger and business-wide counters, without inventing local tasks', (tester) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(390, 844);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    final fixture = _FinanceFixture();
    final controller = _controller(fixture);
    addTearDown(controller.dispose);

    await tester.pumpWidget(_dashboard(controller));
    await tester.pumpAndSettle();

    expect(find.text('₦17,500'), findsWidgets);
    expect(find.text('₦15,750'), findsOneWidget);
    expect(find.text('₦6,750'), findsNothing);
    expect(fixture.counts, 1);
    expect(fixture.settlementReads, 0);
    expect(find.descendant(of: _card('RESERVATIONS'), matching: find.text('2')), findsOneWidget);
    expect(find.descendant(of: _card('ORDERS'), matching: find.text('6')), findsOneWidget);
    expect(find.text('Across all branches'), findsNWidgets(2));
    expect(find.text('Selected branch'), findsOneWidget);
    expect(find.text('0 upcoming bookings'), findsOneWidget);
    expect(find.text('0 active orders'), findsOneWidget);
    expect(tester.takeException(), isNull);

    final earnings = await (controller.repository as BusinessApiRepository).funds('merchant');
    expect(earnings.eligible, 675000);
    expect(earnings.payable, 1575000);
    expect(fixture.settlementReads, 1);
  });

  testWidgets('Finance failure and missing daily collection do not substitute unrelated money or erase totals', (tester) async {
    final fixture = _FinanceFixture()..fail = true;
    final controller = _controller(fixture)..overview = _overview(withDailyCollections: false);
    addTearDown(controller.dispose);

    await tester.pumpWidget(_dashboard(controller));
    await tester.pumpAndSettle();
    expect(find.text('Daily collections unavailable'), findsWidgets);
    expect(find.text('₦25,000'), findsNothing);
    expect(find.text('₦6,750'), findsNothing);
    expect(find.descendant(of: _card('RESERVATIONS'), matching: find.text('2')), findsOneWidget);
    expect(find.descendant(of: _card('ORDERS'), matching: find.text('6')), findsOneWidget);
    final retry = find.widgetWithText(TextButton, 'Retry');
    await tester.ensureVisible(retry);
    fixture.fail = false;
    fixture.payable = null;
    await tester.tap(retry);
    await tester.pumpAndSettle();
    expect(find.text('₦0'), findsNothing);
    expect(retry, findsOneWidget);
    fixture.payable = 1575000;
    await tester.tap(retry);
    await tester.pumpAndSettle();
    expect(find.text('₦15,750'), findsOneWidget);

    fixture.payable = 1600000;
    controller.data = const BusinessSnapshot(
      reservations: [], orders: [], menu: [],
      services: [BusinessCapability('example', 'Example', '', true, '', '', '', 0)],
    );
    await tester.pumpWidget(_dashboard(controller));
    await tester.pumpAndSettle();
    expect(find.text('₦16,000'), findsOneWidget);
    expect(find.text('₦15,750'), findsNothing);
    expect(fixture.counts, 4);
  });

  testWidgets('Denied overview never leaks figures or masks readable branch lists and a real zero balance', (tester) async {
    final fixture = _FinanceFixture()..payable = 0;
    final controller = _controller(fixture);
    addTearDown(controller.dispose);
    final repository = controller.repository as BusinessApiRepository;
    final snapshot = await repository.load('merchant');
    expect(snapshot.orders.single.id, 'branch-order');
    expect(snapshot.reservations.single.id, 'branch-reservation');
    expect(repository.lastOverview, isNull);

    // Keep the screenshot's empty selected-branch lists for the UI assertion.
    controller.overview = repository.lastOverview;
    await tester.pumpWidget(_dashboard(controller));
    await tester.pumpAndSettle();
    expect(find.text('₦0'), findsOneWidget);
    expect(find.text('Daily collections unavailable'), findsWidgets);
    expect(find.descendant(of: _card('ORDERS'), matching: find.text('—')), findsOneWidget);
    expect(find.descendant(of: _card('RESERVATIONS'), matching: find.text('—')), findsOneWidget);
    expect(fixture.settlementReads, 0);

    fixture.payable = 'not-money';
    await expectLater(repository.dashboardPayableBalance('merchant'), throwsA(isA<BusinessApiFailure>()));
    fixture.overviewStatus = 401;
    await expectLater(
      repository.load('merchant'),
      throwsA(isA<BusinessApiFailure>().having((failure) => failure.statusCode, 'statusCode', 401)),
    );
  });

  testWidgets('No selected branch still shows business-wide data without fabricated next tasks', (tester) async {
    final controller = _controller(_FinanceFixture())..selectedBranchId = null;
    addTearDown(controller.dispose);
    await tester.pumpWidget(_dashboard(controller));
    await tester.pumpAndSettle();
    expect(find.text('₦15,750'), findsOneWidget);
    expect(find.text('Across all branches'), findsNWidgets(2));
    expect(find.text('Selected branch'), findsNothing);
    expect(find.text('Next tasks'), findsNothing);
    expect(find.text('Manage branch operations'), findsOneWidget);
  });
}

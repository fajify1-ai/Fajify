import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:integration_test/integration_test.dart';
import 'package:faji_business/app/business_app.dart';
import 'package:faji_business/core/business_api.dart' as api;
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/core/models.dart';
import 'package:faji_business/core/services.dart';

class _ApprovedIdentity implements IdentityService {
  const _ApprovedIdentity();

  static const _identity = BusinessIdentity(
    subject: 'device-test',
    roles: {'merchant'},
    businessMemberships: {'device-business'},
    membershipRoles: {'device-business': 'owner'},
    membershipStatuses: {'device-business': 'approved'},
  );

  @override
  Future<BusinessIdentity?> restoreSession() async => _identity;

  @override
  Future<BusinessIdentity?> validateSession() async => _identity;

  @override
  Future<BusinessIdentity> signIn() async => _identity;

  @override
  Future<void> signOut() async {}
}

class _DeviceOrderRepository extends api.BusinessApiRepository {
  _DeviceOrderRepository()
    : super(
        api.BusinessApiClient(
          const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
          accessToken: () async => 'integration-test',
        ),
      );

  final List<MerchantOrder> orderRecords = [
    const MerchantOrder(
      'accept-order',
      'Accept transition test',
      'Device sample customer',
      120000,
      OrderStage.fresh,
      2,
    ),
    const MerchantOrder(
      'cancel-order',
      'Cancellation flow test',
      'Device sample customer',
      150000,
      OrderStage.fresh,
      4,
    ),
    const MerchantOrder(
      'accepted-order',
      'Accepted status test',
      'Device sample customer',
      80000,
      OrderStage.accepted,
      5,
    ),
    const MerchantOrder(
      'preparing-order',
      'Preparing status test',
      'Device sample customer',
      90000,
      OrderStage.preparing,
      8,
    ),
    const MerchantOrder(
      'ready-order',
      'Ready status test',
      'Device sample customer',
      70000,
      OrderStage.ready,
      10,
    ),
    const MerchantOrder(
      'completed-order',
      'Completed status test',
      'Device sample customer',
      60000,
      OrderStage.completed,
      12,
    ),
    const MerchantOrder(
      'cancelled-order',
      'Cancelled status test',
      'Device sample customer',
      50000,
      OrderStage.cancelled,
      15,
    ),
  ];
  final submittedStatuses = <String>[];

  @override
  Future<BusinessSnapshot> load(String businessId) async => BusinessSnapshot(
    reservations: const [],
    orders: List.unmodifiable(orderRecords),
    menu: const [],
    services: const [],
  );

  @override
  Future<MerchantOrder> advanceOrder(String businessId, String orderId) async {
    final current = orderRecords.firstWhere((order) => order.id == orderId);
    final next = switch (current.stage) {
      OrderStage.fresh => OrderStage.accepted,
      OrderStage.accepted => OrderStage.preparing,
      OrderStage.preparing => OrderStage.ready,
      OrderStage.ready => OrderStage.completed,
      OrderStage.completed || OrderStage.cancelled => current.stage,
    };
    final updated = current.withStage(next);
    _replace(updated);
    return updated;
  }

  @override
  Future<api.MerchantOrder> setOrderStatus(
    String businessId,
    String branchId,
    String orderId,
    String status, {
    String? cancellationReason,
  }) async {
    submittedStatuses.add(status);
    final current = orderRecords.firstWhere((order) => order.id == orderId);
    final updated = current.withStage(OrderStage.cancelled);
    _replace(updated);
    return api.MerchantOrder(
      id: updated.id,
      customerSubject: 'device-test',
      status: status,
      totalMinor: updated.amount,
      currency: updated.currency,
      createdAt: DateTime.now(),
    );
  }

  void _replace(MerchantOrder updated) {
    final index = orderRecords.indexWhere((order) => order.id == updated.id);
    orderRecords[index] = updated;
  }
}

void main() {
  IntegrationTestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('Orders filters, transitions, cancellation, empty and QR flows', (
    tester,
  ) async {
    final repository = _DeviceOrderRepository()..selectBranch('device-branch');
    final controller =
        BusinessController(
            repository: repository,
            identity: const _ApprovedIdentity(),
          )
          ..businessId = 'device-business'
          ..selectedBranchId = 'device-branch'
          ..session = SessionStatus.merchant
          ..account = _ApprovedIdentity._identity
          ..state = LoadState.data;
    controller.data = await repository.load(controller.businessId);
    addTearDown(controller.dispose);

    await tester.pumpWidget(
      BusinessApp(
        controller: controller,
        initialLocation: '/orders',
        config: const BusinessConfig(),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('Active 5'), findsOneWidget);
    await tester.ensureVisible(find.text('Accepted 1'));
    await tester.tap(find.text('Accepted 1'));
    await tester.pumpAndSettle();
    expect(find.text('Accepted status test'), findsOneWidget);
    expect(find.text('Start preparation'), findsWidgets);

    await tester.ensureVisible(find.text('New 2'));
    await tester.tap(find.text('New 2'));
    await tester.pumpAndSettle();
    Future<void> chooseFilter(String label) async {
      final filter = find.text(label);
      await tester.ensureVisible(filter);
      await tester.tap(filter);
      await tester.pumpAndSettle();
    }

    Future<void> advanceTo(String nextFilter) async {
      final action = find.byKey(const ValueKey('advance-accept-order'));
      await tester.ensureVisible(action);
      await tester.tap(action);
      await tester.pumpAndSettle();
      await chooseFilter(nextFilter);
    }

    await advanceTo('Accepted 2');
    await advanceTo('Preparing 2');
    await advanceTo('Ready 2');
    final complete = find.byKey(const ValueKey('advance-accept-order'));
    await tester.ensureVisible(complete);
    await tester.tap(complete);
    await tester.pumpAndSettle();
    expect(
      repository.orderRecords
          .firstWhere((order) => order.id == 'accept-order')
          .stage,
      OrderStage.completed,
    );

    await tester.ensureVisible(find.text('New 1'));
    await tester.tap(find.text('New 1'));
    await tester.pumpAndSettle();
    final details = find.text('View details').first;
    await tester.ensureVisible(details);
    await tester.tap(details);
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Cancel order'));
    await tester.tap(find.text('Cancel order'));
    await tester.pumpAndSettle();
    expect(find.text('Cancel this order?'), findsOneWidget);
    expect(
      find.text('Cancellation reason'),
      findsOneWidget,
    );
    await tester.ensureVisible(find.text('Keep order'));
    await tester.tap(find.text('Keep order'));
    await tester.pumpAndSettle();
    expect(repository.submittedStatuses, isEmpty);

    await tester.ensureVisible(find.text('Cancel order'));
    await tester.tap(find.text('Cancel order'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Cancellation reason'));
    await tester.tap(find.text('Cancellation reason'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Item unavailable').last);
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Confirm cancel'));
    await tester.tap(find.text('Confirm cancel'));
    await tester.pumpAndSettle();
    expect(repository.submittedStatuses, ['cancelled']);
    expect(
      repository.orderRecords
          .firstWhere((order) => order.id == 'cancel-order')
          .stage,
      OrderStage.cancelled,
    );

    await chooseFilter('Active 3');
    repository.orderRecords.clear();
    final reload = controller.reload();
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 1));
    await reload;
    await tester.pumpAndSettle();
    expect(find.text('No active orders'), findsOneWidget);

    await tester.tap(find.text('Scan QR to Verify Order Recipient'));
    await tester.pump(const Duration(milliseconds: 350));
    expect(find.text('QR Scanner'), findsOneWidget);
    expect(
      find.textContaining('Live verification is unavailable'),
      findsOneWidget,
    );
    expect(find.text('SAMPLE CODE'), findsNothing);
    expect(find.text('RECENT SCANS'), findsOneWidget);
    expect(find.text('No live scan history is available.'), findsOneWidget);
    await tester.tap(find.byTooltip('Close scanner'));
    await tester.pump(const Duration(milliseconds: 350));
    expect(
      tester.widget<NavigationBar>(find.byType(NavigationBar)).selectedIndex,
      2,
    );
  });
}

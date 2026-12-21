import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_business/app/business_app.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/core/models.dart';
import 'package:faji_business/core/services.dart';

Future<BusinessController> openOrders(WidgetTester tester) async {
  tester.view.physicalSize = const Size(390, 844);
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  final controller = BusinessController(
    repository: MockBusinessRepository(delay: Duration.zero),
  );
  await tester.runAsync(() => controller.enterDemo());
  await tester.pumpWidget(
    BusinessApp(
      controller: controller,
      initialLocation: '/orders',
      config: const BusinessConfig(),
    ),
  );
  await tester.pumpAndSettle();
  addTearDown(controller.dispose);
  return controller;
}

void main() {
  testWidgets('status filters preserve Accepted and Cancelled orders', (
    tester,
  ) async {
    final controller = await openOrders(tester);
    final original = controller.data;
    controller.data = BusinessSnapshot(
      reservations: original.reservations,
      orders: [
        ...original.orders,
        const MerchantOrder(
          'accepted-test',
          'Accepted sample order',
          'Sample guest',
          10000,
          OrderStage.accepted,
          8,
        ),
        const MerchantOrder(
          'cancelled-test',
          'Cancelled sample order',
          'Sample guest',
          10000,
          OrderStage.cancelled,
          10,
        ),
      ],
      menu: original.menu,
      services: original.services,
    );
    controller.notifyListeners();
    await tester.pump();

    expect(find.text('Active 4'), findsOneWidget);
    await tester.ensureVisible(find.text('Accepted 1'));
    await tester.tap(find.text('Accepted 1'));
    await tester.pumpAndSettle();
    expect(find.text('Accepted sample order'), findsOneWidget);
    expect(find.text('Start preparing'), findsOneWidget);

    await tester.ensureVisible(find.text('Cancelled 1'));
    await tester.tap(find.text('Cancelled 1'));
    await tester.pumpAndSettle();
    expect(find.text('Cancelled sample order'), findsOneWidget);
    expect(find.text('Cancel order'), findsNothing);
  });

  testWidgets(
    'order details use a compact anchored sheet and expose data limits',
    (tester) async {
      await openOrders(tester);
      final details = find.text('View details').first;
      await tester.ensureVisible(details);
      await tester.tap(details);
      await tester.pumpAndSettle();

      expect(find.text('ORDER DETAILS'), findsOneWidget);
      expect(find.text('Order progress'), findsOneWidget);
      expect(find.text('Customer paid'), findsOneWidget);
      expect(find.text('Sample commission (12%)'), findsOneWidget);
      expect(find.text('Sample net earnings'), findsOneWidget);
      expect(
        find.text(
          'DEMO · Sample totals only; not a settlement balance. No live order or payment was changed.',
        ),
        findsOneWidget,
      );
      expect(find.byTooltip('Close order details'), findsOneWidget);
      expect(find.descendant(
        of: find.byKey(const ValueKey('order-details-action-area')),
        matching: find.text('Accept'),
      ), findsOneWidget);
      expect(find.descendant(
        of: find.byKey(const ValueKey('order-details-action-area')),
        matching: find.text('Cancel order'),
      ), findsOneWidget);
      expect(
        find.byKey(const ValueKey('order-progress-panel')),
        findsOneWidget,
      );
      expect(
        find.byKey(const ValueKey('order-details-action-area')),
        findsOneWidget,
      );

      final modal = tester.getRect(
        find.byKey(const ValueKey('order-details-modal')),
      );
      expect(modal.height, lessThan(700));
      expect(modal.bottom, greaterThan(800));
      expect(find.byType(NavigationBar), findsOneWidget);

      await tester.tap(find.byTooltip('Close order details'));
      await tester.pumpAndSettle();
      expect(
        find.text('Track every order from new to completed'),
        findsOneWidget,
      );
    },
  );

  testWidgets(
    'order progress marks reached stages without completing cancelled orders',
    (tester) async {
      final controller = await openOrders(tester);
      final original = controller.data;
      const cases = [
        (OrderStage.fresh, 1),
        (OrderStage.preparing, 2),
        (OrderStage.ready, 3),
        (OrderStage.completed, 4),
        (OrderStage.cancelled, 0),
      ];

      for (final (stage, reached) in cases) {
        controller.data = BusinessSnapshot(
          reservations: original.reservations,
          orders: [
            MerchantOrder(
              'progress-${stage.name}',
              'Progress sample',
              'Sample guest',
              10000,
              stage,
              1,
            ),
          ],
          menu: original.menu,
          services: original.services,
        );
        controller.orderFilter = stageLabel(stage);
        controller.notifyListeners();
        await tester.pumpAndSettle();

        final details = find.text('View details');
        await tester.ensureVisible(details);
        await tester.tap(details);
        await tester.pumpAndSettle();

        expect(find.byIcon(Icons.check), findsNWidgets(reached));
        if (stage == OrderStage.completed || stage == OrderStage.cancelled) {
          expect(
            find.byKey(const ValueKey('order-details-action-area')),
            findsNothing,
          );
        } else {
          expect(
            find.byKey(const ValueKey('order-details-action-area')),
            findsOneWidget,
          );
        }
        if (stage == OrderStage.cancelled) {
          expect(find.text('Order cancelled'), findsOneWidget);
          expect(find.textContaining('backend response'), findsNothing);
        }

        await tester.tap(find.byTooltip('Close order details'));
        await tester.pumpAndSettle();
      }
    },
  );

  testWidgets('order scanner closes back to Orders with Orders selected', (
    tester,
  ) async {
    await openOrders(tester);
    await tester.tap(find.text('Scan QR to Verify Order Recipient'));
    await tester.pump(const Duration(milliseconds: 350));

    expect(find.text('QR Scanner'), findsOneWidget);
    expect(
      find.text('Supports order recipient QR codes only.'),
      findsOneWidget,
    );
    expect(find.byIcon(Icons.search), findsOneWidget);
    expect(find.text('Tap to simulate scan'), findsOneWidget);
    expect(find.text('Demo testing controls'), findsNothing);
    expect(find.text('DEMO · Lagos guest A'), findsOneWidget);
    expect(find.byType(NavigationBar), findsNothing);

    await tester.tap(find.byKey(const ValueKey('simulate-order-scan')));
    await tester.pump(const Duration(milliseconds: 100));
    expect(
      find.text(
        'Demo recipient verified locally. No live order was fulfilled.',
      ),
      findsOneWidget,
    );
    expect(find.text('Jollof Rice & Chicken · order-1'), findsOneWidget);

    await tester.tap(find.byTooltip('Close scanner'));
    await tester.pump(const Duration(milliseconds: 350));
    expect(
      find.text('Track every order from new to completed'),
      findsOneWidget,
    );
    expect(
      tester.widget<NavigationBar>(find.byType(NavigationBar)).selectedIndex,
      2,
    );
  });

  testWidgets('order detail action bar stays reachable on a short screen', (
    tester,
  ) async {
    await openOrders(tester);
    tester.view.physicalSize = const Size(390, 640);

    final details = find.text('View details').first;
    await tester.ensureVisible(details);
    await tester.tap(details);
    await tester.pumpAndSettle();

    expect(tester.takeException(), isNull);
    expect(find.descendant(
        of: find.byKey(const ValueKey('order-details-action-area')),
        matching: find.text('Accept'),
      ), findsOneWidget);
    expect(
      find.byKey(const ValueKey('order-details-action-area')),
      findsOneWidget,
    );
    final sheet = tester.getRect(
      find.byKey(const ValueKey('order-details-modal')),
    );
    expect(sheet.bottom, greaterThan(600));
    expect(sheet.height, lessThanOrEqualTo(640));
  });

  testWidgets('empty order status uses the compact empty card', (tester) async {
    final controller = await openOrders(tester);
    final loading = controller.scenario(DemoScenario.empty);
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 1));
    await loading;
    await tester.pumpAndSettle();

    expect(find.text('No active orders.'), findsOneWidget);
    expect(
      find.text('Orders matching this status will appear here.'),
      findsOneWidget,
    );
    expect(find.byIcon(Icons.receipt_long_outlined), findsOneWidget);
  });
}

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_business/app/business_app.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/core/services.dart';

import 'package:faji_business/core/models.dart' show MerchantOrder, OrderStage;
import 'package:faji_business/features/merchant_forms.dart';
import 'package:faji_business/shared/business_ui.dart';

void main() {
  test('unconfirmed customer payments block fulfilment without blocking walk-ins', () {
    MerchantOrder order(String? state, {bool proof = true}) => MerchantOrder(
      'order', 'Rice', 'Ada', 12300, OrderStage.ready, 0,
      pickupRequired: proof, paymentState: state,
    );
    for (final status in [null, 'pending', 'failed', 'refunded', 'cancelled']) {
      expect(order(status).paymentBlocked, isTrue);
    }
    expect(order('simulated_paid').paymentBlocked, isFalse);
    expect(order('paid').paymentBlocked, isFalse);
    expect(order(null, proof: false).paymentBlocked, isFalse);
  });
  testWidgets('reservation setup and manual orders fit narrow screens', (tester) async {
    tester.view.physicalSize = const Size(320, 740);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final c = BusinessController();
    addTearDown(c.dispose);
    await tester.pumpWidget(MaterialApp(
      theme: businessTheme(darkMode: true),
      home: Scaffold(body: ListView(padding: const EdgeInsets.all(14), children: [
        WalkInForm(controller: c),
        CalendarForm(controller: c),
      ])),
    ));
    await tester.tap(find.text('Add order manually'));
    await tester.pumpAndSettle();
    expect(find.text('No published products available.'), findsOneWidget);
    expect(tester.widget<FilledButton>(find.widgetWithText(FilledButton, 'Add order')).onPressed, isNull);
    await tester.tap(find.text('Reservation setup'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Save changes'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Save changes'));
    await tester.pumpAndSettle();
    expect(find.textContaining('Guest limits must'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  for (final width in [320.0, 390.0]) {
    testWidgets('Business navigation and layouts at width $width', (tester) async {
      tester.view.physicalSize = Size(width, 740);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final controller = BusinessController(
        repository: MockBusinessRepository(delay: Duration.zero),
      );
      addTearDown(controller.dispose);
      await tester.runAsync(() => controller.enterDemo());
      await tester.pumpWidget(BusinessApp(
        controller: controller,
        initialLocation: '/dashboard',
        config: const BusinessConfig(),
      ));
      await tester.pumpAndSettle();
      expect(find.text('Dashboard'), findsOneWidget);
      for (final label in ['Reservations', 'Orders', 'Menu', 'Services']) {
        final tab = find.descendant(
          of: find.byType(NavigationBar), matching: find.text(label),
        );
        await tester.tap(tab.first);
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull, reason: label);
        expect(find.text(label), findsAtLeastNWidgets(2));
      }
      expect(find.text('Log Out'), findsNothing);
      expect(find.text('Sign out'), findsNothing);
      await tester.tap(find.byTooltip('Profile and settings'));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(tester.getCenter(find.text('Log Out')).dx, closeTo(width / 2, 1));
    });
  }
}

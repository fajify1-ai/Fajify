import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_business/app/business_app.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/core/services.dart';

void main() {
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

import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/presentation/screens/customer_prototype_screens.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  void setPhoneViewport(WidgetTester tester) {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(390, 844);
  }

  Finder pageScroll() => find
      .byWidgetPredicate(
        (widget) =>
            widget is Scrollable && widget.axisDirection == AxisDirection.down,
      )
      .first;

  testWidgets('ride preview controls change only local preview state', (
    tester,
  ) async {
    setPhoneViewport(tester);
    await tester.pumpWidget(
      const MaterialApp(
        home: TransportationPrototypeScreen(
          demoConfiguration: DiscoveryDemoConfiguration(requestedEnabled: true),
        ),
      ),
    );
    expect(
      find.text('Preview transportation options · no booking is made'),
      findsOneWidget,
    );
    await tester.tap(find.text('Preview ride'));
    await tester.pumpAndSettle();

    await tester.tap(find.text('Bolt'));
    await tester.pump();
    expect(
      tester
          .widget<ChoiceChip>(find.widgetWithText(ChoiceChip, 'Bolt'))
          .selected,
      isTrue,
    );
    await tester.tap(
      find.ancestor(
        of: find.text('Work'),
        matching: find.byType(RadioListTile<String>),
      ),
    );
    await tester.pumpAndSettle();
    expect(
      find.textContaining('3 Idowu Taylor St, Victoria Island'),
      findsWidgets,
    );
    await tester.tap(find.text('New address'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).at(0), 'Lekki Phase 1');
    await tester.tap(find.byTooltip('Clear pickup location'));
    await tester.pumpAndSettle();
    expect(
      tester.widget<TextField>(find.byType(TextField).at(0)).controller!.text,
      isEmpty,
    );
    await tester.enterText(find.byType(TextField).at(0), 'Lekki Phase 1');
    await tester.tap(find.text('Saved'));
    await tester.pumpAndSettle();
    expect(find.text('Home'), findsOneWidget);
    await tester.tap(find.text('New address'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).at(1), 'Shiro Restaurant');
    await tester.tap(find.text('Pick up my date too'));
    await tester.pumpAndSettle();
    expect(find.text('Second pickup location'), findsOneWidget);
    await tester.enterText(find.byType(TextField).at(2), 'Victoria Island');
    FocusManager.instance.primaryFocus?.unfocus();
    await tester.pumpAndSettle();

    await tester.drag(find.byType(ListView).first, const Offset(0, -1200));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Premium').first);
    await tester.tap(
      find.ancestor(
        of: find.text('Premium').first,
        matching: find.byType(ListTile),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Bolt · Premium'), findsOneWidget);
    expect(find.text('₦14000'), findsNWidgets(2));
    await tester.scrollUntilVisible(
      find.text('Preview route'),
      240,
      scrollable: pageScroll(),
    );
    await tester.tap(find.text('Preview route'));
    await tester.pumpAndSettle();
    expect(
      find.text(
        'Route preview only. No trip request or payment has been created.',
      ),
      findsOneWidget,
    );
    expect(
      find.textContaining('Lekki Phase 1 → Shiro Restaurant'),
      findsOneWidget,
    );
    await tester.scrollUntilVisible(
      find.text('Confirm preview · no trip requested'),
      240,
      scrollable: pageScroll(),
    );
    await tester.tap(find.text('Confirm preview · no trip requested'));
    await tester.pumpAndSettle();
    expect(
      find.textContaining('Preview confirmed locally. No trip request'),
      findsOneWidget,
    );
    await tester.tap(find.text('Remove transportation'));
    await tester.pumpAndSettle();
    expect(find.text('Add Ride'), findsOneWidget);
    expect(find.text('Confirm preview · no trip requested'), findsNothing);
  });

  testWidgets('ride opt-out can be reversed without creating a trip', (
    tester,
  ) async {
    setPhoneViewport(tester);
    await tester.pumpWidget(
      const MaterialApp(
        home: TransportationPrototypeScreen(
          demoConfiguration: DiscoveryDemoConfiguration(requestedEnabled: true),
        ),
      ),
    );
    await tester.tap(find.text('No Thanks'));
    await tester.pumpAndSettle();
    expect(find.text('Add Ride'), findsOneWidget);
    await tester.tap(find.text('Add Ride'));
    await tester.pumpAndSettle();
    expect(find.byType(ChoiceChip), findsNWidgets(2));
    expect(find.textContaining('No trip request or payment'), findsNothing);
  });

  testWidgets('production transportation controls remain unavailable', (
    tester,
  ) async {
    setPhoneViewport(tester);
    await tester.pumpWidget(
      const MaterialApp(
        home: TransportationPrototypeScreen(
          demoConfiguration: DiscoveryDemoConfiguration(
            requestedEnabled: false,
          ),
        ),
      ),
    );
    expect(find.text('This feature is not available yet.'), findsOneWidget);
    expect(find.text('Preview ride'), findsNothing);
  });
}

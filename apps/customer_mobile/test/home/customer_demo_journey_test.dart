import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/data/models/discovery_presentations.dart';
import 'package:faji_app/features/home/presentation/screens/customer_selection_handoff_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  const demo = DiscoveryDemoConfiguration(requestedEnabled: true);

  testWidgets('product selection continues through local cart and checkout', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      const MaterialApp(
        home: CustomerSelectionHandoffScreen(
          demoConfiguration: demo,
          handoff: CustomerSelectionHandoff(
            action: CustomerSelectionAction.productOrder,
            businessId: 'demo-business-dominos',
            branchId: 'demo-venue-dominos',
            venueName: "Domino's Pizza",
            offeringId: 'demo-offering-pepperoni',
            offeringName: 'Pepperoni Pizza',
            offeringType: DiscoverySelectionType.product,
            priceMinor: '2000000',
            currency: 'NGN',
            isPlaceholder: true,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Add to cart'));
    await tester.pumpAndSettle();
    expect(find.text('Your Cart'), findsOneWidget);
    expect(find.text('Pepperoni Pizza'), findsOneWidget);
    await tester.tap(find.text('Continue to checkout'));
    await tester.pumpAndSettle();
    expect(find.text('Checkout'), findsOneWidget);
    expect(find.text('Preview confirmation'), findsOneWidget);
    await tester.tap(find.text('Preview confirmation'));
    await tester.pumpAndSettle();
    expect(find.text('Order preview complete'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('reservation selection carries guests date and time locally', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      const MaterialApp(
        home: CustomerSelectionHandoffScreen(
          demoConfiguration: demo,
          handoff: CustomerSelectionHandoff(
            action: CustomerSelectionAction.venueReservation,
            businessId: 'demo-business-shiro',
            branchId: 'demo-venue-shiro',
            venueName: 'Shiro Lagos',
            priceMinor: '4000000',
            currency: 'NGN',
            isPlaceholder: true,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Number of guests'), findsOneWidget);
    expect(find.text('Available time'), findsOneWidget);
    await tester.tap(find.text('Continue to checkout'));
    await tester.pumpAndSettle();
    expect(find.text('Booking summary'), findsOneWidget);
    expect(find.textContaining('guests'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('placeholder identifiers stay unavailable when demo is off', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: CustomerSelectionHandoffScreen(
          demoConfiguration: DiscoveryDemoConfiguration(
            requestedEnabled: false,
          ),
          handoff: CustomerSelectionHandoff(
            action: CustomerSelectionAction.productOrder,
            businessId: 'demo-business-dominos',
            branchId: 'demo-venue-dominos',
            venueName: "Domino's Pizza",
            offeringId: 'demo-offering-pepperoni',
            offeringName: 'Pepperoni Pizza',
            offeringType: DiscoverySelectionType.product,
            isPlaceholder: true,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Add to cart'), findsNothing);
    expect(find.textContaining('not available'), findsOneWidget);
  });
}

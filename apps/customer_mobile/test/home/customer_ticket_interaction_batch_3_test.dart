import 'package:faji_app/features/bookings/presentation/screens/my_tickets_screen.dart';
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/presentation/screens/customer_prototype_screens.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  testWidgets(
    'all ticket tabs, ticket/order details, close paths, tracking and help work locally',
    (tester) async {
      tester.view.devicePixelRatio = 1;
      tester.view.physicalSize = const Size(390, 844);
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      var tracked = false;
      var helped = false;
      await tester.pumpWidget(
        MaterialApp(
          home: MyTicketsScreen(
            onBack: () {},
            onTrack: () => tracked = true,
            onHelp: () => helped = true,
          ),
        ),
      );

      for (final tab in ['Upcoming', 'Completed', 'Cancelled']) {
        final tabControl = find.byKey(ValueKey('my-tickets-tab-$tab'));
        await tester.ensureVisible(tabControl);
        await tester.tap(tabControl);
        await tester.pumpAndSettle();
        expect(find.text('Shiro Restaurant'), findsWidgets, reason: tab);
      }
      await tester.tap(
        find.byKey(const ValueKey('my-tickets-open-demo-ticket')),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('demo-ticket-detail')), findsOneWidget);
      expect(find.text('DEMONSTRATION ONLY · NOT REDEEMABLE'), findsOneWidget);
      await tester.tap(
        find.byKey(const ValueKey('demo-ticket-detail-directions')),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('demo-ticket-detail')), findsNothing);

      await tester.tap(
        find.byKey(const ValueKey('my-tickets-open-demo-ticket')),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('demo-ticket-detail-close')));
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('demo-ticket-detail')), findsNothing);

      final ordersTab = find.byKey(const ValueKey('my-tickets-tab-Orders'));
      await tester.ensureVisible(ordersTab);
      await tester.tap(ordersTab);
      await tester.pumpAndSettle();
      await tester.tap(
        find.byKey(const ValueKey('my-tickets-open-demo-order')),
      );
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('demo-order-detail')), findsOneWidget);
      expect(find.text('DEMO ONLY · NO ORDER WAS PLACED'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('demo-order-detail-back')));
      await tester.pumpAndSettle();
      expect(find.byKey(const ValueKey('demo-order-detail')), findsNothing);
      await tester.tap(find.text('View tracking preview'));
      expect(tracked, isTrue);
      await tester.tap(find.byKey(const ValueKey('my-tickets-help')));
      expect(helped, isTrue);
    },
  );

  testWidgets('free demo event venue, join, and cancel controls work locally', (
    tester,
  ) async {
    final event = DiscoveryDemoPlaceholders.whatsOn.firstWhere(
      (item) => item.ticketPriceMinor == '0',
    );
    await tester.pumpWidget(
      MaterialApp(
        home: CustomerDemoEventDetailScreen(
          item: event,
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: true,
          ),
        ),
        onGenerateRoute: (settings) =>
            settings.name == CustomerDestination.venueDetail
            ? MaterialPageRoute<void>(
                builder: (context) => Scaffold(
                  body: Center(
                    child: TextButton(
                      onPressed: () => Navigator.of(context).pop(),
                      child: const Text('Close venue preview'),
                    ),
                  ),
                ),
              )
            : null,
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text(event.title), findsOneWidget);
    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('demo-event-view-venue')),
      180,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.byKey(const ValueKey('demo-event-view-venue')));
    await tester.pumpAndSettle();
    expect(find.text('Close venue preview'), findsOneWidget);
    await tester.tap(find.text('Close venue preview'));
    await tester.pumpAndSettle();
    expect(find.text(event.title), findsOneWidget);

    await tester.tap(find.byKey(const ValueKey('demo-event-join')));
    await tester.pumpAndSettle();
    expect(find.text("✓ You're going!"), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('demo-event-cancel-join')));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('demo-event-join')), findsOneWidget);
  });
}

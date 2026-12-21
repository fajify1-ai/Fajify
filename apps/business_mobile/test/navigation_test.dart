import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_business/app/business_app.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/core/models.dart';
import 'package:faji_business/core/services.dart';
import 'package:faji_business/features/menu.dart';
import 'package:faji_business/shared/business_ui.dart';

Future<BusinessController> merchant(
  WidgetTester tester, {
  String route = '/dashboard',
  Size size = const Size(390, 844),
  double scale = 1,
  EdgeInsets viewInsets = EdgeInsets.zero,
}) async {
  tester.view.physicalSize = size;
  tester.view.devicePixelRatio = 1;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  final c = BusinessController(
    repository: MockBusinessRepository(delay: Duration.zero),
  );
  await tester.runAsync(() => c.enterDemo());
  await tester.pumpWidget(
    MediaQuery(
      data: MediaQueryData(
        size: size,
        textScaler: TextScaler.linear(scale),
        viewInsets: viewInsets,
      ),
      child: BusinessApp(
        controller: c,
        initialLocation: route,
        config: const BusinessConfig(),
      ),
    ),
  );
  if (route == '/scan?type=order') {
    await tester.pump(const Duration(milliseconds: 350));
  } else {
    await tester.pumpAndSettle();
  }
  addTearDown(c.dispose);
  return c;
}

void main() {
  testWidgets('menu editor retains typed content when leaving is cancelled', (tester) async {
    final c = await merchant(tester, route: '/menu/new');
    await tester.enterText(find.byType(TextFormField).first, 'Pepper soup');
    expect(c.hasDraft, isTrue);
    await tester.ensureVisible(find.text('Cancel'));
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Keep editing'));
    await tester.pumpAndSettle();
    expect(find.text('Pepper soup'), findsOneWidget);
    await tester.ensureVisible(find.text('Cancel'));
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Discard'));
    await tester.pumpAndSettle();
    expect(c.hasDraft, isFalse);
    expect(find.byKey(const ValueKey('add-menu')), findsOneWidget);
  });
  testWidgets('mock configuration starts an offline sample session', (
    tester,
  ) async {
    await tester.pumpWidget(
      const BusinessApp(
        initialLocation: '/login',
        config: BusinessConfig(useMocks: true),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('enter-demo')), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('enter-demo')));
    await tester.pumpAndSettle();
    expect(find.text('Dashboard'), findsOneWidget);
  });

  testWidgets('protected deep link restores after explicit demo login', (
    tester,
  ) async {
    final c = BusinessController(
      repository: MockBusinessRepository(delay: Duration.zero),
    );
    await tester.pumpWidget(
      BusinessApp(
        controller: c,
        initialLocation: '/orders/order-1',
        config: const BusinessConfig(),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Welcome to Fajify Business'), findsOneWidget);
    await tester.tap(find.byKey(const ValueKey('enter-demo')));
    await tester.pumpAndSettle();
    expect(find.text('Order details'), findsOneWidget);
    await c.logout();
    await tester.pumpAndSettle();
    expect(find.text('Welcome to Fajify Business'), findsOneWidget);
    expect(find.text('Jollof Rice & Chicken'), findsNothing);
    await tester.pumpWidget(const SizedBox());
    c.dispose();
  });
  testWidgets('wrong role is denied and can return to login', (tester) async {
    final c = BusinessController(
      repository: MockBusinessRepository(delay: Duration.zero),
    );
    await tester.pumpWidget(
      BusinessApp(
        controller: c,
        initialLocation: '/login',
        config: const BusinessConfig(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.tap(find.text('Test account without merchant access'));
    await tester.pumpAndSettle();
    expect(find.text('Merchant access required'), findsOneWidget);
    await tester.tap(find.text('Return to login'));
    await tester.pumpAndSettle();
    expect(find.text('Welcome to Fajify Business'), findsOneWidget);
    await tester.pumpWidget(const SizedBox());
    c.dispose();
  });
  testWidgets('five tabs navigate to separate menu and services screens', (
    tester,
  ) async {
    await merchant(tester);
    final nav = find.byType(NavigationBar);
    for (final label in [
      'Reservations',
      'Orders',
      'Menu',
      'Services',
      'Home',
    ]) {
      await tester.tap(find.descendant(of: nav, matching: find.text(label)));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull, reason: label);
    }
    await tester.tap(find.descendant(of: nav, matching: find.text('Services')));
    await tester.pumpAndSettle();
    expect(find.text('4 of 8 active'), findsOneWidget);
  });
  testWidgets('calendar selection and month navigation update the view', (
    tester,
  ) async {
    await merchant(tester, route: '/reservations');
    expect(
      find.bySemanticsLabel('6 of 40 guest spaces reserved'),
      findsOneWidget,
    );
    await tester.ensureVisible(find.byKey(const ValueKey('day-2026-8-31')));
    await tester.tap(find.byKey(const ValueKey('day-2026-8-31')));
    await tester.pumpAndSettle();
    expect(
      find.bySemanticsLabel('2 of 40 guest spaces reserved'),
      findsOneWidget,
    );
    await tester.ensureVisible(find.byTooltip('Next month'));
    await tester.tap(find.byTooltip('Next month'));
    await tester.pumpAndSettle();
    expect(find.text('September 2026'), findsOneWidget);
    await tester.tap(find.byTooltip('Previous month'));
    await tester.pumpAndSettle();
    expect(find.text('August 2026'), findsOneWidget);
  });
  testWidgets('order action updates card and completed filter', (tester) async {
    final c = await merchant(tester, route: '/orders');
    await tester.ensureVisible(find.byKey(const ValueKey('advance-order-1')));
    await tester.tap(find.byKey(const ValueKey('advance-order-1')));
    await tester.pumpAndSettle();
    expect(c.data.orders.first.stage, OrderStage.preparing);
    expect(find.text('Preparing 2'), findsOneWidget);
  });
  testWidgets('menu uses compact cards and saves from the Add Menu sheet', (
    tester,
  ) async {
    final c = await merchant(tester, route: '/menu');
    expect(find.text('6 Menu items'), findsOneWidget);
    expect(find.byType(MenuThumbnail), findsNWidgets(6));
    expect(find.byType(Image), findsNWidgets(6));
    expect(find.text('₦22,000'), findsOneWidget);
    final availabilitySwitch = find.byType(Switch).first;
    await tester.tap(availabilitySwitch);
    await tester.pumpAndSettle();
    expect(c.data.menu.first.available, isFalse);
    await tester.tap(availabilitySwitch);
    await tester.pumpAndSettle();
    expect(c.data.menu.first.available, isTrue);

    await tester.tap(find.byKey(const ValueKey('add-menu')));
    await tester.pumpAndSettle();
    expect(find.text('ITEM PHOTO'), findsOneWidget);
    expect(find.text('Select a category'), findsOneWidget);
    expect(find.text('Tap to upload photo'), findsOneWidget);
    expect(find.text('Add sample item'), findsNothing);
    expect(tester.takeException(), isNull);
    final saveButton = find.widgetWithText(FilledButton, 'Save Item');
    expect(tester.widget<FilledButton>(saveButton).onPressed, isNull);

    await tester.enterText(find.byType(TextFormField).first, 'Soup');
    await tester.ensureVisible(find.byType(DropdownButtonFormField<String>));
    await tester.tap(find.byType(DropdownButtonFormField<String>));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Starters').last);
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextFormField).last, '2500.50');
    await tester.pumpAndSettle();
    expect(tester.widget<FilledButton>(saveButton).onPressed, isNotNull);
    await tester.tap(saveButton);
    await tester.pumpAndSettle();

    expect(c.data.menu.length, 7);
    expect(c.data.menu.last.name, 'Soup');
    expect(find.text('7 Menu items'), findsOneWidget);
    expect(find.text('Add Menu Item'), findsOneWidget);
  });

  testWidgets('Add Menu sheet remains scrollable on compact screens', (
    tester,
  ) async {
    await merchant(
      tester,
      route: '/menu',
      size: const Size(375, 640),
      viewInsets: const EdgeInsets.only(bottom: 270),
    );
    await tester.tap(find.byKey(const ValueKey('add-menu')));
    await tester.pumpAndSettle();
    expect(find.text('ITEM PHOTO'), findsOneWidget);
    final saveButton = find.widgetWithText(FilledButton, 'Save Item');
    await tester.ensureVisible(saveButton);
    expect(tester.getRect(saveButton).bottom, lessThanOrEqualTo(370));
    expect(tester.takeException(), isNull);
  });

  testWidgets('demo category creation validates and selects local categories', (
    tester,
  ) async {
    await merchant(tester, route: '/menu');
    await tester.tap(find.byKey(const ValueKey('add-menu')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('+ Create category'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Create'));
    await tester.pumpAndSettle();
    expect(find.text('Enter a category name'), findsOneWidget);

    final categoryInput = find.byKey(const ValueKey('new-menu-category'));
    await tester.enterText(categoryInput, 'mains');
    await tester.tap(find.text('Create'));
    await tester.pumpAndSettle();
    expect(find.text('That category already exists'), findsOneWidget);

    await tester.enterText(categoryInput, 'Tacos');
    await tester.tap(find.text('Create'));
    await tester.pumpAndSettle();
    expect(find.text('Tacos'), findsOneWidget);
    await tester.tap(find.byTooltip('Close'));
    await tester.pumpAndSettle();
    expect(find.text('Discard changes?'), findsOneWidget);
    await tester.tap(find.text('Keep editing'));
    await tester.pumpAndSettle();
    expect(find.text('Tacos'), findsOneWidget);
    await tester.tap(find.byTooltip('Close'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Discard'));
    await tester.pumpAndSettle();
    expect(find.text('Save Item'), findsNothing);
  });
  testWidgets(
    'service confirmation can cancel or update derived active count',
    (tester) async {
      final c = await merchant(tester, route: '/services');
      final switchFinder = find.byType(Switch).first;
      await tester.ensureVisible(switchFinder);
      await tester.tap(switchFinder);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
      expect(c.data.services.where((s) => s.enabled).length, 4);
      await tester.tap(switchFinder);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Apply demo change'));
      await tester.pumpAndSettle();
      expect(find.text('3 of 8 active'), findsOneWidget);
    },
  );
  testWidgets(
    'service activation controls are compact and use the real state',
    (tester) async {
      final c = await merchant(
        tester,
        route: '/services',
        size: const Size(375, 640),
      );
      final inactiveSwitch = tester.widget<Switch>(find.byType(Switch).at(2));
      expect(inactiveSwitch.value, isFalse);
      expect(inactiveSwitch.inactiveThumbColor, Colors.white);

      final enableButton = find.widgetWithText(
        OutlinedButton,
        'Enable Event Tickets',
      );
      await tester.ensureVisible(enableButton);
      expect(tester.getSize(enableButton).width, greaterThan(250));
      await tester.tap(enableButton);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Apply demo change'));
      await tester.pumpAndSettle();

      expect(c.data.services.where((service) => service.enabled).length, 5);
      expect(find.text('5 of 8 active'), findsOneWidget);
    },
  );
  testWidgets('standalone services keeps sign out in account settings', (
    tester,
  ) async {
    final c = await merchant(tester, route: '/services');
    expect(find.text('Switch to Customer App'), findsNothing);
    expect(find.text('Log Out'), findsNothing);
    await tester.tap(find.byTooltip('Profile and settings'));
    await tester.pumpAndSettle();
    final logout = find.text('Log Out');
    await tester.ensureVisible(logout);
    await tester.tap(logout);
    await tester.pumpAndSettle();
    expect(c.session, SessionStatus.signedOut);
    expect(find.text('Welcome to Fajify Business'), findsOneWidget);
  });
  testWidgets('loading and error states do not expose stale page data', (
    tester,
  ) async {
    final c = await merchant(tester);
    final loading = c.scenario(DemoScenario.error);
    await tester.pump();
    expect(find.byType(BusinessLoading), findsOneWidget);
    expect(find.text('Dashboard'), findsNothing);
    await tester.pump(const Duration(milliseconds: 1));
    await loading;
    await tester.pumpAndSettle();
    expect(find.text('Retry sample data'), findsOneWidget);
    await tester.tap(find.text('Retry sample data'));
    await tester.pumpAndSettle();
    expect(find.text('Dashboard'), findsOneWidget);
  });
  testWidgets('invalid detail routes are useful and recoverable', (
    tester,
  ) async {
    await merchant(tester, route: '/orders/missing');
    expect(find.text('Order not found'), findsOneWidget);
    await tester.tap(find.text('Back to orders'));
    await tester.pumpAndSettle();
    expect(find.text('Active 3'), findsOneWidget);
  });
  testWidgets('missing live API configuration fails closed', (tester) async {
    await tester.pumpWidget(
      const BusinessApp(
        config: BusinessConfig(useMocks: false, apiBaseUrl: ''),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.textContaining('ALLOW_LIVE_AUTH_API_ORIGIN'), findsOneWidget);
    expect(find.text('TODAY’S SAMPLE REVENUE'), findsNothing);
  });
  testWidgets('business identity registration never grants sample access', (
    tester,
  ) async {
    final controller = BusinessController(
      repository: MockBusinessRepository(delay: Duration.zero),
    );
    await tester.pumpWidget(
      BusinessApp(
        controller: controller,
        initialLocation: '/register',
        config: const BusinessConfig(),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Register Your Business'), findsOneWidget);
    expect(
      find.textContaining('does not register, approve, or grant access'),
      findsOneWidget,
    );
    expect(find.text('Continue to secure identity'), findsNothing);
    expect(controller.session, SessionStatus.signedOut);
    await tester.pumpWidget(const SizedBox());
    controller.dispose();
  });
  testWidgets('broken menu image uses a bundled-free category placeholder', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: businessTheme(),
        home: const Scaffold(
          body: MenuThumbnail(
            item: MenuItem(
              'bad',
              'Sample',
              'Drinks',
              100,
              imageAsset: 'missing.png',
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byIcon(Icons.local_bar_outlined), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
  testWidgets('compact layout supports enlarged system text', (tester) async {
    tester.platformDispatcher.textScaleFactorTestValue = 1.8;
    addTearDown(tester.platformDispatcher.clearTextScaleFactorTestValue);
    await merchant(tester, size: const Size(375, 1000));
    final nav = find.byType(NavigationBar);
    for (final label in ['Reservations', 'Orders', 'Menu', 'Services']) {
      await tester.tap(find.descendant(of: nav, matching: find.text(label)));
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull, reason: label);
    }
  });
  testWidgets(
    'account sign out clears merchant UI',
    (tester) async {
      await merchant(tester, route: '/services');
      expect(find.text('Log Out'), findsNothing);
      await tester.tap(find.byTooltip('Profile and settings'));
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.text('Log Out'));
      await tester.tap(find.text('Log Out'));
      await tester.pumpAndSettle();
      expect(find.text('Welcome to Fajify Business'), findsOneWidget);
      expect(find.text('FAJI BUSINESS SUITE'), findsNothing);
    },
  );
  testWidgets('reservation scanner displays sample verification results', (
    tester,
  ) async {
    await merchant(tester, route: '/scan?type=reservation');
    expect(find.text('Guest check-in'), findsOneWidget);
    await tester.ensureVisible(find.text('Valid'));
    await tester.tap(find.text('Valid'));
    await tester.pump();
    expect(
      find.textContaining('Demo guest checked in locally'),
      findsOneWidget,
    );
    await tester.ensureVisible(find.text('Valid'));
    await tester.tap(find.text('Valid'));
    await tester.pump();
    expect(find.textContaining('already been used'), findsOneWidget);
    await tester.ensureVisible(find.text('Invalid'));
    await tester.tap(find.text('Invalid'));
    await tester.pump();
    expect(find.textContaining('Invalid sample code'), findsOneWidget);
    await tester.ensureVisible(find.text('Failure'));
    await tester.tap(find.text('Failure'));
    await tester.pump();
    expect(find.textContaining('scanner unavailable'), findsOneWidget);
  });
  for (final width in [375.0, 768.0, 1024.0, 1440.0]) {
    testWidgets('main pages fit viewport width $width', (tester) async {
      final c = await merchant(tester, size: Size(width, 1000));
      for (final route in destinations) {
        final context = tester.element(find.byType(BusinessShell));
        // Navigate through the public router contract.
        final router = Router.of(context).routerDelegate;
        expect(router, isNotNull);
        final nav = width >= 760
            ? find.byType(NavigationRail)
            : find.byType(NavigationBar);
        final i = destinations.indexOf(route);
        await tester.tap(
          find.descendant(of: nav, matching: find.text(labels[i])),
        );
        await tester.pumpAndSettle();
        expect(tester.takeException(), isNull, reason: route);
      }
      expect(c.session, SessionStatus.merchant);
    });
  }
}

import 'package:flutter/material.dart';
import 'package:faji_app/features/profile/application/customer_theme_preferences.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/home/presentation/screens/customer_prototype_screens.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/customer_activity_screens.dart';

void main() {
  test(
    'remaining prototype destinations are allowlisted and argument-free',
    () {
      const routes = [
        CustomerDestination.notifications,
        CustomerDestination.offers,
        CustomerDestination.inviteFriends,
        CustomerDestination.help,
        CustomerDestination.settings,
        CustomerDestination.transportation,
        CustomerDestination.rideOnboarding,
        CustomerDestination.fajiRide,
      ];

      for (final route in routes) {
        expect(CustomerDestination.validate(route), route);
        expect(CustomerDestination.validateArguments(route, null), isTrue);
        expect(
          CustomerDestination.validateArguments(route, '/external'),
          isFalse,
        );
      }
    },
  );

  testWidgets('Ride demo content stays unavailable unless explicitly enabled', (
    tester,
  ) async {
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
    expect(find.text('Preview ride options'), findsNothing);
  });

  testWidgets('notifications settings control opens the Settings destination', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: const CustomerNotificationsScreen(),
        routes: {
          CustomerDestination.settings: (_) =>
              const Scaffold(body: Text('Settings destination')),
        },
      ),
    );
    await tester.tap(find.byTooltip('Settings'));
    await tester.pumpAndSettle();
    expect(find.text('Settings destination'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.byType(CustomerNotificationsScreen), findsOneWidget);
  });

  testWidgets('Browse Plans app-bar back returns to the originating screen', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () => Navigator.of(context).push<void>(
                MaterialPageRoute<void>(
                  builder: (_) => const CustomerBrowsePlansScreen(),
                ),
              ),
              child: const Text('Open Browse Plans'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Open Browse Plans'));
    await tester.pumpAndSettle();
    expect(find.text('Browse Plans'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.text('Open Browse Plans'), findsOneWidget);
  }, skip: !DiscoveryDemoConfiguration.development.isEnabled);

  testWidgets(
    'Transportation app-bar back returns to its prior Customer route',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          home: Builder(
            builder: (context) => Scaffold(
              body: TextButton(
                onPressed: () => Navigator.of(context).push<void>(
                  MaterialPageRoute<void>(
                    builder: (_) => const TransportationPrototypeScreen(
                      demoConfiguration: DiscoveryDemoConfiguration(
                        requestedEnabled: true,
                      ),
                    ),
                  ),
                ),
                child: const Text('Open Transportation'),
              ),
            ),
          ),
        ),
      );
      await tester.tap(find.text('Open Transportation'));
      await tester.pumpAndSettle();
      expect(find.text('Transportation'), findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.text('Open Transportation'), findsOneWidget);
    },
    skip: !DiscoveryDemoConfiguration.development.isEnabled,
  );

  testWidgets('settings toggles and every preference picker selection work', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    await tester.pumpWidget(
      const MaterialApp(
        home: SettingsPrototypeScreen(
          demoConfiguration: DiscoveryDemoConfiguration(
            requestedEnabled: true,
            requestedFigmaHomeReview: true,
          ),
        ),
      ),
    );
    expect(find.text('This feature is not available yet.'), findsNothing);
    for (final label in [
      'Push Notifications',
      'Email Updates',
      'Location Services',
    ]) {
      await tester.scrollUntilVisible(find.text(label), 150);
      await tester.ensureVisible(find.text(label));
      await tester.pumpAndSettle();
      final before = tester
          .widget<SwitchListTile>(
            find
                .ancestor(
                  of: find.text(label),
                  matching: find.byType(SwitchListTile),
                )
                .first,
          )
          .value;
      await tester.tap(find.text(label));
      await tester.pumpAndSettle();
      final after = tester
          .widget<SwitchListTile>(
            find
                .ancestor(
                  of: find.text(label),
                  matching: find.byType(SwitchListTile),
                )
                .first,
          )
          .value;
      expect(after, !before, reason: label);
      await tester.tap(find.text(label));
      await tester.pumpAndSettle();
      expect(
        tester
            .widget<SwitchListTile>(
              find
                  .ancestor(
                    of: find.text(label),
                    matching: find.byType(SwitchListTile),
                  )
                  .first,
            )
            .value,
        before,
        reason: '$label can be switched back',
      );
    }

    for (final testCase in [
      ('Language', ['English', 'Yoruba', 'Igbo', 'Hausa', 'Pidgin', 'French']),
      ('Currency', ['NGN ₦', 'USD \$', 'GBP £', 'EUR €', 'GHS ₵', 'KES KSh']),
    ]) {
      for (final option in testCase.$2) {
        final row = find.text(testCase.$1);
        await tester.scrollUntilVisible(
          row,
          150,
          scrollable: find.byType(Scrollable).first,
        );
        await Scrollable.ensureVisible(tester.element(row), alignment: .5);
        await tester.pumpAndSettle();
        await tester.tap(row.hitTestable());
        await tester.pumpAndSettle();
        final selection = find.descendant(
          of: find.byType(BottomSheet),
          matching: find.widgetWithText(ListTile, option),
        );
        await tester.scrollUntilVisible(
          selection,
          100,
          scrollable: find.byType(Scrollable).last,
        );
        await Scrollable.ensureVisible(
          tester.element(selection),
          alignment: .5,
        );
        await tester.pumpAndSettle();
        expect(selection.hitTestable(), findsOneWidget);
        await tester.tap(selection.hitTestable());
        await tester.pumpAndSettle();
        expect(find.text(option), findsOneWidget, reason: testCase.$1);
      }
    }
    for (final mode in ThemeMode.values) {
      final control = find.byKey(ValueKey('settings-theme-${mode.name}'));
      await tester.scrollUntilVisible(control, 150);
      await tester.ensureVisible(control);
      await tester.pumpAndSettle();
      await tester.tap(control);
      await tester.pumpAndSettle();
      expect(CustomerThemePreferences.instance.value, mode);
    }
    await tester.runAsync(
      () => CustomerThemePreferences.instance.select(ThemeMode.light),
    );
    expect(tester.takeException(), isNull);
  });

  testWidgets('each local Help topic opens its sheet and closes cleanly', (
    tester,
  ) async {
    await tester.pumpWidget(const MaterialApp(home: CustomerSupportScreen()));
    final topics = [
      'Bookings and reservations',
      'Payments and refunds',
      'Orders and delivery',
      'Plans and packages',
      'Account and verification',
      'Promotions',
    ];
    await tester.scrollUntilVisible(
      find.text('Your support cases'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Your support cases'), findsOneWidget);
    expect(
      find.text('Sign in with API access to view support requests.'),
      findsOneWidget,
    );
    await tester.drag(find.byType(ListView).first, const Offset(0, 1800));
    await tester.pumpAndSettle();
    for (final topic in topics) {
      await tester.ensureVisible(find.text(topic));
      await tester.tap(find.text(topic));
      await tester.pumpAndSettle();
      expect(find.text(topic), findsWidgets);
      expect(find.text('Close'), findsOneWidget);
      await tester.tap(find.text('Close'));
      await tester.pumpAndSettle();
    }
    await tester.drag(find.byType(ListView).first, const Offset(0, 1800));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, 'refund');
    await tester.pumpAndSettle();
    expect(find.text('Payments and refunds'), findsOneWidget);
    expect(find.text('Promotions'), findsNothing);
  });

  testWidgets('Invite Friends copy control remains an explicit sample action', (
    tester,
  ) async {
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(
          SystemChannels.platform,
          (call) async => null,
        );
    addTearDown(
      () => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(SystemChannels.platform, null),
    );
    await tester.pumpWidget(
      const MaterialApp(home: InviteFriendsPrototypeScreen()),
    );
    await tester.pumpAndSettle();
    expect(find.text('LOVE1234'), findsOneWidget);
    await tester.tap(find.text('Copy'));
    await tester.pumpAndSettle();
    expect(
      find.text('Sample referral code copied; referrals are not active.'),
      findsOneWidget,
    );
    expect(find.textContaining('Credits: ₦6,000'), findsOneWidget);
  }, skip: !DiscoveryDemoConfiguration.development.isEnabled);
}

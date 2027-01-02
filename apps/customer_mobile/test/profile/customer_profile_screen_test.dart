import 'package:faji_app/core/theme/faji_theme.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/auth/presentation/auth_scope.dart';
import 'package:faji_app/features/home/presentation/screens/temporary_home_destinations.dart';
import 'package:faji_app/features/profile/presentation/customer_profile_content.dart';
import 'package:faji_app/features/profile/presentation/customer_live_account_screens.dart';
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/main.dart';
import 'package:faji_app/features/legal/presentation/legal_routes.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../auth/fake_auth_repository.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  late FakeAuthRepository repository;
  late AuthController auth;

  setUp(() async {
    repository = FakeAuthRepository()
      ..session = AuthSession(
        subject: 'profile-customer',
        provider: IdentityProvider.betterAuth,
        expiresAt: DateTime.now().add(const Duration(hours: 2)),
        emailVerified: true,
        customerAccess: true,
      );
    auth = AuthController(repository);
    await auth.restore();
  });
  tearDown(() async {
    auth.dispose();
    await repository.changes.close();
  });

  testWidgets('renders actual profile data and saves only the display name', (
    tester,
  ) async {
    await tester.pumpWidget(_app(auth));
    await tester.pumpAndSettle();
    expect(find.text('Customer profile-customer'), findsOneWidget);
    expect(find.text('profile-customer@example.test'), findsNWidgets(2));
    expect(find.text('Customer since'), findsOneWidget);
    expect(find.text('12'), findsNothing);
    expect(find.text('fajify Member'), findsOneWidget);
    expect(find.text('—'), findsNWidgets(3));

    await tester.tap(find.byTooltip('Open Settings'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Personal Information'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Edit display name'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField), 'Confirmed Display Name');
    await tester.tap(find.text('Save changes'));
    await tester.pumpAndSettle();

    expect(repository.profileUpdateCalls, 1);
    expect(repository.updatedDisplayName, 'Confirmed Display Name');
    expect(find.text('Confirmed Display Name'), findsOneWidget);
  });

  testWidgets(
    'live settings disables unsupported preferences and opens support',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(
          theme: FajiTheme.light,
          home: const CustomerLiveSettingsScreen(
            demoConfiguration: DiscoveryDemoConfiguration(
              requestedEnabled: false,
            ),
          ),
          routes: {
            CustomerDestination.help: (_) =>
                const Scaffold(body: Text('QA Help Destination')),
            CustomerDestination.accountSecurity: (_) =>
                const Scaffold(body: Text('QA Security Destination')),
          },
        ),
      );
      final switches = tester.widgetList<SwitchListTile>(
        find.byType(SwitchListTile),
      );
      expect(switches, hasLength(3));
      expect(
        switches.every((tile) => tile.onChanged == null && !tile.value),
        isTrue,
      );
      await _tapVisible(tester, find.text('Help & Support'));
      await tester.pumpAndSettle();
      expect(find.text('QA Help Destination'), findsOneWidget);
    },
  );

  testWidgets('live settings profile and legal links open existing routes', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: const CustomerLiveSettingsScreen(),
        routes: {
          CustomerDestination.profile: (_) =>
              const Scaffold(body: Text('QA Profile Route')),
          LegalRoutes.terms: (_) =>
              const Scaffold(body: Text('QA Terms Route')),
          LegalRoutes.privacy: (_) =>
              const Scaffold(body: Text('QA Privacy Route')),
        },
      ),
    );
    for (final pair in [
      ('Personal Information', 'QA Profile Route'),
      ('Terms & Conditions', 'QA Terms Route'),
      ('Privacy Policy', 'QA Privacy Route'),
    ]) {
      await _tapVisible(tester, find.text(pair.$1));
      await tester.pumpAndSettle();
      expect(find.text(pair.$2), findsOneWidget);
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
    }
  });

  testWidgets('live invite presents original artwork without invented code', (
    tester,
  ) async {
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: const CustomerLiveInviteFriendsScreen(),
      ),
    );
    expect(find.text('Your referral code'), findsOneWidget);
    expect(find.textContaining('Not issued'), findsOneWidget);
    expect(find.text('LOVE1234'), findsNothing);
    expect(find.byType(Image), findsNWidgets(2));
  });

  testWidgets('Account Security route and logout control are reachable', (
    tester,
  ) async {
    await tester.pumpWidget(_app(auth));
    await tester.pumpAndSettle();
    await _tapVisible(tester, find.text('Account Security'));
    await tester.pumpAndSettle();
    expect(find.text('Account security'), findsOneWidget);

    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    await _tapVisible(tester, find.text('Log Out'));
    await tester.pumpAndSettle();
    expect(repository.logoutCalls, 1);
    expect(auth.state.status, AuthStatus.signedOut);
    expect(auth.canAccessCustomer, isFalse);
  });

  testWidgets(
    'small screen and enlarged text keep profile content scrollable',
    (tester) async {
      tester.view.physicalSize = const Size(320, 640);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpWidget(
        _app(
          auth,
          builder: (context, child) => MediaQuery(
            data: MediaQuery.of(context)
                .copyWith(textScaler: const TextScaler.linear(1.5)),
            child: child!,
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Customer profile-customer'), findsOneWidget);
      await tester.drag(find.byType(ListView).first, const Offset(0, -1400));
      await tester.pumpAndSettle();
      expect(find.byType(ListView), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('every enabled profile destination invokes its own action', (
    tester,
  ) async {
    final opened = <String>[];
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: CustomerProfileContent(
            onMySpace: () => opened.add('My Space'),
            onSavedPlans: () => opened.add('Saved Plans'),
            onOrders: () => opened.add('My Orders'),
            onTickets: () => opened.add('My Tickets'),
            onOffers: () => opened.add('Offers & Promos'),
            onInviteFriends: () => opened.add('Invite Friends'),
            onNotifications: () => opened.add('Notifications'),
            onHelp: () => opened.add('Help & Support'),
            onSettings: () => opened.add('Settings'),
          ),
        ),
      ),
    );
    await tester.tap(find.byKey(const ValueKey('profile-email-settings')));
    await tester.pump();
    expect(opened, ['Settings']);
    opened.clear();
    for (final label in [
      'My Space',
      'Saved Plans',
      'My Orders',
      'My Tickets',
      'Offers & Promos',
      'Invite Friends',
      'Notifications',
      'Help & Support',
      'Settings',
    ]) {
      await _tapVisible(tester, find.text(label).first);
    }
    expect(opened, [
      'My Space',
      'Saved Plans',
      'My Orders',
      'My Tickets',
      'Offers & Promos',
      'Invite Friends',
      'Notifications',
      'Help & Support',
      'Settings',
    ]);
    await tester.ensureVisible(find.text('My Reviews'));
    expect(
      tester
          .widget<ListTile>(
            find
                .ancestor(
                  of: find.text('My Reviews'),
                  matching: find.byType(ListTile),
                )
                .first,
          )
          .onTap,
      isNull,
    );
  });
}

Widget _app(AuthController auth, {TransitionBuilder? builder}) => AuthScope(
  controller: auth,
  child: MaterialApp(
    navigatorKey: navigatorKey,
    theme: FajiTheme.light,
    builder: builder,
    home: const ProfileScreen(),
    routes: {
      CustomerDestination.settings: (_) => const CustomerLiveSettingsScreen(),
      '/account-security': (_) =>
          const Scaffold(body: Text('Account security')),
      '/terms-of-service': (_) => const Scaffold(body: Text('Terms')),
      '/privacy-policy': (_) => const Scaffold(body: Text('Privacy')),
    },
  ),
);

/// Redesigned grouped cards are lazy list children. Scroll the target's own
/// element to the viewport center, then hit-test it before tapping.
Future<void> _tapVisible(WidgetTester tester, Finder finder) async {
  if (finder.evaluate().isEmpty) {
    await tester.scrollUntilVisible(finder, 180);
    await tester.pumpAndSettle();
  }
  await Scrollable.ensureVisible(tester.element(finder), alignment: .5);
  await tester.pumpAndSettle();
  expect(finder.hitTestable(), findsOneWidget);
  await tester.tap(finder);
  await tester.pumpAndSettle();
}

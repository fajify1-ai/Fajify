import 'package:faji_business/app/business_app.dart';
import 'package:faji_business/core/better_auth_identity_service.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/core/services.dart';
import 'package:faji_business/features/business_auth_screen.dart';
import 'package:faji_business/features/business_welcome_page.dart';
import 'package:faji_business/shared/business_ui.dart';
import 'package:faji_flutter_core/better_auth.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

const _hero = ValueKey('business-welcome-hero');
const _actions = ValueKey('business-welcome-actions');
const _signIn = ValueKey('business-welcome-sign-in');
const _register = ValueKey('business-welcome-register');
const _sheet = ValueKey('business-auth-bottom-sheet');
const _config = BusinessConfig(
  useMocks: false,
  apiBaseUrl: 'https://business.example.test/api/v1',
  allowedLiveAuthApiOrigin: 'https://business.example.test',
);

void _size(WidgetTester tester, Size size) {
  tester.view.devicePixelRatio = 1;
  tester.view.physicalSize = size;
  addTearDown(tester.view.resetDevicePixelRatio);
  addTearDown(tester.view.resetPhysicalSize);
}

class _NoSessionStorage implements FajiSessionTokenStorage {
  @override
  Future<String?> read(String key) async => null;

  @override
  Future<void> write(String key, String value) async {}

  @override
  Future<void> delete(String key) async {}
}

class _RestoreMerchant extends MockIdentityService {
  @override
  Future<BusinessIdentity?> restoreSession() => signIn();
}

BusinessController _offlineController() {
  final client = FajiAuthClient(
    baseUrl: _config.apiBaseUrl,
    accountType: 'business',
    tokenStorage: _NoSessionStorage(),
    client: MockClient((_) async => http.Response('{}', 503)),
  );
  return BusinessController(
    repository: MockBusinessRepository(delay: Duration.zero),
    identity: BetterAuthIdentityService(_config, client: client),
  );
}

void main() {
  for (final size in const [Size(320, 500), Size(768, 1024), Size(1100, 720)]) {
    testWidgets('signed-out landing fits ${size.width} × ${size.height}', (
      tester,
    ) async {
      _size(tester, size);
      await tester.pumpWidget(const BusinessApp(config: BusinessConfig()));
      await tester.pumpAndSettle();

      expect(find.byType(WelcomePage), findsOneWidget);
      expect(find.text('Manage your business on Fajify.'), findsOneWidget);
      final hero = tester.getRect(find.byKey(_hero));
      final actions = tester.getRect(find.byKey(_actions));
      if (size.width > size.height) {
        expect(
          find.byKey(const ValueKey('business-welcome-split')),
          findsOneWidget,
        );
        expect(actions.left, greaterThan(hero.right));
      } else {
        expect(
          find.byKey(const ValueKey('business-welcome-stacked')),
          findsOneWidget,
        );
        expect(actions.top - hero.bottom, 14);
        expect(hero.width, greaterThanOrEqualTo(size.width < 360 ? 280 : 600));
      }
      await tester.ensureVisible(find.byKey(_register));
      expect(find.byKey(_register).hitTestable(), findsOneWidget);
      expect(tester.takeException(), isNull);
    });
  }

  testWidgets('larger text stays scrollable at 320 wide', (tester) async {
    _size(tester, const Size(320, 450));
    await tester.pumpWidget(
      MaterialApp(
        theme: businessTheme(darkMode: true),
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(
            context,
          ).copyWith(textScaler: TextScaler.linear(2)),
          child: child!,
        ),
        home: const WelcomePage(),
      ),
    );
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.byKey(_signIn));
    expect(find.byKey(_signIn).hitTestable(), findsOneWidget);
    await tester.ensureVisible(find.byKey(_register));
    expect(find.byKey(_register).hitTestable(), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'entry opens existing forms with a grounded bottom slide and Back',
    (tester) async {
      _size(tester, const Size(768, 1024));
      final controller = _offlineController();
      addTearDown(controller.dispose);
      await tester.pumpWidget(
        BusinessApp(controller: controller, config: _config),
      );
      await tester.pumpAndSettle();

      await tester.tap(find.byKey(_signIn));
      await tester.pump();
      await tester.pump(const Duration(milliseconds: 55));
      final enteringBottom = tester.getRect(find.byKey(_sheet)).bottom;
      await tester.pumpAndSettle();

      expect(find.text('Welcome back'), findsOneWidget);
      expect(find.byKey(const ValueKey('business-auth-email')), findsOneWidget);
      expect(tester.getRect(find.byKey(_sheet)).bottom, 1024);
      expect(enteringBottom, greaterThan(1024));

      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.byType(WelcomePage), findsOneWidget);

      await tester.tap(find.byKey(_register));
      await tester.pumpAndSettle();
      expect(find.text('Create a Business account'), findsOneWidget);
      expect(
        find.byKey(const ValueKey('business-auth-confirm-password')),
        findsOneWidget,
      );
      expect(tester.getRect(find.byKey(_sheet)).bottom, 1024);
      await tester.tap(find.byTooltip('Close'));
      await tester.pumpAndSettle();
      expect(find.byType(WelcomePage), findsOneWidget);
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets('auth sheet honors reduced motion and avoids the keyboard', (
    tester,
  ) async {
    _size(tester, const Size(320, 540));
    tester.view.viewInsets = const FakeViewPadding(bottom: 220);
    addTearDown(tester.view.resetViewInsets);
    await tester.pumpWidget(
      MaterialApp(
        theme: businessTheme(darkMode: true),
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context).copyWith(disableAnimations: true),
          child: child!,
        ),
        home: BusinessAuthPanel(
          title: 'Example',
          child: Column(
            children: [
              for (var index = 0; index < 8; index++) const TextField(),
              const Text('End of form'),
            ],
          ),
        ),
      ),
    );
    expect(
      find.byKey(const ValueKey('business-auth-sheet-slide')),
      findsNothing,
    );
    expect(tester.getRect(find.byKey(_sheet)).bottom, 320);
    await tester.ensureVisible(find.text('End of form'));
    expect(find.text('End of form').hitTestable(), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    'a restored merchant reaches the workspace, not a forced landing',
    (tester) async {
      final controller = BusinessController(
        repository: MockBusinessRepository(delay: Duration.zero),
        identity: _RestoreMerchant(),
      );
      addTearDown(controller.dispose);
      await tester.pumpWidget(
        BusinessApp(controller: controller, config: const BusinessConfig()),
      );
      await tester.pumpAndSettle();
      expect(controller.session, SessionStatus.merchant);
      expect(find.byType(WelcomePage), findsNothing);
      expect(find.text('Dashboard'), findsOneWidget);
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets('embedded entry still opens sign-in directly', (tester) async {
    await tester.pumpWidget(
      MaterialApp(
        home: BusinessApp(
          embedded: true,
          onExit: () {},
          config: const BusinessConfig(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.byType(WelcomePage), findsNothing);
    expect(find.byKey(const ValueKey('enter-demo')), findsOneWidget);
  });
}

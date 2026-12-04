import 'package:faji_app/core/theme/faji_theme.dart';
import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/auth/presentation/auth_scope.dart';
import 'package:faji_app/features/home/presentation/screens/temporary_home_destinations.dart';
import 'package:faji_app/main.dart';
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
}

Widget _app(AuthController auth, {TransitionBuilder? builder}) => AuthScope(
  controller: auth,
  child: MaterialApp(
    navigatorKey: navigatorKey,
    theme: FajiTheme.light,
    builder: builder,
    home: const ProfileScreen(),
    routes: {
      '/account-security': (_) =>
          const Scaffold(body: Text('Account security')),
      '/terms-of-service': (_) => const Scaffold(body: Text('Terms')),
      '/privacy-policy': (_) => const Scaffold(body: Text('Privacy')),
    },
  ),
);

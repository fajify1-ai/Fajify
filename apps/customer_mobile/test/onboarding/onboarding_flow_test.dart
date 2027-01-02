import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_app/core/theme/faji_theme.dart';
import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/auth/presentation/screens/user_auth_screen.dart';
import 'package:faji_app/features/auth/presentation/screens/user_home_screen.dart';
import 'package:faji_app/features/onboarding/presentation/screens/onboarding_screen.dart';
import 'package:faji_app/features/onboarding/presentation/screens/role_selection_screen.dart';
import 'package:faji_app/features/onboarding/presentation/screens/splash_screen.dart';
import 'package:faji_app/main.dart';

import '../auth/fake_auth_repository.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  final now = DateTime.now();

  AuthSession customerSession() => AuthSession(
    subject: 'customer-test',
    provider: IdentityProvider.betterAuth,
    expiresAt: now.add(const Duration(hours: 1)),
    emailVerified: false,
    customerAccess: true,
  );

  Future<(FakeAuthRepository, AuthController)> makeAuth({
    AuthSession? session,
    Completer<AuthSession?>? pendingRestore,
  }) async {
    final repository = FakeAuthRepository()
      ..session = session
      ..pendingRestore = pendingRestore;
    final controller = AuthController(repository, clock: () => now);
    return (repository, controller);
  }

  Future<void> pumpApp(WidgetTester tester, AuthController auth) async {
    await tester.pumpWidget(FajiApp(authController: auth));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump();
  }

  Future<void> disposeAuth(
    FakeAuthRepository repository,
    AuthController controller,
  ) async {
    controller.dispose();
    await repository.changes.close();
  }

  testWidgets('splash honors reduced motion and completes once', (
    tester,
  ) async {
    var completions = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: MediaQuery(
          data: const MediaQueryData(disableAnimations: true),
          child: SplashScreen(onFinish: () => completions++),
        ),
      ),
    );
    await tester.pump();
    await tester.pump();
    expect(find.text('fajify'), findsOneWidget);
    expect(completions, 1);
  });

  testWidgets('startup waits for session restoration before choosing a route', (
    tester,
  ) async {
    final pending = Completer<AuthSession?>();
    final (repository, auth) = await makeAuth(pendingRestore: pending);
    addTearDown(() => disposeAuth(repository, auth));
    await tester.pumpWidget(FajiApp(authController: auth));
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump();
    expect(find.byType(SplashScreen), findsOneWidget);

    pending.complete(customerSession());
    await tester.pump();
    await tester.pump(const Duration(milliseconds: 500));
    expect(auth.canAccessCustomer, isTrue);
    await tester.pumpAndSettle();
    expect(find.byType(UserHomeScreen), findsOneWidget);
    await auth.signOut();
    await tester.pumpAndSettle();
  });

  testWidgets('unauthenticated startup lands on role selection', (
    tester,
  ) async {
    final (repository, auth) = await makeAuth();
    addTearDown(() => disposeAuth(repository, auth));
    await pumpApp(tester, auth);
    expect(find.byType(RoleSelectionScreen), findsOneWidget);
    expect(find.text('Login as a user'), findsOneWidget);
  });

  testWidgets('portal centers the brand above the bottom role sheet at phone size', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(MaterialApp(theme: FajiTheme.light, home: const RoleSelectionScreen()));
    await tester.pumpAndSettle();
    final brand = tester.getCenter(find.text('fajify'));
    final login = tester.getCenter(find.text('Login as a user'));
    expect(brand.dy, greaterThan(175));
    expect(brand.dy, lessThan(440));
    expect(login.dy, greaterThan(540));
    expect(tester.takeException(), isNull);
  });

  testWidgets('optional onboarding actions use role and auth navigation', (
    tester,
  ) async {
    final (repository, auth) = await makeAuth();
    addTearDown(() => disposeAuth(repository, auth));
    await pumpApp(tester, auth);

    navigatorKey.currentState!.pushNamed(FajiRoutes.onboarding);
    await tester.pumpAndSettle();
    expect(find.byType(OnboardingScreen), findsOneWidget);
    expect(find.text('Your Dream Date\nStarts Here'), findsOneWidget);
    expect(find.text('Lovie'), findsNothing);

    await tester.ensureVisible(find.text('Plan Your Perfect Date'));
    await tester.tap(find.text('Plan Your Perfect Date'));
    await tester.pumpAndSettle();
    expect(find.byType(RoleSelectionScreen), findsOneWidget);
    expect(find.byType(UserHomeScreen), findsNothing);
  });

  testWidgets('onboarding sign-in opens existing customer authentication', (
    tester,
  ) async {
    final (repository, auth) = await makeAuth();
    addTearDown(() => disposeAuth(repository, auth));
    await pumpApp(tester, auth);
    navigatorKey.currentState!.pushNamed(FajiRoutes.onboarding);
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.text('Sign in'));
    await tester.tap(find.text('Sign in'));
    await tester.pumpAndSettle();
    expect(find.byType(UserAuthScreen), findsOneWidget);
    expect(find.text('Welcome back'), findsOneWidget);
  });

  testWidgets('Customer entry keeps the existing authentication sheet', (
    tester,
  ) async {
    final (repository, auth) = await makeAuth();
    addTearDown(() => disposeAuth(repository, auth));
    await pumpApp(tester, auth);

    await tester.tap(find.text('Login as a user'));
    await tester.pumpAndSettle();
    expect(find.byType(UserAuthScreen), findsOneWidget);
    expect(find.text('Welcome back'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.byType(RoleSelectionScreen), findsOneWidget);
  });

  testWidgets('onboarding scrolls at small width with enlarged text', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 568);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);

    await tester.pumpWidget(
      MaterialApp(
        home: MediaQuery(
          data: MediaQueryData.fromView(tester.view)
              .copyWith(textScaler: const TextScaler.linear(1.8)),
          child: const OnboardingScreen(),
        ),
      ),
    );
    await tester.pumpAndSettle();
    final layoutError = tester.takeException();
    expect(layoutError, isNull, reason: layoutError?.toString());
    await tester.ensureVisible(find.text('Plan Your Perfect Date'));
    expect(find.text('Plan Your Perfect Date'), findsOneWidget);
  });

  testWidgets(
    'role selection remains usable on a small screen with large text',
    (tester) async {
      tester.view.physicalSize = const Size(320, 568);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        MaterialApp(
          theme: FajiTheme.light,
          home: MediaQuery(
            data: MediaQueryData.fromView(tester.view)
                .copyWith(textScaler: const TextScaler.linear(1.8)),
            child: const RoleSelectionScreen(),
          ),
        ),
      );
      await tester.pump(const Duration(seconds: 1));
      final layoutError = tester.takeException();
      expect(layoutError, isNull, reason: layoutError?.toString());
      expect(find.text('Login as a user'), findsOneWidget);
      expect(find.text('Coming soon'), findsOneWidget);
    },
  );

  testWidgets('business entry and Ride Coming Soon state remain available', (
    tester,
  ) async {
    final (repository, auth) = await makeAuth();
    addTearDown(() => disposeAuth(repository, auth));
    await pumpApp(tester, auth);

    await tester.tap(find.text('fajify Business'));
    await tester.pumpAndSettle();
    expect(find.text('Grow your business with fajify'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(find.byType(RoleSelectionScreen), findsOneWidget);

    await tester.tap(find.text('fajify Ride'));
    await tester.pumpAndSettle();
    expect(find.text('Get where you are going with Faji.'), findsOneWidget);
    expect(find.text('Coming soon'), findsOneWidget);
  });

  testWidgets('protected customer route still denies an unauthenticated user', (
    tester,
  ) async {
    final (repository, auth) = await makeAuth();
    addTearDown(() => disposeAuth(repository, auth));
    await pumpApp(tester, auth);
    navigatorKey.currentState!.pushNamed(FajiRoutes.userHome);
    await tester.pumpAndSettle();

    expect(find.byType(UserHomeScreen), findsNothing);
    expect(find.byType(RoleSelectionScreen), findsWidgets);
  });
}

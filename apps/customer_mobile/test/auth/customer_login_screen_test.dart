import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/auth/domain/auth_repository.dart';
import 'package:faji_app/features/auth/presentation/screens/user_auth_screen.dart';
import 'package:faji_app/features/auth/presentation/screens/user_home_screen.dart';
import 'package:faji_app/features/onboarding/presentation/widgets/animated_primary_login_button.dart';
import 'package:faji_app/main.dart';

import 'fake_auth_repository.dart';

class _MfaRepository extends FakeAuthRepository
    implements CustomerSecondFactor {
  @override
  bool challengePending = true;
  String? verifiedCode;
  bool? usedBackup;

  @override
  Future<AuthSession> signIn(String email, String password) async {
    throw const AuthFailure(
      AuthErrorCode.operationFailed,
      'Second factor is required.',
    );
  }

  @override
  void cancelSecondFactor() => challengePending = false;

  @override
  Future<AuthSession> verifySecondFactor(
    String code, {
    bool backup = false,
  }) async {
    verifiedCode = code;
    usedBackup = backup;
    challengePending = false;
    return session!;
  }
}

void main() {
  final now = DateTime.utc(2026, 1, 1);

  AuthSession customerSession({bool customer = true}) => AuthSession(
    subject: 'fixture-customer',
    provider: IdentityProvider.external,
    expiresAt: now.add(const Duration(hours: 1)),
    emailVerified: false,
    customerAccess: customer,
  );

  Future<(FakeAuthRepository, AuthController)> openLogin(
    WidgetTester tester, {
    FakeAuthRepository? repository,
    bool fromRoleSelection = false,
  }) async {
    final repo = repository ?? FakeAuthRepository();
    final controller = AuthController(repo, clock: () => now);
    addTearDown(controller.dispose);
    await tester.pumpWidget(FajiApp(authController: controller));
    await tester.pumpAndSettle();
    if (fromRoleSelection) {
      expect(find.byType(AnimatedPrimaryLoginButton), findsOneWidget);
      await tester.tap(find.byType(AnimatedPrimaryLoginButton));
    } else {
      navigatorKey.currentState!.pushNamed(FajiRoutes.userLogin);
    }
    await tester.pumpAndSettle();
    return (repo, controller);
  }

  testWidgets('Customer entry opens the sign-in sheet with email-only copy', (
    tester,
  ) async {
    await openLogin(tester, fromRoleSelection: true);
    expect(find.byType(UserAuthScreen), findsOneWidget);
    expect(find.text('Welcome back'), findsOneWidget);
    expect(find.text('fajify Account'), findsOneWidget);
    expect(find.text('EMAIL ADDRESS'), findsOneWidget);
    expect(find.text('EMAIL OR USERNAME'), findsNothing);
    expect(find.text('you@email.com'), findsOneWidget);
    expect(find.text('Forgot password?'), findsOneWidget);
    expect(find.text('Continue with Google'), findsOneWidget);
    expect(find.text('Google sign-in is not available yet.'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  testWidgets('invalid email and missing password stay in the form', (
    tester,
  ) async {
    final (repo, _) = await openLogin(tester);
    await tester.tap(find.text('Sign In').last);
    await tester.pumpAndSettle();
    expect(find.text('Email is required'), findsOneWidget);
    expect(find.text('Password is required'), findsOneWidget);
    await tester.enterText(find.byType(TextFormField).first, 'invalid');
    await tester.enterText(find.byType(TextFormField).last, 'not-empty');
    await tester.tap(find.text('Sign In').last);
    await tester.pumpAndSettle();
    expect(find.text('Enter a valid email'), findsOneWidget);
    expect(repo.signInCalls, 0);
  });

  testWidgets('password visibility is accessible and toggles securely', (
    tester,
  ) async {
    await openLogin(tester);
    navigatorKey.currentState!.pushNamedAndRemoveUntil(
      FajiRoutes.userLogin,
      (_) => false,
    );
    await tester.pumpAndSettle();
    final passwordField = find.byType(EditableText).last;
    expect(tester.widget<EditableText>(passwordField).obscureText, isTrue);
    await tester.tap(find.byTooltip('Show password'));
    await tester.pumpAndSettle();
    expect(tester.widget<EditableText>(passwordField).obscureText, isFalse);
    expect(find.byTooltip('Hide password'), findsOneWidget);
  });

  testWidgets(
    'valid email is normalized, password preserved, role gates access',
    (tester) async {
      // Start signed out, then make the fake sign-in return a valid session.
      // A pre-restored session would race startup routing and bypass the form.
      final repo = FakeAuthRepository();
      final (_, controller) = await openLogin(tester, repository: repo);
      repo.session = customerSession();
      await tester.enterText(
        find.byType(TextFormField).first,
        ' User@Example.com ',
      );
      await tester.enterText(
        find.byType(TextFormField).last,
        '  keep spaces  ',
      );
      await tester.tap(find.text('Sign In').last);
      await tester.pumpAndSettle();
      expect(repo.receivedEmail, 'user@example.com');
      expect(repo.receivedPassword, '  keep spaces  ');
      expect(find.byType(UserHomeScreen), findsOneWidget);
      await controller.signOut();
    },
  );

  testWidgets('duplicate submission is blocked while auth is pending', (
    tester,
  ) async {
    final repo = FakeAuthRepository()..pendingSignIn = Completer<AuthSession>();
    final (_, controller) = await openLogin(tester, repository: repo);
    await tester.enterText(find.byType(TextFormField).first, 'a@example.com');
    await tester.enterText(find.byType(TextFormField).last, 'password');
    await tester.tap(find.text('Sign In').last);
    await tester.pump();
    await tester.tap(find.text('Sign In').last);
    await tester.pump();
    expect(repo.signInCalls, 1);
    expect(find.text('Signing you in...'), findsOneWidget);
    repo.pendingSignIn!.complete(customerSession());
    await tester.pumpAndSettle();
    expect(find.byType(UserHomeScreen), findsOneWidget);
    await controller.signOut();
  });

  testWidgets('server-requested TOTP completes optional MFA before access', (
    tester,
  ) async {
    final repo = _MfaRepository();
    final (_, controller) = await openLogin(tester, repository: repo);
    repo.session = customerSession();
    await tester.enterText(find.byType(TextFormField).first, 'a@example.com');
    await tester.enterText(find.byType(TextFormField).last, 'password');
    await tester.tap(find.text('Sign In').last);
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump(const Duration(milliseconds: 400));
    expect(find.text('Second factor'), findsOneWidget);
    expect(controller.canAccessCustomer, isFalse);
    expect(find.byType(UserHomeScreen), findsNothing);
    await tester.enterText(find.byType(TextField).last, '123456');
    await tester.tap(find.text('Verify'));
    await tester.pumpAndSettle();
    expect(repo.verifiedCode, '123456');
    expect(repo.usedBackup, isFalse);
    expect(controller.canAccessCustomer, isTrue);
    expect(find.byType(UserHomeScreen), findsOneWidget);
    await controller.signOut();
  });

  testWidgets('dismissing MFA discards the challenge without entering home', (
    tester,
  ) async {
    final repo = _MfaRepository();
    final (_, controller) = await openLogin(tester, repository: repo);
    repo.session = customerSession();
    await tester.enterText(find.byType(TextFormField).first, 'a@example.com');
    await tester.enterText(find.byType(TextFormField).last, 'password');
    await tester.tap(find.text('Sign In').last);
    await tester.pump(const Duration(milliseconds: 500));
    await tester.pump(const Duration(milliseconds: 400));
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(repo.challengePending, isFalse);
    expect(repo.verifiedCode, isNull);
    expect(controller.canAccessCustomer, isFalse);
    expect(find.byType(UserHomeScreen), findsNothing);
    await controller.signOut();
  });

  testWidgets(
    'wrong-role and backend errors remain denied with safe messages',
    (tester) async {
      final repo = FakeAuthRepository()
        ..session = customerSession(customer: false);
      final (_, controller) = await openLogin(tester, repository: repo);
      await tester.enterText(find.byType(TextFormField).first, 'a@example.com');
      await tester.enterText(find.byType(TextFormField).last, 'password');
      await tester.tap(find.text('Sign In').last);
      await tester.pumpAndSettle();
      expect(controller.canAccessCustomer, isFalse);
      expect(find.byType(UserHomeScreen), findsNothing);
      expect(
        find.text('This account does not have customer access.'),
        findsOneWidget,
      );

      repo.failure = StateError('private backend diagnostics');
      await tester.enterText(find.byType(TextFormField).last, 'password');
      await tester.tap(find.text('Sign In').last);
      await tester.pumpAndSettle();
      expect(controller.canAccessCustomer, isFalse);
      expect(
        find.text('We could not complete authentication. Please try again.'),
        findsOneWidget,
      );
      expect(find.textContaining('private backend'), findsNothing);
      await controller.signOut();
    },
  );

  testWidgets('forgot password route and Register tab remain available', (
    tester,
  ) async {
    await openLogin(tester);
    await tester.tap(find.text('Forgot password?'));
    await tester.pumpAndSettle();
    expect(
      find.textContaining('Password recovery is temporarily unavailable'),
      findsOneWidget,
    );
    expect(find.text('Phone sign-in'), findsNothing);
    await tester.pageBack();
    await tester.pumpAndSettle();
    await tester.tap(find.text('Register'));
    await tester.pumpAndSettle();
    expect(find.text('Create your account'), findsOneWidget);
    expect(find.text('FULL NAME'), findsOneWidget);
    expect(find.text('Create Account'), findsOneWidget);
  });

  testWidgets('sheet fits a small viewport with the keyboard visible', (
    tester,
  ) async {
    await openLogin(tester);
    tester.view.physicalSize = const Size(360, 640);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpAndSettle();
    await tester.tap(find.byType(TextFormField).first);
    tester.view.viewInsets = const FakeViewPadding(bottom: 280);
    await tester.pumpAndSettle();
    final exception = tester.takeException();
    expect(
      exception,
      isNull,
      reason: exception is FlutterError
          ? exception.diagnostics.map((d) => d.toStringDeep()).join('\n')
          : '$exception',
    );
    expect(find.text('Sign In'), findsWidgets);
  });
}

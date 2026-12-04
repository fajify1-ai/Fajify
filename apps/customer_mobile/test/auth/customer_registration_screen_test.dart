import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/auth/presentation/screens/user_auth_screen.dart';
import 'package:faji_app/features/auth/presentation/screens/user_home_screen.dart';
import 'package:faji_app/features/auth/presentation/widgets/auth_primary_button.dart';
import 'package:faji_app/main.dart';

import 'fake_auth_repository.dart';

void main() {
  final now = DateTime.utc(2026, 1, 1);
  AuthSession session({bool customer = true}) => AuthSession(
    subject: 'fixture-customer',
    provider: IdentityProvider.external,
    expiresAt: now.add(const Duration(hours: 1)),
    emailVerified: false,
    customerAccess: customer,
  );

  Future<(FakeAuthRepository, AuthController)> openRegistration(
    WidgetTester tester, {
    required FakeAuthRepository repository,
  }) async {
    final controller = AuthController(repository, clock: () => now);
    addTearDown(controller.dispose);
    await tester.pumpWidget(FajiApp(authController: controller));
    await tester.pumpAndSettle();
    navigatorKey.currentState!.pushNamed(FajiRoutes.userLogin);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Register').last);
    await tester.pumpAndSettle();
    return (repository, controller);
  }

  Future<void> fillRequiredFields(
    WidgetTester tester, {
    String password = 'customer-password-12',
  }) async {
    await tester.enterText(find.byType(TextFormField).at(0), 'Ada');
    await tester.enterText(
      find.byType(TextFormField).at(2),
      ' User@Example.com ',
    );
    await tester.enterText(find.byType(TextFormField).at(6), password);
    await tester.enterText(find.byType(TextFormField).at(7), password);
  }

  Future<void> acceptTerms(WidgetTester tester) async {
    final checkbox = find.byType(Checkbox);
    await tester.ensureVisible(checkbox);
    await tester.tap(checkbox);
    await tester.pumpAndSettle();
  }

  Future<void> submitRegistration(WidgetTester tester) async {
    final button = find.byType(AuthPrimaryButton);
    await tester.scrollUntilVisible(
      button,
      250,
      scrollable: find.byType(Scrollable).last,
    );
    await tester.tap(button);
    await tester.pumpAndSettle();
  }

  testWidgets(
    'registration tab renders all eight fields and optional profiles',
    (tester) async {
      await openRegistration(tester, repository: FakeAuthRepository());
      expect(find.byType(UserAuthScreen), findsOneWidget);
      expect(find.text('Create your account'), findsOneWidget);
      expect(find.byType(TextFormField), findsNWidgets(8));
      expect(find.text('FULL NAME'), findsOneWidget);
      expect(find.text('USERNAME (OPTIONAL)'), findsOneWidget);
      expect(find.text('EMAIL ADDRESS'), findsOneWidget);
      expect(find.text('PHONE NUMBER (OPTIONAL)'), findsOneWidget);
      expect(find.text('DATE OF BIRTH (OPTIONAL)'), findsOneWidget);
      expect(find.text('HOME ADDRESS (OPTIONAL)'), findsOneWidget);
      expect(find.text('Min. 12 characters'), findsOneWidget);
      expect(find.byType(Checkbox), findsOneWidget);
      expect(
        tester
            .widget<EditableText>(find.byType(EditableText).at(6))
            .obscureText,
        isTrue,
      );
      await tester.ensureVisible(find.byTooltip('Show password'));
      await tester.tap(find.byTooltip('Show password'));
      await tester.pumpAndSettle();
      expect(
        tester
            .widget<EditableText>(find.byType(EditableText).at(6))
            .obscureText,
        isFalse,
      );
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('required fields, username, phone and password rules validate', (
    tester,
  ) async {
    final repo = FakeAuthRepository();
    await openRegistration(tester, repository: repo);
    await submitRegistration(tester);
    expect(find.text('Full name is required'), findsOneWidget);
    expect(find.text('Email is required'), findsOneWidget);
    expect(find.text('Password is required'), findsOneWidget);
    expect(repo.receivedRegistration, isNull);

    await fillRequiredFields(tester, password: 'short');
    await tester.enterText(find.byType(TextFormField).at(1), 'has spaces');
    await tester.enterText(find.byType(TextFormField).at(3), 'bad-number');
    await submitRegistration(tester);
    expect(find.textContaining('3–40'), findsOneWidget);
    expect(find.textContaining('valid local or international'), findsOneWidget);
    expect(find.text('Use at least 12 characters'), findsNWidgets(2));
    expect(repo.receivedRegistration, isNull);

    await tester.enterText(find.byType(TextFormField).at(1), '');
    await tester.enterText(find.byType(TextFormField).at(3), '');
    await tester.enterText(
      find.byType(TextFormField).at(6),
      'customer-password-12',
    );
    await tester.enterText(
      find.byType(TextFormField).at(7),
      'different-password-12',
    );
    await submitRegistration(tester);
    expect(find.text('Passwords do not match'), findsOneWidget);
    expect(repo.receivedRegistration, isNull);
  });

  testWidgets(
    'Terms acknowledgement is explicit and valid registration stays authorized',
    (tester) async {
      final repo = FakeAuthRepository();
      final (_, controller) = await openRegistration(tester, repository: repo);
      repo.session = session();
      await fillRequiredFields(tester, password: '  customer-password  ');
      await submitRegistration(tester);
      expect(find.textContaining('Please accept the Terms'), findsWidgets);
      expect(repo.receivedRegistration, isNull);

      await tester.pump(const Duration(seconds: 5));
      await acceptTerms(tester);
      await submitRegistration(tester);
      expect(repo.receivedRegistration!.fullName, 'Ada');
      expect(repo.receivedRegistration!.email, 'user@example.com');
      expect(repo.receivedRegistration!.password, '  customer-password  ');
      expect(repo.receivedRegistration!.termsAccepted, isTrue);
      expect(controller.canAccessCustomer, isTrue);
      expect(find.byType(UserHomeScreen), findsOneWidget);
      await controller.signOut();
    },
  );

  testWidgets('registration prevents duplicate submit and keeps safe errors', (
    tester,
  ) async {
    final repo = FakeAuthRepository()..pendingSignIn = Completer<AuthSession>();
    final (_, controller) = await openRegistration(tester, repository: repo);
    await fillRequiredFields(tester);
    await acceptTerms(tester);
    await tester.scrollUntilVisible(
      find.byType(AuthPrimaryButton),
      250,
      scrollable: find.byType(Scrollable).last,
    );
    await tester.tap(find.byType(AuthPrimaryButton));
    await tester.pump();
    await tester.tap(find.byType(AuthPrimaryButton));
    await tester.pump();
    expect(repo.signInCalls, 1);
    expect(find.text('Register'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pump();
    expect(find.byType(UserAuthScreen), findsOneWidget);
    repo.pendingSignIn!.complete(session());
    await tester.pumpAndSettle();
    expect(find.byType(UserHomeScreen), findsOneWidget);
    await controller.signOut();
  });

  testWidgets('backend error remains safe', (tester) async {
    final failedRepo = FakeAuthRepository()
      ..failure = StateError('private database diagnostics');
    await openRegistration(tester, repository: failedRepo);
    await fillRequiredFields(tester);
    await acceptTerms(tester);
    await submitRegistration(tester);
    expect(
      find.text('We could not complete authentication. Please try again.'),
      findsWidgets,
    );
    expect(find.textContaining('private database'), findsNothing);
    expect(failedRepo.receivedRegistration, isNotNull);
      expect(
        tester.widget<TextFormField>(find.byType(TextFormField).at(0)).controller!.text,
        'Ada',
      );
      expect(
        tester.widget<TextFormField>(find.byType(TextFormField).at(6)).controller!.text,
        'customer-password-12',
      );
  });

  testWidgets('wrong-role registration remains denied', (tester) async {
    final deniedRepo = FakeAuthRepository();
    final (_, deniedController) = await openRegistration(
      tester,
      repository: deniedRepo,
    );
    deniedRepo.session = session(customer: false);
    await fillRequiredFields(tester);
    await acceptTerms(tester);
    await submitRegistration(tester);
    expect(deniedController.canAccessCustomer, isFalse);
    expect(find.byType(UserHomeScreen), findsNothing);
    expect(
      find.text('Your account is not ready for customer access.'),
      findsWidgets,
    );
    await deniedController.signOut();
  });

  testWidgets('legal route preserves entered form data and acceptance state', (
    tester,
  ) async {
    await openRegistration(tester, repository: FakeAuthRepository());
    await tester.enterText(find.byType(TextFormField).first, 'Ada');
    await acceptTerms(tester);
    final termsLink = find.text('Terms of Service').last;
    await tester.ensureVisible(termsLink);
    await tester.tap(termsLink);
    await tester.pumpAndSettle();
    expect(find.text('Terms of Service'), findsWidgets);
    navigatorKey.currentState!.pop();
    await tester.pumpAndSettle();
    expect(
      tester
          .widget<TextFormField>(find.byType(TextFormField).first)
          .controller!
          .text,
      'Ada',
    );
    expect(tester.widget<Checkbox>(find.byType(Checkbox)).value, isTrue);
  });

  testWidgets(
    'native birth date picker opens and compact keyboard layout scrolls',
    (tester) async {
      await openRegistration(tester, repository: FakeAuthRepository());
      await tester.ensureVisible(find.byTooltip('Choose date of birth'));
      await tester.tap(find.byTooltip('Choose date of birth'));
      await tester.pumpAndSettle();
      expect(find.byType(DatePickerDialog), findsOneWidget);
      await tester.tap(find.byIcon(Icons.edit_outlined));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).last, '1/2/1998');
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      expect(
        tester
            .widget<TextFormField>(find.byType(TextFormField).at(4))
            .controller!
            .text,
        '02/01/1998',
      );
      await tester.tap(find.byTooltip('Clear date of birth'));
      await tester.pumpAndSettle();
      expect(
        tester
            .widget<TextFormField>(find.byType(TextFormField).at(4))
            .controller!
            .text,
        isEmpty,
      );
      navigatorKey.currentState!.pop();
      await tester.pumpAndSettle();

      navigatorKey.currentState!.pushNamedAndRemoveUntil(
        FajiRoutes.userLogin,
        (_) => false,
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Register'));
      await tester.pumpAndSettle();
      tester.view.physicalSize = const Size(360, 640);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      await tester.pumpAndSettle();
      await tester.ensureVisible(find.byType(TextFormField).first);
      await tester.tap(find.byType(TextFormField).first);
      tester.view.viewInsets = const FakeViewPadding(bottom: 280);
      await tester.pumpAndSettle();
      expect(tester.takeException(), isNull);
      expect(find.text('Create Account'), findsOneWidget);
    },
  );
}

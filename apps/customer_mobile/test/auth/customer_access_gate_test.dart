import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/auth/presentation/customer_access_gate.dart';
import 'package:faji_app/main.dart';

import 'fake_auth_repository.dart';

void main() {
  testWidgets(
    'recovery reports unavailable without pretending to send an email',
    (tester) async {
      await tester.pumpWidget(const FajiApp());
      await tester.pumpAndSettle();
      navigatorKey.currentState!.pushNamed(FajiRoutes.forgotPassword);
      await tester.pumpAndSettle();
      expect(
        find.textContaining('Password recovery is temporarily unavailable'),
        findsOneWidget,
      );
      expect(find.byType(TextField), findsNothing);
    },
  );

  testWidgets('protected subtree is not built before authentication', (
    tester,
  ) async {
    final repository = FakeAuthRepository();
    final controller = AuthController(repository);
    addTearDown(controller.dispose);
    addTearDown(repository.changes.close);
    var protectedBuilds = 0;
    await tester.pumpWidget(
      MaterialApp(
        home: CustomerAccessGate(
          controller: controller,
          builder: (_) {
            protectedBuilds++;
            return const Text('protected');
          },
          deniedBuilder: (_) => const Text('signed out'),
        ),
      ),
    );
    expect(protectedBuilds, 0);
    await controller.restore();
    await tester.pump();
    expect(find.text('signed out'), findsOneWidget);
    expect(protectedBuilds, 0);

    repository.changes.add(
      AuthSession(
        subject: 'test',
        provider: IdentityProvider.external,
        expiresAt: DateTime.now().add(const Duration(hours: 1)),
        emailVerified: true,
        customerAccess: true,
      ),
    );
    await tester.pump();
    expect(find.text('protected'), findsOneWidget);

    await controller.signOut();
    await tester.pump();
    expect(find.text('protected'), findsNothing);
  });

  testWidgets(
    'signed-out named customer route opens auth without building private UI',
    (tester) async {
      await tester.pumpWidget(const FajiApp());
      await tester.pumpAndSettle();
      navigatorKey.currentState!.pushNamed(FajiRoutes.customerProfile);
      await tester.pumpAndSettle();
      expect(find.text('Welcome back'), findsOneWidget);
      expect(find.text('Edit profile'), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('business-only identity is denied Customer route access', (
    tester,
  ) async {
    final repository = FakeAuthRepository()
      ..session = AuthSession(
        subject: 'business-only',
        provider: IdentityProvider.betterAuth,
        expiresAt: DateTime.now().add(const Duration(seconds: 5)),
        emailVerified: true,
        customerAccess: false,
      );
    final controller = AuthController(repository);
    await controller.restore();
    addTearDown(controller.dispose);
    addTearDown(repository.changes.close);

    await tester.pumpWidget(FajiApp(authController: controller));
    await tester.pump(const Duration(seconds: 4));
    await tester.pumpAndSettle();
    navigatorKey.currentState!.pushNamed(FajiRoutes.customerProfile);
    await tester.pumpAndSettle();

    expect(
      find.text('This account does not have Customer access.'),
      findsOneWidget,
    );
    expect(find.text('Edit profile'), findsNothing);
    await tester.pump(const Duration(seconds: 2));
  });

  testWidgets('switching accounts removes the previous customer route stack', (
    tester,
  ) async {
    AuthSession account(String subject) => AuthSession(
      subject: subject,
      provider: IdentityProvider.betterAuth,
      expiresAt: DateTime.now().add(const Duration(seconds: 10)),
      emailVerified: true,
      customerAccess: true,
    );

    final repository = FakeAuthRepository()..session = account('customer-a');
    final controller = AuthController(repository);
    await controller.restore();
    addTearDown(controller.dispose);
    addTearDown(repository.changes.close);

    await tester.pumpWidget(FajiApp(authController: controller));
    await tester.pump(const Duration(seconds: 4));
    await tester.pumpAndSettle();
    navigatorKey.currentState!.push(
      MaterialPageRoute<void>(
        builder: (_) => const Scaffold(body: Text('Customer A private route')),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Customer A private route'), findsOneWidget);

    repository.changes.add(account('customer-b'));
    await tester.pumpAndSettle();

    expect(find.text('Customer A private route'), findsNothing);
    expect(find.byKey(const ValueKey('home-search-field')), findsOneWidget);
    expect(navigatorKey.currentState!.canPop(), isFalse);
    await tester.pump(const Duration(seconds: 11));
  });

  testWidgets('logout clears directly pushed customer pages from the stack', (
    tester,
  ) async {
    final repository = FakeAuthRepository();
    final controller = AuthController(repository);
    addTearDown(controller.dispose);
    addTearDown(repository.changes.close);
    await tester.pumpWidget(FajiApp(authController: controller));
    await tester.pumpAndSettle();
    repository.changes.add(
      AuthSession(
        subject: 'test',
        provider: IdentityProvider.external,
        expiresAt: DateTime.now().add(const Duration(hours: 1)),
        emailVerified: true,
        customerAccess: true,
      ),
    );
    navigatorKey.currentState!.push(
      MaterialPageRoute<void>(
        builder: (_) => const Scaffold(body: Text('nested customer page')),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('nested customer page'), findsOneWidget);
    await controller.signOut();
    await tester.pumpAndSettle();
    expect(find.text('nested customer page'), findsNothing);
    expect(find.text('Login as a user'), findsOneWidget);
    expect(navigatorKey.currentState!.canPop(), isFalse);
  });

  testWidgets('Profile logout clears Customer history and Android Back', (
    tester,
  ) async {
    final repository = FakeAuthRepository()
      ..session = AuthSession(
        subject: 'profile-logout-user',
        provider: IdentityProvider.betterAuth,
        expiresAt: DateTime.now().add(const Duration(hours: 1)),
        emailVerified: true,
        customerAccess: true,
      );
    final controller = AuthController(repository);
    addTearDown(controller.dispose);
    addTearDown(repository.changes.close);

    await tester.pumpWidget(FajiApp(authController: controller));
    await tester.pumpAndSettle();
    expect(find.byKey(const ValueKey('home-search-field')), findsOneWidget);

    await tester.tap(find.text('Profile').last);
    await tester.pumpAndSettle();
    await tester.drag(find.byType(ListView).first, const Offset(0, -1200));
    await tester.pumpAndSettle();
    expect(find.text('Log Out'), findsOneWidget);

    await tester.tap(find.text('Log Out'));
    await tester.pumpAndSettle();
    expect(find.text('Login as a user'), findsOneWidget);
    expect(navigatorKey.currentState!.canPop(), isFalse);
    expect(controller.canAccessCustomer, isFalse);
  });
}

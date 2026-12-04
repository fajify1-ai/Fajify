import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/auth/presentation/screens/deferred_auth_features_screen.dart';
import 'package:faji_app/main.dart';

import 'fake_auth_repository.dart';

void main() {
  testWidgets('account recovery route reports the development pause', (
    tester,
  ) async {
    final repository = FakeAuthRepository();
    final auth = AuthController(repository);
    addTearDown(auth.dispose);
    addTearDown(repository.changes.close);

    await tester.pumpWidget(FajiApp(authController: auth));
    await tester.pump(const Duration(seconds: 4));
    await tester.pumpAndSettle();
    navigatorKey.currentState!.pushNamed('/account-recovery');
    await tester.pumpAndSettle();

    expect(find.byType(DeferredAuthFeaturesScreen), findsOneWidget);
    expect(find.byType(TextField), findsNothing);
    expect(find.text('Phone sign-in'), findsNothing);
    expect(
      find.textContaining('phone sign-in and reset are paused'),
      findsOneWidget,
    );
  });

  testWidgets('Customer security route does not offer paused MFA controls', (
    tester,
  ) async {
    final repository = FakeAuthRepository()
      ..session = AuthSession(
        subject: 'customer-security-test',
        provider: IdentityProvider.betterAuth,
        expiresAt: DateTime.now().add(const Duration(seconds: 20)),
        emailVerified: false,
        customerAccess: true,
      );
    final auth = AuthController(repository);
    addTearDown(auth.dispose);
    addTearDown(repository.changes.close);

    await tester.pumpWidget(FajiApp(authController: auth));
    await tester.pump(const Duration(seconds: 4));
    await tester.pumpAndSettle();
    navigatorKey.currentState!.pushNamed('/account-security');
    await tester.pumpAndSettle();

    expect(find.byType(DeferredAuthFeaturesScreen), findsOneWidget);
    expect(find.byType(TextField), findsNothing);
    expect(find.text('Enroll authenticator'), findsNothing);
    expect(find.text('Send phone OTP'), findsNothing);
    await tester.pump(const Duration(seconds: 21));
  });
}

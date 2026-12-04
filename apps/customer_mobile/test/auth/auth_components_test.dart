import 'dart:typed_data';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_app/core/theme/faji_colors.dart';
import 'package:faji_app/core/theme/faji_theme.dart';
import 'package:faji_app/core/theme/faji_tokens.dart';
import 'package:faji_app/core/theme/faji_typography.dart';
import 'package:faji_app/features/auth/domain/auth_input.dart';
import 'package:faji_app/features/auth/presentation/screens/deferred_auth_features_screen.dart';
import 'package:faji_app/features/auth/presentation/widgets/auth_error_message.dart';
import 'package:faji_app/features/auth/presentation/widgets/auth_form_layout.dart';
import 'package:faji_app/features/auth/presentation/widgets/auth_loading_indicator.dart';
import 'package:faji_app/features/auth/presentation/widgets/auth_primary_button.dart';
import 'package:faji_app/features/auth/presentation/widgets/auth_segmented_control.dart';
import 'package:faji_app/features/auth/presentation/widgets/faji_auth_text_field.dart';
import 'package:faji_app/main.dart';
import 'package:faji_app/features/auth/application/auth_controller.dart';

import 'fake_auth_repository.dart';

Future<Uint8List> capture(WidgetTester tester, Widget child) async {
  final key = GlobalKey();
  await tester.pumpWidget(
    MaterialApp(
      theme: FajiTheme.light,
      home: Scaffold(
        body: Center(
          child: RepaintBoundary(
            key: key,
            child: SizedBox(width: 320, child: child),
          ),
        ),
      ),
    ),
  );
  await tester.pumpAndSettle();
  final boundary =
      key.currentContext!.findRenderObject()! as RenderRepaintBoundary;
  return (await tester.runAsync(() async {
    final image = await boundary.toImage(pixelRatio: 1);
    final bytes = await image.toByteData(format: ui.ImageByteFormat.rawRgba);
    image.dispose();
    return bytes!.buffer.asUint8List();
  }))!;
}

void main() {
  test(
    'auth input rules are shared without imposing registration rules on login',
    () {
      for (final email in ['', ' ', 'wrong', 'a@', 'a b@example.invalid']) {
        expect(AuthInput.email(email), isNotNull);
      }
      expect(AuthInput.email(' user@example.invalid '), isNull);
      expect(
        AuthInput.normalizeEmail(' User@Example.invalid '),
        'user@example.invalid',
      );
      expect(AuthInput.signInPassword('short'), isNull);
      expect(AuthInput.registrationPassword('short'), isNotNull);
      expect(AuthInput.signInPassword(''), 'Password is required');
      expect(AuthInput.registrationPassword('123456789012'), isNull);
    },
  );

  testWidgets(
    'login and registration compose controls; recovery stays paused',
    (tester) async {
      final controller = AuthController(FakeAuthRepository());
      addTearDown(controller.dispose);
      await tester.pumpWidget(FajiApp(authController: controller));
      await tester.pumpAndSettle();
      navigatorKey.currentState!.pushNamed(FajiRoutes.userLogin);
      await tester.pumpAndSettle();
      expect(find.byType(AuthFormLayout), findsOneWidget);
      expect(find.byType(FajiAuthTextField), findsNWidgets(2));
      expect(find.byType(AuthPrimaryButton), findsOneWidget);
      await tester.tap(find.text('Register'));
      await tester.pumpAndSettle();
      expect(find.byType(AuthFormLayout), findsOneWidget);
      expect(find.byType(FajiAuthTextField), findsNWidgets(8));
      expect(find.byType(AuthPrimaryButton), findsOneWidget);
      navigatorKey.currentState!.pushNamed(FajiRoutes.forgotPassword);
      await tester.pumpAndSettle();
      expect(find.byType(DeferredAuthFeaturesScreen), findsOneWidget);
      expect(find.byType(TextField), findsNothing);
      expect(find.text('Send reset link'), findsNothing);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'sign-in fields stay visible with the production browser-capable repository',
    (tester) async {
      await tester.pumpWidget(const FajiApp());
      await tester.pumpAndSettle();
      navigatorKey.currentState!.pushNamed(FajiRoutes.userLogin);
      await tester.pumpAndSettle();
      expect(find.byType(AuthFormLayout), findsOneWidget);
      expect(find.byType(AuthPrimaryButton), findsOneWidget);
      expect(find.byType(FajiAuthTextField), findsNWidgets(2));
      await tester.tap(find.text('Register'));
      await tester.pumpAndSettle();
      expect(find.byType(AuthFormLayout), findsOneWidget);
      expect(find.byType(AuthPrimaryButton), findsOneWidget);
      expect(find.byType(FajiAuthTextField), findsNWidgets(8));
    },
  );

  testWidgets(
    'busy variants block duplicate actions and reuse the progress view',
    (tester) async {
      for (final recovery in [false, true]) {
        var calls = 0;
        Widget button(bool busy) => recovery
            ? AuthPrimaryButton.recovery(
                label: 'Continue',
                onTap: () => calls++,
                busy: busy,
              )
            : AuthPrimaryButton(
                label: 'Continue',
                onTap: () => calls++,
                busy: busy,
              );
        await tester.pumpWidget(
          MaterialApp(home: Scaffold(body: button(false))),
        );
        await tester.tap(find.byType(AuthPrimaryButton));
        await tester.pumpAndSettle();
        expect(calls, 1);
        await tester.pumpWidget(
          MaterialApp(home: Scaffold(body: button(true))),
        );
        await tester.pump();
        await tester.tap(find.byType(AuthPrimaryButton));
        expect(calls, 1);
        expect(find.byType(AuthLoadingIndicator), findsOneWidget);
      }
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets('shared messages retain both variants and announce changes', (
    tester,
  ) async {
    late BuildContext context;
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: Builder(
          builder: (value) {
            context = value;
            return const Scaffold(body: SizedBox());
          },
        ),
      ),
    );
    for (final presentation in AuthMessagePresentation.values) {
      showAuthMessage(context, 'Test message', presentation: presentation);
      await tester.pumpAndSettle();
      expect(find.byType(AuthErrorMessage), findsOneWidget);
      final semantics = tester.widget<Semantics>(
        find.descendant(
          of: find.byType(AuthErrorMessage),
          matching: find.byType(Semantics),
        ),
      );
      expect(semantics.properties.liveRegion, isTrue);
      final bar = tester.widget<SnackBar>(find.byType(SnackBar));
      expect(
        bar.backgroundColor,
        presentation == AuthMessagePresentation.sheet
            ? FajiColors.primary
            : FajiColors.surface,
      );
      ScaffoldMessenger.of(context).removeCurrentSnackBar();
      await tester.pumpAndSettle();
    }
  });

  testWidgets('recovery field uses the light appearance', (tester) async {
    final controller = TextEditingController();
    addTearDown(controller.dispose);
    // Reference for the shared light recovery field.
    final original = await capture(
      tester,
      TextField(
        controller: controller,
        keyboardType: TextInputType.emailAddress,
        style: const TextStyle(color: FajiColors.textPrimary),
        decoration: InputDecoration(
          hintText: 'you@email.com',
          hintStyle: const TextStyle(color: FajiColors.textSecondary),
          filled: true,
          fillColor: const Color(0xFFF4F4F4),
          border: OutlineInputBorder(
            borderRadius: BorderRadius.circular(16),
            borderSide: const BorderSide(color: FajiColors.border),
          ),
        ),
      ),
    );
    final reused = await capture(
      tester,
      FajiAuthTextField(
        controller: controller,
        hint: 'you@email.com',
        keyboardType: TextInputType.emailAddress,
        recoveryAppearance: true,
      ),
    );
    expect(reused, orderedEquals(original));
  });

  testWidgets('recovery button pixels match the pre-refactor appearance', (
    tester,
  ) async {
    final original = await capture(
      tester,
      SizedBox(
        width: double.infinity,
        height: 62,
        child: FilledButton(
          onPressed: () {},
          style: FilledButton.styleFrom(backgroundColor: FajiColors.primary),
          child: const Text('Send reset link'),
        ),
      ),
    );
    final reused = await capture(
      tester,
      AuthPrimaryButton.recovery(label: 'Send reset link', onTap: () {}),
    );
    expect(reused, orderedEquals(original));
  });

  testWidgets('auth field exposes focused and validation states', (
    tester,
  ) async {
    final controller = TextEditingController();
    final form = GlobalKey<FormState>();
    addTearDown(controller.dispose);
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: Scaffold(
          body: Form(
            key: form,
            child: FajiAuthTextField(
              controller: controller,
              hint: 'Email address',
              validator: (value) => value!.isEmpty ? 'Required' : null,
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.byType(TextFormField));
    await tester.pumpAndSettle();
    var input = tester.widget<InputDecorator>(find.byType(InputDecorator));
    expect(input.decoration.focusedBorder?.borderSide.color, FajiColors.focus);
    form.currentState!.validate();
    await tester.pumpAndSettle();
    input = tester.widget<InputDecorator>(find.byType(InputDecorator));
    expect(input.decoration.errorBorder?.borderSide.color, FajiColors.error);
    expect(find.text('Required'), findsOneWidget);
  });

  testWidgets('auth controls expose disabled state without invoking actions', (
    tester,
  ) async {
    var calls = 0;
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: Scaffold(
          body: Column(
            children: [
              AuthPrimaryButton(
                label: 'Continue',
                enabled: false,
                onTap: () => calls++,
              ),
              AuthSegmentedControl(
                registerSelected: false,
                enabled: false,
                onChanged: (_) => calls++,
              ),
            ],
          ),
        ),
      ),
    );
    final button = tester.widget<InkWell>(find.byType(InkWell).first);
    expect(button.onTap, isNull);
    final disabledTab = tester.widget<InkWell>(find.byType(InkWell).last);
    expect(disabledTab.onTap, isNull);
    expect(calls, 0);
  });

  test(
    'design themes register local Montserrat families and semantic tokens',
    () {
      expect(
        FajiTheme.light.textTheme.bodyMedium?.fontFamily,
        FajiTypography.bodyFamily,
      );
      expect(
        FajiTheme.light.textTheme.headlineSmall?.fontFamily,
        FajiTypography.headingFamily,
      );
      expect(FajiTheme.dark.brightness, Brightness.dark);
      expect(FajiColors.primary, const Color(0xFFFA3F38));
      expect(FajiColors.background, const Color(0xFFF8F8F8));
      expect(FajiColors.success, isNot(FajiColors.error));
      expect(FajiSizes.authButtonHeight, greaterThanOrEqualTo(48));
    },
  );

  testWidgets('sheet button matches the light sign-in reference', (
    tester,
  ) async {
    final original = await capture(
      tester,
      AnimatedScale(
        scale: 1,
        duration: FajiMotion.fast,
        child: Container(
          decoration: const BoxDecoration(
            borderRadius: BorderRadius.all(Radius.circular(FajiRadii.button)),
            boxShadow: [FajiShadows.authPrimary],
          ),
          child: Material(
            color: FajiColors.primary,
            elevation: 0,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(FajiRadii.button),
              side: const BorderSide(color: Colors.transparent, width: 2),
            ),
            child: InkWell(
              borderRadius: BorderRadius.circular(FajiRadii.button),
              onTap: () {},
              focusColor: FajiColors.primary.withValues(alpha: .12),
              child: SizedBox(
                height: FajiSizes.authButtonHeight,
                child: Center(
                  child: Text(
                    'Sign In',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 15,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
    final reused = await capture(
      tester,
      AuthPrimaryButton(label: 'Sign In', onTap: () {}),
    );
    expect(reused, orderedEquals(original));
  });
}

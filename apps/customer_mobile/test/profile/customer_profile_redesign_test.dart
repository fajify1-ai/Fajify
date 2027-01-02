import 'dart:io';
import 'dart:ui' as ui;

import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/profile/application/customer_avatar_store.dart';
import 'package:faji_app/features/profile/domain/customer_profile.dart';
import 'package:faji_app/features/profile/application/customer_theme_preferences.dart';
import 'package:faji_app/features/profile/presentation/customer_profile_content.dart';
import 'package:faji_app/features/profile/presentation/customer_live_account_screens.dart';
import 'package:faji_app/features/profile/presentation/customer_avatar.dart';
import 'package:faji_app/main.dart';

import '../auth/fake_auth_repository.dart';

const capture = bool.fromEnvironment('FAJIFY_CAPTURE_QA');
Future<void> _capture(WidgetTester tester, GlobalKey key, String name) async {
  if (!capture) return;
  await tester.runAsync(() async {
    final boundary =
        key.currentContext!.findRenderObject()! as RenderRepaintBoundary;
    final image = await boundary.toImage(pixelRatio: 1);
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    final directory = Directory('build/qa-screenshots')
      ..createSync(recursive: true);
    await File('${directory.path}/$name.png')
        .writeAsBytes(bytes!.buffer.asUint8List());
    image.dispose();
  });
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    await (FontLoader('Montserrat')
          ..addFont(rootBundle.load('assets/fonts/Montserrat-Regular.ttf'))
          ..addFont(rootBundle.load('assets/fonts/Montserrat-Medium.ttf'))
          ..addFont(rootBundle.load('assets/fonts/Montserrat-SemiBold.ttf'))
          ..addFont(rootBundle.load('assets/fonts/Montserrat-Bold.ttf')))
        .load();
    await (FontLoader('MontserratAlternates')..addFont(
          rootBundle.load('assets/fonts/MontserratAlternates-Bold.ttf'),
        ))
        .load();
    await (FontLoader(
      'MaterialIcons',
    )..addFont(rootBundle.load('fonts/MaterialIcons-Regular.otf'))).load();
  });

  testWidgets('device photo is account-scoped and visible in shared avatar', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final store = CustomerAvatarStore.instance;
    String? owner = 'first';
    await tester.runAsync(() async {
      final data = await rootBundle.load(
        'assets/home_images/photo-1534528741775-53994a69daeb.jpg',
      );
      // Use bundled image solely as a test picture; the app never uses it for real accounts.
      expect(
        await store.save(
          'first',
          data.buffer.asUint8List(),
          currentSubject: () => owner,
        ),
        isTrue,
      );
      expect(await store.load('first'), isNotNull);
      expect(await store.load('second'), isNull);
      owner = 'second';
      expect(await store.remove('first', currentSubject: () => owner), isFalse);
    });
    await tester.pumpWidget(
      const MaterialApp(
        home: CustomerAvatar(subject: 'first', displayName: 'Faith'),
      ),
    );
    await tester.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 30)),
    );
    await tester.pumpAndSettle();
    expect(find.byType(Image), findsOneWidget);
    await tester.pumpWidget(
      const MaterialApp(
        home: CustomerAvatar(subject: 'second', displayName: 'New Person'),
      ),
    );
    await tester.runAsync(
      () => Future<void>.delayed(const Duration(milliseconds: 30)),
    );
    await tester.pumpAndSettle();
    expect(find.byType(Image), findsNothing);
    expect(find.text('NP'), findsOneWidget);
    owner = 'first';
    await tester.runAsync(() async {
      expect(await store.remove('first', currentSubject: () => owner), isTrue);
      expect(await store.load('first'), isNull);
    });
  });

  testWidgets(
    'real Home profile and settings preserve links and apply app appearance',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      SharedPreferences.setMockInitialValues({});
      final repository = _PersistingFakeAuthRepository()
        ..session = AuthSession(
          subject: 'profile-review',
          provider: IdentityProvider.betterAuth,
          expiresAt: DateTime.now().add(const Duration(hours: 1)),
          emailVerified: true,
          customerAccess: true,
        );
      final auth = AuthController(repository);
      addTearDown(repository.changes.close);
      final key = GlobalKey();
      try {
        await tester.pumpWidget(
          RepaintBoundary(
            key: key,
            child: FajiApp(authController: auth),
          ),
        );
        await tester.pump(const Duration(seconds: 5));
        await tester.pumpAndSettle();
        await tester.pump(const Duration(seconds: 6));
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const ValueKey('home-nav-profile')));
        await tester.pumpAndSettle();
        expect(find.byType(CustomerProfileContent), findsOneWidget);
        expect(find.text('Customer profile-review'), findsOneWidget);
        expect(find.text('fajify Member'), findsOneWidget);
        await _capture(tester, key, 'profile-review-01-profile');
        await tester.tap(find.byType(CustomerAvatar).first);
        await tester.pumpAndSettle();
        expect(find.text('Choose from gallery'), findsOneWidget);
        expect(find.textContaining('device only'), findsOneWidget);
        await _capture(tester, key, 'profile-review-02-photo-sheet');
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        await tester.tap(find.byTooltip('Open Settings'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Personal Information'));
        await tester.pumpAndSettle();
        await tester.tap(find.byTooltip('Edit display name'));
        await tester.pumpAndSettle();
        await tester.enterText(find.byType(TextField), 'Faith Reviewer');
        await tester.tap(find.text('Save changes'));
        await tester.pumpAndSettle();
        expect(find.text('Faith Reviewer'), findsOneWidget);
        expect(repository.updatedDisplayName, 'Faith Reviewer');
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        await tester.tap(find.byKey(const ValueKey('home-nav-home')));
        await tester.pumpAndSettle();
        expect(find.textContaining('Faith Reviewer'), findsOneWidget);
        await tester.tap(find.byKey(const ValueKey('home-nav-profile')));
        await tester.pumpAndSettle();
        expect(find.text('Faith Reviewer'), findsOneWidget);
        final settings = find.text('Settings');
        if (settings.evaluate().isEmpty) {
          await tester.scrollUntilVisible(settings, 180);
        }
        await Scrollable.ensureVisible(tester.element(settings), alignment: .5);
        await tester.pumpAndSettle();
        await tester.tap(settings);
        await tester.pumpAndSettle();
        expect(find.byType(CustomerLiveSettingsScreen), findsOneWidget);
        expect(find.text('Personal Information'), findsOneWidget);
        expect(find.text('Change Password'), findsOneWidget);
        await _capture(tester, key, 'profile-review-03-settings');
        await tester.tap(find.text('Personal Information'));
        await tester.pumpAndSettle();
        expect(find.text('Personal Information'), findsOneWidget);
        expect(find.byType(CustomerProfileContent), findsOneWidget);
        await _capture(tester, key, 'profile-review-04-personal-info');
        await tester.binding.handlePopRoute();
        await tester.pumpAndSettle();
        final darkButton = find.byKey(const ValueKey('settings-theme-dark'));
        if (darkButton.evaluate().isEmpty) {
          await tester.scrollUntilVisible(darkButton, 180);
        }
        await Scrollable.ensureVisible(
          tester.element(darkButton),
          alignment: .5,
        );
        await tester.pumpAndSettle();
        await _capture(tester, key, 'profile-review-05-preferences');
        await tester.tap(find.byKey(const ValueKey('settings-theme-dark')));
        await tester.pumpAndSettle();
        expect(CustomerThemePreferences.instance.value, ThemeMode.dark);
        await _capture(tester, key, 'profile-review-06-dark-settings');
        await tester.tap(find.byKey(const ValueKey('settings-theme-light')));
        await tester.pumpAndSettle();
        expect(CustomerThemePreferences.instance.value, ThemeMode.light);
      } finally {
        await tester.pumpWidget(const SizedBox.shrink());
        auth.dispose();
      }
    },
  );
}

class _PersistingFakeAuthRepository extends FakeAuthRepository {
  final Map<String, CustomerProfile> _profiles = {};
  @override
  Future<CustomerProfile> load({required String expectedSubject}) async {
    final baseline = await super.load(expectedSubject: expectedSubject);
    return _profiles[expectedSubject] ?? baseline;
  }

  @override
  Future<CustomerProfile> updateDisplayName({
    required String expectedSubject,
    required String displayName,
  }) async {
    final result = await super.updateDisplayName(
      expectedSubject: expectedSubject,
      displayName: displayName,
    );
    _profiles[expectedSubject] = result;
    return result;
  }
}

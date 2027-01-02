import 'dart:io';
import 'dart:ui' as ui;

import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/customer_activity_screens.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../auth/fake_auth_repository.dart';

const capture = bool.fromEnvironment('FAJIFY_CAPTURE_QA');

Future<void> _capture(WidgetTester tester, GlobalKey key, String name) async {
  if (!capture) return;
  await tester.runAsync(() async {
    final boundary =
        key.currentContext!.findRenderObject()! as RenderRepaintBoundary;
    final image = await boundary.toImage(pixelRatio: 1);
    try {
      final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
      final directory = Directory('build/qa-screenshots')
        ..createSync(recursive: true);
      await File('${directory.path}/$name.png')
          .writeAsBytes(bytes!.buffer.asUint8List());
    } finally {
      image.dispose();
    }
  });
}

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();
  setUpAll(() async {
    if (!capture) return;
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

  testWidgets('normal build cannot show Figma notification examples', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: CustomerNotificationsScreen(
          demoConfiguration: DiscoveryDemoConfiguration(
            requestedEnabled: false,
            requestedFigmaHomeReview: true,
          ),
        ),
      ),
    );
    expect(
      find.text(
        'Notifications are unavailable until API_BASE_URL is configured.',
      ),
      findsOneWidget,
    );
    expect(find.text('Booking Confirmed!'), findsNothing);
    expect(find.text('Special Discount Just for You'), findsNothing);
  });

  testWidgets(
    'signed-in Home notification button opens complete design, samples are not live',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      SharedPreferences.setMockInitialValues({});
      final repository = FakeAuthRepository()
        ..session = AuthSession(
          subject: 'notification-design-review',
          provider: IdentityProvider.betterAuth,
          expiresAt: DateTime.now().add(const Duration(hours: 1)),
          emailVerified: true,
          customerAccess: true,
        );
      final auth = AuthController(repository);
      var disposed = false;
      addTearDown(() {
        if (!disposed) auth.dispose();
      });
      addTearDown(repository.changes.close);
      final screenshotKey = GlobalKey();
      await tester.pumpWidget(
        RepaintBoundary(
          key: screenshotKey,
          child: FajiApp(authController: auth),
        ),
      );
      await tester.pump(const Duration(seconds: 4));
      await tester.pumpAndSettle();
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();

      await tester.tap(find.byTooltip('Notifications'));
      await tester.pumpAndSettle();
      expect(find.byType(CustomerNotificationsScreen), findsOneWidget);
      expect(
        find.text('DESIGN PREVIEW · SAMPLE NOTIFICATIONS'),
        findsOneWidget,
      );
      expect(find.text('TODAY'), findsOneWidget);
      expect(find.text('Booking Confirmed!'), findsOneWidget);
      expect(find.text('Special Discount Just for You'), findsOneWidget);
      expect(find.text('Movie Reminder'), findsOneWidget);
      expect(find.byTooltip('Settings'), findsOneWidget);
      await _capture(tester, screenshotKey, 'notifications-01-today');

      await tester.tap(find.text('Booking Confirmed!'));
      await tester.pumpAndSettle();
      expect(
        find.textContaining(
          'This is a design example, not an actual notification.',
        ),
        findsOneWidget,
      );
      await tester.tap(find.text('Close'));
      await tester.pumpAndSettle();

      final scroll = find.byKey(const ValueKey('notification-feed'));
      await tester.drag(scroll, const Offset(0, -470));
      await tester.pumpAndSettle();
      expect(find.text('Booking Cancelled'), findsOneWidget);
      expect(find.text('Payment Successful'), findsOneWidget);
      expect(find.text('Someone liked your hangout'), findsOneWidget);
      await _capture(tester, screenshotKey, 'notifications-02-yesterday');

      await tester.drag(scroll, const Offset(0, -620));
      await tester.pumpAndSettle();
      expect(find.text('Welcome to fajify!'), findsOneWidget);
      expect(find.text('Leave a Review'), findsOneWidget);
      expect(find.text('New Venue Near You'), findsOneWidget);
      await _capture(tester, screenshotKey, 'notifications-03-earlier');
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
      auth.dispose();
      disposed = true;
    },
    skip: !DiscoveryDemoConfiguration.development.isFigmaHomeReview,
  );
}

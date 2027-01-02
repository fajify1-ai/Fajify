import 'dart:io';
import 'dart:ui' as ui;

import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/commerce/data/customer_demo_commerce_state.dart';
import 'package:faji_app/features/commerce/presentation/screens/cinema_ticket_review_screen.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/main.dart';
import 'package:flutter/material.dart';
import 'package:flutter/rendering.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../auth/fake_auth_repository.dart';

const capture = bool.fromEnvironment('FAJIFY_CAPTURE_QA');
Future<void> saveScreen(WidgetTester tester, GlobalKey key, String name) async {
  if (!capture) return;
  await tester.runAsync(() async {
    final render =
        key.currentContext!.findRenderObject()! as RenderRepaintBoundary;
    final image = await render.toImage(pixelRatio: 1);
    final bytes = await image.toByteData(format: ui.ImageByteFormat.png);
    final dir = Directory('build/qa-screenshots')..createSync(recursive: true);
    await File('${dir.path}/$name.png')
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
  testWidgets(
    'signed-in My Tickets uses only owned bookings, documents and local arrivals',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      SharedPreferences.setMockInitialValues({});
      final store = CustomerDemoCommerceState.instance..clear();
      final repo = FakeAuthRepository()
        ..session = AuthSession(
          subject: 'ticket-review-owner',
          provider: IdentityProvider.betterAuth,
          expiresAt: DateTime.now().add(const Duration(hours: 1)),
          emailVerified: true,
          customerAccess: true,
        );
      final auth = AuthController(repo);
      var disposed = false;
      addTearDown(() {
        if (!disposed) {
          auth.dispose();
        }
      });
      addTearDown(repo.changes.close);
      final key = GlobalKey();
      await tester.pumpWidget(
        RepaintBoundary(
          key: key,
          child: FajiApp(authController: auth),
        ),
      );
      await tester.pump(const Duration(seconds: 4));
      await tester.pumpAndSettle();
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
      expect(store.accountSubject, 'ticket-review-owner');
      store.recordReservation(
        title: 'Shiro Lagos',
        date: DateTime(2099, 1, 2),
        time: '6:00 PM',
        guests: 2,
        location: 'Victoria Island, Lagos',
        totalNaira: 65000,
      );
      store.recordReservation(
        title: 'MOANA 2 · Filmhouse Cinemas',
        date: DateTime(2099, 1, 3),
        time: '7:00 PM',
        guests: 1,
        location: 'Lekki, Lagos',
        totalNaira: 8000,
      );
      store.recordReservation(
        title: 'Ilashe Beach Resort',
        date: DateTime(2099, 1, 4),
        time: '10:00 AM',
        guests: 2,
        location: 'Ilashe, Lagos',
        totalNaira: 100000,
      );
      await tester.pumpAndSettle();
      navigatorKey.currentState!.pushNamed(CustomerDestination.myTickets);
      await tester.pumpAndSettle();
      expect(find.byType(CinemaReviewTicketsScreen), findsOneWidget);
      expect(find.text('Shiro Lagos'), findsOneWidget);
      expect(find.text('MOANA 2 · Filmhouse Cinemas'), findsOneWidget);
      expect(find.text('Ilashe Beach Resort'), findsOneWidget);
      expect(find.text('Food & Wine Market'), findsNothing);
      if (capture) {
        final context = tester.element(find.byType(CinemaReviewTicketsScreen));
        await tester.runAsync(() async {
          for (final asset in [
            'assets/home_images/photo-1507525428034-b723cf961d3e.jpg',
            'assets/home_images/photo-1489599849927-2ee91cede3ba.jpg',
            'assets/home_images/photo-1414235077428-338989a2e8c0.jpg',
          ]) {
            await precacheImage(AssetImage(asset), context);
          }
        });
        await tester.pumpAndSettle();
      }
      await saveScreen(tester, key, 'ticket-review-01-my-tickets');
      await tester.tap(find.text('View ticket').first);
      await tester.pumpAndSettle();
      expect(find.text('Booking ticket'), findsOneWidget);
      expect(find.text('Not scannable or redeemable'), findsOneWidget);
      await saveScreen(tester, key, 'ticket-review-02-booking-ticket');
      await tester.tap(find.text("I've arrived"));
      await tester.pumpAndSettle();
      expect(find.text('Arrival recorded'), findsOneWidget);
      await tester.tap(find.text('Receipt').first);
      await tester.pumpAndSettle();
      expect(find.text('Recorded total'), findsOneWidget);
      expect(find.text('₦100,000'), findsOneWidget);
      await saveScreen(tester, key, 'ticket-review-03-receipt');
      await tester.tap(find.byTooltip('Close ticket preview'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancel').first);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancel ticket'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancelled').first);
      await tester.pumpAndSettle();
      expect(find.text('Ilashe Beach Resort'), findsOneWidget);
      expect(find.text('View receipt'), findsOneWidget);
      await tester.tap(find.text('View receipt'));
      await tester.pumpAndSettle();
      expect(find.text('Recorded total'), findsOneWidget);
      expect(find.text('Not scannable or redeemable'), findsNothing);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox.shrink());
      auth.dispose();
      disposed = true;
      store.clear();
    },
    skip: !DiscoveryDemoConfiguration.development.isFigmaHomeReview,
  );
}

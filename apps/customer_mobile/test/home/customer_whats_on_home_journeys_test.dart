import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/auth/presentation/auth_scope.dart';
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/auth/presentation/screens/user_home_screen.dart';
import 'package:faji_app/features/bookings/presentation/screens/reservation_screen.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/data/models/discovery_presentations.dart';
import 'package:faji_app/features/home/data/models/home_discovery_query.dart';
import 'package:faji_app/features/home/data/repositories/home_business_repository.dart';
import 'package:faji_app/features/home/presentation/screens/customer_prototype_screens.dart';
import 'package:faji_app/features/home/presentation/screens/venue_detail_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import '../auth/fake_auth_repository.dart';

void main() {
  testWidgets(
    'all six Home Whats On cards reach their correct booking journey',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final identity = FakeAuthRepository()..session = _session();
      final auth = AuthController(identity);
      await auth.restore();
      const demo = DiscoveryDemoConfiguration(requestedEnabled: true);
      await tester.pumpWidget(
        AuthScope(
          controller: auth,
          child: MaterialApp(
            home: UserHomeScreen(
              repository: _Repository(),
              demoConfiguration: demo,
            ),
            onGenerateRoute: (settings) {
              if (settings.name != CustomerDestination.venueDetail) return null;
              final destination =
                  settings.arguments! as CustomerVenueDestination;
              return MaterialPageRoute<void>(
                builder: (_) => VenueDetailScreen(
                  destination: destination,
                  repository: _Repository(),
                  demoConfiguration: demo,
                ),
              );
            },
          ),
        ),
      );
      await tester.pumpAndSettle();
      final homeScroll = find.byKey(const ValueKey('customer-home-scroll'));
      for (final item in DiscoveryDemoPlaceholders.whatsOn) {
        var section = find.byKey(
          const PageStorageKey<String>('whats-on-scroll'),
        );
        for (var i = 0; i < 30 && section.evaluate().isEmpty; i++) {
          await tester.drag(homeScroll, const Offset(0, -360));
          await tester.pumpAndSettle();
        }
        section = find.byKey(const PageStorageKey<String>('whats-on-scroll'));
        expect(section, findsOneWidget);
        final cta = find.byKey(ValueKey('whats-on-cta-${item.id}'));
        for (var i = 0; i < 8 && cta.evaluate().isEmpty; i++) {
          await tester.drag(section, const Offset(-280, 0));
          await tester.pumpAndSettle();
        }
        expect(cta, findsOneWidget, reason: item.id);
        await tester.ensureVisible(cta);
        await tester.pumpAndSettle();
        await tester.tap(cta);
        await tester.pumpAndSettle();
        if (item.category.toLowerCase() == 'event') {
          expect(
            find.byType(CustomerDemoEventDetailScreen),
            findsOneWidget,
            reason: item.id,
          );
          expect(
            find.text(
              item.ticketPriceMinor == '0'
                  ? 'Join this Hangout · demo'
                  : 'Book Ticket',
            ),
            findsOneWidget,
            reason: item.id,
          );
          // Each category's full detail-to-preview flow is exercised in the
          // dedicated event journey test; this verifies the Home CTA destination.
          tester
              .state<NavigatorState>(find.byType(Navigator).first)
              .popUntil((route) => route.isFirst);
          await tester.pumpAndSettle();
        } else {
          expect(
            find.byType(VenueDetailScreen),
            findsOneWidget,
            reason: item.id,
          );
          await tester.tap(
            find.byKey(const ValueKey('venue-reservation-selection')),
          );
          await tester.pumpAndSettle();
          expect(
            find.byType(ReservationScreen),
            findsOneWidget,
            reason: item.id,
          );
          tester
              .state<NavigatorState>(find.byType(Navigator).first)
              .popUntil((route) => route.isFirst);
          await tester.pumpAndSettle();
        }
        expect(
          find.byType(UserHomeScreen),
          findsOneWidget,
          reason: 'returned home ${item.id}',
        );
      }
      expect(tester.takeException(), isNull);
      auth.dispose();
      await identity.changes.close();
    },
  );
}

AuthSession _session() => AuthSession(
  subject: 'whats-on-customer',
  provider: IdentityProvider.betterAuth,
  expiresAt: DateTime.now().add(const Duration(hours: 1)),
  emailVerified: true,
  customerAccess: true,
);

class _Repository extends CustomerDiscoveryRepository {
  @override
  Future<List<VenueSummary>> loadHomeBusinesses({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
  }) async => const [];
  @override
  Future<VenueDetail> loadVenue(String id) async =>
      throw StateError('Demo route must not request live details');
}

import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/auth/presentation/auth_scope.dart';
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/auth/presentation/screens/user_home_screen.dart';
import 'package:faji_app/features/bookings/presentation/screens/reservation_screen.dart';
import 'package:faji_app/features/commerce/data/customer_demo_commerce_state.dart';
import 'package:faji_app/features/commerce/presentation/screens/checkout_screen.dart';
import 'package:faji_app/features/commerce/presentation/screens/confirmation_screen.dart';
import 'package:faji_app/features/commerce/presentation/screens/delivery_cart_screen.dart';
import 'package:faji_app/features/commerce/presentation/screens/delivery_restaurant_screen.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/data/models/discovery_presentations.dart';
import 'package:faji_app/features/home/data/models/home_discovery_query.dart';
import 'package:faji_app/features/home/data/repositories/home_business_repository.dart';
import 'package:faji_app/features/home/presentation/screens/venue_detail_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../auth/fake_auth_repository.dart';

void main() {
  testWidgets(
    'every Home venue Book CTA and card follows its local journey and preserves selections on back',
    (tester) async {
      SharedPreferences.setMockInitialValues({});
      final commerce = CustomerDemoCommerceState.instance
        ..clear()
        ..bindAccount('home-journey-customer', enabled: true);
      final identity = FakeAuthRepository()
        ..session = _session('home-journey-customer');
      final auth = AuthController(identity);
      await auth.restore();
      final repository = _EmptyDiscoveryRepository();
      const demo = DiscoveryDemoConfiguration(requestedEnabled: true);

      await tester.pumpWidget(
        AuthScope(
          controller: auth,
          child: MaterialApp(
            home: UserHomeScreen(
              repository: repository,
              demoConfiguration: demo,
            ),
            onGenerateRoute: (settings) {
              if (settings.name != CustomerDestination.venueDetail ||
                  !CustomerDestination.validateArguments(
                    settings.name,
                    settings.arguments,
                  )) {
                return null;
              }
              final destination =
                  settings.arguments! as CustomerVenueDestination;
              if (destination.venueId == 'demo-venue-dominos-pizza') {
                return MaterialPageRoute<void>(
                  settings: settings,
                  builder: (context) => DeliveryRestaurantScreen(
                    destination: destination,
                    demoConfiguration: demo,
                    onOpenCart: () => Navigator.of(context).push<void>(
                      MaterialPageRoute(
                        builder: (cartContext) => DeliveryCartScreen(
                          onBack: () => Navigator.of(cartContext).maybePop(),
                          onCheckout: () => Navigator.of(cartContext)
                              .push<void>(
                                MaterialPageRoute(
                                  builder: (checkoutContext) => CheckoutScreen(
                                    totalNaira:
                                        CustomerDemoCommerceState
                                            .instance
                                            .subtotalNaira +
                                        500,
                                    onBack: () =>
                                        Navigator.of(checkoutContext)
                                            .maybePop(),
                                    onPreviewConfirmation: (_) =>
                                        Navigator.of(
                                          checkoutContext,
                                        ).push<void>(
                                          MaterialPageRoute(
                                            builder: (confirmationContext) =>
                                                ConfirmationScreen(
                                                  onBack: () => Navigator.of(
                                                    confirmationContext,
                                                  ).maybePop(),
                                                  onTickets: () {},
                                                  onHome: () =>
                                                      Navigator.of(
                                                        confirmationContext,
                                                      ).popUntil(
                                                        (route) =>
                                                            route.isFirst,
                                                      ),
                                                ),
                                          ),
                                        ),
                                  ),
                                ),
                              ),
                        ),
                      ),
                    ),
                  ),
                );
              }
              return MaterialPageRoute<void>(
                settings: settings,
                builder: (_) => VenueDetailScreen(
                  destination: destination,
                  repository: repository,
                  demoConfiguration: demo,
                ),
              );
            },
          ),
        ),
      );
      await tester.pumpAndSettle();

      Future<void> revealHomeControl(Finder control) async {
        final homeScroll = find.byKey(const ValueKey('customer-home-scroll'));
        for (var attempt = 0; attempt < 30; attempt++) {
          if (control.evaluate().isNotEmpty) {
            await tester.ensureVisible(control);
            await tester.pumpAndSettle();
            return;
          }
          await tester.drag(homeScroll, const Offset(0, -400));
          await tester.pumpAndSettle();
        }
        fail('Home control was not built: $control');
      }

      var expectedReservations = 0;
      for (final venue in DiscoveryDemoPlaceholders.venues) {
        final id = venue.summary.id;
        final bookAction = find.byKey(ValueKey('venue-view-details-$id'));
        await revealHomeControl(bookAction);
        await tester.tap(bookAction);
        await tester.pumpAndSettle();
        if (id == 'demo-venue-dominos-pizza') {
          expect(find.byType(DeliveryRestaurantScreen), findsOneWidget);
        } else {
          expect(
            find.byKey(const ValueKey('venue-reservation-selection')),
            findsOneWidget,
          );
        }
        if (id == 'demo-venue-dominos-pizza') {
          await tester.tap(find.byTooltip('Back'));
        } else {
          await tester.tap(find.byTooltip('Back'));
        }
        await tester.pumpAndSettle();

        final photo = find.byKey(ValueKey('venue-card-photo-$id'));
        await revealHomeControl(photo);
        await tester.tap(photo);
        await tester.pumpAndSettle();

        if (id == 'demo-venue-dominos-pizza') {
          expect(find.byType(DeliveryRestaurantScreen), findsOneWidget);
          final add = find.byKey(
            const ValueKey('delivery-add-demo-delivery-pepperoni'),
          );
          await tester.scrollUntilVisible(
            add,
            300,
            scrollable: find.byType(Scrollable).first,
          );
          await tester.tap(add);
          await tester.pumpAndSettle();
          await tester.ensureVisible(find.text('View Cart (1)'));
          await tester.tap(find.text('View Cart (1)'));
          await tester.pumpAndSettle();
          expect(find.byType(DeliveryCartScreen), findsOneWidget);
          await tester.tap(
            find.byKey(
              const ValueKey('delivery-cart-increment-demo-delivery-pepperoni'),
            ),
          );
          await tester.pumpAndSettle();
          expect(commerce.itemCount, 2);
          await tester.tap(find.text('Proceed to Checkout'));
          await tester.pumpAndSettle();
          expect(find.byType(CheckoutScreen), findsOneWidget);
          await tester.scrollUntilVisible(
            find.textContaining('Payment is disabled'),
            250,
            scrollable: find.byType(Scrollable).first,
          );
          expect(find.textContaining('Payment is disabled'), findsOneWidget);
          await tester.tap(find.textContaining('Preview confirmation'));
          await tester.pumpAndSettle();
          expect(find.byType(ConfirmationScreen), findsOneWidget);
          expect(
            find.textContaining(
              'No payment, live booking, or redeemable ticket',
            ),
            findsOneWidget,
          );
          await tester.tap(find.byIcon(Icons.chevron_left).last);
          await tester.pumpAndSettle();
          expect(find.byType(CheckoutScreen), findsOneWidget);
          await tester.tap(find.byIcon(Icons.chevron_left).last);
          await tester.pumpAndSettle();
          expect(find.byType(DeliveryCartScreen), findsOneWidget);
          await tester.tap(find.byIcon(Icons.chevron_left).last);
          await tester.pumpAndSettle();
          expect(find.byType(DeliveryRestaurantScreen), findsOneWidget);
          await tester.drag(
            find.byType(Scrollable).first,
            const Offset(0, 1200),
          );
          await tester.pumpAndSettle();
          await tester.ensureVisible(find.byTooltip('Back'));
          await tester.tap(find.byTooltip('Back'));
          await tester.pumpAndSettle();
          expect(find.byType(UserHomeScreen), findsOneWidget);
          continue;
        }

        expect(
          find.byKey(const ValueKey('venue-reservation-selection')),
          findsOneWidget,
          reason: 'Home card details for $id',
        );
        expect(repository.detailCalls, 0);

        final reservationAction = find.byKey(
          const ValueKey('venue-reservation-selection'),
        );
        await tester.ensureVisible(reservationAction);
        await tester.pumpAndSettle();
        await tester.tap(reservationAction);
        await tester.pumpAndSettle();
        expect(find.byType(ReservationScreen), findsOneWidget, reason: id);

        await tester.tap(find.byType(DropdownButton<int>).first);
        await tester.pumpAndSettle();
        await tester.tap(find.text('3 people').last);
        await tester.pumpAndSettle();
        await tester.tap(find.byType(DropdownButton<int>).at(1));
        await tester.pumpAndSettle();
        await tester.tap(find.text('October').last);
        await tester.pumpAndSettle();
        await tester.tap(find.byType(DropdownButton<int>).at(2));
        await tester.pumpAndSettle();
        await tester.tap(find.text('2027').last);
        await tester.pumpAndSettle();
        await tester.tap(find.text('12').first);
        await tester.pumpAndSettle();
        await tester.scrollUntilVisible(
          find.text('08:30 PM'),
          280,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.ensureVisible(find.text('08:30 PM'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('08:30 PM'));
        await tester.scrollUntilVisible(
          find.text('Book Reservation- ₦ 40,000  »'),
          280,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.ensureVisible(find.text('Book Reservation- ₦ 40,000  »'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Book Reservation- ₦ 40,000  »'));
        await tester.pumpAndSettle();

        expect(find.byType(CheckoutScreen), findsOneWidget, reason: id);
        expect(find.text(venue.summary.name), findsOneWidget);
        expect(find.textContaining('Oct 12, 2027'), findsOneWidget);
        expect(find.textContaining('08:30 PM'), findsOneWidget);
        expect(find.textContaining('3'), findsWidgets);
        await tester.tap(find.textContaining('Preview confirmation'));
        await tester.pumpAndSettle();

        expect(find.byType(ConfirmationScreen), findsOneWidget, reason: id);
        expect(find.text(venue.summary.name), findsOneWidget);
        expect(find.textContaining('Oct 12, 2027'), findsOneWidget);
        expect(find.textContaining('08:30 PM'), findsOneWidget);
        expect(find.textContaining('3 Guests'), findsOneWidget);
        expect(
          find.textContaining('No payment, live booking, or redeemable ticket'),
          findsOneWidget,
        );
        expectedReservations++;
        expect(commerce.reservations.length, expectedReservations, reason: id);
        final saved = commerce.reservations.first;
        expect(saved.title, venue.summary.name, reason: id);
        expect(saved.date, DateTime(2027, 10, 12), reason: id);
        expect(saved.time, '08:30 PM', reason: id);
        expect(saved.guests, 3, reason: id);

        await tester.tap(find.byIcon(Icons.chevron_left).last);
        await tester.pumpAndSettle();
        expect(find.byType(CheckoutScreen), findsOneWidget, reason: 'back $id');
        expect(find.textContaining('Oct 12, 2027'), findsOneWidget);
        expect(find.textContaining('08:30 PM'), findsOneWidget);
        await tester.tap(find.byIcon(Icons.chevron_left).last);
        await tester.pumpAndSettle();
        expect(
          find.byType(ReservationScreen),
          findsOneWidget,
          reason: 'back $id',
        );
        await tester.drag(find.byType(Scrollable).first, const Offset(0, 1200));
        await tester.pumpAndSettle();
        expect(
          tester
              .widget<DropdownButton<int>>(
                find.byType(DropdownButton<int>).first,
              )
              .value,
          3,
        );
        expect(find.text('October'), findsOneWidget);
        expect(find.text('2027'), findsOneWidget);
        await tester.scrollUntilVisible(
          find.text('08:30 PM'),
          240,
          scrollable: find.byType(Scrollable).first,
        );
        await tester.ensureVisible(find.text('08:30 PM'));
        await tester.pumpAndSettle();
        expect(find.text('08:30 PM'), findsOneWidget);
        await tester.drag(find.byType(Scrollable).first, const Offset(0, 1600));
        await tester.pumpAndSettle();
        await tester.tap(find.byIcon(Icons.arrow_back).last);
        await tester.pumpAndSettle();
        expect(
          find.byType(VenueDetailScreen),
          findsOneWidget,
          reason: 'back $id',
        );
        await tester.drag(find.byKey(const ValueKey('venue-detail-scroll')), const Offset(0, 1600));
        await tester.pumpAndSettle();
        await tester.ensureVisible(find.byTooltip('Back'));
        await tester.tap(find.byTooltip('Back'));
        await tester.pumpAndSettle();
        expect(find.byType(UserHomeScreen), findsOneWidget, reason: 'back $id');
        expect(tester.takeException(), isNull, reason: id);
      }

      await commerce.flushPersistence();
      commerce.clear();
      await (await SharedPreferences.getInstance()).clear();
      await tester.pumpWidget(const SizedBox.shrink());
      auth.dispose();
      await identity.changes.close();
    },
  );
}

AuthSession _session(String subject) => AuthSession(
  subject: subject,
  provider: IdentityProvider.betterAuth,
  expiresAt: DateTime.now().add(const Duration(hours: 1)),
  emailVerified: true,
  customerAccess: true,
);

class _EmptyDiscoveryRepository extends CustomerDiscoveryRepository {
  int detailCalls = 0;

  @override
  Future<List<VenueSummary>> loadHomeBusinesses({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
  }) async => const [];

  @override
  Future<VenueDetail> loadVenue(String id) async {
    detailCalls++;
    throw StateError('Demo venue must not call the live details API.');
  }
}

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/home/presentation/screens/customer_prototype_screens.dart';

void main() {
  test(
    'remaining prototype destinations are allowlisted and argument-free',
    () {
      const routes = [
        CustomerDestination.notifications,
        CustomerDestination.offers,
        CustomerDestination.inviteFriends,
        CustomerDestination.help,
        CustomerDestination.settings,
        CustomerDestination.transportation,
        CustomerDestination.rideOnboarding,
        CustomerDestination.fajiRide,
      ];

      for (final route in routes) {
        expect(CustomerDestination.validate(route), route);
        expect(CustomerDestination.validateArguments(route, null), isTrue);
        expect(
          CustomerDestination.validateArguments(route, '/external'),
          isFalse,
        );
      }
    },
  );

  testWidgets('Ride demo content stays unavailable unless explicitly enabled', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(home: TransportationPrototypeScreen()),
    );

    expect(find.text('This feature is not available yet.'), findsOneWidget);
    expect(find.text('Preview ride options'), findsNothing);
  });
}

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/home/data/models/discovery_presentations.dart';

import 'fake_auth_repository.dart';

void main() {
  AuthSession customerSession(String subject) => AuthSession(
    subject: subject,
    provider: IdentityProvider.betterAuth,
    expiresAt: DateTime.now().add(const Duration(seconds: 5)),
    emailVerified: true,
    customerAccess: true,
  );

  test('destination allowlist rejects unknown, external and role paths', () {
    expect(
      CustomerDestination.validate(CustomerDestination.profile),
      CustomerDestination.profile,
    );
    expect(CustomerDestination.validate('/business/dashboard'), isNull);
    expect(CustomerDestination.validate('https://example.test'), isNull);
    expect(
      CustomerDestination.validate({'route': '/customer/profile'}),
      isNull,
    );
    expect(CustomerDestination.validate(null), isNull);
  });

  test('checkout preview accepts typed local amounts and rejects unsafe input', () {
    final selection = CustomerCheckoutPreviewArguments(
      totalNaira: 40000,
      bookingDate: DateTime(2027, 1, 8),
      bookingTime: '07:30 PM',
      guests: 4,
    );
    expect(CustomerDestination.validateArguments(CustomerDestination.checkout, selection), isTrue);
    expect(CustomerCheckoutPreviewArguments.tryParse(selection), same(selection));
    expect(CustomerCheckoutPreviewArguments.tryParse(500)?.totalNaira, 500);
    for (final invalid in <Object?>[
      null,
      -1,
      {'total': 40000},
      const CustomerCheckoutPreviewArguments(totalNaira: -1),
      const CustomerCheckoutPreviewArguments(totalNaira: 40000, guests: 0),
      const CustomerCheckoutPreviewArguments(totalNaira: 40000, bookingTime: ' '),
    ]) {
      expect(CustomerDestination.validateArguments(CustomerDestination.checkout, invalid), isFalse);
    }
  });

  test('venue route requires a typed UUID destination', () {
    const destination = CustomerVenueDestination(
      venueId: '11111111-1111-4111-8111-111111111111',
      businessId: '22222222-2222-4222-8222-222222222222',
    );
    expect(
      CustomerDestination.validate(CustomerDestination.venueDetail),
      isNull,
    );
    expect(
      CustomerDestination.validateArguments(
        CustomerDestination.venueDetail,
        destination,
      ),
      isTrue,
    );
    expect(
      CustomerDestination.validateArguments(
        CustomerDestination.venueDetail,
        const CustomerVenueDestination(
          venueId: '../bad',
          businessId: 'external',
        ),
      ),
      isFalse,
    );
    expect(
      CustomerDestination.validateArguments(CustomerDestination.venueDetail, {
        'venueId': destination.venueId,
      }),
      isFalse,
    );
  });

  test('selection handoff route accepts only a valid typed selection', () {
    const handoff = CustomerSelectionHandoff(
      action: CustomerSelectionAction.serviceReservation,
      businessId: '22222222-2222-4222-8222-222222222222',
      branchId: '11111111-1111-4111-8111-111111111111',
      venueName: 'Shiro Lagos',
      offeringId: '33333333-3333-4333-8333-333333333333',
      offeringName: 'Tasting menu',
      offeringType: DiscoverySelectionType.service,
      slotId: '44444444-4444-4444-8444-444444444444',
      startsAtRaw: '2027-01-05T10:00:00+01:00',
      endsAtRaw: '2027-01-05T10:45:00+01:00',
      priceMinor: '125000',
      currency: 'NGN',
    );
    expect(
      CustomerDestination.validateArguments(
        CustomerDestination.selectionHandoff,
        handoff,
      ),
      isTrue,
    );
    expect(
      CustomerDestination.validateArguments(
        CustomerDestination.selectionHandoff,
        {'offeringId': handoff.offeringId},
      ),
      isFalse,
    );
    expect(
      const CustomerSelectionHandoff(
        action: CustomerSelectionAction.eventTicket,
        businessId: '22222222-2222-4222-8222-222222222222',
        branchId: '11111111-1111-4111-8111-111111111111',
        venueName: 'Shiro Lagos',
        offeringId: '33333333-3333-4333-8333-333333333333',
        offeringType: DiscoverySelectionType.product,
        eventId: '33333333-3333-4333-8333-333333333333',
      ).isValid,
      isFalse,
    );
  });

  testWidgets('signed-out venue selection restores only validated IDs', (
    tester,
  ) async {
    final repository = FakeAuthRepository()..session = customerSession('a');
    final auth = AuthController(repository);
    addTearDown(auth.dispose);
    addTearDown(repository.changes.close);
    const destination = CustomerVenueDestination(
      venueId: '11111111-1111-4111-8111-111111111111',
      businessId: '22222222-2222-4222-8222-222222222222',
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () =>
                  openCustomerVenueDestination(context, auth, destination),
              child: const Text('Open venue'),
            ),
          ),
        ),
        routes: {
          '/user-auth': (context) => Scaffold(
            body: Builder(
              builder: (context) => TextButton(
                onPressed: () async {
                  await auth.signIn('a@example.test', 'test-only');
                  continueToCustomerDestination(context, auth);
                },
                child: const Text('Authenticate'),
              ),
            ),
          ),
        },
        onGenerateRoute: (settings) =>
            settings.name == CustomerDestination.venueDetail
            ? MaterialPageRoute<void>(
                settings: settings,
                builder: (_) => Scaffold(
                  body: Text(
                    (settings.arguments as CustomerVenueDestination).venueId,
                  ),
                ),
              )
            : null,
      ),
    );

    await tester.tap(find.text('Open venue'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Authenticate'));
    await tester.pumpAndSettle();
    expect(find.text(destination.venueId), findsOneWidget);
    await tester.pump(const Duration(seconds: 6));
  });

  testWidgets('signed-out typed selection restores its protected handoff', (
    tester,
  ) async {
    final repository = FakeAuthRepository()..session = customerSession('a');
    final auth = AuthController(repository);
    addTearDown(auth.dispose);
    addTearDown(repository.changes.close);
    const handoff = CustomerSelectionHandoff(
      action: CustomerSelectionAction.productOrder,
      businessId: '22222222-2222-4222-8222-222222222222',
      branchId: '11111111-1111-4111-8111-111111111111',
      venueName: 'Shiro Lagos',
      offeringId: '33333333-3333-4333-8333-333333333333',
      offeringName: 'Tasting menu',
      offeringType: DiscoverySelectionType.product,
    );

    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () =>
                  openCustomerSelectionHandoff(context, auth, handoff),
              child: const Text('Prepare selection'),
            ),
          ),
        ),
        routes: {
          '/user-auth': (context) => Scaffold(
            body: Builder(
              builder: (context) => TextButton(
                onPressed: () async {
                  await auth.signIn('a@example.test', 'test-only');
                  continueToCustomerDestination(context, auth);
                },
                child: const Text('Authenticate'),
              ),
            ),
          ),
        },
        onGenerateRoute: (settings) =>
            settings.name == CustomerDestination.selectionHandoff
            ? MaterialPageRoute<void>(
                settings: settings,
                builder: (_) => Scaffold(
                  body: Text(
                    (settings.arguments as CustomerSelectionHandoff)
                        .offeringName!,
                  ),
                ),
              )
            : null,
      ),
    );

    await tester.tap(find.text('Prepare selection'));
    await tester.pumpAndSettle();
    expect(find.text('Authenticate'), findsOneWidget);
    await tester.tap(find.text('Authenticate'));
    await tester.pumpAndSettle();
    expect(find.text('Tasting menu'), findsOneWidget);
    expect(auth.canAccessCustomer, isTrue);
    await tester.pump(const Duration(seconds: 6));
  });

  testWidgets('signed-out protected request restores intended destination', (
    tester,
  ) async {
    final repository = FakeAuthRepository()..session = customerSession('a');
    final auth = AuthController(repository);
    addTearDown(auth.dispose);
    addTearDown(repository.changes.close);

    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () => openCustomerDestination(
                context,
                auth,
                CustomerDestination.profile,
              ),
              child: const Text('Open protected'),
            ),
          ),
        ),
        routes: {
          '/user-auth': (context) => Scaffold(
            body: Builder(
              builder: (context) => TextButton(
                onPressed: () async {
                  await auth.signIn('a@example.test', 'test-only');
                  continueToCustomerDestination(context, auth);
                },
                child: const Text('Authenticate'),
              ),
            ),
          ),
          CustomerDestination.profile: (_) =>
              const Scaffold(body: Text('Authorized profile')),
        },
      ),
    );

    await tester.tap(find.text('Open protected'));
    await tester.pumpAndSettle();
    expect(find.text('Authenticate'), findsOneWidget);
    await tester.tap(find.text('Authenticate'));
    await tester.pumpAndSettle();
    expect(find.text('Authorized profile'), findsOneWidget);
    expect(auth.canAccessCustomer, isTrue);
    await tester.pump(const Duration(seconds: 6));
  });

  testWidgets('invalid intent falls back to Customer Home', (tester) async {
    final repository = FakeAuthRepository()..session = customerSession('a');
    final auth = AuthController(repository);
    await auth.restore();
    addTearDown(auth.dispose);
    addTearDown(repository.changes.close);

    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () => Navigator.of(context)
                  .pushNamed('/user-auth', arguments: '/business/dashboard'),
              child: const Text('Open auth'),
            ),
          ),
        ),
        routes: {
          '/user-auth': (context) => Scaffold(
            body: Builder(
              builder: (context) => TextButton(
                onPressed: () => continueToCustomerDestination(context, auth),
                child: const Text('Continue'),
              ),
            ),
          ),
          CustomerDestination.home: (_) =>
              const Scaffold(body: Text('Customer Home')),
        },
      ),
    );

    await tester.tap(find.text('Open auth'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Continue'));
    await tester.pumpAndSettle();
    expect(find.text('Customer Home'), findsOneWidget);
    await tester.pump(const Duration(seconds: 6));
  });

  testWidgets('wrong-role access cannot complete protected navigation', (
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
    final auth = AuthController(repository);
    await auth.restore();
    addTearDown(auth.dispose);
    addTearDown(repository.changes.close);

    await tester.pumpWidget(
      MaterialApp(
        home: Builder(
          builder: (context) => Scaffold(
            body: TextButton(
              onPressed: () => continueToCustomerDestination(context, auth),
              child: const Text('Try protected route'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('Try protected route'));
    await tester.pumpAndSettle();
    expect(find.text('Try protected route'), findsOneWidget);
    expect(auth.canAccessCustomer, isFalse);
    await tester.pump(const Duration(seconds: 6));
  });
}

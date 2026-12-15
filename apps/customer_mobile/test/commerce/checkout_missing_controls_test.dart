import 'package:faji_app/features/commerce/presentation/screens/checkout_screen.dart';
import 'package:faji_app/features/commerce/presentation/screens/confirmation_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  void setPhoneViewport(WidgetTester tester, {double height = 1600}) {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = Size(390, height);
  }

  Finder pageScroll() => find
      .byWidgetPredicate(
        (widget) =>
            widget is Scrollable && widget.axisDirection == AxisDirection.down,
      )
      .first;

  testWidgets(
    'checkout menu, guest, calendar, and total controls are interactive',
    (tester) async {
      setPhoneViewport(tester);
      var confirmed = false;
      CheckoutPreviewSelection? submittedPreview;
      await tester.pumpWidget(
        MaterialApp(
          home: CheckoutScreen(
            totalNaira: 40000,
            bookingDate: DateTime(2025, 10, 10),
            bookingTime: '07:30 PM',
            guests: 2,
            demoMenu: const [
              CheckoutDemoItem(
                name: 'Wagyu Beef Tenderloin',
                priceNaira: 35000,
              ),
            ],
            onBack: () {},
            onPreviewConfirmation: (preview) {
              submittedPreview = preview;
              confirmed = true;
            },
          ),
        ),
      );

      final guestCount = find.byKey(const ValueKey('checkout-guests'));
      expect(tester.widget<Text>(guestCount).data, '2');
      await tester.tap(find.byKey(const ValueKey('checkout-guest-decrement')));
      await tester.pump();
      expect(tester.widget<Text>(guestCount).data, '1');
      expect(
        tester
            .widget<IconButton>(
              find.byKey(const ValueKey('checkout-guest-decrement')),
            )
            .onPressed,
        isNull,
      );
      await tester.tap(find.byKey(const ValueKey('checkout-guest-increment')));
      await tester.pump();
      expect(tester.widget<Text>(guestCount).data, '2');
      for (var index = 0; index < 18; index++) {
        await tester.tap(
          find.byKey(const ValueKey('checkout-guest-increment')),
        );
        await tester.pump();
      }
      expect(tester.widget<Text>(guestCount).data, '20');
      expect(
        tester
            .widget<IconButton>(
              find.byKey(const ValueKey('checkout-guest-increment')),
            )
            .onPressed,
        isNull,
      );
      await tester.tap(find.byKey(const ValueKey('checkout-guest-decrement')));
      await tester.pump();
      expect(tester.widget<Text>(guestCount).data, '19');

      await tester.tap(
        find.byKey(const ValueKey('checkout-item-add-Wagyu Beef Tenderloin')),
      );
      await tester.pump();
      expect(find.text('Preview confirmation · ₦75000'), findsOneWidget);
      await tester.tap(
        find.byKey(
          const ValueKey('checkout-item-remove-Wagyu Beef Tenderloin'),
        ),
      );
      await tester.pump();
      expect(find.text('Preview confirmation · ₦40000'), findsOneWidget);

      await tester.tap(find.byKey(const ValueKey('checkout-edit-date-time')));
      await tester.pumpAndSettle();
      expect(find.text('Choose reservation date'), findsOneWidget);
      await tester.tap(find.text('Cancel'));
      await tester.pumpAndSettle();
      expect(
        find.text('Time                         07:30 PM'),
        findsOneWidget,
      );
      await tester.tap(find.byKey(const ValueKey('checkout-edit-date-time')));
      await tester.pumpAndSettle();
      await tester.tap(find.text('15').last);
      await tester.tap(find.text('OK'));
      await tester.pumpAndSettle();
      expect(find.text('Choose a time'), findsOneWidget);
      await tester.scrollUntilVisible(
        find.text('08:00 PM'),
        120,
        scrollable: find.byType(Scrollable).last,
      );
      await tester.tap(find.text('08:00 PM'));
      await tester.pumpAndSettle();
      expect(
        find.text('Time                         08:00 PM'),
        findsOneWidget,
      );

      await tester.tap(find.text('Preview confirmation · ₦40000'));
      expect(confirmed, isTrue);
      expect(submittedPreview?.date, DateTime(2025, 10, 15));
      expect(submittedPreview?.time, '08:00 PM');
      expect(submittedPreview?.guests, 19);
      expect(submittedPreview?.totalNaira, 40000);
    },
  );

  testWidgets('ride decision and configuration stay in local preview state', (
    tester,
  ) async {
    setPhoneViewport(tester);
    await tester.pumpWidget(
      MaterialApp(
        home: CheckoutScreen(
          totalNaira: 40000,
          onBack: () {},
          onPreviewConfirmation: (_) {},
        ),
      ),
    );

    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('checkout-ride-no-thanks')),
      120,
      scrollable: pageScroll(),
    );
    await tester.drag(find.byType(ListView).first, const Offset(0, -150));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('checkout-ride-no-thanks')));
    await tester.pump();
    await tester.ensureVisible(find.text('Add ride'));
    await tester.tap(find.text('Add ride'));
    await tester.pump();
    await tester.tap(
      find.descendant(
        of: find.byKey(const ValueKey('checkout-ride-provider')),
        matching: find.text('Bolt'),
      ),
    );
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('checkout-pickup-open-editor')));
    await tester.pump();
    expect(find.byKey(const ValueKey('checkout-new-pickup')), findsOneWidget);
    await tester.enterText(
      find.byKey(const ValueKey('checkout-new-pickup')),
      'Prototype pickup address',
    );
    await tester.tap(
      find.descendant(
        of: find.byKey(const ValueKey('checkout-ride-address-mode')),
        matching: find.text('Saved'),
      ),
    );
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('checkout-pickup-Work')));
    await tester.pump();
    expect(
      tester
          .widget<ChoiceChip>(
            find.byKey(const ValueKey('checkout-pickup-Work')),
          )
          .selected,
      isTrue,
    );
    await tester.tap(find.byKey(const ValueKey('checkout-change-pickup')));
    await tester.pump();
    await tester.enterText(
      find.byKey(const ValueKey('checkout-new-pickup')),
      'Lekki Phase 1',
    );
    await tester.pump();
    await tester.tap(find.byTooltip('Clear pickup address'));
    await tester.pump();
    await tester.enterText(
      find.byKey(const ValueKey('checkout-new-pickup')),
      'Lekki Phase 1',
    );
    await tester.tap(
      find.descendant(
        of: find.byKey(const ValueKey('checkout-ride-address-mode')),
        matching: find.text('Saved'),
      ),
    );
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('checkout-pickup-Work')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('checkout-change-pickup')));
    await tester.pump();
    await tester.ensureVisible(
      find.byKey(const ValueKey('checkout-car-Premium')),
    );
    await tester.tap(find.byKey(const ValueKey('checkout-car-Premium')));
    await tester.pump();
    await tester.ensureVisible(
      find.text('Preview selected ride · no ride requested'),
    );
    await tester.tap(find.text('Preview selected ride · no ride requested'));
    await tester.pump();
    expect(find.text('Bolt · Premium'), findsOneWidget);
    expect(find.text('Lekki Phase 1'), findsOneWidget);
    expect(
      find.textContaining(
        'No ride, reservation, or payment will be requested.',
      ),
      findsOneWidget,
    );
    await tester.tap(find.byKey(const ValueKey('checkout-ride-edit')));
    await tester.pump();
    await tester.tap(find.byKey(const ValueKey('checkout-ride-close')));
    await tester.pump();
    expect(find.text('Add ride'), findsOneWidget);
    await tester.tap(find.text('Add ride'));
    await tester.pump();
    expect(
      find.byKey(const ValueKey('checkout-ride-provider')),
      findsOneWidget,
    );
  });

  testWidgets('ride offer yes opens configuration without requesting a ride', (
    tester,
  ) async {
    setPhoneViewport(tester);
    await tester.pumpWidget(
      MaterialApp(
        home: CheckoutScreen(
          totalNaira: 40000,
          onBack: () {},
          onPreviewConfirmation: (_) {},
        ),
      ),
    );
    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('checkout-ride-yes')),
      160,
      scrollable: pageScroll(),
    );
    await tester.drag(find.byType(ListView).first, const Offset(0, -150));
    await tester.pumpAndSettle();
    await tester.tap(find.byKey(const ValueKey('checkout-ride-yes')));
    await tester.pump();
    expect(
      find.byKey(const ValueKey('checkout-ride-provider')),
      findsOneWidget,
    );
    expect(
      find.textContaining(
        'No ride, reservation, or payment will be requested.',
      ),
      findsOneWidget,
    );
  });

  testWidgets('new-card path discloses unavailable secure card entry', (
    tester,
  ) async {
    setPhoneViewport(tester, height: 844);
    await tester.pumpWidget(
      MaterialApp(
        home: CheckoutScreen(
          totalNaira: 40000,
          onBack: () {},
          onPreviewConfirmation: (_) {},
        ),
      ),
    );
    await tester.scrollUntilVisible(
      find.text('Add a new card'),
      220,
      scrollable: pageScroll(),
    );
    await tester.tap(find.byKey(const ValueKey('checkout-new-card')));
    await tester.pumpAndSettle();
    expect(find.text('Card setup unavailable'), findsOneWidget);
    expect(
      find.textContaining('payment details are not collected'),
      findsOneWidget,
    );
    await tester.tap(find.text('Got it'));
  });

  testWidgets('production checkout keeps demo-only controls disabled', (
    tester,
  ) async {
    setPhoneViewport(tester);
    await tester.pumpWidget(
      MaterialApp(
        home: CheckoutScreen(
          totalNaira: 40000,
          demoPreviewEnabled: false,
          onBack: () {},
          onPreviewConfirmation: (_) {},
        ),
      ),
    );
    await tester.ensureVisible(
      find.byKey(const ValueKey('checkout-edit-date-time')),
    );
    expect(
      tester
          .widget<TextButton>(
            find.byKey(const ValueKey('checkout-edit-date-time')),
          )
          .onPressed,
      isNull,
    );
    await tester.scrollUntilVisible(
      find.text('Add a new card'),
      220,
      scrollable: pageScroll(),
    );
    expect(
      tester
          .widget<OutlinedButton>(
            find.byKey(const ValueKey('checkout-new-card')),
          )
          .onPressed,
      isNull,
    );
    await tester.scrollUntilVisible(
      find.byKey(const ValueKey('checkout-ride-yes')),
      220,
      scrollable: pageScroll(),
    );
    expect(
      tester
          .widget<FilledButton>(find.byKey(const ValueKey('checkout-ride-yes')))
          .onPressed,
      isNull,
    );
    await tester.scrollUntilVisible(
      find.text('Preview confirmation · ₦40000'),
      220,
      scrollable: pageScroll(),
    );
    expect(
      tester
          .widget<FilledButton>(
            find.ancestor(
              of: find.text('Preview confirmation · ₦40000'),
              matching: find.byType(FilledButton),
            ),
          )
          .onPressed,
      isNull,
    );
    expect(find.byType(TextField), findsNothing);
    expect(find.text('USSD'), findsNothing);
    expect(find.text('Account Number'), findsNothing);
    expect(
      find.text('Preview selected ride · no ride requested'),
      findsNothing,
    );
  });

  testWidgets(
    'non-redeemable ticket fixture supports close, backdrop, and car choices',
    (tester) async {
      setPhoneViewport(tester, height: 844);
      await tester.pumpWidget(
        MaterialApp(
          home: ConfirmationScreen(
            reservationName: 'Shiro Lagos',
            reservationDate: DateTime(2025, 10, 15),
            reservationTime: '08:00 PM',
            guests: 3,
            demoTicketPreviewEnabled: true,
            onBack: () {},
            onHome: () {},
            onTickets: () {},
          ),
        ),
      );
      await tester.tap(find.byKey(const ValueKey('demo-ticket-preview-open')));
      await tester.pumpAndSettle();
      expect(
        find.text('DEMONSTRATION FIXTURE · NOT REDEEMABLE'),
        findsOneWidget,
      );
      expect(
        find.text('No payment or server-issued ticket exists.'),
        findsOneWidget,
      );
      await tester.tap(find.byKey(const ValueKey('demo-ticket-car-Premium')));
      await tester.pump();
      expect(find.text('Selected: Premium'), findsOneWidget);
      await tester.tap(
        find.descendant(
          of: find.byKey(const ValueKey('non-redeemable-ticket-preview')),
          matching: find.text('Shiro Lagos'),
        ),
      );
      await tester.pump();
      expect(
        find.byKey(const ValueKey('non-redeemable-ticket-preview')),
        findsOneWidget,
      );
      await tester.tapAt(const Offset(10, 10));
      await tester.pumpAndSettle();
      expect(
        find.byKey(const ValueKey('non-redeemable-ticket-preview')),
        findsNothing,
      );

      await tester.tap(find.byKey(const ValueKey('demo-ticket-preview-open')));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('demo-ticket-preview-close')));
      await tester.pumpAndSettle();
      expect(
        find.byKey(const ValueKey('non-redeemable-ticket-preview')),
        findsNothing,
      );
    },
  );
}

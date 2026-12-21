import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/models.dart';
import 'package:faji_business/core/services.dart';
import 'package:faji_business/features/reservations.dart';
import 'package:faji_business/shared/business_filter_pill.dart';
import 'package:faji_business/shared/business_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

class _BookingFiltersController extends BusinessController {
  _BookingFiltersController()
    : super(repository: MockBusinessRepository(delay: Duration.zero)) {
    calendarView = false;
    data = BusinessSnapshot(
      reservations: [
        for (final (id, status, guest) in [
          ('one', 'confirmed', 'Fixture guest A'),
          ('two', 'checked_in', 'Fixture guest B'),
          ('three', 'missed_order', 'Fixture guest C'),
        ])
          Reservation(
            id,
            guest,
            DateTime(2027, 1, 5),
            '9:00 AM',
            1,
            status: status,
          ),
      ],
      orders: [],
      menu: [],
      services: [],
    );
  }

  @override
  bool get isSample => false;
}

double _contrast(Color a, Color b) {
  final l1 = a.computeLuminance();
  final l2 = b.computeLuminance();
  return l1 >= l2 ? (l1 + .05) / (l2 + .05) : (l2 + .05) / (l1 + .05);
}

void main() {
  for (final dark in [false, true]) {
    testWidgets('reservation pills remain branded and filter real list rows '
        'in ${dark ? 'dark' : 'light'} mode', (tester) async {
      tester.view.physicalSize = const Size(320, 740);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final controller = _BookingFiltersController();
      addTearDown(controller.dispose);
      await tester.pumpWidget(
        MaterialApp(
          theme: businessTheme(darkMode: dark),
          home: Scaffold(body: ReservationsPage(controller: controller)),
        ),
      );
      await tester.pumpAndSettle();

      final row = find.byKey(const ValueKey('reservation-status-filters'));
      Finder pill(String label) =>
          find.byKey(ValueKey('reservation-filter-$label'));
      ChoiceChip choice(String label) => tester.widget<ChoiceChip>(
        find.descendant(of: pill(label), matching: find.byType(ChoiceChip)),
      );

      expect(choice('All').selected, isTrue);
      expect(tester.widget<BusinessFilterPill>(pill('All')).count, 3);
      expect(tester.widget<BusinessFilterPill>(pill('Checked in')).count, 1);
      expect(tester.widget<BusinessFilterPill>(pill('Completed')).count, 0);
      expect(tester.getSize(pill('All')).height, greaterThanOrEqualTo(48));
      final selected = choice('All');
      expect(selected.shape, isA<StadiumBorder>());
      expect(selected.showCheckmark, isFalse);
      expect(selected.selectedColor!.r, greaterThan(selected.selectedColor!.g));
      expect(
        _contrast(selected.labelStyle!.color!, selected.selectedColor!),
        greaterThanOrEqualTo(4.5),
      );
      expect(
        _contrast(
          selected.labelStyle!.color!,
          Color.alphaBlend(
            selected.labelStyle!.color!.withValues(alpha: .12),
            selected.selectedColor!,
          ),
        ),
        greaterThanOrEqualTo(4.5),
      );
      final neutral = choice('Confirmed');
      expect(neutral.selected, isFalse);
      expect(
        _contrast(neutral.labelStyle!.color!, neutral.backgroundColor!),
        greaterThanOrEqualTo(4.5),
      );

      for (final (label, guest) in [
        ('Checked in', 'Fixture guest B'),
        ('Missed Order', 'Fixture guest C'),
        ('Completed', null),
      ]) {
        await tester.ensureVisible(pill(label));
        await tester.pumpAndSettle();
        expect(
          tester.getRect(row).contains(tester.getCenter(pill(label))),
          isTrue,
        );
        await tester.tap(pill(label));
        await tester.pumpAndSettle();
        expect(choice(label).selected, isTrue);
        expect(choice('All').selected, isFalse);
        for (final name in [
          'Fixture guest A',
          'Fixture guest B',
          'Fixture guest C',
        ]) {
          expect(
            find.text(name),
            name == guest ? findsOneWidget : findsNothing,
          );
        }
        if (guest == null) {
          expect(find.text('No reservations in this view.'), findsOneWidget);
        }
        expect(tester.takeException(), isNull);
      }
      await tester.pumpWidget(const SizedBox());
    });
  }
}

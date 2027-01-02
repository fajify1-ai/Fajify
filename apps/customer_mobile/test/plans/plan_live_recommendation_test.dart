import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/home/data/models/discovery_presentations.dart';
import 'package:faji_app/features/home/presentation/screens/plan_for_me_step_one_screen.dart';
import 'package:faji_app/features/plans/data/repositories/planning_repository.dart';
import 'package:faji_app/features/plans/presentation/screens/customer_recommendation_card.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const offeringId = '11111111-1111-4111-8111-111111111111';
const businessId = '22222222-2222-4222-8222-222222222222';
const branchId = '33333333-3333-4333-8333-333333333333';
const slotId = '44444444-4444-4444-8444-444444444444';

PlanRecommendation _recommendation({bool includeIds = true}) =>
    PlanRecommendation.fromJson({
      'id': offeringId,
      'availabilityId': slotId,
      if (includeIds) 'businessId': businessId,
      if (includeIds) 'branchId': branchId,
      'name': 'QA event',
      'category': 'event',
      'bookingStatus': 'revalidation_required',
      'bookingMethod': 'ticket',
      'startsAt': '2099-01-01T18:00:00Z',
      'totalMinor': '200000',
      'currency': 'NGN',
      'score': 85,
      'reasons': ['Matches selected time'],
    });

void main() {
  test('planning window uses the chosen time instead of silently searching all day', () {
    final day = DateTime(2099, 1, 2);
    final now = DateTime(2099, 1, 1);
    final evening = planTimeWindow(day, PlanTimeOfDay.evening, now)!;
    expect(evening.from, DateTime(2099, 1, 2, 16));
    expect(evening.to, DateTime(2099, 1, 2, 21));
    final night = planTimeWindow(day, PlanTimeOfDay.night, now)!;
    expect(night.from, DateTime(2099, 1, 2, 21));
    expect(night.to, DateTime(2099, 1, 3));
    expect(planTimeWindow(day, PlanTimeOfDay.morning, DateTime(2099, 1, 2, 15)), isNull);
  });

  test('weekend and late-night boundaries retain the selected day', () {
    expect(planWeekendDate(DateTime(2027, 1, 3)), DateTime(2027, 1, 3));
    expect(planWeekendDate(DateTime(2027, 1, 1)), DateTime(2027, 1, 2));
    expect(planTimeWindow(DateTime(2026, 12, 31), PlanTimeOfDay.night,
        DateTime(2026, 12, 31, 23, 59)), isNull);
    expect(planTimeWindow(DateTime(2026, 12, 31), PlanTimeOfDay.night,
        DateTime(2026, 12, 31, 23, 50))!.to, DateTime(2027, 1, 1));
  });

  test('recommendation preserves distinct offering, branch and business IDs', () {
    final destination = recommendationDestination(_recommendation())!;
    expect(destination.offeringId, offeringId);
    expect(destination.branchId, branchId);
    expect(destination.businessId, businessId);
    expect(destination.type, DiscoverySelectionType.event);
    expect(destination.eventId, isNull);
    expect(destination.isPlaceholder, isFalse);
    expect(recommendationDestination(_recommendation(includeIds: false)), isNull);
  });

  testWidgets('recommendation card navigates to typed live detail instead of booking', (tester) async {
    CustomerOfferingDestination? actual;
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(body: CustomerRecommendationCard(item: _recommendation())),
      onGenerateRoute: (settings) {
        expect(settings.name, CustomerDestination.offeringDetail);
        actual = settings.arguments! as CustomerOfferingDestination;
        return MaterialPageRoute<void>(builder: (_) => const Scaffold(body: Text('Live detail')));
      },
    ));
    await tester.pumpAndSettle();
    expect(find.text('Match score: 85'), findsOneWidget);
    expect(find.textContaining('Matches selected time'), findsOneWidget);
    expect(find.textContaining('revalidated'), findsOneWidget);
    await tester.tap(find.text('View experience'));
    await tester.pumpAndSettle();
    expect(actual?.offeringId, offeringId);
    expect(actual?.eventId, isNull);
    expect(find.text('Live detail'), findsOneWidget);
  });
}

import 'package:faji_app/features/home/presentation/screens/plan_for_me_step_one_screen.dart';
import 'package:faji_app/features/plans/data/data_sources/placeholder_plan_data.dart';
import 'package:faji_app/features/plans/data/models/plan_option.dart';
import 'package:faji_app/features/plans/domain/services/plan_recommendation_service.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:faji_app/features/plans/presentation/screens/plan_results_screen.dart';
import 'package:faji_app/features/plans/data/repositories/plan_repository.dart';

void main() {
  final service = PlanRecommendationService();

  testWidgets('fallback is visibly closest and over budget, not exact', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final flow = PlanForMeFlowState(planType: PlanType.birthday)
      ..selectedBudget = PlanBudget.under20k;
    final result = service.recommend(flow, placeholderPlans);
    expect(result.bestMatch!.priceMin, 38000);
    expect(PlanRecommendationService.isOverBudget(result.bestMatch!, flow.selectedBudget), isTrue);
    await tester.pumpWidget(MaterialApp(home: PlanResultsScreen(
      flowState: flow, repository: _SamplePlanRepository(),
    )));
    await tester.pumpAndSettle();
    expect(find.text('CLOSEST AVAILABLE OPTION'), findsOneWidget);
    expect(find.text('Closest · Over Budget'), findsOneWidget);
    expect(find.text('★ Best Match'), findsNothing);
  });

  test('spend less and worth stretching remain separate alternatives', () {
    final upper = service.recommend(
      PlanForMeFlowState()..selectedBudget = PlanBudget.hundredTo200k,
      placeholderPlans,
    );
    expect(upper.spendLess, isNotNull);
    expect(upper.spendLess!.priceMax, lessThan(100000));
    final mid = service.recommend(
      PlanForMeFlowState()..selectedBudget = PlanBudget.twentyTo50k,
      placeholderPlans,
    );
    expect(mid.worthStretching, isNotNull);
    expect(mid.worthStretching!.priceMin, greaterThan(50000));
    expect(mid.worthStretching!.priceMin, lessThanOrEqualTo(65000));
    expect(mid.bestMatch!.id, isNot(mid.worthStretching!.id));
  });

  test('each occasion ranks a plan supporting that occasion first', () {
    for (final occasion in PlanType.values) {
      final result = service.recommend(
        PlanForMeFlowState(planType: occasion, exactPeopleCount: 6),
        placeholderPlans,
      );
      expect(result.bestMatch, isNotNull, reason: occasion.label);
      expect(
        result.bestMatch!.planTypes,
        contains(occasion),
        reason: 'occasion ${occasion.label}',
      );
    }
  });

  test('every guest range can match an available plan capacity', () {
    final expectedGuests = <PeopleRange, int>{
      PeopleRange.oneToTwo: 2,
      PeopleRange.threeToFive: 5,
      PeopleRange.sixToTen: 10,
      PeopleRange.elevenToTwenty: 20,
      PeopleRange.twentyPlus: 20,
    };
    for (final entry in expectedGuests.entries) {
      final result = service.recommend(
        PlanForMeFlowState(exactPeopleCount: null)..peopleRange = entry.key,
        placeholderPlans,
      );
      expect(result.bestMatch, isNotNull, reason: entry.key.label);
      expect(
        result.bestMatch!.minimumGuests <= entry.value &&
            result.bestMatch!.maximumGuests >= entry.value,
        isTrue,
        reason: 'range ${entry.key.label} represented by ${entry.value}',
      );
    }
  });

  test(
    'every budget ranks an overlapping plan above a non-overlapping plan',
    () {
      for (final budget in PlanBudget.values) {
        final result = service.recommend(
        PlanForMeFlowState()..selectedBudget = budget,
          placeholderPlans,
        );
        expect(result.bestMatch, isNotNull, reason: budget.label);
        if (budget != PlanBudget.notSure) {
          final min = budget.min!;
          final max = budget.max;
          final matching = placeholderPlans
              .where(
                (plan) =>
                    plan.priceMax >= min &&
                    (max == null || plan.priceMin <= max),
              )
              .toList();
          if (matching.isNotEmpty) {
            expect(
              matching.map((plan) => plan.id),
              contains(result.bestMatch!.id),
              reason: 'budget ${budget.label}',
            );
          } else {
            int distance(PlanOption plan) {
              if (max != null && plan.priceMin > max) {
                return plan.priceMin - max;
              }
              if (plan.priceMax < min) return min - plan.priceMax;
              return 0;
            }

            final bestDistance = placeholderPlans
                .map(distance)
                .reduce((a, b) => a < b ? a : b);
            expect(
              distance(result.bestMatch!),
              bestDistance,
              reason: 'nearest available budget option for ${budget.label}',
            );
          }
        }
      }
    },
  );

  test('every time and vibe option is represented in the best match', () {
    for (final time in PlanTimeOfDay.values) {
      final result = service.recommend(
        PlanForMeFlowState(planType: PlanType.date)..selectedTimeOfDay = time,
        placeholderPlans,
      );
      expect(result.bestMatch, isNotNull, reason: time.label);
      expect(result.bestMatch!.supportedTimes, contains(time));
    }
    for (final vibe in PlanVibe.values) {
      final result = service.recommend(
        PlanForMeFlowState(planType: PlanType.friendsHangout)
          ..selectedVibes = {vibe},
        placeholderPlans,
      );
      expect(result.bestMatch, isNotNull, reason: vibe.label);
      expect(result.bestMatch!.vibes, contains(vibe), reason: vibe.label);
    }
  });

  test('location and weekday preferences affect deterministic ranking', () {
    final weekday = DateTime(2027, 10, 15); // Friday.
    final state = PlanForMeFlowState(planType: PlanType.friendsHangout)
      ..selectedLocation = 'Lekki'
      ..selectedBudget = PlanBudget.twentyTo50k
      ..selectedDate = weekday
      ..selectedTimeOfDay = PlanTimeOfDay.evening
      ..selectedVibes = {PlanVibe.chill};
    final first = service.recommend(state, placeholderPlans).bestMatch;
    final second = service.recommend(state, placeholderPlans).bestMatch;
    expect(first?.id, 'chill-grill-evening');
    expect(second?.id, first?.id);
  });
}


class _SamplePlanRepository implements CustomerPlanRepository {
  @override
  Future<List<PlanOption>> loadAvailablePlans() async => placeholderPlans;
}

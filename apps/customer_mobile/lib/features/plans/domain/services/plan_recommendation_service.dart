import '../../../home/presentation/screens/plan_for_me_step_one_screen.dart';
import '../../data/models/plan_option.dart';

class PlanRecommendationResult {
  const PlanRecommendationResult({
    required this.bestMatch,
    required this.spendLess,
    required this.worthStretching,
    required this.moreOptions,
  });

  final PlanOption? bestMatch;
  final PlanOption? spendLess;
  final PlanOption? worthStretching;
  final List<PlanOption> moreOptions;
}

class PlanRecommendationService {
  PlanRecommendationResult recommend(
    PlanForMeFlowState state,
    List<PlanOption> plans,
  ) {
    final eligible = plans.where((plan) => _isEligible(plan, state)).toList();
    final ranked = eligible
      ..sort((a, b) {
        // Overlapping budget choices come first. If none overlap, the closest
        // price range wins before preference/rating tie-breakers.
        final budgetOrder = budgetDistance(a, state.selectedBudget)
            .compareTo(budgetDistance(b, state.selectedBudget));
        if (budgetOrder != 0) return budgetOrder;
        final scoreOrder = _score(b, state).compareTo(_score(a, state));
        return scoreOrder != 0 ? scoreOrder : a.id.compareTo(b.id);
      });
    if (ranked.isEmpty) {
      return const PlanRecommendationResult(
        bestMatch: null,
        spendLess: null,
        worthStretching: null,
        moreOptions: [],
      );
    }

    final best = ranked.first;
    final used = <String>{best.id};
    final less = _findSpendLess(ranked, state, used);
    if (less != null) used.add(less.id);
    final stretch = _findStretch(ranked, state, used);
    if (stretch != null) used.add(stretch.id);
    final more = ranked.where((plan) => !used.contains(plan.id)).toList();
    return PlanRecommendationResult(
      bestMatch: best,
      spendLess: less,
      worthStretching: stretch,
      moreOptions: more,
    );
  }

  bool _isEligible(PlanOption plan, PlanForMeFlowState state) =>
      plan.isActive &&
      plan.isApproved &&
      _supportsCapacity(plan, state) &&
      (state.selectedTimeOfDay == null ||
          plan.supportedTimes.contains(state.selectedTimeOfDay)) &&
      (state.selectedDate == null ||
          plan.availableWeekdays.contains(state.selectedDate!.weekday));

  bool _supportsCapacity(PlanOption plan, PlanForMeFlowState state) {
    final requestedCount = state.exactPeopleCount ?? _rangeMinimum(state);
    return requestedCount >= plan.minimumGuests &&
        requestedCount <= plan.maximumGuests;
  }

  int _score(PlanOption plan, PlanForMeFlowState state) {
    var score = 0;
    final planType = state.planType;
    if (planType != null && plan.planTypes.contains(planType)) score += 25;
    if (state.selectedLocation != null &&
        plan.location.toLowerCase() == state.selectedLocation!.toLowerCase()) {
      score += 25;
    }
    final requestedCount = state.exactPeopleCount ?? _rangeMinimum(state);
    if (requestedCount >= plan.minimumGuests &&
        requestedCount <= plan.maximumGuests) {
      score += 15;
    }
    score += _budgetScore(plan, state.selectedBudget);
    final time = state.selectedTimeOfDay;
    if (time == null || plan.supportedTimes.contains(time)) score += 15;
    final date = state.selectedDate;
    if (date == null || plan.availableWeekdays.contains(date.weekday)) {
      score += 10;
    }
    for (final vibe in state.selectedVibes) {
      if (plan.vibes.contains(vibe)) score += 8;
    }
    return score + (plan.rating * 2).round();
  }

  int _rangeMinimum(PlanForMeFlowState state) {
    switch (state.peopleRange) {
      case PeopleRange.oneToTwo:
        return 2;
      case PeopleRange.threeToFive:
        return 5;
      case PeopleRange.sixToTen:
        return 10;
      case PeopleRange.elevenToTwenty:
        return 20;
      case PeopleRange.twentyPlus:
        return 20;
      case null:
        return 1;
    }
  }

  static int budgetDistance(PlanOption plan, PlanBudget? budget) {
    final min = budget?.min;
    final max = budget?.max;
    if (max != null && plan.priceMin > max) return plan.priceMin - max;
    if (min != null && plan.priceMax < min) return min - plan.priceMax;
    return 0;
  }

  static bool isOverBudget(PlanOption plan, PlanBudget? budget) =>
      budget?.max != null && plan.priceMin > budget!.max!;

  int _budgetScore(PlanOption plan, PlanBudget? budget) {
    if (budget == null || budget == PlanBudget.notSure) return 8;
    if (budgetDistance(plan, budget) == 0) return 20;

    // Budget is explicitly a preference, not a hard cap. When no catalogue
    // plan overlaps it, rank the nearest price range so low-budget customers
    // see the least expensive stretch and premium customers see the closest
    // available premium option.
    final distance = budgetDistance(plan, budget);
    return (20 - (distance / 10000).ceil()).clamp(0, 19);
  }

  PlanOption? _findSpendLess(
    List<PlanOption> ranked,
    PlanForMeFlowState state,
    Set<String> used,
  ) {
    final min = state.selectedBudget?.min;
    return ranked.cast<PlanOption?>().firstWhere(
      (plan) =>
          plan != null &&
          !used.contains(plan.id) &&
          min != null &&
          plan.priceMax < min,
      orElse: () => null,
    );
  }

  PlanOption? _findStretch(
    List<PlanOption> ranked,
    PlanForMeFlowState state,
    Set<String> used,
  ) {
    final max = state.selectedBudget?.max;
    if (max == null) return null;
    final limit = max * 1.3;
    return ranked.cast<PlanOption?>().firstWhere(
      (plan) =>
          plan != null &&
          !used.contains(plan.id) &&
          plan.priceMin > max &&
          plan.priceMin <= limit,
      orElse: () => null,
    );
  }
}

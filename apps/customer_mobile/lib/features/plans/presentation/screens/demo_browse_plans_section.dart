import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../bookings/data/models/booking_draft.dart';
import '../../../bookings/presentation/screens/booking_reservation_screen.dart';
import '../../../bookings/presentation/widgets/booking_date_sheet.dart';
import '../../../bookings/presentation/widgets/booking_time_sheet.dart';
import '../../../home/data/development_discovery_placeholders.dart';
import '../../../home/presentation/screens/plan_for_me_step_one_screen.dart';
import '../../data/models/plan_option.dart';

class DemoBrowsePlansSection extends StatefulWidget {
  const DemoBrowsePlansSection({super.key});
  @override
  State<DemoBrowsePlansSection> createState() => _DemoBrowsePlansSectionState();
}

class _DemoBrowsePlansSectionState extends State<DemoBrowsePlansSection> {
  static const _budgets = [
    'Under ₦100k',
    'Under ₦500k',
    'Under ₦50k',
    'Under ₦1M',
    'All Plans',
  ];
  static const _peopleOptions = [
    '1 person',
    '2 people',
    '3–4 people',
    '5–6 people',
    '7–10 people',
    '10+ people',
  ];
  String _budget = _budgets.first;
  final Map<String, String> _guests = {};

  int? get _limit => switch (_budget) {
    'Under ₦50k' => 50000,
    'Under ₦100k' => 100000,
    'Under ₦500k' => 500000,
    'Under ₦1M' => 1000000,
    _ => null,
  };

  int _guestCount(String value) => switch (value) {
    '1 person' => 1,
    '3–4 people' => 4,
    '5–6 people' => 6,
    '7–10 people' => 10,
    '10+ people' => 11,
    _ => 2,
  };

  PlanOption _plan(DemoBrowsePlanPresentation item) {
    final planTypes = switch (item.category) {
      'Beach' => [PlanType.justVibes],
      'Food' || 'Dining' => [PlanType.date],
      'Wellness' => [PlanType.familyTime],
      _ => [PlanType.friendsHangout],
    };
    return PlanOption(
      id: item.id,
      businessId: 'demo-business-${item.id}',
      title: item.name,
      businessName: item.name,
      location: item.category,
      priceMin: item.priceNaira,
      priceMax: item.priceNaira,
      planTypes: planTypes,
      vibes: const [PlanVibe.chill, PlanVibe.fun, PlanVibe.casual],
      supportedTimes: PlanTimeOfDay.values,
      availableWeekdays: const [1, 2, 3, 4, 5, 6, 7],
      minimumGuests: 1,
      maximumGuests: item.maxPeople,
      features: item.inclusions,
      imageAsset: item.imageAsset,
      pricingType: PlanPricingType.flatRate,
      basePrice: item.priceNaira,
      rating: 4.7,
    );
  }

  Future<void> _book(DemoBrowsePlanPresentation item) async {
    if (!mounted) return;
    final plan = _plan(item);
    final state =
        PlanForMeFlowState(
            planType: plan.planTypes.first,
            exactPeopleCount: _guestCount(_guests[item.id] ?? '2 people'),
          )
          ..selectedVibes = plan.vibes.toSet()
          ..selectedLocation = plan.location
          ..selectedDateOption = PlanDateOption.custom
          ..selectedDate = DateTime.now().add(const Duration(days: 1))
          ..selectedTimeOfDay = plan.supportedTimes.first;
    DateTime? selectedDate;
    while (mounted) {
      final draft = await showModalBottomSheet<BookingDraft>(
        context: context,
        isScrollControlled: true,
        backgroundColor: Colors.transparent,
        builder: (_) => BookingDateSheet(
          plan: plan,
          flowState: state,
          initialDate: selectedDate,
        ),
      );
      if (!mounted || draft == null) return;
      selectedDate = draft.bookingDate;
      final time = await showModalBottomSheet<Object?>(
        context: context,
        isScrollControlled: true,
        backgroundColor: Colors.transparent,
        builder: (_) => BookingTimeSheet(draft: draft),
      );
      if (!mounted || time == null) return;
      if (time is BookingTimeSheetResult) continue;
      if (time is BookingDraft) {
        Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => BookingReservationScreen(draft: time),
          ),
        );
      }
      return;
    }
  }

  @override
  Widget build(BuildContext context) {
    final plans = DiscoveryDemoPlaceholders.browsePlans
        .where((item) => _limit == null || item.priceNaira <= _limit!)
        .toList();
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Padding(
          padding: EdgeInsets.fromLTRB(4, 16, 4, 8),
          child: Text(
            'Demonstration plans',
            style: TextStyle(fontWeight: FontWeight.w800),
          ),
        ),
        const Padding(
          padding: EdgeInsets.fromLTRB(4, 0, 4, 10),
          child: Text(
            'Local prototype journey · no package checkout or payment is submitted.',
            style: TextStyle(fontSize: 12, color: FajiColors.textSecondary),
          ),
        ),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              for (final option in _budgets)
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: ChoiceChip(
                    key: ValueKey('demo-browse-budget-$option'),
                    label: Text(option),
                    selected: _budget == option,
                    onSelected: (_) => setState(() => _budget = option),
                  ),
                ),
            ],
          ),
        ),
        if (plans.isEmpty)
          const Padding(
            padding: EdgeInsets.all(30),
            child: Center(
              child: Text(
                'No plans in this range. Try a higher budget filter.',
              ),
            ),
          ),
        for (final item in plans)
          Card(
            color: Colors.white,
            margin: const EdgeInsets.only(top: 12),
            clipBehavior: Clip.antiAlias,
            child: SizedBox(
              height: 188,
              child: Row(
                children: [
                  SizedBox(
                    width: 130,
                    height: double.infinity,
                    child: Image.asset(
                      item.imageAsset,
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) => const ColoredBox(
                        color: Color(0xffeeeeee),
                        child: Icon(Icons.image_not_supported_outlined),
                      ),
                    ),
                  ),
                  Expanded(
                    child: Padding(
                      padding: const EdgeInsets.all(12),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            item.name,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          const SizedBox(height: 4),
                          Expanded(
                            child: ListView(
                              shrinkWrap: true,
                              physics: const NeverScrollableScrollPhysics(),
                              children: [
                                for (final inclusion in item.inclusions)
                                  Text(
                                    '· $inclusion',
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      fontSize: 11,
                                      color: FajiColors.textSecondary,
                                    ),
                                  ),
                              ],
                            ),
                          ),
                          Row(
                            children: [
                              Expanded(
                                child: DropdownButton<String>(
                                  key: ValueKey(
                                    'demo-browse-guests-${item.id}',
                                  ),
                                  value: _guests[item.id] ?? '2 people',
                                  isExpanded: true,
                                  items: _peopleOptions
                                      .map(
                                        (value) => DropdownMenuItem(
                                          value: value,
                                          child: Text(
                                            value,
                                            overflow: TextOverflow.ellipsis,
                                          ),
                                        ),
                                      )
                                      .toList(),
                                  onChanged: (value) => setState(
                                    () =>
                                        _guests[item.id] = value ?? '2 people',
                                  ),
                                ),
                              ),
                              const SizedBox(width: 6),
                              Text(
                                '₦${item.priceNaira.toString()}',
                                style: const TextStyle(
                                  color: FajiColors.primary,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ],
                          ),
                          SizedBox(
                            width: double.infinity,
                            child: FilledButton(
                              key: ValueKey('demo-browse-book-${item.id}'),
                              onPressed: () => _book(item),
                              child: const Text('Book Now'),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
      ],
    );
  }
}

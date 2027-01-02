import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';
import '../../application/planning_preferences.dart';
import '../../../auth/presentation/customer_auth_navigation.dart';
import '../../../cart/data/cart_models.dart' show formatMinorUnitsBigInt;
import '../../../home/data/models/discovery_presentations.dart';
import '../../data/repositories/planning_repository.dart';

/// Recommendation IDs identify catalogue entries, not event resource IDs or
/// confirmed reservations. Opening a result re-enters public detail validation.
CustomerOfferingDestination? recommendationDestination(
  PlanRecommendation item,
) {
  final type = switch (item.category) {
    'service' => DiscoverySelectionType.service,
    'package' => DiscoverySelectionType.package,
    'event' => DiscoverySelectionType.event,
    'product' => DiscoverySelectionType.product,
    _ => null,
  };
  if (type == null || item.businessId == null || item.branchId == null) {
    return null;
  }
  final destination = CustomerOfferingDestination(
    offeringId: item.id,
    businessId: item.businessId!,
    branchId: item.branchId!,
    type: type,
  );
  return destination.isValid ? destination : null;
}

/// Shared results view used by the actual authenticated route and visual tests.
class CustomerPlanResultsBody extends StatelessWidget {
  const CustomerPlanResultsBody({
    required this.preferences,
    required this.page,
    required this.onSavedPlans,
    this.onReview,
    super.key,
  });

  final PlanningPreferences preferences;
  final PlanRecommendationPage page;
  final VoidCallback onSavedPlans;
  final ValueChanged<PlanRecommendation>? onReview;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final ink = dark ? FajiColors.darkInk : FajiColors.ink;
    final muted = dark
        ? FajiColors.darkMutedForeground
        : FajiColors.textSecondary;
    final start = preferences.startsAfter.toLocal();
    final labels = [
      '${preferences.guests} guests',
      if (preferences.location != null) preferences.location!,
      MaterialLocalizations.of(context).formatMediumDate(start),
      TimeOfDay.fromDateTime(start).format(context),
      formatMinorUnitsBigInt(preferences.budgetMinor, preferences.currency),
      preferences.occasion,
      ...preferences.activityPreferences,
    ];
    return ListView(
      children: [
        Container(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topLeft,
              end: Alignment.bottomRight,
              colors: dark
                  ? const [FajiColors.darkSurface, Color(0xFF2A1010)]
                  : const [Colors.white, Color(0xFFFFF4F3)],
            ),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  const Icon(
                    Icons.celebration_outlined,
                    color: FajiColors.primary,
                    size: 32,
                  ),
                  const SizedBox(width: 8),
                  Expanded(
                    child: Text(
                      'We found some plans for you!',
                      style: TextStyle(
                        color: ink,
                        fontFamily: FajiTypography.headingFamily,
                        fontSize: 26,
                        height: 1.15,
                        letterSpacing: -.7,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 6),
              Text(
                'Based on what you picked, here are your best matches.',
                style: TextStyle(color: muted, fontSize: 14, height: 1.45),
              ),
              const SizedBox(height: 16),
              Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  for (final label in labels)
                    Container(
                      padding: const EdgeInsets.symmetric(
                        vertical: 5,
                        horizontal: 12,
                      ),
                      decoration: BoxDecoration(
                        color: FajiColors.primary,
                        borderRadius: BorderRadius.circular(999),
                      ),
                      child: Text(
                        label,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 12,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                ],
              ),
            ],
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(20, 10, 20, 24),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (page.items.isNotEmpty)
                const Padding(
                  padding: EdgeInsets.only(bottom: 12),
                  child: Text(
                    'BEST MATCH FOR YOU',
                    style: TextStyle(
                      color: FajiColors.primary,
                      fontSize: 15,
                      letterSpacing: 1,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
              for (var i = 0; i < page.items.length; i++)
                CustomerRecommendationCard(
                  item: page.items[i],
                  bestMatch: i == 0,
                  onReview: onReview,
                ),
              if (page.items.isEmpty) const Text('No matching plans yet.'),
              for (final alt in page.alternatives) Text('Alternative: $alt'),
              TextButton(
                onPressed: onSavedPlans,
                child: const Text('View saved plans'),
              ),
              Text(
                'Your plan is saved. Review current availability before booking.',
                style: TextStyle(color: muted, fontSize: 12),
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class CustomerRecommendationCard extends StatelessWidget {
  const CustomerRecommendationCard({
    required this.item,
    this.bestMatch = false,
    this.onReview,
    super.key,
  });
  final PlanRecommendation item;
  final bool bestMatch;
  final ValueChanged<PlanRecommendation>? onReview;

  @override
  Widget build(BuildContext context) {
    final destination = recommendationDestination(item);
    final date = item.startsAt.toLocal();
    return Card(
      margin: const EdgeInsets.only(bottom: 14),
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Container(
            height: 190,
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [FajiColors.mutedSurface, FajiColors.secondary],
              ),
            ),
            child: Stack(
              children: [
                Center(
                  child: Icon(
                    switch (item.category) {
                      'event' => Icons.event_outlined,
                      'package' => Icons.card_giftcard,
                      'product' => Icons.shopping_bag_outlined,
                      _ => Icons.restaurant_outlined,
                    },
                    size: 62,
                    color: FajiColors.primary,
                  ),
                ),
                if (bestMatch)
                  Positioned(
                    left: 12,
                    top: 12,
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: 12,
                        vertical: 6,
                      ),
                      decoration: BoxDecoration(
                        color: FajiColors.primary,
                        borderRadius: BorderRadius.circular(18),
                      ),
                      child: const Text(
                        '★ Best Match',
                        style: TextStyle(
                          color: Colors.white,
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.all(16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Expanded(
                      child: Text(
                        item.name,
                        style: const TextStyle(
                          fontSize: 17,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    Flexible(
                      child: Text(
                        formatMinorUnitsBigInt(item.totalMinor, item.currency),
                        textAlign: TextAlign.right,
                        style: const TextStyle(
                          color: FajiColors.primary,
                          fontSize: 18,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 4),
                Text(
                  item.category,
                  style: const TextStyle(
                    fontSize: 12,
                    color: FajiColors.textSecondary,
                  ),
                ),
                const SizedBox(height: 7),
                Text(
                  '${MaterialLocalizations.of(context).formatMediumDate(date)} · ${TimeOfDay.fromDateTime(date).format(context)}',
                ),
                Text(
                  'Match score: ${item.score}',
                  style: const TextStyle(color: FajiColors.textSecondary),
                ),
                if (item.reasons.isNotEmpty) ...[
                  const SizedBox(height: 10),
                  for (final reason in item.reasons) Text('• $reason'),
                ],
                const SizedBox(height: 12),
                const Text(
                  'Availability and price must be revalidated before booking.',
                  style: TextStyle(
                    fontSize: 12,
                    color: FajiColors.textSecondary,
                  ),
                ),
                if (onReview != null || destination != null)
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: () {
                        if (onReview != null) {
                          onReview!(item);
                          return;
                        }
                        Navigator.of(context).pushNamed<void>(
                          CustomerDestination.offeringDetail,
                          arguments: destination,
                        );
                      },
                      style: FilledButton.styleFrom(
                        minimumSize: const Size(48, 44),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                        ),
                      ),
                      child: Text(
                        onReview != null ? 'Review booking' : 'View experience',
                      ),
                    ),
                  )
                else
                  const Text(
                    'Experience details are not available.',
                    style: TextStyle(color: FajiColors.textSecondary),
                  ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

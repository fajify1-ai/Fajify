import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../auth/presentation/customer_auth_navigation.dart';
import '../../../cart/data/cart_models.dart' show formatMinorUnitsBigInt;
import '../../../home/data/models/discovery_presentations.dart';
import '../../data/repositories/planning_repository.dart';

/// Recommendation IDs identify catalogue entries, not event resource IDs or
/// confirmed reservations. Opening a result re-enters public detail validation.
CustomerOfferingDestination? recommendationDestination(PlanRecommendation item) {
  final type = switch (item.category) {
    'service' => DiscoverySelectionType.service,
    'package' => DiscoverySelectionType.package,
    'event' => DiscoverySelectionType.event,
    'product' => DiscoverySelectionType.product,
    _ => null,
  };
  if (type == null || item.businessId == null || item.branchId == null) return null;
  final destination = CustomerOfferingDestination(
    offeringId: item.id, businessId: item.businessId!,
    branchId: item.branchId!, type: type,
  );
  return destination.isValid ? destination : null;
}

class CustomerRecommendationCard extends StatelessWidget {
  const CustomerRecommendationCard({required this.item, this.bestMatch = false, super.key});
  final PlanRecommendation item;
  final bool bestMatch;

  @override
  Widget build(BuildContext context) {
    final destination = recommendationDestination(item);
    final date = item.startsAt.toLocal();
    return Card(
      margin: const EdgeInsets.only(bottom: 14),
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        Container(
          height: 146,
          decoration: const BoxDecoration(gradient: LinearGradient(
            colors: [FajiColors.mutedSurface, FajiColors.secondary])),
          child: Stack(children: [
            Center(child: Icon(switch (item.category) {
              'event' => Icons.event_outlined,
              'package' => Icons.card_giftcard,
              'product' => Icons.shopping_bag_outlined,
              _ => Icons.restaurant_outlined,
            }, size: 62, color: FajiColors.primary)),
            if (bestMatch) Positioned(left: 12, top: 12,
              child: Container(padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 6),
                decoration: BoxDecoration(color: FajiColors.primary, borderRadius: BorderRadius.circular(18)),
                child: const Text('Best match', style: TextStyle(color: Colors.white, fontSize: 12, fontWeight: FontWeight.w800)))),
          ]),
        ),
        Padding(padding: const EdgeInsets.all(18), child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(children: [
            Expanded(child: Text(item.name,
              style: const TextStyle(fontSize: 19, fontWeight: FontWeight.w800))),
            Chip(label: Text(item.category)),
          ]),
          const SizedBox(height: 6),
          Text(formatMinorUnitsBigInt(item.totalMinor, item.currency),
            style: const TextStyle(color: FajiColors.primary, fontSize: 18, fontWeight: FontWeight.w800)),
          const SizedBox(height: 7),
          Text('${MaterialLocalizations.of(context).formatMediumDate(date)} · ${TimeOfDay.fromDateTime(date).format(context)}'),
          Text('Match score: ${item.score}', style: const TextStyle(color: FajiColors.textSecondary)),
          if (item.reasons.isNotEmpty) ...[
            const SizedBox(height: 10),
            for (final reason in item.reasons) Text('• $reason'),
          ],
          const SizedBox(height: 12),
          const Text('Availability and price must be revalidated before booking.',
            style: TextStyle(fontSize: 12, color: FajiColors.textSecondary)),
          if (destination != null)
            SizedBox(width: double.infinity, child: FilledButton(
              onPressed: () => Navigator.of(context).pushNamed<void>(
                CustomerDestination.offeringDetail, arguments: destination,
              ),
              child: const Text('View experience'),
            ))
          else
            const Text('Experience details are not available.', style: TextStyle(color: FajiColors.textSecondary)),
        ],
      )),
      ]),
    );
  }
}

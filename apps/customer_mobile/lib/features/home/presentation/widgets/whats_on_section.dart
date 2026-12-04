import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';
import '../../data/models/whats_on_item.dart';
import 'whats_on_card.dart';

class WhatsOnSection extends StatelessWidget {
  const WhatsOnSection({
    super.key,
    required this.items,
    this.savedIds = const {},
    this.onSaved,
    this.onCtaPressed,
    this.onSeeAll,
  });

  final List<WhatsOnItem> items;
  final Set<String> savedIds;
  final ValueChanged<WhatsOnItem>? onSaved;
  final ValueChanged<WhatsOnItem>? onCtaPressed;
  final VoidCallback? onSeeAll;

  @override
  Widget build(BuildContext context) {
    final textScale = MediaQuery.textScalerOf(context).scale(1);
    final cardHeight = (165 * textScale).clamp(165.0, 250.0).toDouble();
    final cardWidth = (MediaQuery.sizeOf(context).width * .74)
        .clamp(220.0, 250.0)
        .toDouble();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                "What's On",
                style: const TextStyle(
                  fontFamily: FajiTypography.headingFamily,
                  color: FajiColors.textPrimary,
                  fontSize: 20,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            TextButton(
              key: const ValueKey('whats-on-see-all'),
              onPressed: onSeeAll,
              style: TextButton.styleFrom(
                padding: const EdgeInsets.symmetric(horizontal: 8),
                minimumSize: const Size(48, 48),
              ),
              child: const Text(
                'See all',
                style: TextStyle(
                  color: FajiColors.primary,
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 8),
        if (items.isEmpty)
          Container(
            key: const ValueKey('whats-on-empty'),
            width: double.infinity,
            constraints: const BoxConstraints(minHeight: 72),
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: FajiColors.surface,
              borderRadius: BorderRadius.circular(16),
              border: Border.all(color: FajiColors.border),
            ),
            child: const Text(
              'Featured events and offers are not available yet.',
              style: TextStyle(color: FajiColors.textSecondary, fontSize: 13),
            ),
          )
        else
          SizedBox(
            height: cardHeight,
            child: ListView.separated(
              key: const ValueKey('whats-on-scroll'),
              scrollDirection: Axis.horizontal,
              physics: const BouncingScrollPhysics(),
              padding: const EdgeInsets.only(right: 16),
              itemCount: items.length,
              separatorBuilder: (_, index) => const SizedBox(width: 12),
              itemBuilder: (context, index) {
                final item = items[index];
                return WhatsOnCard(
                  item: item,
                  width: cardWidth,
                  height: cardHeight,
                  saved: savedIds.contains(item.id),
                  onSaved: onSaved == null ? null : (_) => onSaved!(item),
                  onCtaPressed: onCtaPressed == null
                      ? null
                      : () => onCtaPressed!(item),
                );
              },
            ),
          ),
      ],
    );
  }
}

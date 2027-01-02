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
    const cardWidth = 220.0;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(
              child: Row(
                children: [
                  Flexible(
                    child: Text(
                      "What's On",
                      style: TextStyle(
                        fontFamily: FajiTypography.bodyFamily,
                        color: Theme.of(context).colorScheme.onSurface,
                        fontSize: 19,
                        height: 1.5,
                        fontWeight: FontWeight.w700,
                        letterSpacing: -0.57,
                      ),
                    ),
                  ),
                  const SizedBox(width: 5),
                  const Icon(
                    Icons.local_fire_department_rounded,
                    color: Color(0xfff97316),
                    size: 21,
                  ),
                ],
              ),
            ),
            TextButton(
              key: const ValueKey('whats-on-see-all'),
              onPressed: onSeeAll,
              style: TextButton.styleFrom(
                padding: EdgeInsets.zero,
                minimumSize: const Size(0, 0),
                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
              ),
              child: const Text(
                'See all',
                style: TextStyle(
                  color: FajiColors.primary,
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ),
          ],
        ),
        const SizedBox(height: 12),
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
            height: cardHeight + 8,
            child: ListView.separated(
              key: const PageStorageKey<String>('whats-on-scroll'),
              scrollDirection: Axis.horizontal,
              physics: const BouncingScrollPhysics(),
              // The screen already applies the prototype's 20px outer gutter.
              padding: const EdgeInsets.only(bottom: 8),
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
                  onTap: onCtaPressed == null
                      ? null
                      : () => onCtaPressed!(item),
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

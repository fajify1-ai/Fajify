import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../data/models/whats_on_item.dart';

class WhatsOnCard extends StatelessWidget {
  const WhatsOnCard({
    super.key,
    required this.item,
    required this.width,
    this.height = 165,
    required this.saved,
    this.onSaved,
    this.onTap,
    this.onCtaPressed,
  });

  final WhatsOnItem item;
  final double width;
  final double height;
  final bool saved;
  final ValueChanged<bool>? onSaved;
  final VoidCallback? onTap;
  final VoidCallback? onCtaPressed;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: Colors.transparent,
      child: InkWell(
        key: ValueKey('whats-on-open-${item.id}'),
        onTap: onTap,
        borderRadius: BorderRadius.circular(20),
        child: Container(
          key: ValueKey('whats-on-card-${item.id}'),
          width: width,
          height: height,
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(20),
            boxShadow: const [
              BoxShadow(
                color: Color(0x2e000000),
                blurRadius: 22,
                offset: Offset(0, 6),
              ),
            ],
          ),
          child: ClipRRect(
            borderRadius: BorderRadius.circular(20),
            child: Stack(
              fit: StackFit.expand,
              children: [
                if (item.image.trim().isEmpty)
                  const _WhatsOnImageFallback()
                else
                  Image.asset(
                    item.image,
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) => const _WhatsOnImageFallback(),
                  ),
                const DecoratedBox(
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topCenter,
                      end: Alignment.bottomCenter,
                      colors: [Color(0x22000000), Color(0xE6000000)],
                    ),
                  ),
                ),
                Positioned(
                  top: 10,
                  left: 10,
                  child: _CategoryPill(
                    label: item.id == 'demo-whats-on-cinema-premiere'
                        ? 'Movie'
                        : item.category,
                    icon: _categoryIcon(item.category),
                  ),
                ),
                if (onSaved != null)
                  Positioned(
                    top: 6,
                    right: 6,
                    child: Material(
                      color: Colors.white,
                      shape: const CircleBorder(),
                      child: IconButton(
                        key: ValueKey('whats-on-save-${item.id}'),
                        tooltip: saved ? 'Remove from saved' : 'Save item',
                        constraints: const BoxConstraints.tightFor(
                          width: 36,
                          height: 36,
                        ),
                        padding: EdgeInsets.zero,
                        onPressed: () {
                          HapticFeedback.lightImpact();
                          onSaved!(!saved);
                        },
                        icon: Icon(
                          saved ? Icons.favorite : Icons.favorite_border,
                          color: FajiColors.primary,
                          size: 20,
                        ),
                      ),
                    ),
                  ),
                Positioned(
                  left: 12,
                  right: 10,
                  bottom: 10,
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      if (item.promoText?.trim().isNotEmpty == true) ...[
                        Text(
                          item.promoText!,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: Colors.white70,
                            fontSize: 10,
                            fontWeight: FontWeight.w700,
                            letterSpacing: .3,
                          ),
                        ),
                        const SizedBox(height: 3),
                      ],
                      Text(
                        item.title,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: Colors.white,
                          fontSize: 14,
                          height: 1.1,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      if (item.subtitle.trim().isNotEmpty ||
                          item.ctaText?.trim().isNotEmpty == true) ...[
                        const SizedBox(height: 4),
                        Row(
                          children: [
                            if (item.subtitle.trim().isNotEmpty)
                              Expanded(
                                child: Text(
                                  item.subtitle,
                                  maxLines: 1,
                                  overflow: TextOverflow.ellipsis,
                                  style: const TextStyle(
                                    color: Colors.white70,
                                    fontSize: 10,
                                  ),
                                ),
                              ),
                            if (item.ctaText?.trim().isNotEmpty == true) ...[
                              if (item.subtitle.trim().isNotEmpty)
                                const SizedBox(width: 7),
                              ConstrainedBox(
                                constraints: const BoxConstraints(
                                  maxWidth: 105,
                                ),
                                child: FilledButton(
                                  key: ValueKey('whats-on-cta-${item.id}'),
                                  onPressed: onCtaPressed,
                                  style: FilledButton.styleFrom(
                                    backgroundColor: const Color(0xE6FA3F38),
                                    foregroundColor: Colors.white,
                                    minimumSize: const Size(40, 24),
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: 12,
                                      vertical: 4,
                                    ),
                                    tapTargetSize:
                                        MaterialTapTargetSize.shrinkWrap,
                                    shape: const StadiumBorder(),
                                  ),
                                  child: Text(
                                    item.ctaText!,
                                    maxLines: 2,
                                    overflow: TextOverflow.ellipsis,
                                    textAlign: TextAlign.center,
                                    style: const TextStyle(fontSize: 10),
                                  ),
                                ),
                              ),
                            ],
                          ],
                        ),
                      ],
                    ],
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _WhatsOnImageFallback extends StatelessWidget {
  const _WhatsOnImageFallback();

  @override
  Widget build(BuildContext context) => const ColoredBox(
    color: FajiColors.secondary,
    child: Center(
      child: Icon(
        Icons.event_outlined,
        color: FajiColors.textSecondary,
        size: 30,
      ),
    ),
  );
}

class _CategoryPill extends StatelessWidget {
  const _CategoryPill({required this.label, required this.icon});

  final String label;
  final IconData icon;

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(maxWidth: 150, minHeight: 25),
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 4),
    decoration: BoxDecoration(
      color: Colors.white.withValues(alpha: .2),
      borderRadius: BorderRadius.circular(18),
      border: Border.all(color: Colors.white24),
    ),
    child: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Icon(icon, size: 12, color: Colors.white),
        const SizedBox(width: 4),
        Flexible(
          child: Text(
            label,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: const TextStyle(
              color: Colors.white,
              fontSize: 10,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
      ],
    ),
  );
}

IconData _categoryIcon(String category) => switch (category.toLowerCase()) {
  'cinema' => Icons.movie_outlined,
  'event' => Icons.event_outlined,
  'offer' => Icons.local_offer_outlined,
  'new venue' => Icons.auto_awesome,
  'dining' => Icons.restaurant,
  'outdoor' => Icons.celebration_outlined,
  _ => Icons.place_outlined,
};

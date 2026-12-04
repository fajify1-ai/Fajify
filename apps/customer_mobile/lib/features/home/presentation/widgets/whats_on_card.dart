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
    this.onCtaPressed,
  });

  final WhatsOnItem item;
  final double width;
  final double height;
  final bool saved;
  final ValueChanged<bool>? onSaved;
  final VoidCallback? onCtaPressed;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: width,
      height: height,
      child: ClipRRect(
        borderRadius: BorderRadius.circular(18),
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
              child: _CategoryPill(label: item.category),
            ),
            if (onSaved != null)
              Positioned(
                top: 6,
                right: 6,
                child: Material(
                  color: Colors.white,
                  shape: const CircleBorder(),
                  child: IconButton(
                    tooltip: saved ? 'Remove from saved' : 'Save item',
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
                      fontSize: 16,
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
                                fontSize: 11,
                              ),
                            ),
                          ),
                        if (item.ctaText?.trim().isNotEmpty == true) ...[
                          if (item.subtitle.trim().isNotEmpty)
                            const SizedBox(width: 7),
                          ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 105),
                            child: OutlinedButton(
                              onPressed: onCtaPressed,
                              style: OutlinedButton.styleFrom(
                                foregroundColor: Colors.white,
                                side: const BorderSide(color: Colors.white70),
                                minimumSize: const Size(48, 40),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 9,
                                ),
                                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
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
  const _CategoryPill({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(maxWidth: 150, minHeight: 32),
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 7),
    decoration: BoxDecoration(
      color: Colors.black.withValues(alpha: .58),
      borderRadius: BorderRadius.circular(18),
      border: Border.all(color: Colors.white24),
    ),
    child: Text(
      label,
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
      style: const TextStyle(
        color: Colors.white,
        fontSize: 11,
        fontWeight: FontWeight.w700,
      ),
    ),
  );
}

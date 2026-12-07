import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';
import '../../data/models/discovery_presentations.dart';
import 'discovery_media_image.dart';

class VenueCard extends StatelessWidget {
  const VenueCard({
    super.key,
    required this.venue,
    this.image,
    this.saved = false,
    this.onSaved,
    this.onSelected,
    this.isPlaceholder = false,
    this.demoCategoryLabel,
    this.demoImageAsset,
    this.demoCategoryIcon,
    this.demoTagLabel,
    this.demoPriceLabel,
    this.demoStatusLabel,
    this.demoRatingLabel,
    this.demoHealthScores,
  });

  final VenueSummary venue;

  /// Venue list responses contain no media. Only pass media already available
  /// to the caller; this card never requests a venue detail endpoint.
  final DiscoveryMedia? image;
  final bool saved;
  final ValueChanged<bool>? onSaved;
  final ValueChanged<DiscoverySelection>? onSelected;
  final bool isPlaceholder;
  final String? demoCategoryLabel;
  final String? demoImageAsset;
  final String? demoCategoryIcon;
  final String? demoTagLabel;
  final String? demoPriceLabel;
  final String? demoStatusLabel;
  final String? demoRatingLabel;
  final List<int>? demoHealthScores;

  @override
  Widget build(BuildContext context) {
    final address = venue.address?.trim();
    final location = address == null || address.isEmpty ? venue.city : address;
    final rating = isPlaceholder ? null : venue.verifiedAverageRating;
    final showBusinessName =
        venue.businessName.trim().isNotEmpty &&
        venue.businessName.trim() != venue.name.trim();

    return Semantics(
      container: true,
      label: [
        venue.name,
        if (showBusinessName) venue.businessName,
        location,
        if (rating != null) '$rating out of 5, ${venue.reviewCount} reviews',
        if (isPlaceholder) ...[
          'Demo only. Illustrative merchant details.',
          ?demoRatingLabel,
          ?demoPriceLabel,
          ?demoStatusLabel,
        ],
      ].join(', '),
      child: Container(
        decoration: BoxDecoration(
          color: FajiColors.surface,
          borderRadius: BorderRadius.circular(20),
          boxShadow: const [
            BoxShadow(
              color: Color(0x120f0f0f),
              blurRadius: 20,
              offset: Offset(0, 4),
            ),
          ],
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            SizedBox(
              key: const ValueKey('venue-card-photo'),
              height: 130,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  if (isPlaceholder && demoImageAsset != null)
                    Image.asset(
                      demoImageAsset!,
                      fit: BoxFit.cover,
                      semanticLabel: '${venue.name} image',
                      errorBuilder: (_, _, _) => const _VenueImageFallback(),
                    )
                  else
                    DiscoveryMediaImage(
                      media: image,
                      semanticLabel: '${venue.name} image',
                    ),
                  if (onSaved != null)
                    Positioned(
                      right: 10,
                      top: 10,
                      child: Material(
                        color: Colors.white.withValues(alpha: .95),
                        shape: const CircleBorder(),
                        child: IconButton(
                          key: const ValueKey('venue-save-action'),
                          tooltip: saved
                              ? 'Remove venue from wishlist'
                              : 'Save venue',
                          onPressed: () => onSaved!(!saved),
                          icon: Icon(
                            saved ? Icons.favorite : Icons.favorite_border,
                            color: FajiColors.primary,
                            size: 20,
                          ),
                          constraints: const BoxConstraints.tightFor(
                            width: 36,
                            height: 36,
                          ),
                          padding: EdgeInsets.zero,
                        ),
                      ),
                    ),
                  if (isPlaceholder)
                    Positioned(
                      left: 10,
                      top: 10,
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Container(
                            width: 32,
                            height: 32,
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: Colors.black.withValues(alpha: .58),
                              borderRadius: BorderRadius.circular(9),
                            ),
                            child: Text(
                              demoCategoryIcon ?? '📍',
                              style: const TextStyle(fontSize: 16),
                            ),
                          ),
                          const SizedBox(width: 6),
                          _PhotoPill(label: 'DEMO ONLY'),
                        ],
                      ),
                    ),
                  if (isPlaceholder && demoTagLabel != null)
                    Positioned(
                      left: 10,
                      bottom: 10,
                      child: _PhotoPill(
                        label: 'DEMO · ${demoTagLabel!}',
                        background: const Color(0xE6FFFFFF),
                        foreground: const Color(0xFF333333),
                      ),
                    ),
                  if (isPlaceholder && demoStatusLabel != null)
                    Positioned(
                      right: 10,
                      bottom: 10,
                      child: _PhotoPill(
                        label: demoStatusLabel!,
                        background:
                            demoStatusLabel!.toLowerCase().contains('open')
                            ? const Color(0xFF22B969)
                            : const Color(0xFF888888),
                      ),
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: Text(
                          venue.name,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontFamily: FajiTypography.bodyFamily,
                            color: FajiColors.textPrimary,
                            fontSize: 16,
                            height: 1.15,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      if (isPlaceholder && demoPriceLabel != null) ...[
                        const SizedBox(width: 8),
                        Flexible(
                          child: Text(
                            demoPriceLabel!,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            textAlign: TextAlign.end,
                            style: const TextStyle(
                              color: FajiColors.primary,
                              fontSize: 14,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                      ],
                    ],
                  ),
                  if (showBusinessName) ...[
                    const SizedBox(height: 3),
                    Text(
                      venue.businessName,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: FajiColors.textSecondary,
                        fontSize: 12,
                      ),
                    ),
                  ],
                  const SizedBox(height: 2),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Padding(
                        padding: EdgeInsets.only(top: 1),
                        child: Icon(
                          Icons.location_on_outlined,
                          size: 11,
                          color: FajiColors.textSecondary,
                        ),
                      ),
                      const SizedBox(width: 1),
                      Expanded(
                        child: Text(
                          location,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: FajiColors.textSecondary,
                            fontSize: 11,
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (venue.summary.trim().isNotEmpty && !isPlaceholder) ...[
                    const SizedBox(height: 8),
                    Text(
                      venue.summary,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: FajiColors.textPrimary,
                        fontSize: 12,
                        height: 1.35,
                      ),
                    ),
                  ],
                  if (rating != null ||
                      demoRatingLabel != null ||
                      onSelected != null) ...[
                    const SizedBox(height: 12),
                    Row(
                      children: [
                        Expanded(
                          child: Row(
                            children: [
                              if (demoRatingLabel != null ||
                                  rating != null) ...[
                                const Icon(
                                  Icons.star_rounded,
                                  size: 11,
                                  color: Color(0xffe8a045),
                                ),
                                const SizedBox(width: 2),
                                Flexible(
                                  child: Text(
                                    demoRatingLabel?.replaceFirst(
                                          'Demo rating · ',
                                          '',
                                        ) ??
                                        rating!.toStringAsFixed(1),
                                    maxLines: 1,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(
                                      color: Color(0xffe8a045),
                                      fontSize: 12,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 4),
                              ],
                              if (isPlaceholder &&
                                  demoHealthScores?.length == 3) ...[
                                for (var index = 0; index < 3; index++) ...[
                                  if (index > 0) const SizedBox(width: 6),
                                  Flexible(
                                    child: _DemoMetric(
                                      score: demoHealthScores![index],
                                      label: const [
                                        'Resp.',
                                        'Satis.',
                                        'Qual.',
                                      ][index],
                                    ),
                                  ),
                                ],
                              ],
                            ],
                          ),
                        ),
                        if (onSelected != null) ...[
                          const SizedBox(width: 6),
                          SizedBox(
                            height: 28,
                            child: FilledButton(
                              key: const ValueKey('venue-view-details'),
                              onPressed: () => onSelected!(
                                DiscoverySelection(
                                  type: DiscoverySelectionType.venue,
                                  id: venue.id,
                                  businessId: venue.businessId,
                                ),
                              ),
                              style: FilledButton.styleFrom(
                                backgroundColor: FajiColors.primary,
                                foregroundColor: Colors.white,
                                minimumSize: const Size(48, 28),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 16,
                                ),
                                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                                textStyle: const TextStyle(
                                  fontWeight: FontWeight.w700,
                                  fontSize: 12,
                                ),
                                shape: const StadiumBorder(),
                              ),
                              child: const Text('Book'),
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

class _DemoMetricRing extends StatelessWidget {
  const _DemoMetricRing({required this.score, required this.label});

  final int score;
  final String label;

  @override
  Widget build(BuildContext context) {
    final color = score >= 88
        ? const Color(0xff22c55e)
        : score >= 74
        ? const Color(0xfff59e0b)
        : FajiColors.primary;
    return Semantics(
      label: 'Demo $label metric $score',
      child: SizedBox.square(
        dimension: 28,
        child: Stack(
          fit: StackFit.expand,
          children: [
            CustomPaint(
              painter: _DemoMetricRingPainter(
                progress: score / 100,
                color: color,
                backgroundColor: Theme.of(context).brightness == Brightness.dark
                    ? const Color(0xff2a2a2a)
                    : const Color(0xffefefef),
              ),
            ),
            Center(
              child: Text(
                '$score',
                style: TextStyle(
                  color: color,
                  fontSize: 8,
                  fontWeight: FontWeight.w900,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DemoMetricRingPainter extends CustomPainter {
  const _DemoMetricRingPainter({
    required this.progress,
    required this.color,
    required this.backgroundColor,
  });

  final double progress;
  final Color color;
  final Color backgroundColor;

  @override
  void paint(Canvas canvas, Size size) {
    const center = Offset(14, 14);
    const radius = 10.0;
    const strokeWidth = 2.5;
    final backgroundPaint = Paint()
      ..color = backgroundColor
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth;
    final progressPaint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = strokeWidth
      ..strokeCap = StrokeCap.round;

    canvas.drawCircle(center, radius, backgroundPaint);
    canvas.drawArc(
      Rect.fromCircle(center: center, radius: radius),
      -1.5707963267948966,
      6.283185307179586 * progress,
      false,
      progressPaint,
    );
  }

  @override
  bool shouldRepaint(_DemoMetricRingPainter oldDelegate) =>
      progress != oldDelegate.progress ||
      color != oldDelegate.color ||
      backgroundColor != oldDelegate.backgroundColor;
}

class _DemoMetric extends StatelessWidget {
  const _DemoMetric({required this.score, required this.label});

  final int score;
  final String label;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      _DemoMetricRing(score: score, label: label),
      const SizedBox(width: 4),
      Flexible(
        child: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(
            color: Theme.of(context).brightness == Brightness.dark
                ? const Color(0xff888888)
                : const Color(0xff777777),
            fontSize: 9,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
    ],
  );
}

class _PhotoPill extends StatelessWidget {
  const _PhotoPill({
    required this.label,
    this.background = const Color(0x9E000000),
    this.foreground = Colors.white,
  });

  final String label;
  final Color background;
  final Color foreground;

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(maxWidth: 170),
    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 2),
    decoration: BoxDecoration(
      color: background,
      borderRadius: BorderRadius.circular(99),
      border: Border.all(color: Colors.white24),
    ),
    child: Text(
      label,
      maxLines: 1,
      overflow: TextOverflow.ellipsis,
      style: TextStyle(
        color: foreground,
        fontSize: 10,
        fontWeight: FontWeight.w800,
        letterSpacing: .3,
      ),
    ),
  );
}

class _VenueImageFallback extends StatelessWidget {
  const _VenueImageFallback();

  @override
  Widget build(BuildContext context) => const ColoredBox(
    color: FajiColors.mutedSurface,
    child: Center(
      child: Icon(Icons.place_outlined, color: FajiColors.textSecondary),
    ),
  );
}

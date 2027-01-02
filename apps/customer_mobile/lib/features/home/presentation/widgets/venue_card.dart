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
    this.saveUnavailableMessage,
    this.onSelected,
    this.isPlaceholder = false,
    this.demoCategoryLabel,
    this.demoLocationLabel,
    this.demoImageAsset,
    this.demoCategoryIcon,
    this.demoTagLabel,
    this.demoPriceLabel,
    this.demoStatusLabel,
    this.demoRatingLabel,
    this.demoHealthScores,
    this.demoHealthInfoExpanded = false,
    this.onDemoHealthInfoChanged,
  });

  final VenueSummary venue;

  /// Optional explicit image; otherwise use the published venue cover.
  /// This card never requests a venue detail endpoint.
  final DiscoveryMedia? image;
  final bool saved;
  final ValueChanged<bool>? onSaved;
  final String? saveUnavailableMessage;
  final ValueChanged<DiscoverySelection>? onSelected;
  final bool isPlaceholder;
  final String? demoCategoryLabel;
  final String? demoLocationLabel;
  final String? demoImageAsset;
  final String? demoCategoryIcon;
  final String? demoTagLabel;
  final String? demoPriceLabel;
  final String? demoStatusLabel;
  final String? demoRatingLabel;
  final List<int>? demoHealthScores;
  final bool demoHealthInfoExpanded;
  final ValueChanged<bool>? onDemoHealthInfoChanged;

  @override
  Widget build(BuildContext context) {
    final address = venue.address?.trim();
    final location =
        demoLocationLabel ??
        (address == null || address.isEmpty ? venue.city : address);
    final rating = isPlaceholder ? null : venue.verifiedAverageRating;
    final isDark = Theme.of(context).brightness == Brightness.dark;
    final cardSurface = isDark ? const Color(0xff1c1c1c) : Colors.white;
    final ink = isDark ? const Color(0xfff0f0f0) : const Color(0xff1a1a1a);
    final muted = isDark ? const Color(0xff888888) : const Color(0xff777777);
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
      child: GestureDetector(
        key: ValueKey('venue-card-${venue.id}'),
        behavior: HitTestBehavior.opaque,
        onTap: onSelected == null
            ? null
            : () => onSelected!(
                DiscoverySelection(
                  type: DiscoverySelectionType.venue,
                  id: venue.id,
                  businessId: venue.businessId,
                ),
              ),
        child: Container(
          decoration: BoxDecoration(
            color: cardSurface,
            borderRadius: BorderRadius.circular(20),
            boxShadow: const [
              BoxShadow(
                color: Color(0x121e0f0f),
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
                key: ValueKey('venue-card-photo-${venue.id}'),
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
                        media: image ?? venue.cover,
                        semanticLabel: '${venue.name} image',
                        showLoadingIndicator: false,
                        fallback: const _VenueImageFallback(),
                      ),
                    if (onSaved != null || saveUnavailableMessage != null)
                      Positioned(
                        right: 10,
                        top: 10,
                        child: Material(
                          color: Colors.white,
                          shape: const CircleBorder(),
                          child: IconButton(
                            key: ValueKey('venue-save-action-${venue.id}'),
                            tooltip: saved
                                ? 'Remove venue from wishlist'
                                : saveUnavailableMessage ?? 'Save venue',
                            onPressed: onSaved == null
                                ? null
                                : () => onSaved!(!saved),
                            icon: Icon(
                              saved ? Icons.favorite : Icons.favorite_border,
                              color: onSaved == null
                                  ? FajiColors.textSecondary
                                  : FajiColors.primary,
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
                    if (isPlaceholder && demoCategoryIcon != null)
                      Positioned(
                        left: 10,
                        top: 10,
                        child: Container(
                          width: 32,
                          height: 32,
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            color: Colors.black.withValues(alpha: .45),
                            borderRadius: BorderRadius.circular(9),
                          ),
                          child: Icon(
                            _venueCategoryIcon(demoCategoryLabel),
                            color: Colors.white,
                            size: 17,
                          ),
                        ),
                      ),
                    if (isPlaceholder && demoTagLabel != null)
                      Positioned(
                        left: 10,
                        bottom: 10,
                        child: _PhotoPill(
                          label: demoTagLabel!,
                          background: const Color(0xE6FFFFFF),
                          foreground: const Color(0xFF333333),
                        ),
                      ),
                    if (isPlaceholder && demoStatusLabel != null)
                      Positioned(
                        right: 10,
                        bottom: 10,
                        child: _PhotoPill(
                          label: demoStatusLabel!.replaceFirst('Demo · ', ''),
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
                            style: TextStyle(
                              fontFamily: FajiTypography.bodyFamily,
                              color: ink,
                              fontSize: 16,
                              height: 1.15,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        if (isPlaceholder && demoPriceLabel != null)
                          Padding(
                            padding: const EdgeInsets.only(left: 8),
                            child: Text(
                              demoPriceLabel!,
                              maxLines: 1,
                              style: const TextStyle(
                                color: FajiColors.primary,
                                fontSize: 14,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Padding(
                          padding: const EdgeInsets.only(top: 1),
                          child: Icon(
                            Icons.location_on_outlined,
                            size: 11,
                            color: muted,
                          ),
                        ),
                        const SizedBox(width: 1),
                        Expanded(
                          child: Text(
                            location,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: TextStyle(color: muted, fontSize: 11),
                          ),
                        ),
                      ],
                    ),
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
                                    if (index > 0) const SizedBox(width: 4),
                                    Flexible(
                                      child: _DemoMetric(
                                        score: demoHealthScores![index],
                                        label: const [
                                          'Responsiveness',
                                          'Satisfaction',
                                          'Quality',
                                        ][index],
                                        shortLabel: const [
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
                          if (isPlaceholder && demoHealthScores?.length == 3)
                            IconButton(
                              key: ValueKey('venue-health-info-${venue.id}'),
                              tooltip: demoHealthInfoExpanded
                                  ? 'Hide venue health information'
                                  : 'Show venue health information',
                              onPressed: onDemoHealthInfoChanged == null
                                  ? null
                                  : () => onDemoHealthInfoChanged!(
                                      !demoHealthInfoExpanded,
                                    ),
                              constraints: const BoxConstraints.tightFor(
                                width: 24,
                                height: 24,
                              ),
                              padding: EdgeInsets.zero,
                              visualDensity: VisualDensity.compact,
                              icon: Icon(
                                Icons.info_outline_rounded,
                                size: 13,
                                color: demoHealthInfoExpanded
                                    ? Colors.white
                                    : muted,
                              ),
                              style: IconButton.styleFrom(
                                backgroundColor: demoHealthInfoExpanded
                                    ? FajiColors.primary
                                    : (isDark
                                          ? const Color(0xff2a2a2a)
                                          : const Color(0xfff0f0f0)),
                                shape: const CircleBorder(),
                              ),
                            ),
                          if (onSelected != null) ...[
                            const SizedBox(width: 6),
                            SizedBox(
                              height: 30,
                              child: FilledButton(
                                key: ValueKey('venue-view-details-${venue.id}'),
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
                                  minimumSize: const Size(0, 30),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 16,
                                  ),
                                  tapTargetSize:
                                      MaterialTapTargetSize.shrinkWrap,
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
                      if (demoHealthInfoExpanded &&
                          isPlaceholder &&
                          demoHealthScores?.length == 3) ...[
                        const SizedBox(height: 8),
                        GestureDetector(
                          key: ValueKey('venue-health-info-panel-${venue.id}'),
                          behavior: HitTestBehavior.opaque,
                          onTap: () {},
                          child: Container(
                            width: double.infinity,
                            padding: const EdgeInsets.all(10),
                            decoration: BoxDecoration(
                              color: isDark
                                  ? const Color(0xff222222)
                                  : const Color(0xfff5f5f5),
                              border: Border.all(
                                color: isDark
                                    ? const Color(0xff2a2a2a)
                                    : const Color(0xffeeeeee),
                              ),
                              borderRadius: BorderRadius.circular(10),
                            ),
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: const [
                                _HealthInfoDescription(
                                  label: 'Resp.',
                                  description: 'How quickly this venue responds to booking requests.',
                                ),
                                _HealthInfoDescription(
                                  label: 'Satis.',
                                  description: 'Average customer satisfaction from post-visit reviews.',
                                ),
                                _HealthInfoDescription(
                                  label: 'Qual.',
                                  description: 'Consistency of food, service, and overall experience.',
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ],
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _HealthInfoDescription extends StatelessWidget {
  const _HealthInfoDescription({
    required this.label,
    required this.description,
  });

  final String label;
  final String description;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 4),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          style: const TextStyle(
            color: FajiColors.primary,
            fontSize: 10,
            fontWeight: FontWeight.w700,
          ),
        ),
        const SizedBox(width: 6),
        Expanded(
          child: Text(
            description,
            style: const TextStyle(
              color: FajiColors.textSecondary,
              fontSize: 10,
            ),
          ),
        ),
      ],
    ),
  );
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

class _DemoMetric extends StatelessWidget {
  const _DemoMetric({
    required this.score,
    required this.label,
    required this.shortLabel,
  });

  final int score;
  final String label;
  final String shortLabel;

  @override
  Widget build(BuildContext context) => Row(
    mainAxisSize: MainAxisSize.min,
    children: [
      _DemoMetricRing(score: score, label: label),
      const SizedBox(width: 3),
      Flexible(
        child: Text(
          shortLabel,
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

IconData _venueCategoryIcon(String? category) => switch (category) {
  'Restaurant' => Icons.restaurant,
  'Beach' => Icons.beach_access,
  'Cinema' => Icons.movie_outlined,
  'Park' => Icons.park_outlined,
  'Bar' => Icons.local_bar_outlined,
  'Club' => Icons.music_note,
  'Outdoor' => Icons.landscape_outlined,
  _ => Icons.place_outlined,
};

class _VenueImageFallback extends StatelessWidget {
  const _VenueImageFallback();

  @override
  Widget build(BuildContext context) => Stack(
    fit: StackFit.expand,
    children: [
      Image.asset(
        'assets/home_images/photo-1477959858617-67f85cf4f1df.jpg',
        fit: BoxFit.cover,
        excludeFromSemantics: true,
      ),
      const Positioned(
        left: 10,
        bottom: 10,
        child: _PhotoPill(label: 'Illustrative photo'),
      ),
    ],
  );
}

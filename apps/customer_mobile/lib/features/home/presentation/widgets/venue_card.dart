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

  @override
  Widget build(BuildContext context) {
    final address = venue.address?.trim();
    final location = address == null || address.isEmpty ? venue.city : address;
    final rating = venue.verifiedAverageRating;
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
        if (isPlaceholder) 'Development demonstration listing',
      ].join(', '),
      child: Container(
        decoration: BoxDecoration(
          color: FajiColors.surface,
          borderRadius: BorderRadius.circular(20),
          boxShadow: const [
            BoxShadow(
              color: Color(0x120f0f0f),
              blurRadius: 18,
              offset: Offset(0, 5),
            ),
          ],
        ),
        clipBehavior: Clip.antiAlias,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            AspectRatio(
              aspectRatio: 2.5,
              child: Stack(
                fit: StackFit.expand,
                children: [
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
                          ),
                        ),
                      ),
                    ),
                  if (isPlaceholder)
                    Positioned(
                      left: 10,
                      top: 10,
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          color: Colors.black.withValues(alpha: .68),
                          borderRadius: BorderRadius.circular(99),
                        ),
                        child: Padding(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 6,
                          ),
                          child: Text(
                            'DEMO${demoCategoryLabel == null ? '' : ' · ${demoCategoryLabel!.toUpperCase()}'}',
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                              letterSpacing: .4,
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(16, 14, 16, 14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    venue.name,
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontFamily: FajiTypography.headingFamily,
                      color: FajiColors.textPrimary,
                      fontSize: 17,
                      height: 1.15,
                      fontWeight: FontWeight.w700,
                    ),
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
                  const SizedBox(height: 7),
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      const Padding(
                        padding: EdgeInsets.only(top: 1),
                        child: Icon(
                          Icons.location_on_outlined,
                          size: 16,
                          color: FajiColors.textSecondary,
                        ),
                      ),
                      const SizedBox(width: 4),
                      Expanded(
                        child: Text(
                          location,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: FajiColors.textSecondary,
                            fontSize: 12,
                          ),
                        ),
                      ),
                    ],
                  ),
                  if (venue.summary.trim().isNotEmpty) ...[
                    const SizedBox(height: 9),
                    Text(
                      venue.summary,
                      maxLines: 3,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: FajiColors.textPrimary,
                        fontSize: 13,
                        height: 1.4,
                      ),
                    ),
                  ],
                  if (rating != null) ...[
                    const SizedBox(height: 10),
                    Row(
                      children: [
                        const Icon(
                          Icons.star_rounded,
                          size: 18,
                          color: Color(0xffd89016),
                        ),
                        const SizedBox(width: 4),
                        Text(
                          rating.toStringAsFixed(1),
                          style: const TextStyle(
                            color: FajiColors.textPrimary,
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                        const SizedBox(width: 5),
                        Flexible(
                          child: Text(
                            '(${venue.reviewCount} reviews)',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              color: FajiColors.textSecondary,
                              fontSize: 12,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ],
                  if (onSelected != null) ...[
                    const SizedBox(height: 12),
                    SizedBox(
                      width: double.infinity,
                      height: 48,
                      child: OutlinedButton.icon(
                        key: const ValueKey('venue-view-details'),
                        onPressed: () => onSelected!(
                          DiscoverySelection(
                            type: DiscoverySelectionType.venue,
                            id: venue.id,
                            businessId: venue.businessId,
                          ),
                        ),
                        icon: const Icon(Icons.arrow_forward_rounded, size: 18),
                        label: const Text('View details'),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: FajiColors.primary,
                          side: const BorderSide(color: FajiColors.primary),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                      ),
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

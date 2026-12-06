import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';
import '../../data/models/discovery_presentations.dart';
import 'discovery_media_image.dart';

class ProductCard extends StatelessWidget {
  const ProductCard({
    super.key,
    required this.offering,
    this.image,
    this.availability,
    this.onSelected,
  });

  final OfferingSummary offering;
  final DiscoveryMedia? image;
  final OfferingAvailability? availability;
  final ValueChanged<DiscoverySelection>? onSelected;

  @override
  Widget build(BuildContext context) => OfferingCard(
    offering: offering,
    image: image,
    availability: availability,
    onSelected: onSelected,
  );
}

class ServiceCard extends StatelessWidget {
  const ServiceCard({
    super.key,
    required this.offering,
    this.image,
    this.availability,
    this.onSelected,
  });

  final OfferingSummary offering;
  final DiscoveryMedia? image;
  final OfferingAvailability? availability;
  final ValueChanged<DiscoverySelection>? onSelected;

  @override
  Widget build(BuildContext context) => OfferingCard(
    offering: offering,
    image: image,
    availability: availability,
    onSelected: onSelected,
  );
}

class EventPreviewCard extends StatelessWidget {
  const EventPreviewCard({
    super.key,
    required this.offering,
    this.event,
    this.image,
    this.availability,
    this.onSelected,
  });

  final OfferingSummary offering;

  /// Event dates and capacity are detail-response fields, never inferred from
  /// the offering list item.
  final EventOfferingDetails? event;
  final DiscoveryMedia? image;
  final OfferingAvailability? availability;
  final ValueChanged<DiscoverySelection>? onSelected;

  @override
  Widget build(BuildContext context) => OfferingCard(
    offering: offering,
    image: image,
    availability: availability,
    onSelected: onSelected,
    supplementalDetails: [
      if (event != null)
        _DetailLine(
          icon: Icons.event_outlined,
          text: _dateRange(event!.startsAt, event!.endsAt),
        ),
      if (event != null) ...[
        const SizedBox(height: 4),
        _DetailLine(
          icon: Icons.group_outlined,
          text: 'Capacity: ${event!.maxGuests}',
        ),
      ],
    ],
  );
}

class PackagePreviewCard extends StatelessWidget {
  const PackagePreviewCard({
    super.key,
    required this.offering,
    this.packageDetails,
    this.image,
    this.onSelected,
  });

  final OfferingSummary offering;

  /// Package composition and guest bounds exist only in offering detail.
  final PackageOfferingDetails? packageDetails;
  final DiscoveryMedia? image;
  final ValueChanged<DiscoverySelection>? onSelected;

  @override
  Widget build(BuildContext context) => OfferingCard(
    offering: offering,
    image: image,
    onSelected: onSelected,
    supplementalDetails: [
      if (packageDetails != null)
        _DetailLine(
          icon: Icons.payments_outlined,
          text: packageDetails!.pricingModel == PackagePricingModel.perGuest
              ? 'Price per guest'
              : 'Price per group',
        ),
      if (packageDetails != null) ...[
        const SizedBox(height: 4),
        _DetailLine(
          icon: Icons.group_outlined,
          text: packageDetails!.minGuests == packageDetails!.maxGuests
              ? '${packageDetails!.minGuests} guests'
              : '${packageDetails!.minGuests}–${packageDetails!.maxGuests} guests',
        ),
      ],
      if (packageDetails?.components.isNotEmpty == true) ...[
        const SizedBox(height: 6),
        Text(
          packageDetails!.components
              .map((component) => '${component.quantity} × ${component.name}')
              .join(' · '),
          maxLines: 3,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            color: FajiColors.textSecondary,
            fontSize: 12,
            height: 1.35,
          ),
        ),
      ],
    ],
  );
}

/// Shared renderer for product, service, event and package summaries.
class OfferingCard extends StatelessWidget {
  const OfferingCard({
    super.key,
    required this.offering,
    this.image,
    this.availability,
    this.supplementalDetails = const [],
    this.onSelected,
  });

  final OfferingSummary offering;
  final DiscoveryMedia? image;
  final OfferingAvailability? availability;
  final List<Widget> supplementalDetails;
  final ValueChanged<DiscoverySelection>? onSelected;

  @override
  Widget build(BuildContext context) {
    final price = offering.price;
    final verifiedAvailability = availability?.catalogueId == offering.id
        ? availability
        : null;
    final location = offering.address?.trim().isNotEmpty == true
        ? offering.address!.trim()
        : offering.branchName;
    return Semantics(
      container: true,
      label: [
        offeringKindLabel(offering.kind),
        offering.name,
        location,
        if (price != null) price.semanticLabel,
        if (verifiedAvailability != null)
          '${verifiedAvailability.remaining} available in selected time slot',
      ].join(', '),
      child: Container(
        clipBehavior: Clip.antiAlias,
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
                    semanticLabel: '${offering.name} image',
                  ),
                  Positioned(
                    left: 12,
                    top: 12,
                    child: _KindBadge(kind: offering.kind),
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
                    offering.name,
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
                  const SizedBox(height: 4),
                  Text(
                    offering.businessName,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: FajiColors.textSecondary,
                      fontSize: 12,
                    ),
                  ),
                  if (offering.description?.trim().isNotEmpty == true) ...[
                    const SizedBox(height: 8),
                    Text(
                      offering.description!,
                      maxLines: 3,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: FajiColors.textPrimary,
                        fontSize: 13,
                        height: 1.4,
                      ),
                    ),
                  ],
                  const SizedBox(height: 8),
                  _DetailLine(icon: Icons.location_on_outlined, text: location),
                  if (price != null) ...[
                    const SizedBox(height: 8),
                    Text(
                      price.formatted,
                      key: const ValueKey('offering-price'),
                      style: const TextStyle(
                        color: FajiColors.primary,
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ] else ...[
                    const SizedBox(height: 8),
                    const Text(
                      'Price unavailable',
                      key: ValueKey('offering-price-unavailable'),
                      style: TextStyle(
                        color: FajiColors.textSecondary,
                        fontSize: 13,
                      ),
                    ),
                  ],
                  if (verifiedAvailability != null) ...[
                    const SizedBox(height: 5),
                    _DetailLine(
                      icon: Icons.event_available_outlined,
                      text: verifiedAvailability.remaining <= 0
                          ? 'No availability in this time slot'
                          : '${verifiedAvailability.remaining} available in this time slot',
                    ),
                  ],
                  if (supplementalDetails.isNotEmpty) ...[
                    const SizedBox(height: 8),
                    ...supplementalDetails,
                  ],
                  if (onSelected != null) ...[
                    const SizedBox(height: 12),
                    SizedBox(
                      width: double.infinity,
                      height: 48,
                      child: OutlinedButton(
                        key: const ValueKey('offering-view-details'),
                        onPressed: () => onSelected!(
                          DiscoverySelection(
                            type: _selectionType(offering.kind),
                            id: offering.id,
                            businessId: offering.businessId,
                            branchId: offering.branchId,
                          ),
                        ),
                        style: OutlinedButton.styleFrom(
                          foregroundColor: FajiColors.primary,
                          side: const BorderSide(color: FajiColors.primary),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(12),
                          ),
                        ),
                        child: const Text('View details'),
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

DiscoverySelectionType _selectionType(OfferingKind kind) => switch (kind) {
  OfferingKind.product => DiscoverySelectionType.product,
  OfferingKind.service => DiscoverySelectionType.service,
  OfferingKind.event => DiscoverySelectionType.event,
  OfferingKind.package => DiscoverySelectionType.package,
};

String offeringKindLabel(OfferingKind kind) => switch (kind) {
  OfferingKind.product => 'Product',
  OfferingKind.service => 'Service',
  OfferingKind.event => 'Event',
  OfferingKind.package => 'Package',
};

class _KindBadge extends StatelessWidget {
  const _KindBadge({required this.kind});

  final OfferingKind kind;

  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(minHeight: 32),
    padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 7),
    decoration: BoxDecoration(
      color: Colors.black.withValues(alpha: .62),
      borderRadius: BorderRadius.circular(18),
      border: Border.all(color: Colors.white24),
    ),
    child: Text(
      offeringKindLabel(kind),
      style: const TextStyle(
        color: Colors.white,
        fontSize: 12,
        fontWeight: FontWeight.w700,
      ),
    ),
  );
}

class _DetailLine extends StatelessWidget {
  const _DetailLine({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Padding(
        padding: const EdgeInsets.only(top: 1),
        child: Icon(icon, color: FajiColors.textSecondary, size: 16),
      ),
      const SizedBox(width: 5),
      Expanded(
        child: Text(
          text,
          maxLines: 3,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(
            color: FajiColors.textSecondary,
            fontSize: 12,
            height: 1.35,
          ),
        ),
      ),
    ],
  );
}

String _dateRange(DateTime startsAt, DateTime endsAt) {
  String dateTime(DateTime value) {
    final utc = value.toUtc();
    final date =
        '${utc.day.toString().padLeft(2, '0')}/'
        '${utc.month.toString().padLeft(2, '0')}/${utc.year}';
    final hour = utc.hour.toString().padLeft(2, '0');
    final minute = utc.minute.toString().padLeft(2, '0');
    return '$date, $hour:$minute UTC';
  }

  if (!endsAt.isAfter(startsAt)) return dateTime(startsAt);
  if (startsAt.year == endsAt.year &&
      startsAt.month == endsAt.month &&
      startsAt.day == endsAt.day) {
    final start = dateTime(startsAt);
    final end = dateTime(endsAt).split(', ').last;
    return '$start – $end';
  }
  return '${dateTime(startsAt)} – ${dateTime(endsAt)}';
}

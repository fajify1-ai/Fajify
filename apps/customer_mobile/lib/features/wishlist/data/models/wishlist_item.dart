import 'package:flutter/foundation.dart';

import '../../../home/data/models/discovery_presentations.dart';
import '../../../home/data/models/whats_on_item.dart';
import '../../../home/data/development_discovery_placeholders.dart';
import '../../../plans/data/models/plan_option.dart';
import 'customer_wishlist_entry.dart';

enum WishlistSourceType { venue, event, plan, business, menuItem }

@immutable
class WishlistItem {
  const WishlistItem({
    required this.id,
    required this.sourceId,
    required this.sourceType,
    required this.title,
    required this.imageUrl,
    required this.category,
    required this.location,
    required this.price,
    required this.rating,
    required this.isPlaceholder,
    required this.createdAt,
    this.businessId = '',
    this.branchId = '',
    this.planId = '',
    this.catalogueId,
    this.livePriceMinor,
    this.liveCurrency,
  });

  final String id;
  final String sourceId;
  final WishlistSourceType sourceType;
  final String businessId;
  final String branchId;
  final String planId;

  /// Live backend key: business_catalogue.id, the offering ID.
  final String? catalogueId;
  final String title;
  final String imageUrl;
  final String category;
  final String location;
  /// Legacy local demo amount in Naira, never a live minor-unit value.
  final int? price;
  final String? livePriceMinor, liveCurrency;
  MoneyPresentation? get livePrice => MoneyPresentation.tryParse(livePriceMinor, liveCurrency);
  final double? rating;
  final bool isPlaceholder;
  final DateTime createdAt;

  factory WishlistItem.fromCustomerEntry(CustomerWishlistEntry entry) =>
      WishlistItem(
        id: entry.id,
        sourceId: entry.id,
        sourceType: WishlistSourceType.business,
        businessId: entry.businessId,
        branchId: entry.branchId,
        title: entry.name,
        imageUrl: entry.media.isEmpty ? '' : entry.media.first.url,
        category: entry.category,
        location: entry.address ?? entry.branchName,
        price: null,
        livePriceMinor: entry.priceMinor,
        liveCurrency: entry.currency,
        rating: null,
        isPlaceholder: false,
        createdAt: entry.savedAt,
        catalogueId: entry.id,
      );

  factory WishlistItem.fromVenue(
    VenueSummary venue, {
    bool isPlaceholder = false,
  }) {
    final demo = isPlaceholder
        ? DiscoveryDemoPlaceholders.venueById(venue.id)?.presentation
        : null;
    return WishlistItem(
      id: 'venue_${venue.id}',
      sourceId: venue.id,
      sourceType: WishlistSourceType.venue,
      businessId: venue.businessId,
      branchId: venue.id,
      title: venue.name,
      imageUrl: demo?.imageAsset ?? '',
      category: demo?.categoryLabel ?? 'Venue',
      location: venue.address?.trim().isNotEmpty == true
          ? venue.address!.trim()
          : venue.city,
      price: demo?.priceNaira,
      rating: venue.verifiedAverageRating,
      isPlaceholder: isPlaceholder,
      createdAt: DateTime.now(),
    );
  }

  factory WishlistItem.fromWhatsOn(WhatsOnItem item) => WishlistItem(
    id: 'event_${item.id}',
    sourceId: item.id,
    sourceType: WishlistSourceType.event,
    title: item.title,
    imageUrl: item.image,
    category: item.category,
    location: item.subtitle,
    price: null,
    rating: null,
    isPlaceholder: true,
    createdAt: DateTime.now(),
  );

  factory WishlistItem.fromPlan(PlanOption plan) => WishlistItem(
    id: 'plan_${plan.id}',
    sourceId: plan.id,
    sourceType: WishlistSourceType.plan,
    businessId: plan.businessId,
    planId: plan.id,
    title: plan.title,
    imageUrl: plan.imageUrl.isNotEmpty ? plan.imageUrl : plan.imageAsset,
    category: plan.planTypes.isEmpty ? 'Plan' : plan.planTypes.first.label,
    location: plan.location,
    price: plan.priceMin,
    rating: plan.rating,
    isPlaceholder: plan.isPlaceholder,
    createdAt: DateTime.now(),
  );
}

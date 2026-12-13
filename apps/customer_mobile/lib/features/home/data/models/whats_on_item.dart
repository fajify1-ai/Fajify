import 'package:flutter/foundation.dart';

@immutable
class WhatsOnItem {
  const WhatsOnItem({
    required this.id,
    required this.title,
    required this.category,
    this.promoText,
    this.subtitle = '',
    this.image = '',
    this.ctaText,
    this.isDevelopmentDemo = false,
    this.eventDateLabel,
    this.eventVenue,
    this.eventBusinessId,
    this.eventBranchId,
    this.ticketPriceMinor,
    this.ticketCurrency,
  });

  final String id;
  final String title;
  final String category;
  final String? promoText;
  final String subtitle;
  final String image;
  final String? ctaText;
  final bool isDevelopmentDemo;
  final String? eventDateLabel;
  final String? eventVenue;
  final String? eventBusinessId;
  final String? eventBranchId;
  final String? ticketPriceMinor;
  final String? ticketCurrency;
}

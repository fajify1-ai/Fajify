import 'package:flutter/material.dart';

import '../../../core/theme/faji_colors.dart';
import '../../home/data/models/discovery_presentations.dart';
import '../../home/presentation/widgets/discovery_media_image.dart';
import '../data/cart_models.dart';

/// Only published media from the live quote; never substitute an unrelated
/// demonstration merchant photo when the server has not supplied one.
class CartQuoteThumbnail extends StatelessWidget {
  const CartQuoteThumbnail({required this.quote, this.size = 46, super.key});
  final CartQuote? quote;
  final double size;

  @override
  Widget build(BuildContext context) {
    final media = quote?.media.where((item) {
      final uri = Uri.tryParse(item.url);
      return uri != null && uri.scheme == 'https' && uri.hasAuthority &&
          uri.userInfo.isEmpty && uri.host.isNotEmpty;
    }).firstOrNull;
    return SizedBox(
      width: size, height: size,
      child: media == null
          ? DecoratedBox(
              decoration: BoxDecoration(
                borderRadius: BorderRadius.circular(10),
                color: FajiColors.secondary,
              ),
              child: const Icon(Icons.shopping_bag_outlined, color: FajiColors.textSecondary),
            )
          : DiscoveryMediaImage(
              media: DiscoveryMedia(
                id: media.id, url: media.url, alt: media.alt ?? quote?.name ?? '',
                position: media.position,
              ),
              borderRadius: 10, showLoadingIndicator: false,
            ),
    );
  }
}

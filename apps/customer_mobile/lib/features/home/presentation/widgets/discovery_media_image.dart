import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../data/models/discovery_presentations.dart';

class DiscoveryMediaImage extends StatelessWidget {
  const DiscoveryMediaImage({
    super.key,
    required this.media,
    this.fit = BoxFit.cover,
    this.borderRadius = 0,
    this.semanticLabel,
    this.showLoadingIndicator = true,
    this.fallback,
  });

  final DiscoveryMedia? media;
  final BoxFit fit;
  final double borderRadius;
  final String? semanticLabel;
  final bool showLoadingIndicator;
  final Widget? fallback;

  @override
  Widget build(BuildContext context) {
    final safeMedia = media;
    final label = semanticLabel ?? safeMedia?.alt.trim();
    final assetPath = safeMedia?.assetPath?.trim();
    final image = assetPath != null && assetPath.isNotEmpty
        ? Image.asset(
            assetPath,
            fit: fit,
            semanticLabel: label?.isEmpty == true ? null : label,
            errorBuilder: (_, _, _) => fallback ?? const _MediaFallback(),
          )
        : safeMedia == null ||
              !safeMedia.isSafeHttpsUrl ||
              safeMedia.url.trim().isEmpty
        ? fallback ?? const _MediaFallback()
        : Image.network(
            safeMedia.url,
            fit: fit,
            semanticLabel: label?.isEmpty == true ? null : label,
            loadingBuilder: (context, child, progress) {
              if (progress == null) return child;
              if (!showLoadingIndicator) {
                return const ColoredBox(color: FajiColors.background);
              }
              return const _MediaFallback(loading: true);
            },
            errorBuilder: (_, _, _) => fallback ?? const _MediaFallback(),
          );
    if (borderRadius <= 0) return image;
    return ClipRRect(
      borderRadius: BorderRadius.circular(borderRadius),
      child: image,
    );
  }
}

class _MediaFallback extends StatelessWidget {
  const _MediaFallback({this.loading = false});

  final bool loading;

  @override
  Widget build(BuildContext context) => ColoredBox(
    color: FajiColors.secondary,
    child: Center(
      child: loading
          ? const SizedBox(
              width: 22,
              height: 22,
              child: CircularProgressIndicator(
                strokeWidth: 2,
                color: FajiColors.textSecondary,
              ),
            )
          : const Icon(
              Icons.image_not_supported_outlined,
              color: FajiColors.textSecondary,
              size: 32,
            ),
    ),
  );
}

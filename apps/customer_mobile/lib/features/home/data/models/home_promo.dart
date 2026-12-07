import 'package:flutter/foundation.dart';

/// A supplied promotional card. Production should receive approved content;
/// this type intentionally contains no bundled campaign fixtures.
@immutable
class HomePromo {
  const HomePromo({
    required this.id,
    required this.imagePath,
    required this.eyebrow,
    required this.title,
    required this.ctaText,
    this.accentColor = 0xfffa3f38,
  });

  final String id;
  final String imagePath;
  final String eyebrow;
  final String title;
  final String ctaText;
  final int accentColor;
}

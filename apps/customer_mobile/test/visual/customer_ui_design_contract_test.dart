import 'package:faji_app/core/theme/faji_colors.dart';
import 'package:faji_app/core/theme/faji_theme.dart';
import 'package:faji_app/core/theme/faji_tokens.dart';
import 'package:faji_app/core/theme/faji_typography.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test('approved customer visual language is stable', () {
    expect(FajiColors.primary, const Color(0xFFFA3F38));
    expect(FajiColors.background, const Color(0xFFF8F8F8));
    expect(FajiColors.surface, Colors.white);
    expect(FajiColors.darkBackground, const Color(0xFF0F0F0F));
    expect(FajiColors.darkSurface, const Color(0xFF1C1C1C));
    expect(FajiTypography.bodyFamily, 'Montserrat');
    expect(FajiTypography.headingFamily, 'MontserratAlternates');
    expect(FajiRadii.input, 13);
    expect(FajiRadii.button, 16);
    expect(FajiRadii.card, 20);
    expect(FajiRadii.sheet, 28);
    expect(FajiSizes.minimumTapTarget, greaterThanOrEqualTo(48));
  });

  test('actual light and dark theme keeps palette, typography and curves', () {
    for (final theme in [FajiTheme.light, FajiTheme.dark]) {
      final dark = theme.brightness == Brightness.dark;
      expect(theme.colorScheme.primary, const Color(0xFFFA3F38));
      expect(theme.scaffoldBackgroundColor,
          dark ? const Color(0xFF0F0F0F) : const Color(0xFFF8F8F8));
      expect(theme.cardTheme.color,
          dark ? const Color(0xFF1C1C1C) : Colors.white);
      expect(theme.textTheme.bodyMedium!.fontFamily, 'Montserrat');
      expect(theme.textTheme.headlineLarge!.fontFamily, 'MontserratAlternates');
      final card = theme.cardTheme.shape! as RoundedRectangleBorder;
      expect(card.borderRadius, BorderRadius.circular(20));
      final button = theme.filledButtonTheme.style!.shape!
          .resolve(<WidgetState>{})! as RoundedRectangleBorder;
      expect(button.borderRadius, BorderRadius.circular(16));
      final input = theme.inputDecorationTheme.border! as OutlineInputBorder;
      expect(input.borderRadius, BorderRadius.circular(13));
    }
  });
}

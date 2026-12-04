import 'package:flutter/material.dart';

abstract final class FajiTypography {
  static const bodyFamily = 'Montserrat';
  static const headingFamily = 'MontserratAlternates';

  static TextTheme apply(TextTheme base, Color ink) {
    final body = base.apply(
      fontFamily: bodyFamily,
      bodyColor: ink,
      displayColor: ink,
    );
    TextStyle? heading(TextStyle? style) => style?.copyWith(
      fontFamily: headingFamily,
      fontWeight: FontWeight.w700,
      color: ink,
    );

    return body.copyWith(
      displayLarge: heading(body.displayLarge),
      displayMedium: heading(body.displayMedium),
      displaySmall: heading(body.displaySmall),
      headlineLarge: heading(body.headlineLarge),
      headlineMedium: heading(body.headlineMedium),
      headlineSmall: heading(body.headlineSmall),
    );
  }
}

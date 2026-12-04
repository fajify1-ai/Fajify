import 'package:flutter/material.dart';

import 'faji_colors.dart';
import 'faji_tokens.dart';
import 'faji_typography.dart';

abstract final class FajiTheme {
  /// The Customer app remains light by default; dark values are ready for later use.
  static ThemeData get light => _build(Brightness.light);
  static ThemeData get dark => _build(Brightness.dark);

  static ThemeData _build(Brightness brightness) {
    final isDark = brightness == Brightness.dark;
    final background = isDark ? FajiColors.darkBackground : FajiColors.background;
    final surface = isDark ? FajiColors.darkSurface : FajiColors.surface;
    final foreground = isDark ? FajiColors.darkForeground : FajiColors.foreground;
    final ink = isDark ? FajiColors.darkInk : FajiColors.ink;
    final muted = isDark
        ? FajiColors.darkMutedForeground
        : FajiColors.mutedForeground;
    final border = isDark ? FajiColors.darkBorder : FajiColors.border;
    final error = isDark ? FajiColors.darkError : FajiColors.error;
    final success = isDark ? FajiColors.darkSuccess : FajiColors.success;
    final warning = isDark ? FajiColors.darkWarning : FajiColors.warning;
    final disabled = isDark ? FajiColors.darkDisabled : FajiColors.disabled;
    final disabledSurface = isDark
        ? FajiColors.darkDisabledSurface
        : FajiColors.disabledSurface;

    final scheme = ColorScheme(
      brightness: brightness,
      primary: FajiColors.primary,
      onPrimary: Colors.white,
      secondary: isDark ? FajiColors.darkSecondary : FajiColors.secondary,
      onSecondary: isDark
          ? FajiColors.darkForeground
          : FajiColors.secondaryForeground,
      error: error,
      onError: Colors.white,
      surface: surface,
      onSurface: foreground,
      outline: border,
      outlineVariant: border,
      surfaceContainerHighest: isDark
          ? FajiColors.darkMutedSurface
          : FajiColors.mutedSurface,
      tertiary: FajiColors.accent,
      onTertiary: FajiColors.accentForeground,
      shadow: Colors.black,
      scrim: Colors.black,
      inverseSurface: foreground,
      onInverseSurface: surface,
      inversePrimary: FajiColors.primary,
      primaryContainer: isDark
          ? const Color(0xFF4B2422)
          : FajiColors.secondary,
      onPrimaryContainer: isDark ? FajiColors.darkForeground : ink,
      secondaryContainer: isDark
          ? FajiColors.darkSecondary
          : FajiColors.secondary,
      onSecondaryContainer: isDark
          ? FajiColors.darkForeground
          : FajiColors.secondaryForeground,
      tertiaryContainer: const Color(0xFFFFE2B5),
      onTertiaryContainer: FajiColors.accentForeground,
      errorContainer: isDark
          ? const Color(0xFF5B2522)
          : const Color(0xFFFEE4E2),
      onErrorContainer: isDark ? FajiColors.darkForeground : error,
      surfaceTint: FajiColors.primary,
    );

    final textTheme = FajiTypography.apply(
      ThemeData(brightness: brightness).textTheme,
      ink,
    );
    final inputBorder = OutlineInputBorder(
      borderRadius: BorderRadius.circular(FajiRadii.input),
      borderSide: BorderSide(color: border),
    );

    return ThemeData(
      brightness: brightness,
      colorScheme: scheme,
      scaffoldBackgroundColor: background,
      textTheme: textTheme,
      fontFamily: FajiTypography.bodyFamily,
      dividerColor: border,
      disabledColor: disabled,
      useMaterial3: true,
      appBarTheme: AppBarTheme(
        backgroundColor: background,
        foregroundColor: ink,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        titleTextStyle: textTheme.titleLarge?.copyWith(
          fontFamily: FajiTypography.bodyFamily,
          fontWeight: FontWeight.w700,
          color: ink,
        ),
      ),
      cardTheme: CardThemeData(
        color: surface,
        surfaceTintColor: Colors.transparent,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(FajiRadii.card),
          side: BorderSide(color: border),
        ),
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: isDark ? FajiColors.darkMutedSurface : FajiColors.authField,
        hintStyle: TextStyle(color: muted, fontSize: 14),
        labelStyle: TextStyle(color: muted, fontSize: 13),
        errorStyle: TextStyle(color: error, fontSize: 12, height: 1.35),
        prefixIconColor: muted,
        suffixIconColor: muted,
        contentPadding: FajiInsets.field,
        border: inputBorder,
        enabledBorder: inputBorder,
        focusedBorder: inputBorder.copyWith(
          borderSide: const BorderSide(color: FajiColors.focus, width: 1.5),
        ),
        errorBorder: inputBorder.copyWith(
          borderSide: BorderSide(color: error, width: 1.5),
        ),
        focusedErrorBorder: inputBorder.copyWith(
          borderSide: BorderSide(color: error, width: 2),
        ),
        disabledBorder: inputBorder.copyWith(
          borderSide: BorderSide(color: disabledSurface),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          minimumSize: const Size(48, FajiSizes.authButtonHeight),
          backgroundColor: FajiColors.primary,
          foregroundColor: Colors.white,
          disabledBackgroundColor: disabledSurface,
          disabledForegroundColor: disabled,
          textStyle: const TextStyle(
            fontFamily: FajiTypography.bodyFamily,
            fontSize: 15,
            fontWeight: FontWeight.w700,
          ),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(FajiRadii.button),
          ),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        backgroundColor: isDark ? FajiColors.darkSurface : FajiColors.surface,
        contentTextStyle: TextStyle(color: ink, fontFamily: FajiTypography.bodyFamily),
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(FajiRadii.input),
        ),
      ),
      progressIndicatorTheme: ProgressIndicatorThemeData(
        color: FajiColors.primary,
        linearTrackColor: disabledSurface,
      ),
      checkboxTheme: CheckboxThemeData(
        fillColor: WidgetStateProperty.resolveWith((states) => states.contains(WidgetState.selected)
            ? FajiColors.primary
            : null),
        side: BorderSide(color: border),
      ),
      textSelectionTheme: const TextSelectionThemeData(
        cursorColor: FajiColors.focus,
        selectionColor: Color(0x66FA3F38),
        selectionHandleColor: FajiColors.primary,
      ),
      extensions: <ThemeExtension<dynamic>>[
        FajiSemanticColors(
          success: success,
          warning: warning,
          error: error,
          disabled: disabled,
          disabledSurface: disabledSurface,
        ),
      ],
    );
  }
}

@immutable
class FajiSemanticColors extends ThemeExtension<FajiSemanticColors> {
  const FajiSemanticColors({
    required this.success,
    required this.warning,
    required this.error,
    required this.disabled,
    required this.disabledSurface,
  });

  final Color success;
  final Color warning;
  final Color error;
  final Color disabled;
  final Color disabledSurface;

  @override
  FajiSemanticColors copyWith({
    Color? success,
    Color? warning,
    Color? error,
    Color? disabled,
    Color? disabledSurface,
  }) => FajiSemanticColors(
    success: success ?? this.success,
    warning: warning ?? this.warning,
    error: error ?? this.error,
    disabled: disabled ?? this.disabled,
    disabledSurface: disabledSurface ?? this.disabledSurface,
  );

  @override
  FajiSemanticColors lerp(ThemeExtension<FajiSemanticColors>? other, double t) {
    if (other is! FajiSemanticColors) return this;
    return FajiSemanticColors(
      success: Color.lerp(success, other.success, t)!,
      warning: Color.lerp(warning, other.warning, t)!,
      error: Color.lerp(error, other.error, t)!,
      disabled: Color.lerp(disabled, other.disabled, t)!,
      disabledSurface: Color.lerp(disabledSurface, other.disabledSurface, t)!,
    );
  }
}

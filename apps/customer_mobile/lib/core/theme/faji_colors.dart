import 'package:flutter/material.dart';

/// Fajify semantic colors extracted from the Figma Make CSS and Flutter demo.
abstract final class FajiColors {
  static const primary = Color(0xFFFA3F38);
  static const focus = primary;

  static const background = Color(0xFFF8F8F8);
  static const surface = Color(0xFFFFFFFF);
  static const foreground = Color(0xFF363437);
  static const ink = Color(0xFF1F1F1F);
  static const textPrimary = ink;
  static const textSecondary = Color(0xFF7F777A);

  static const secondary = Color(0xFFFFF1F0);
  static const secondaryForeground = Color(0xFF514B4E);
  static const mutedSurface = Color(0xFFF7F1F1);
  static const mutedForeground = Color(0xFF7F777A);
  static const accent = Color(0xFFFFB341);
  static const accentForeground = foreground;
  static const border = Color(0xFFEBE5E4);
  static const decorativeRed = secondary;
  static const portalCorner = Color(0xFFFDDCDA);
  static const portalDots = Color(0xFFF5B8B5);

  // Screen-specific surfaces used by the exported authentication sheet.
  static const authField = Color(0xFFF5F5F5);
  static const authSegment = Color(0xFFEDEDED);

  static const success = Color(0xFF16A34A);
  static const warning = Color(0xFFF59E0B);
  static const error = Color(0xFFB42318);
  static const disabled = Color(0xFFB7AFB1);
  static const disabledSurface = Color(0xFFE8E3E3);

  static const darkBackground = Color(0xFF0F0F0F);
  static const darkSurface = Color(0xFF1C1C1C);
  static const darkForeground = Color(0xFFF0F0F0);
  static const darkInk = Color(0xFFF0F0F0);
  static const darkMutedForeground = Color(0xFF888888);
  static const darkBorder = Color(0xFF2A2A2A);
  static const darkMutedSurface = Color(0xFF252525);
  static const darkSecondary = Color(0xFF332321);
  static const darkSuccess = Color(0xFF4ADE80);
  static const darkWarning = Color(0xFFFBBF24);
  static const darkError = Color(0xFFF97066);
  static const darkDisabled = Color(0xFF777174);
  static const darkDisabledSurface = Color(0xFF302C2D);
}

import 'dart:ui' as ui;

import 'package:flutter/material.dart';

import 'business_ui.dart';

/// Keeps the frost and brand lighting in the chrome, outside page content.
class BusinessNavigationBackdrop extends StatelessWidget {
  const BusinessNavigationBackdrop({
    super.key,
    required this.topExtent,
    required this.bottomExtent,
    required this.child,
  });

  final double topExtent;
  final double bottomExtent;
  final Widget child;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final highContrast = MediaQuery.highContrastOf(context);
    final dark = theme.brightness == Brightness.dark;
    final glow = brand.withValues(alpha: dark ? .21 : .22);
    final highlight = (dark ? const Color(0xFFD8CACF) : Colors.white)
        .withValues(alpha: dark ? .10 : .87);
    return Stack(
      fit: StackFit.expand,
      children: [
        ColoredBox(color: theme.scaffoldBackgroundColor),
        if (!highContrast && topExtent > 0)
          Positioned(
            top: 0,
            left: 0,
            right: 0,
            height: topExtent,
            child: IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: LinearGradient(
                    begin: AlignmentDirectional.topStart,
                    end: AlignmentDirectional.bottomEnd,
                    colors: [glow, highlight, Colors.transparent],
                    stops: const [0, .58, 1],
                  ),
                ),
              ),
            ),
          ),
        if (!highContrast && bottomExtent > 0)
          Positioned(
            bottom: 0,
            left: 0,
            right: 0,
            height: bottomExtent,
            child: IgnorePointer(
              child: DecoratedBox(
                decoration: BoxDecoration(
                  gradient: RadialGradient(
                    center: Alignment.bottomCenter,
                    radius: .83,
                    colors: [glow, highlight, Colors.transparent],
                    stops: const [0, .45, 1],
                  ),
                ),
              ),
            ),
          ),
        child,
      ],
    );
  }
}

/// Clips the real backdrop blur to the size of the toolbar or floating dock.
class BusinessNavigationGlass extends StatelessWidget {
  const BusinessNavigationGlass({
    super.key,
    required this.child,
    this.radius = BorderRadius.zero,
    this.topBar = false,
  });

  final Widget child;
  final BorderRadius radius;
  final bool topBar;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tokens = context.businessTokens;
    final dark = theme.brightness == Brightness.dark;
    final highContrast = MediaQuery.highContrastOf(context);
    final wash = tokens.surface.withValues(alpha: dark ? .77 : .82);
    final edge = (dark ? Colors.white : const Color(0xFF705358)).withValues(
      alpha: dark ? .16 : .17,
    );
    final border = BorderSide(
      color: highContrast ? theme.colorScheme.onSurface : edge,
    );
    final surface = DecoratedBox(
      decoration: BoxDecoration(
        color: highContrast ? tokens.surface : null,
        gradient: highContrast
            ? null
            : LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  Color.alphaBlend(
                    Colors.white.withValues(alpha: dark ? .065 : .30),
                    wash,
                  ),
                  wash,
                ],
              ),
        border: topBar ? Border(bottom: border) : Border.fromBorderSide(border),
        borderRadius: topBar ? null : radius,
      ),
      child: child,
    );
    return ClipRRect(
      borderRadius: radius,
      child: highContrast
          ? surface
          : BackdropFilter(
              filter: ui.ImageFilter.blur(sigmaX: 14, sigmaY: 14),
              child: surface,
            ),
    );
  }
}

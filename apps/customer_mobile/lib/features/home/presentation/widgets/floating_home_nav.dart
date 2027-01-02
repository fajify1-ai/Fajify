import 'dart:math' as math;
import 'dart:ui';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_tokens.dart';
import '../../../../core/theme/faji_typography.dart';

class FloatingHomeNav extends StatefulWidget {
  const FloatingHomeNav({
    super.key,
    required this.onNavigation,
    required this.onPlanForMe,
    required this.onBrowsePlans,
    this.currentItem = HomeNavItem.home,
    this.showQuickActions = true,
  });

  final ValueChanged<HomeNavItem> onNavigation;
  final VoidCallback onPlanForMe;
  final VoidCallback onBrowsePlans;
  final HomeNavItem currentItem;
  final bool showQuickActions;

  @override
  State<FloatingHomeNav> createState() => _FloatingHomeNavState();
}

class _FloatingHomeNavState extends State<FloatingHomeNav>
    with SingleTickerProviderStateMixin {
  late final AnimationController _animation = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 200),
  );
  bool _open = false;

  @override
  void dispose() {
    _animation.dispose();
    super.dispose();
  }

  void _toggle() {
    HapticFeedback.lightImpact();
    setState(() => _open = !_open);
    _syncMotion();
    if (_open) {
      _animation.forward();
    } else {
      _animation.reverse();
    }
  }

  void _close() {
    if (!_open) return;
    setState(() => _open = false);
    _syncMotion();
    _animation.reverse();
  }

  void _syncMotion() {
    _animation.duration = MediaQuery.disableAnimationsOf(context)
        ? Duration.zero
        : const Duration(milliseconds: 200);
  }

  void _navigate(VoidCallback callback) {
    if (!_open) return;
    _close();
    callback();
  }

  @override
  Widget build(BuildContext context) {
    final safeBottom = MediaQuery.viewPaddingOf(context).bottom;
    final contentWidth = math.min(430.0, MediaQuery.sizeOf(context).width);
    final fabInset = (contentWidth - math.min(360.0, contentWidth - 48)) / 2;
    final navBottom = safeBottom > 16 ? safeBottom : 16.0;
    final fabBottom = 98.0;
    final quickActionBottom = fabBottom + 72;

    return PopScope<Object?>(
      canPop: !_open,
      onPopInvokedWithResult: (didPop, _) {
        if (!didPop) _close();
      },
      child: SizedBox.expand(
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            if (_open)
              Positioned.fill(
                child: Semantics(
                  label: 'Dismiss plan actions',
                  button: true,
                  child: GestureDetector(
                    behavior: HitTestBehavior.opaque,
                    onTap: _close,
                    child: const ColoredBox(color: Color(0x52000000)),
                  ),
                ),
              ),
            if (widget.showQuickActions) ...[
              _QuickAction(
                bottom: quickActionBottom + 57,
                visible: _open,
                label: 'Plan For Me',
                primary: true,
                onTap: () => _navigate(widget.onPlanForMe),
              ),
              _QuickAction(
                bottom: quickActionBottom,
                visible: _open,
                label: 'Browse Plans',
                primary: false,
                onTap: () => _navigate(widget.onBrowsePlans),
              ),
              Positioned(
                right: fabInset,
                bottom: fabBottom,
                child: Semantics(
                  button: true,
                  label: _open ? 'Close plan actions' : 'Open plan actions',
                  child: Tooltip(
                    message: _open ? 'Close actions' : 'Plan actions',
                    child: Material(
                      color: FajiColors.surface.withValues(alpha: .97),
                      shape: const CircleBorder(),
                      elevation: 8,
                      shadowColor: const Color(0x33000000),
                      child: InkWell(
                        key: const ValueKey('home-plan-actions-toggle'),
                        onTap: _toggle,
                        customBorder: const CircleBorder(),
                        child: SizedBox.square(
                          dimension: 60,
                          child: AnimatedRotation(
                            turns: _open ? .125 : 0,
                            duration: MediaQuery.disableAnimationsOf(context)
                                ? Duration.zero
                                : const Duration(milliseconds: 200),
                            child: const Icon(
                              Icons.add,
                              semanticLabel: 'Plan actions',
                              color: FajiColors.primary,
                              size: 30,
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ],
            Positioned(
              left: 24,
              right: 24,
              bottom: navBottom,
              child: Center(
                child: ConstrainedBox(
                  constraints: const BoxConstraints(maxWidth: 380),
                  child: _NavigationBar(
                    currentItem: widget.currentItem,
                    onTap: (item) {
                      _close();
                      widget.onNavigation(item);
                    },
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _QuickAction extends StatelessWidget {
  const _QuickAction({
    required this.bottom,
    required this.visible,
    required this.label,
    required this.primary,
    required this.onTap,
  });

  final double bottom;
  final bool visible;
  final String label;
  final bool primary;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final duration = MediaQuery.disableAnimationsOf(context)
        ? Duration.zero
        : const Duration(milliseconds: 200);
    final contentWidth = math.min(430.0, MediaQuery.sizeOf(context).width);
    final fabInset = (contentWidth - math.min(360.0, contentWidth - 48)) / 2;
    return Positioned(
      right: fabInset + 4,
      bottom: bottom,
      child: IgnorePointer(
        ignoring: !visible,
        child: AnimatedSlide(
          offset: visible ? Offset.zero : const Offset(0, .18),
          duration: duration,
          curve: Curves.easeOutCubic,
          child: AnimatedOpacity(
            opacity: visible ? 1 : 0,
            duration: duration,
            child: Semantics(
              button: true,
              label: label,
              child: Material(
                color: primary ? FajiColors.primary : FajiColors.surface,
                borderRadius: BorderRadius.circular(FajiRadii.pill),
                elevation: 7,
                child: InkWell(
                  onTap: onTap,
                  borderRadius: BorderRadius.circular(FajiRadii.pill),
                  child: Container(
                    constraints: const BoxConstraints(
                      minWidth: 0,
                      minHeight: 45,
                    ),
                    alignment: Alignment.center,
                    padding: const EdgeInsets.symmetric(horizontal: 20),
                    decoration: BoxDecoration(
                      borderRadius: BorderRadius.circular(FajiRadii.pill),
                      border: primary
                          ? null
                          : Border.all(color: FajiColors.border),
                    ),
                    child: Text(
                      label,
                      style: TextStyle(
                        color: primary ? Colors.white : FajiColors.textPrimary,
                        fontSize: 14,
                        fontWeight: primary ? FontWeight.w900 : FontWeight.w600,
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

enum HomeNavItem { home, wishlist, bookings, profile }

class _NavigationBar extends StatelessWidget {
  const _NavigationBar({required this.currentItem, required this.onTap});

  final HomeNavItem currentItem;
  final ValueChanged<HomeNavItem> onTap;

  static const _items = [
    (HomeNavItem.home, Icons.home_outlined, 'Home'),
    (HomeNavItem.wishlist, Icons.favorite_border_rounded, 'Wishlist'),
    (HomeNavItem.bookings, Icons.confirmation_num_outlined, 'Bookings'),
    (HomeNavItem.profile, Icons.person_outline_rounded, 'Profile'),
  ];

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return ClipRRect(
      borderRadius: BorderRadius.circular(30),
      child: BackdropFilter(
        filter: ImageFilter.blur(sigmaX: 14, sigmaY: 14),
        child: Container(
          key: const ValueKey('home-nav-bar'),
          height: 67,
          padding: const EdgeInsets.fromLTRB(6, 8, 6, 9),
          decoration: BoxDecoration(
            color: (dark ? FajiColors.darkSurface : FajiColors.surface)
                .withValues(alpha: .96),
            borderRadius: BorderRadius.circular(30),
            border: Border.all(
              color: dark
                  ? Colors.white.withValues(alpha: .08)
                  : Colors.white.withValues(alpha: .92),
            ),
            boxShadow: [
              BoxShadow(
                color: Colors.black.withValues(alpha: dark ? .25 : .12),
                blurRadius: 26,
                offset: const Offset(0, 10),
              ),
              BoxShadow(
                color: Colors.black.withValues(alpha: dark ? .16 : .05),
                blurRadius: 10,
                offset: const Offset(0, 4),
              ),
            ],
          ),
          child: Row(
            children: _items.map((item) {
              final selected = item.$1 == currentItem;
              final color = selected
                  ? FajiColors.primary
                  : dark
                  ? FajiColors.darkMutedForeground
                  : const Color(0xFF9A9A9A);
              return Expanded(
                child: Semantics(
                  button: true,
                  selected: selected,
                  label: item.$3,
                  child: InkWell(
                    key: ValueKey('home-nav-${item.$1.name}'),
                    onTap: () => onTap(item.$1),
                    borderRadius: BorderRadius.circular(24),
                    child: SizedBox(
                      height: 48,
                      child: Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          AnimatedContainer(
                            duration: MediaQuery.disableAnimationsOf(context)
                                ? Duration.zero
                                : const Duration(milliseconds: 200),
                            width: 24,
                            height: 24,
                            alignment: Alignment.center,
                            child: Icon(item.$2, size: 24, color: color),
                          ),
                          const SizedBox(height: 2),
                          Flexible(
                            child: FittedBox(
                              fit: BoxFit.scaleDown,
                              child: AnimatedDefaultTextStyle(
                                duration:
                                    MediaQuery.disableAnimationsOf(context)
                                    ? Duration.zero
                                    : const Duration(milliseconds: 200),
                                style: TextStyle(
                                  fontFamily: FajiTypography.bodyFamily,
                                  color: color,
                                  fontSize: 10,
                                  fontWeight: selected
                                      ? FontWeight.w700
                                      : FontWeight.w400,
                                ),
                                child: Text(item.$3, maxLines: 1),
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              );
            }).toList(),
          ),
        ),
      ),
    );
  }
}

import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_tokens.dart';
import '../../../../core/theme/faji_typography.dart';

class AuthSegmentedControl extends StatelessWidget {
  const AuthSegmentedControl({
    super.key,
    required this.registerSelected,
    required this.onChanged,
    this.enabled = true,
  });
  final bool registerSelected;
  final ValueChanged<bool> onChanged;
  final bool enabled;

  @override
  Widget build(BuildContext context) {
    return Container(
      height: FajiSizes.segmentedControlHeight,
      padding: const EdgeInsets.all(4),
      decoration: BoxDecoration(
        color: Theme.of(context).brightness == Brightness.dark
            ? FajiColors.darkMutedSurface
            : FajiColors.authSegment,
        borderRadius: BorderRadius.circular(FajiRadii.segmented),
      ),
      child: Stack(
        children: [
          AnimatedAlign(
            duration: FajiMotion.standard,
            curve: Curves.easeOutCubic,
            alignment: registerSelected
                ? Alignment.centerRight
                : Alignment.centerLeft,
            child: FractionallySizedBox(
              widthFactor: .5,
              heightFactor: 1,
              child: Container(
                decoration: BoxDecoration(
                  color: Theme.of(context).colorScheme.surface,
                  borderRadius: BorderRadius.circular(FajiRadii.tab),
                  boxShadow: const [FajiShadows.tabSelected],
                ),
              ),
            ),
          ),
          Row(
            children: [
              Expanded(
                child: _Tab(
                  label: 'Sign In',
                  selected: !registerSelected,
                  enabled: enabled,
                  onTap: () => onChanged(false),
                ),
              ),
              Expanded(
                child: _Tab(
                  label: 'Register',
                  selected: registerSelected,
                  enabled: enabled,
                  onTap: () => onChanged(true),
                ),
              ),
            ],
          ),
        ],
      ),
    );
  }
}

class _Tab extends StatelessWidget {
  const _Tab({
    required this.label,
    required this.selected,
    required this.enabled,
    required this.onTap,
  });
  final String label;
  final bool selected;
  final bool enabled;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      container: true,
      button: true,
      enabled: enabled,
      selected: selected,
      label: label,
      child: InkWell(
        borderRadius: BorderRadius.circular(FajiRadii.tab),
        onTap: enabled ? onTap : null,
        child: Center(
          child: AnimatedDefaultTextStyle(
            duration: FajiMotion.fast,
            style: TextStyle(
              fontFamily: FajiTypography.bodyFamily,
              color: enabled
                  ? (selected
                        ? FajiColors.primary
                        : Theme.of(context).colorScheme.onSurface
                              .withValues(alpha: .55))
                  : Theme.of(context).disabledColor,
              fontWeight: FontWeight.w600,
              fontSize: 13,
            ),
            child: Text(label),
          ),
        ),
      ),
    );
  }
}

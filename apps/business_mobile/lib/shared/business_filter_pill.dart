import 'package:flutter/material.dart';

import 'business_ui.dart';

/// An inbox or list filter. Red means selected here, never an item status.
class BusinessFilterPill extends StatelessWidget {
  const BusinessFilterPill({
    super.key,
    required this.label,
    required this.selected,
    required this.onPressed,
    this.count,
  });

  final String label;
  final bool selected;
  final VoidCallback? onPressed;
  final int? count;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tokens = context.businessTokens;
    final red = theme.brightness == Brightness.dark
        ? const Color(0xFFFF908B)
        : const Color(0xFFA82222);
    final foreground = selected ? red : theme.colorScheme.onSurfaceVariant;
    return ChoiceChip(
      label: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(label),
          if (count != null) ...[
            const SizedBox(width: 6),
            DecoratedBox(
              decoration: ShapeDecoration(
                shape: const StadiumBorder(),
                color: selected
                    ? red.withValues(alpha: .12)
                    : theme.colorScheme.surfaceContainerHighest,
              ),
              child: Padding(
                padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 2),
                child: Text('$count'),
              ),
            ),
          ],
        ],
      ),
      selected: selected,
      onSelected: onPressed == null ? null : (_) => onPressed!(),
      showCheckmark: false,
      backgroundColor: tokens.unselectedSegmentSurface,
      selectedColor: tokens.bookedDaySurface,
      disabledColor: selected ? tokens.bookedDaySurface : tokens.surface,
      surfaceTintColor: Colors.transparent,
      side: BorderSide(color: selected ? tokens.scanBorder : tokens.border),
      shape: const StadiumBorder(),
      visualDensity: VisualDensity.standard,
      materialTapTargetSize: MaterialTapTargetSize.padded,
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      labelPadding: const EdgeInsets.symmetric(horizontal: 4),
      labelStyle: theme.textTheme.labelMedium?.copyWith(
        color: foreground,
        fontWeight: selected ? FontWeight.w700 : FontWeight.w600,
      ),
    );
  }
}

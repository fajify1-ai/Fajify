import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_tokens.dart';

class FajiRoleCard extends StatefulWidget {
  const FajiRoleCard({
    super.key,
    required this.icon,
    required this.label,
    required this.onTap,
    required this.semanticLabel,
    this.detail,
  });

  final IconData icon;
  final String label;
  final VoidCallback onTap;
  final String semanticLabel;
  final String? detail;

  @override
  State<FajiRoleCard> createState() => _FajiRoleCardState();
}

class _FajiRoleCardState extends State<FajiRoleCard> {
  bool _pressed = false;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: widget.semanticLabel,
    child: AnimatedScale(
      scale: _pressed && !MediaQuery.disableAnimationsOf(context) ? .98 : 1,
      duration: MediaQuery.disableAnimationsOf(context)
          ? Duration.zero
          : FajiMotion.fast,
      child: Material(
        color: Colors.transparent,
        borderRadius: BorderRadius.circular(FajiRadii.button),
        child: InkWell(
          borderRadius: BorderRadius.circular(FajiRadii.button),
          onTap: widget.onTap,
          onHighlightChanged: (value) => setState(() => _pressed = value),
          child: Container(
            constraints: const BoxConstraints(minHeight: 96),
            padding: const EdgeInsets.symmetric(
              horizontal: FajiSpace.xs,
              vertical: FajiSpace.sm,
            ),
            decoration: BoxDecoration(
              border: Border.all(
                color: _pressed
                    ? FajiColors.primary.withValues(alpha: .7)
                    : FajiColors.border,
                width: 1.5,
              ),
              borderRadius: BorderRadius.circular(FajiRadii.button),
            ),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Icon(widget.icon, color: FajiColors.primary, size: 23),
                const SizedBox(height: FajiSpace.xxs),
                Text(
                  widget.label,
                  textAlign: TextAlign.center,
                  style: const TextStyle(
                    color: FajiColors.ink,
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                if (widget.detail != null) ...[
                  const SizedBox(height: 2),
                  Text(
                    widget.detail!,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: FajiColors.mutedForeground,
                      fontSize: 10,
                      height: 1.2,
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

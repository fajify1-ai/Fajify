import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_theme.dart';
import '../../../../core/theme/faji_tokens.dart';
import 'auth_loading_indicator.dart';

class AuthPrimaryButton extends StatefulWidget {
  const AuthPrimaryButton({
    super.key,
    required this.label,
    required this.onTap,
    this.busy = false,
    this.enabled = true,
  }) : _recovery = false;

  /// Retains recovery's existing flat, 62px FilledButton design.
  const AuthPrimaryButton.recovery({
    super.key,
    required this.label,
    required this.onTap,
    this.busy = false,
    this.enabled = true,
  }) : _recovery = true;

  final String label;
  final VoidCallback onTap;
  final bool busy;
  final bool enabled;
  final bool _recovery;

  @override
  State<AuthPrimaryButton> createState() => _AuthPrimaryButtonState();
}

class _AuthPrimaryButtonState extends State<AuthPrimaryButton> {
  bool pressed = false;
  bool focused = false;

  Widget _content(BuildContext context) => widget.busy
      ? AuthLoadingIndicator(
          size: 22,
          strokeWidth: widget._recovery ? 2 : 2.5,
          color: Colors.white,
          label: widget.label,
        )
      : Text(
          widget.label,
          style: widget._recovery
              ? null
              : TextStyle(
                  color: widget.enabled
                      ? Theme.of(context).colorScheme.onPrimary
                      : Theme.of(context).disabledColor,
                  fontSize: 15,
                  fontWeight: FontWeight.w700,
                ),
        );

  @override
  Widget build(BuildContext context) {
    final semanticColors = Theme.of(context).extension<FajiSemanticColors>();
    final disabledSurface =
        semanticColors?.disabledSurface ?? FajiColors.disabledSurface;
    if (widget._recovery) {
      return SizedBox(
        width: double.infinity,
        height: 62,
        child: FilledButton(
          onPressed: widget.busy || !widget.enabled ? null : widget.onTap,
          style:
              FilledButton.styleFrom(
                backgroundColor: Theme.of(context).colorScheme.primary,
                disabledBackgroundColor: disabledSurface,
                disabledForegroundColor:
                    semanticColors?.disabled ?? FajiColors.disabled,
                side: const BorderSide(color: Colors.transparent, width: 2),
                shape: RoundedRectangleBorder(
                  borderRadius: BorderRadius.circular(FajiRadii.button),
                ),
              ).copyWith(
                side: WidgetStateProperty.resolveWith(
                  (states) => states.contains(WidgetState.focused)
                      ? const BorderSide(color: FajiColors.focus, width: 2)
                      : const BorderSide(color: Colors.transparent, width: 2),
                ),
              ),
          child: _content(context),
        ),
      );
    }
    return Semantics(
      button: true,
      enabled: widget.enabled && !widget.busy,
      child: AnimatedScale(
        scale: pressed ? .98 : 1,
        duration: MediaQuery.of(context).disableAnimations
            ? Duration.zero
            : FajiMotion.fast,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(FajiRadii.button),
            boxShadow: widget.enabled
                ? const [FajiShadows.authPrimary]
                : const [],
          ),
          child: Material(
            color: widget.enabled
                ? Theme.of(context).colorScheme.primary
                : disabledSurface,
            elevation: 0,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(FajiRadii.button),
              side: BorderSide(
                color: focused
                    ? Theme.of(context).colorScheme.primary
                    : Colors.transparent,
                width: 2,
              ),
            ),
            child: InkWell(
              borderRadius: BorderRadius.circular(FajiRadii.button),
              onTap: widget.busy || !widget.enabled ? null : widget.onTap,
              focusColor: Theme.of(context).colorScheme.primary
                  .withValues(alpha: .12),
              onFocusChange: (value) => setState(() => focused = value),
              onHighlightChanged: (value) => setState(() => pressed = value),
              child: SizedBox(
                height: FajiSizes.authButtonHeight,
                child: Center(child: _content(context)),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_tokens.dart';

class FajiAuthTextField extends StatelessWidget {
  const FajiAuthTextField({
    super.key,
    required this.controller,
    required this.hint,
    this.keyboardType,
    this.textInputAction,
    this.prefixText,
    this.suffixIcon,
    this.onTap,
    this.readOnly = false,
    this.enabled = true,
    this.obscureText = false,
    this.validator,
    this.onChanged,
    this.autofillHints,
    this.recoveryAppearance = false,
    this.onFieldSubmitted,
  });

  final TextEditingController controller;
  final String hint;
  final TextInputType? keyboardType;
  final TextInputAction? textInputAction;
  final String? prefixText;
  final Widget? suffixIcon;
  final VoidCallback? onTap;
  final bool readOnly;
  final bool enabled;
  final bool obscureText;
  final String? Function(String?)? validator;
  final ValueChanged<String>? onChanged;
  final Iterable<String>? autofillHints;

  /// Existing recovery field uses theme padding/focus borders and text size.
  final bool recoveryAppearance;
  final ValueChanged<String>? onFieldSubmitted;

  @override
  Widget build(BuildContext context) {
    final borderColor = Theme.of(context).colorScheme.outline;
    return TextFormField(
      controller: controller,
      keyboardType: keyboardType,
      textInputAction: textInputAction,
      enabled: enabled,
      readOnly: readOnly,
      obscureText: obscureText,
      autofillHints: autofillHints,
      onTap: onTap,
      onFieldSubmitted: (_) {
        if (textInputAction == TextInputAction.next) {
          FocusScope.of(context).nextFocus();
        } else {
          onFieldSubmitted?.call(controller.text);
        }
      },
      validator: validator,
      onChanged: onChanged,
      cursorColor: FajiColors.focus,
      style: TextStyle(
        color: Theme.of(context).colorScheme.onSurface,
        fontSize: recoveryAppearance ? null : 14,
      ),
      decoration: InputDecoration(
        hintText: hint,
        prefixText: prefixText,
        prefixStyle: TextStyle(
          color: Theme.of(context).brightness == Brightness.dark
              ? FajiColors.darkMutedForeground
              : FajiColors.textSecondary,
          fontSize: 16,
        ),
        suffixIcon: suffixIcon,
        hintStyle: TextStyle(
          color: Theme.of(context).brightness == Brightness.dark
              ? FajiColors.darkMutedForeground
              : FajiColors.textSecondary,
        ),
        filled: true,
        fillColor: recoveryAppearance
            ? const Color(0xFFF4F4F4)
            : Theme.of(context).brightness == Brightness.dark
            ? FajiColors.darkMutedSurface
            : FajiColors.authField,
        contentPadding: recoveryAppearance ? null : FajiInsets.field,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(recoveryAppearance ? 16 : 13),
          borderSide: BorderSide(color: borderColor),
        ),
        enabledBorder: recoveryAppearance
            ? null
            : OutlineInputBorder(
                borderRadius: BorderRadius.circular(13),
                borderSide: BorderSide(color: borderColor),
              ),
        focusedBorder: recoveryAppearance
            ? null
            : OutlineInputBorder(
                borderRadius: BorderRadius.circular(13),
                borderSide: const BorderSide(
                  color: FajiColors.focus,
                  width: 1.5,
                ),
              ),
      ),
    );
  }
}

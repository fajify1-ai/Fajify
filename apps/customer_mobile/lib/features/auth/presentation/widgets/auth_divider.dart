import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_tokens.dart';

class AuthDivider extends StatelessWidget {
  const AuthDivider({super.key});
  @override
  Widget build(BuildContext context) {
    final muted = Theme.of(context).brightness == Brightness.dark
        ? FajiColors.darkMutedForeground
        : FajiColors.textSecondary;
    return Row(
    children: [
      const Expanded(child: Divider(color: FajiColors.border, height: 1)),
      Padding(
        padding: const EdgeInsets.symmetric(horizontal: FajiSpace.md),
        child: Text(
          'or',
          style: TextStyle(color: muted, fontSize: 11),
        ),
      ),
      const Expanded(child: Divider(color: FajiColors.border, height: 1)),
    ],
    );
  }
}

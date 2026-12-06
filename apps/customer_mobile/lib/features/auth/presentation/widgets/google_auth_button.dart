import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';

class GoogleAuthButton extends StatelessWidget {
  const GoogleAuthButton({super.key});

  @override
  Widget build(BuildContext context) {
    final isDark = Theme.of(context).brightness == Brightness.dark;
    return Column(
      children: [
        Semantics(
          button: true,
          enabled: false,
          label: 'Continue with Google. Google sign-in is not available yet.',
          child: ExcludeSemantics(
            child: Opacity(
              opacity: .58,
              child: Material(
                color: isDark
                    ? FajiColors.darkMutedSurface
                    : FajiColors.authField,
                borderRadius: BorderRadius.circular(16),
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: isDark ? FajiColors.darkBorder : FajiColors.border,
                    ),
                  ),
                  child: InkWell(
                    borderRadius: BorderRadius.circular(16),
                    onTap: null,
                    child: SizedBox(
                      height: 52,
                      child: Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          const Text(
                            'G',
                            style: TextStyle(
                              color: Color(0xFF4285F4),
                              fontSize: 23,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          const SizedBox(width: 16),
                          Flexible(
                            child: Text(
                              'Continue with Google',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: TextStyle(
                                color: Theme.of(context).colorScheme.onSurface,
                                fontSize: 14,
                                fontWeight: FontWeight.w400,
                              ),
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ),
        const SizedBox(height: 6),
        Text(
          'Google sign-in is not available yet.',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: isDark
                ? FajiColors.darkMutedForeground
                : FajiColors.textSecondary,
            fontSize: 11,
          ),
        ),
      ],
    );
  }
}

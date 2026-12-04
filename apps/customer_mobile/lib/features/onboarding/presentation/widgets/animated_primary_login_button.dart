import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_tokens.dart';

class AnimatedPrimaryLoginButton extends StatefulWidget {
  const AnimatedPrimaryLoginButton({super.key, required this.onTap});
  final VoidCallback onTap;
  @override
  State<AnimatedPrimaryLoginButton> createState() =>
      _AnimatedPrimaryLoginButtonState();
}

class _AnimatedPrimaryLoginButtonState
    extends State<AnimatedPrimaryLoginButton> {
  bool _pressed = false;
  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: 'Login as a Faji user',
    child: AnimatedScale(
      scale: _pressed && !MediaQuery.disableAnimationsOf(context) ? .98 : 1,
      duration: MediaQuery.disableAnimationsOf(context)
          ? Duration.zero
          : FajiMotion.fast,
      child: Container(
        decoration: BoxDecoration(
          borderRadius: BorderRadius.circular(18),
          boxShadow: const [FajiShadows.authPrimary],
        ),
        child: Material(
          color: FajiColors.primary,
          borderRadius: BorderRadius.circular(18),
          child: InkWell(
            borderRadius: BorderRadius.circular(18),
            onTap: widget.onTap,
            onHighlightChanged: (v) => setState(() => _pressed = v),
            child: ConstrainedBox(
              constraints: const BoxConstraints(minHeight: 62),
              child: IconTheme.merge(
                data: const IconThemeData(color: Colors.white),
                child: const Padding(
                  padding: EdgeInsets.symmetric(horizontal: 20),
                  child: Row(
                    children: [
                      Icon(Icons.person_outline_rounded, size: 23),
                      SizedBox(width: 14),
                      Expanded(
                        child: Text(
                          'Login as a user',
                          style: TextStyle(
                            color: Colors.white,
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      Icon(Icons.chevron_right_rounded, size: 25),
                    ],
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

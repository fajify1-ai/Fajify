import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_tokens.dart';
import '../../../../core/theme/faji_typography.dart';
import '../../../../main.dart';

/// Optional introduction, deliberately kept out of the automatic startup flow.
class OnboardingScreen extends StatelessWidget {
  const OnboardingScreen({super.key});

  static const _tags = ['Restaurants', 'Parks', 'Events'];

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: const Color(0xFF140A06),
    body: Stack(
      fit: StackFit.expand,
      children: [
        Image.asset(
          'assets/home_images/photo-1529156069898-49953e39b3ac.jpg',
          fit: BoxFit.cover,
          semanticLabel: 'Couple sharing an evening together outdoors',
        ),
        const DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [
                Color(0x73200F09),
                Colors.transparent,
                Color(0xD9140A06),
                Color(0xF7140A06),
              ],
              stops: [0, .3, .73, 1],
            ),
          ),
        ),
        Center(
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 430),
            child: SafeArea(
              child: Column(
                children: [
                  Align(
                    alignment: Alignment.centerLeft,
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(
                        FajiSpace.xl,
                        FajiSpace.lg,
                        FajiSpace.xl,
                        0,
                      ),
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: FajiSpace.md,
                          vertical: FajiSpace.xs,
                        ),
                        decoration: BoxDecoration(
                          color: Colors.white.withValues(alpha: .14),
                          borderRadius: BorderRadius.circular(FajiRadii.pill),
                          border: Border.all(
                            color: Colors.white.withValues(alpha: .24),
                          ),
                        ),
                        child: const Text(
                          'fajify',
                          style: TextStyle(
                            color: Colors.white,
                            fontFamily: FajiTypography.headingFamily,
                            fontSize: 16,
                            fontWeight: FontWeight.w700,
                            letterSpacing: .2,
                          ),
                        ),
                      ),
                    ),
                  ),
                  const Spacer(),
                  Flexible(
                    child: SingleChildScrollView(
                      padding: const EdgeInsets.fromLTRB(
                        FajiSpace.xl,
                        FajiSpace.md,
                        FajiSpace.xl,
                        FajiSpace.xl,
                      ),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Wrap(
                            spacing: FajiSpace.xs,
                            runSpacing: FajiSpace.xs,
                            children: _tags
                                .map((tag) => _OnboardingTag(label: tag))
                                .toList(),
                          ),
                          const SizedBox(height: FajiSpace.md),
                          Text(
                            'Your Dream Date\nStarts Here',
                            style: TextStyle(
                              color: Colors.white,
                              fontFamily: FajiTypography.headingFamily,
                              fontSize: 36,
                              fontWeight: FontWeight.w700,
                              height: 1.13,
                              letterSpacing: -.4,
                            ),
                          ),
                          const SizedBox(height: FajiSpace.sm),
                          const Text(
                            'Discover handpicked restaurants, venues, and experiences — designed for unforgettable moments together.',
                            style: TextStyle(
                              color: Color(0xD9FFFFFF),
                              fontSize: 15,
                              height: 1.6,
                            ),
                          ),
                          const SizedBox(height: FajiSpace.xl),
                          _OnboardingButton(
                            label: 'Plan Your Perfect Date',
                            onPressed: () => Navigator.of(context)
                                .pushReplacementNamed(FajiRoutes.roleSelection),
                          ),
                          const SizedBox(height: FajiSpace.md),
                          Center(
                            child: Wrap(
                              crossAxisAlignment: WrapCrossAlignment.center,
                              children: [
                                const Text(
                                  'Already have an account? ',
                                  style: TextStyle(
                                    color: Color(0x99FFFFFF),
                                    fontSize: 13,
                                  ),
                                ),
                                TextButton(
                                  onPressed: () => Navigator.of(
                                    context,
                                  ).pushReplacementNamed(FajiRoutes.userLogin),
                                  style: TextButton.styleFrom(
                                    minimumSize: const Size(48, 48),
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: FajiSpace.xs,
                                    ),
                                    foregroundColor: Colors.white,
                                    textStyle: const TextStyle(
                                      fontFamily: FajiTypography.bodyFamily,
                                      fontWeight: FontWeight.w700,
                                      fontSize: 13,
                                    ),
                                  ),
                                  child: const Text('Sign in', style: TextStyle(
                                    fontFamily: FajiTypography.bodyFamily,
                                    fontWeight: FontWeight.w700,
                                    fontSize: 13,
                                    color: Colors.white,
                                  )),
                                ),
                              ],
                            ),
                          ),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
      ],
    ),
  );
}

class _OnboardingTag extends StatelessWidget {
  const _OnboardingTag({required this.label});

  final String label;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: FajiSpace.sm, vertical: 5),
    decoration: BoxDecoration(
      color: Colors.white.withValues(alpha: .13),
      border: Border.all(color: Colors.white.withValues(alpha: .2)),
      borderRadius: BorderRadius.circular(FajiRadii.pill),
    ),
    child: Text(
      label,
      style: const TextStyle(
        color: Color(0xE6FFFFFF),
        fontSize: 11,
        fontWeight: FontWeight.w600,
      ),
    ),
  );
}

class _OnboardingButton extends StatelessWidget {
  const _OnboardingButton({required this.label, required this.onPressed});

  final String label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    label: label,
    child: Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(FajiRadii.pill),
      elevation: 6,
      shadowColor: Colors.black.withValues(alpha: .25),
      child: InkWell(
        onTap: onPressed,
        borderRadius: BorderRadius.circular(FajiRadii.pill),
        child: ConstrainedBox(
          constraints: const BoxConstraints(minHeight: 56),
          child: Padding(
            padding: const EdgeInsets.symmetric(horizontal: FajiSpace.md),
            child: Row(
              mainAxisAlignment: MainAxisAlignment.center,
              children: [
                Flexible(
                  child: Text(
                    label,
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: FajiColors.ink,
                      fontSize: 16,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                ),
                const SizedBox(width: FajiSpace.xs),
                const Icon(Icons.arrow_forward_rounded, color: FajiColors.ink),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

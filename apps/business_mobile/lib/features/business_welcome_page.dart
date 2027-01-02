import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../shared/business_language.dart';
import '../shared/business_ui.dart';

/// Public Business landing. Existing routes own sign-in, registration, and
/// session restoration; the entry screen only offers those destinations.
class WelcomePage extends StatelessWidget {
  const WelcomePage({super.key, this.onExit});

  final VoidCallback? onExit;

  @override
  Widget build(BuildContext context) {
    final tokens = context.businessTokens;
    return Scaffold(
      backgroundColor: tokens.background,
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, limits) {
            final compact = limits.maxWidth < 360;
            final roomy = limits.maxWidth >= 640;
            final split =
                limits.maxWidth >= 800 &&
                limits.maxWidth > limits.maxHeight &&
                MediaQuery.textScalerOf(context).scale(16) <= 24;
            final padding = EdgeInsets.symmetric(
              horizontal: compact ? 16 : (roomy ? 32 : 22),
              vertical: limits.maxHeight < 590 ? 16 : 28,
            );
            final hero = _WelcomeHero(compact: compact, roomy: roomy);
            final actions = _WelcomeActions(onExit: onExit);
            return SingleChildScrollView(
              key: const ValueKey('business-welcome-scroll'),
              padding: padding,
              child: ConstrainedBox(
                constraints: BoxConstraints(
                  minHeight: math.max(0.0, limits.maxHeight - padding.vertical),
                ),
                child: Center(
                  child: ConstrainedBox(
                    constraints: BoxConstraints(maxWidth: split ? 1000 : 640),
                    child: split
                        ? Row(
                            key: const ValueKey('business-welcome-split'),
                            children: [
                              Expanded(flex: 6, child: hero),
                              const SizedBox(width: 20),
                              Expanded(flex: 4, child: actions),
                            ],
                          )
                        : Column(
                            key: const ValueKey('business-welcome-stacked'),
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              hero,
                              const SizedBox(height: 14),
                              actions,
                            ],
                          ),
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }
}

class _WelcomeHero extends StatelessWidget {
  const _WelcomeHero({required this.compact, required this.roomy});

  final bool compact;
  final bool roomy;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tokens = context.businessTokens;
    final bright = theme.brightness == Brightness.light;
    final foreground = theme.colorScheme.onSurface;
    final accent = tokens.statusInk(brand);
    final wordmarkSize = compact ? 18.0 : 21.0;
    return Container(
      key: const ValueKey('business-welcome-hero'),
      padding: EdgeInsets.all(compact ? 18 : (roomy ? 32 : 24)),
      decoration: BoxDecoration(
        border: Border.all(color: tokens.border),
        borderRadius: BorderRadius.circular(24),
        gradient: LinearGradient(
          begin: Alignment.topRight,
          end: Alignment.bottomLeft,
          colors: [
            Color.alphaBlend(
              brand.withValues(alpha: bright ? .07 : .12),
              tokens.surface,
            ),
            tokens.surface,
            tokens.surface,
          ],
          stops: const [0, .69, 1],
        ),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(13),
                child: Image.asset(
                  'scripts/business_launcher_source.webp',
                  package: EmbeddedBusinessAssets.packageOf(context),
                  width: compact ? 42 : 48,
                  height: compact ? 42 : 48,
                  excludeFromSemantics: true,
                ),
              ),
              const SizedBox(width: 12),
              Flexible(
                child: Text(
                  'Fajify Business',
                  style: theme.textTheme.titleLarge?.copyWith(
                    fontSize: wordmarkSize,
                    fontWeight: FontWeight.w700,
                    color: foreground,
                  ),
                ),
              ),
            ],
          ),
          SizedBox(height: compact ? 22 : 28),
          Semantics(
            header: true,
            child: Text(
              context.businessText('Manage your business on Fajify.'),
              style: theme.textTheme.headlineMedium?.copyWith(
                color: foreground,
                fontSize: compact ? 29 : (roomy ? 42 : 34),
                fontWeight: FontWeight.w700,
                height: 1.12,
                letterSpacing: -.7,
              ),
            ),
          ),
          const SizedBox(height: 13),
          Text(
            context.businessText(
              'Manage bookings, track orders, and scan event tickets from your phone.',
            ),
            style: theme.textTheme.bodyMedium?.copyWith(
              color: tokens.mutedText,
              fontSize: roomy ? 16 : 14,
              height: 1.55,
            ),
          ),
          const SizedBox(height: 22),
          ExcludeSemantics(
            child: Container(
              height: 3,
              width: 36,
              decoration: BoxDecoration(
                color: accent,
                borderRadius: BorderRadius.circular(4),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _WelcomeActions extends StatelessWidget {
  const _WelcomeActions({required this.onExit});

  final VoidCallback? onExit;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tokens = context.businessTokens;
    final foreground = theme.colorScheme.onSurface;
    final base = ButtonStyle(
      minimumSize: const WidgetStatePropertyAll(Size(0, 54)),
      padding: const WidgetStatePropertyAll(
        EdgeInsets.symmetric(horizontal: 14, vertical: 13),
      ),
      shape: WidgetStatePropertyAll(
        RoundedRectangleBorder(borderRadius: BorderRadius.circular(13)),
      ),
      textStyle: WidgetStatePropertyAll(
        theme.textTheme.labelLarge?.copyWith(fontWeight: FontWeight.w700),
      ),
    );
    return Container(
      key: const ValueKey('business-welcome-actions'),
      padding: const EdgeInsets.all(16),
      decoration: BoxDecoration(
        color: tokens.surface,
        border: Border.all(color: tokens.border),
        borderRadius: BorderRadius.circular(24),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Padding(
            padding: const EdgeInsets.fromLTRB(3, 2, 3, 14),
            child: Text(
              context.businessText('Get started'),
              style: theme.textTheme.titleLarge?.copyWith(
                fontWeight: FontWeight.w700,
                color: foreground,
              ),
            ),
          ),
          FilledButton(
            key: const ValueKey('business-welcome-sign-in'),
            style: base.copyWith(
              backgroundColor: const WidgetStatePropertyAll(Color(0xFFC92D29)),
              foregroundColor: const WidgetStatePropertyAll(Colors.white),
            ),
            onPressed: () => context.push<void>('/login'),
            child: _WelcomeActionLabel(
              icon: Icons.person_outline_rounded,
              label: context.businessText('Sign in'),
            ),
          ),
          const SizedBox(height: 9),
          OutlinedButton(
            key: const ValueKey('business-welcome-register'),
            style: base.copyWith(
              backgroundColor: WidgetStatePropertyAll(tokens.statTileSurface),
              foregroundColor: WidgetStatePropertyAll(foreground),
              side: WidgetStatePropertyAll(BorderSide(color: tokens.border)),
            ),
            onPressed: () => context.push<void>('/register'),
            child: _WelcomeActionLabel(
              icon: Icons.storefront_outlined,
              label: context.businessText('Register your business'),
            ),
          ),
          if (onExit != null) ...[
            const SizedBox(height: 8),
            TextButton(
              onPressed: onExit,
              child: const Text('Back to role selection'),
            ),
          ],
        ],
      ),
    );
  }
}

class _WelcomeActionLabel extends StatelessWidget {
  const _WelcomeActionLabel({required this.icon, required this.label});

  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) {
    final showArrow = MediaQuery.textScalerOf(context).scale(16) <= 24;
    return Row(
      children: [
        ExcludeSemantics(child: Icon(icon, size: 20)),
        const SizedBox(width: 11),
        Expanded(child: Text(label)),
        if (showArrow) ...[
          const SizedBox(width: 6),
          const ExcludeSemantics(child: Icon(Icons.chevron_right, size: 20)),
        ],
      ],
    );
  }
}

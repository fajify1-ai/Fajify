import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_tokens.dart';
import '../../../../main.dart';
import '../../../auth/domain/auth_session.dart';
import '../../../auth/presentation/auth_scope.dart';
import '../../../auth/presentation/widgets/auth_status_view.dart';
import '../widgets/animated_primary_login_button.dart';
import '../widgets/faji_brand_lockup.dart';
import '../widgets/faji_role_card.dart';

class RoleSelectionScreen extends StatefulWidget {
  const RoleSelectionScreen({super.key});

  @override
  State<RoleSelectionScreen> createState() => _RoleSelectionScreenState();
}

class _RoleSelectionScreenState extends State<RoleSelectionScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller = AnimationController(
    vsync: this,
    duration: FajiMotion.enter,
  );
  bool _started = false;

  Animation<double> _fade(double begin, double end) => CurvedAnimation(
    parent: _controller,
    curve: Interval(begin, end, curve: Curves.easeOutCubic),
  );

  Animation<Offset> _slide(double begin, double end) => Tween<Offset>(
    begin: const Offset(0, .04),
    end: Offset.zero,
  ).animate(_fade(begin, end));

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (MediaQuery.disableAnimationsOf(context)) {
      _controller.value = 1;
    } else {
      _controller.forward();
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  void _go(String route) {
    HapticFeedback.lightImpact();
    Navigator.of(context).pushNamed(route);
  }

  @override
  Widget build(BuildContext context) {
    final auth = context
        .dependOnInheritedWidgetOfExactType<AuthScope>()
        ?.notifier;
    final authState = auth?.state ?? const AuthState(AuthStatus.signedOut);
    final isCurrentRoute = ModalRoute.of(context)?.isCurrent ?? true;
    return Scaffold(
      backgroundColor: FajiColors.surface,
      body: LayoutBuilder(
        builder: (context, screenConstraints) => Stack(
          fit: StackFit.expand,
          children: [
            const ColoredBox(color: FajiColors.surface),
            const _TopDecoration(),
            Positioned(
              left: 18,
              top: (screenConstraints.maxHeight * .294).clamp(140.0, 248.0).toDouble(),
              child: const ExcludeSemantics(child: _DotPattern()),
            ),
            SafeArea(
              child: LayoutBuilder(
                builder: (context, constraints) {
                  final sheetMaxHeight = constraints.maxHeight * .66;
                  return Column(
                    children: [
                      Expanded(
                        child: FadeTransition(
                          opacity: _fade(.08, .62),
                          child: SlideTransition(
                            position: _slide(.08, .62),
                            child: LayoutBuilder(
                              builder: (context, brandConstraints) => SingleChildScrollView(
                                child: ConstrainedBox(
                                  constraints: BoxConstraints(minHeight: brandConstraints.maxHeight),
                                  child: Center(
                                    child: Padding(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: FajiSpace.xl,
                                        vertical: FajiSpace.md,
                                      ),
                                      child: Column(
                                        mainAxisSize: MainAxisSize.min,
                                        children: [
                                          const FajiBrandLockup(markSize: 110, fontSize: 60),
                                          const SizedBox(height: FajiSpace.xs),
                                          Text.rich(
                                            TextSpan(
                                              text: 'Plan. Book. Enjoy',
                                              children: [
                                                TextSpan(
                                                  text: '.',
                                                  style: TextStyle(
                                                    color: FajiColors.primary,
                                                    fontFamily: Theme.of(context)
                                                        .textTheme
                                                        .headlineSmall
                                                        ?.fontFamily,
                                                  ),
                                                ),
                                              ],
                                            ),
                                            textAlign: TextAlign.center,
                                            style: Theme.of(context)
                                                .textTheme
                                                .headlineSmall
                                                ?.copyWith(
                                                  color: FajiColors.ink,
                                                  fontFamily: 'Montserrat',
                                                  fontSize: 22,
                                                  fontWeight: FontWeight.w700,
                                                  letterSpacing: -.44,
                                                ),
                                          ),
                                          const SizedBox(height: FajiSpace.xs),
                                          const Text(
                                            'Everything you need to make every\nmoment unforgettable.',
                                            textAlign: TextAlign.center,
                                            style: TextStyle(
                                              color: FajiColors.mutedForeground,
                                              fontSize: 13,
                                              height: 1.45,
                                            ),
                                          ),
                                          if (isCurrentRoute &&
                                              (authState.failure != null ||
                                                  authState.status ==
                                                      AuthStatus.signingOut ||
                                                  authState.status ==
                                                      AuthStatus.expired ||
                                                  authState.status ==
                                                      AuthStatus.accessDenied ||
                                                  authState.status ==
                                                      AuthStatus.logoutUnconfirmed)) ...[
                                            const SizedBox(height: FajiSpace.md),
                                            AuthStatusView(
                                              state: authState,
                                              onRetrySecureLogout: () {
                                                auth?.signOut();
                                              },
                                            ),
                                          ],
                                          const SizedBox(height: FajiSpace.md),
                                          Container(
                                            width: 40,
                                            height: 3,
                                            decoration: BoxDecoration(
                                              color: FajiColors.primary,
                                              borderRadius: BorderRadius.circular(
                                                FajiRadii.pill,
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
                      ),
                      ConstrainedBox(
                        constraints: BoxConstraints(maxHeight: sheetMaxHeight),
                        child: Align(
                          alignment: Alignment.bottomCenter,
                          heightFactor: 1,
                          child: ConstrainedBox(
                            constraints: const BoxConstraints(maxWidth: 430),
                            child: _BottomSheet(
                              fade: _fade(.28, .92),
                              slide: _slide(.28, .92),
                              onNavigate: _go,
                            ),
                          ),
                        ),
                      ),
                    ],
                  );
                },
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _TopDecoration extends StatelessWidget {
  const _TopDecoration();

  @override
  Widget build(BuildContext context) => Positioned(
    top: 0,
    right: 0,
    width: 170,
    height: 170,
    child: const DecoratedBox(
      decoration: BoxDecoration(
        color: FajiColors.portalCorner,
        borderRadius: BorderRadius.only(bottomLeft: Radius.circular(120)),
      ),
    ),
  );
}

class _DotPattern extends StatelessWidget {
  const _DotPattern();

  @override
  Widget build(BuildContext context) => Column(
    children: List.generate(
      5,
      (_) => Row(
        children: List.generate(
          3,
          (_) => Container(
            width: 5,
            height: 5,
            margin: const EdgeInsets.only(right: 9, bottom: 9),
            decoration: const BoxDecoration(
              color: FajiColors.portalDots,
              shape: BoxShape.circle,
            ),
          ),
        ),
      ),
    ),
  );
}

class _BottomSheet extends StatelessWidget {
  const _BottomSheet({
    required this.fade,
    required this.slide,
    required this.onNavigate,
  });

  final Animation<double> fade;
  final Animation<Offset> slide;
  final void Function(String route) onNavigate;

  @override
  Widget build(BuildContext context) => FadeTransition(
    opacity: fade,
    child: SlideTransition(
      position: slide,
      child: Material(
        color: FajiColors.surface,
        elevation: 10,
        shadowColor: Colors.black.withValues(alpha: .08),
        borderRadius: const BorderRadius.vertical(
          top: Radius.circular(FajiRadii.sheet + 2),
        ),
        clipBehavior: Clip.antiAlias,
        child: SingleChildScrollView(
          padding: const EdgeInsets.fromLTRB(
            FajiSpace.lg,
            28,
            FajiSpace.lg,
            40,
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              AnimatedPrimaryLoginButton(
                onTap: () => onNavigate(FajiRoutes.userLogin),
              ),
              const SizedBox(height: FajiSpace.md),
              const Row(
                children: [
                  Expanded(child: Divider(color: FajiColors.border)),
                  Padding(
                    padding: EdgeInsets.symmetric(horizontal: FajiSpace.md),
                    child: Text(
                      'or',
                      style: TextStyle(
                        color: FajiColors.mutedForeground,
                        fontSize: 13,
                      ),
                    ),
                  ),
                  Expanded(child: Divider(color: FajiColors.border)),
                ],
              ),
              const SizedBox(height: FajiSpace.md),
              Row(
                children: [
                  Expanded(
                    child: FajiRoleCard(
                      icon: Icons.storefront_outlined,
                      label: 'fajify Business',
                      semanticLabel: 'Open Fajify Business',
                      onTap: () => onNavigate(FajiRoutes.businessLogin),
                    ),
                  ),
                  const SizedBox(width: FajiSpace.sm),
                  Expanded(
                    child: FajiRoleCard(
                      icon: Icons.local_shipping_outlined,
                      label: 'fajify Ride',
                      detail: 'Coming soon',
                      semanticLabel: 'Fajify Ride, coming soon',
                      onTap: () => onNavigate(FajiRoutes.rideLogin),
                    ),
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

import 'package:faji_flutter_core/better_auth.dart';
import 'package:faji_flutter_core/security_screen.dart';
import 'package:faji_flutter_core/auth_screen.dart';

import 'dart:async';

import 'package:flutter/material.dart';

import 'core/theme/faji_theme.dart';
import 'features/legal/presentation/legal_document_screen.dart';
import 'features/legal/presentation/legal_routes.dart';
import 'features/auth/application/auth_controller.dart';
import 'features/auth/data/customer_auth_composition.dart';
import 'features/auth/domain/auth_session.dart';
import 'features/auth/presentation/auth_scope.dart';
import 'features/auth/presentation/customer_access_gate.dart';
import 'features/auth/presentation/customer_auth_navigation.dart';
import 'features/auth/presentation/screens/business_login_screen.dart';
import 'features/auth/presentation/screens/ride_login_screen.dart';
import 'features/auth/presentation/screens/user_auth_screen.dart';
import 'features/auth/presentation/screens/forgot_password_screen.dart';
import 'features/auth/presentation/screens/deferred_auth_features_screen.dart';
import 'features/auth/domain/deferred_auth_features.dart';
import 'features/auth/presentation/screens/user_home_screen.dart';
import 'features/onboarding/presentation/screens/role_selection_screen.dart';
import 'features/onboarding/presentation/screens/onboarding_screen.dart';
import 'features/onboarding/presentation/screens/splash_screen.dart';
import 'features/home/presentation/screens/temporary_home_destinations.dart';
import 'features/home/presentation/screens/plan_for_me_step_one_screen.dart';
import 'features/home/presentation/screens/venue_detail_screen.dart';
import 'features/home/presentation/screens/offering_detail_screen.dart';

class FajiRoutes {
  static const roleSelection = '/role-selection';
  static const onboarding = '/onboarding';
  static const userLogin = '/user-auth';
  static const forgotPassword = '/forgot-password';
  static const userHome = '/user-home';
  static const customerWishlist = CustomerDestination.wishlist;
  static const customerBookings = CustomerDestination.bookings;
  static const customerProfile = CustomerDestination.profile;
  static const customerPlanForMe = CustomerDestination.planForMe;
  static const customerBrowsePlans = CustomerDestination.browsePlans;
  static const customerVenueDetail = CustomerDestination.venueDetail;
  static const customerOfferingDetail = CustomerDestination.offeringDetail;
  static const businessLogin = '/business-login';
  static const rideLogin = '/ride-login';
  static const termsOfService = LegalRoutes.terms;
  static const privacyPolicy = LegalRoutes.privacy;
}

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();
  runApp(const FajiApp());
}

class FajiApp extends StatefulWidget {
  const FajiApp({super.key, this.authController});
  final AuthController? authController;

  @override
  State<FajiApp> createState() => _FajiAppState();
}

class _FajiAppState extends State<FajiApp> with WidgetsBindingObserver {
  late final AuthController _auth;
  bool _hadCustomerSession = false;
  String? _lastCustomerSubject;
  bool _accessTransitioning = false;
  bool _startupRestoreFinished = false;
  bool _splashFinished = false;
  bool _startupRouted = false;

  @override
  void initState() {
    super.initState();
    // Tests and previews without platform composition fail closed.
    _auth =
        widget.authController ?? AuthController(createCustomerAuthRepository());
    WidgetsBinding.instance.addObserver(this);
    _auth.addListener(_sessionChanged);
    unawaited(
      _auth.restore().whenComplete(() {
        _startupRestoreFinished = true;
        _finishStartupWhenReady();
      }),
    );
  }

  void _finishStartupWhenReady() {
    if (!_splashFinished ||
        !_startupRestoreFinished ||
        _startupRouted ||
        !mounted) {
      return;
    }
    final navigator = navigatorKey.currentState;
    if (navigator == null) return;
    _startupRouted = true;
    navigator.pushReplacementNamed(
      _auth.canAccessCustomer ? FajiRoutes.userHome : FajiRoutes.roleSelection,
    );
  }

  void _sessionChanged() {
    if (_auth.canAccessCustomer) {
      final subject = _auth.state.session!.subject;
      final accountChanged =
          _lastCustomerSubject != null && _lastCustomerSubject != subject;
      _lastCustomerSubject = subject;
      _hadCustomerSession = true;
      if (accountChanged) {
        _accessTransitioning = true;
        WidgetsBinding.instance.addPostFrameCallback((_) {
          if (mounted &&
              _auth.canAccessCustomer &&
              _auth.state.session?.subject == subject) {
            navigatorKey.currentState?.pushNamedAndRemoveUntil(
              FajiRoutes.userHome,
              (_) => false,
            );
          }
          if (mounted) setState(() => _accessTransitioning = false);
        });
      }
      return;
    }
    if (!_hadCustomerSession ||
        _auth.state.status == AuthStatus.restoring ||
        _auth.state.status == AuthStatus.authenticating) {
      return;
    }
    _hadCustomerSession = false;
    _lastCustomerSubject = null;
    _accessTransitioning = true;
    // Discard the complete customer stack, including directly pushed pages.
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && !_auth.canAccessCustomer) {
        navigatorKey.currentState?.pushNamedAndRemoveUntil(
          FajiRoutes.roleSelection,
          (_) => false,
        );
      }
      if (mounted) setState(() => _accessTransitioning = false);
    });
    WidgetsBinding.instance.ensureVisualUpdate();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _auth.checkExpiry();
      if (_auth.state.status == AuthStatus.authenticated ||
          _auth.state.status == AuthStatus.expired) {
        unawaited(_auth.refresh());
      }
    }
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _auth.removeListener(_sessionChanged);
    // The composition root owns controllers it creates; injected ones are owned
    // by the caller (including main's application-lifetime controller).
    if (widget.authController == null) _auth.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AuthScope(
    controller: _auth,
    child: MaterialApp(
      title: 'Faji',
      debugShowCheckedModeBanner: false,
      navigatorKey: navigatorKey,
      theme: FajiTheme.light,
      themeMode: ThemeMode.light,
      builder: (context, child) => ListenableBuilder(
        listenable: _auth,
        builder: (context, _) => Stack(
          fit: StackFit.expand,
          children: [
            ?child,
            if (_auth.isRevalidating || _accessTransitioning)
              const ColoredBox(
                color: Colors.white,
                child: SafeArea(
                  child: Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        CircularProgressIndicator(),
                        SizedBox(height: 12),
                        Text('Checking your session…'),
                      ],
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
      home: SplashScreen(
        onFinish: () {
          _splashFinished = true;
          _finishStartupWhenReady();
        },
      ),
      routes: {
        '/account-recovery': (_) => DeferredAuthFeatures.enabled
            ? FajiAuthScreen(
                client: FajiAuthClient(
                  baseUrl: const String.fromEnvironment('API_BASE_URL'),
                ),
                onAuthenticated: () => _auth.restore(),
              )
            : const DeferredAuthFeaturesScreen(
                title: 'Account recovery',
                message: 'Password recovery, phone sign-in and reset are paused during development.',
              ),
        FajiRoutes.termsOfService: (_) => const TermsOfServiceScreen(),
        FajiRoutes.privacyPolicy: (_) => const PrivacyPolicyScreen(),
        FajiRoutes.onboarding: (_) => const OnboardingScreen(),
        FajiRoutes.roleSelection: (_) => const RoleSelectionScreen(),
        FajiRoutes.businessLogin: (_) => const BusinessLoginScreen(),
        FajiRoutes.rideLogin: (_) => const RideLoginScreen(),
        FajiRoutes.forgotPassword: (_) => const ForgotPasswordScreen(),
      },
      onGenerateRoute: (settings) {
        if (settings.name == FajiRoutes.userLogin) {
          return _customerLoginRoute(settings.arguments);
        }
        final protected = _customerDestination(settings.name);
        if (protected != null) {
          final validArguments = CustomerDestination.validateArguments(
            settings.name,
            settings.arguments,
          );
          final destination = CustomerDestination.validate(settings.name);
          final loginIntent =
              validArguments &&
                  (settings.name == CustomerDestination.venueDetail ||
                      settings.name == CustomerDestination.offeringDetail)
              ? settings.arguments
              : destination;
          if (validArguments &&
              !_auth.canAccessCustomer &&
              _auth.state.status != AuthStatus.authenticated) {
            return _customerLoginRoute(loginIntent);
          }
          return MaterialPageRoute<void>(
            settings: RouteSettings(name: settings.name),
            builder: (_) => CustomerAccessGate(
              controller: _auth,
              builder: (_) => validArguments
                  ? settings.name == CustomerDestination.venueDetail
                        ? VenueDetailScreen(
                            destination:
                                settings.arguments! as CustomerVenueDestination,
                          )
                        : settings.name == CustomerDestination.offeringDetail
                        ? OfferingDetailScreen(
                            destination:
                                settings.arguments!
                                    as CustomerOfferingDestination,
                          )
                        : protected
                  : const _DestinationUnavailableScreen(),
              deniedBuilder: (_) => const _CustomerAccessDeniedScreen(),
            ),
          );
        }
        return null;
      },
    ),
  );
}

final navigatorKey = GlobalKey<NavigatorState>();

Route<void> _customerLoginRoute(Object? candidate) {
  final intended =
      (candidate is CustomerVenueDestination && candidate.isValid) ||
          (candidate is CustomerOfferingDestination && candidate.isValid)
      ? candidate
      : CustomerDestination.validate(candidate);
  return PageRouteBuilder<void>(
    settings: RouteSettings(name: FajiRoutes.userLogin, arguments: intended),
    opaque: false,
    barrierColor: Colors.transparent,
    pageBuilder: (_, _, _) => const UserAuthScreen(),
    transitionsBuilder: (_, animation, _, child) =>
        FadeTransition(opacity: animation, child: child),
  );
}

Widget? _customerDestination(String? name) => switch (name) {
  FajiRoutes.userHome => const UserHomeScreen(),
  FajiRoutes.customerWishlist => const WishlistScreen(),
  FajiRoutes.customerBookings => const BookingsScreen(),
  FajiRoutes.customerProfile => const ProfileScreen(),
  FajiRoutes.customerPlanForMe => const PlanForMeStepOneScreen(),
  FajiRoutes.customerBrowsePlans => const BrowsePlansScreen(),
  CustomerDestination.venueDetail => const SizedBox.shrink(),
  CustomerDestination.offeringDetail => const SizedBox.shrink(),
  '/account-security' =>
    DeferredAuthFeatures.enabled
        ? FajiSecurityScreen(
            client: FajiAuthClient(
              baseUrl: const String.fromEnvironment('API_BASE_URL'),
            ),
          )
        : const DeferredAuthFeaturesScreen(
            title: 'Account security',
            message: 'Multi-factor authentication and phone verification are temporarily paused.',
          ),
  _ => null,
};

class _DestinationUnavailableScreen extends StatelessWidget {
  const _DestinationUnavailableScreen();

  @override
  Widget build(BuildContext context) => const Scaffold(
    body: SafeArea(
      child: Center(
        child: Padding(
          padding: EdgeInsets.all(24),
          child: Text(
            'This destination is unavailable. Return to Customer Home.',
          ),
        ),
      ),
    ),
  );
}

class _CustomerAccessDeniedScreen extends StatelessWidget {
  const _CustomerAccessDeniedScreen();

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text('This account does not have Customer access.'),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: () => Navigator.of(context).pushNamedAndRemoveUntil(
                  FajiRoutes.roleSelection,
                  (_) => false,
                ),
                child: const Text('Return to role selection'),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

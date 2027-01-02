import 'package:faji_flutter_core/better_auth.dart';
import 'package:faji_flutter_core/security_screen.dart';
import 'package:faji_flutter_core/auth_screen.dart';
import 'package:faji_business/core/config.dart';

import 'dart:async';

import 'package:flutter/material.dart';

import 'core/theme/faji_theme.dart';
import 'features/profile/application/customer_theme_preferences.dart';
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
import 'features/home/presentation/screens/customer_selection_handoff_screen.dart';
import 'features/home/data/development_discovery_placeholders.dart';
import 'features/home/data/models/discovery_presentations.dart';
import 'features/commerce/data/customer_demo_commerce_state.dart';
import 'features/commerce/presentation/screens/delivery_restaurant_screen.dart';
import 'features/commerce/presentation/screens/delivery_cart_screen.dart';
import 'features/commerce/presentation/screens/nok_review_cart_screen.dart';
import 'features/commerce/presentation/screens/checkout_screen.dart';
import 'features/commerce/presentation/screens/confirmation_screen.dart';
import 'features/commerce/presentation/screens/order_tracking_screen.dart';
import 'features/bookings/presentation/screens/my_tickets_screen.dart';
import 'features/bookings/presentation/screens/reservation_screen.dart';
import 'features/commerce/presentation/screens/cart_screen.dart';
import 'features/commerce/presentation/screens/global_cart_screen.dart';
import 'features/customer_activity_screens.dart';
import 'features/customer_transactions_screens.dart';
import 'features/orders/presentation/customer_order_tracking_screen.dart';
import 'features/payments/presentation/customer_live_checkout_screen.dart';
import 'features/home/presentation/screens/customer_prototype_screens.dart';
import 'features/customer_app_services.dart';
import 'features/wishlist/data/repositories/wishlist_repository.dart';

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
  static const customerSelectionHandoff = CustomerDestination.selectionHandoff;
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
  const FajiApp({super.key, this.authController, this.businessConfig});
  final AuthController? authController;
  final BusinessConfig? businessConfig;

  @override
  State<FajiApp> createState() => _FajiAppState();
}

class _FajiAppState extends State<FajiApp> with WidgetsBindingObserver {
  late final AuthController _auth;
  CustomerAppServices? _services;
  bool _hadCustomerSession = false;
  String? _lastCustomerSubject;
  bool _accessTransitioning = false;
  bool _startupRestoreFinished = false;
  bool _splashFinished = false;
  bool _startupRouted = false;

  @override
  void initState() {
    super.initState();
    unawaited(CustomerThemePreferences.instance.load());
    // Tests and previews without platform composition fail closed.
    _auth =
        widget.authController ?? AuthController(createCustomerAuthRepository());
    final authClient = _auth.customerApiAuthClient;
    final apiBaseUrl = const String.fromEnvironment('API_BASE_URL');
    if (authClient != null && apiBaseUrl.isNotEmpty) {
      _services = CustomerAppServices(
        auth: authClient,
        apiBaseUrl: apiBaseUrl,
        onSessionExpired: _auth.invalidateSession,
      );
    }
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
    if ((_auth.state.status == AuthStatus.signingOut ||
            _auth.state.status == AuthStatus.authenticating) &&
        _services?.subject != null) {
      _services?.switchAccount(null);
      if (_services == null) WishlistRepository.instance.clearAccount();
      CustomerDemoCommerceState.instance.clear();
    }
    if (_auth.canAccessCustomer) {
      final subject = _auth.state.session!.subject;
      _services?.switchAccount(subject);
      final accountChanged =
          _lastCustomerSubject != null && _lastCustomerSubject != subject;
      _lastCustomerSubject = subject;
      _hadCustomerSession = true;
      if (accountChanged) {
        CustomerDemoCommerceState.instance.clear();
        CustomerDemoCommerceState.instance.bindAccount(subject);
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
      CustomerDemoCommerceState.instance.bindAccount(subject);
      return;
    }
    if (!_hadCustomerSession ||
        _auth.state.status == AuthStatus.restoring ||
        _auth.state.status == AuthStatus.authenticating) {
      return;
    }
    _hadCustomerSession = false;
    _lastCustomerSubject = null;
    _services?.switchAccount(null);
    if (_services == null) WishlistRepository.instance.clearAccount();
    CustomerDemoCommerceState.instance.clear();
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
    _services?.dispose();
    // The composition root owns controllers it creates; injected ones are owned
    // by the caller (including main's application-lifetime controller).
    if (widget.authController == null) _auth.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AuthScope(
    controller: _auth,
    child: CustomerServicesScope(
      services: _services,
      child: ValueListenableBuilder<ThemeMode>(
        valueListenable: CustomerThemePreferences.instance,
        builder: (context, mode, _) => MaterialApp(
          title: 'Faji',
          debugShowCheckedModeBanner: false,
          navigatorKey: navigatorKey,
          theme: FajiTheme.light,
          darkTheme: FajiTheme.dark,
          themeMode: mode,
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
            FajiRoutes.businessLogin: (_) =>
                BusinessLoginScreen(config: widget.businessConfig),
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
                          settings.name == CustomerDestination.offeringDetail ||
                          settings.name == CustomerDestination.selectionHandoff)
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
                            ? _venueDestinationScreen(
                                settings.arguments! as CustomerVenueDestination,
                              )
                            : settings.name ==
                                  CustomerDestination.offeringDetail
                            ? _offeringDestinationScreen(
                                settings.arguments!
                                    as CustomerOfferingDestination,
                              )
                            : settings.name ==
                                  CustomerDestination.selectionHandoff
                            ? CustomerSelectionHandoffScreen(
                                handoff:
                                    settings.arguments!
                                        as CustomerSelectionHandoff,
                              )
                            : CustomerDestination.commerce.contains(
                                settings.name,
                              )
                            ? _customerCommerceDestination(
                                settings.name!,
                                arguments: settings.arguments,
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
      ),
    ),
  );
}

Widget _customerCommerceDestination(
  String name, {
  Object? arguments,
}) => Builder(
  builder: (context) {
    final demo = CustomerDemoCommerceState.instance;
    final previewCart =
        DiscoveryDemoConfiguration.development.isFigmaHomeReview &&
        (demo.lines.isNotEmpty ||
            demo.nokLines.isNotEmpty ||
            demo.skyLines.isNotEmpty ||
            demo.shiroLines.isNotEmpty ||
            demo.hardRockLines.isNotEmpty);
    if ((name == CustomerDestination.cart ||
            name == CustomerDestination.globalCart ||
            name == CustomerDestination.deliveryCart) &&
        CustomerServicesScope.maybeOf(context) != null &&
        !previewCart) {
      return const CustomerCartScreen();
    }
    if (name == CustomerDestination.checkout &&
        arguments is CustomerLiveCheckoutDestination) {
      final services = CustomerServicesScope.maybeOf(context);
      final subject = services?.subject;
      if (services == null || subject == null || !arguments.isValid) {
        return const _DestinationUnavailableScreen();
      }
      return CustomerLiveCheckoutScreen(
        cart: services.cart,
        orders: services.orders,
        payments: services.payments,
        subject: subject,
        branchId: arguments.branchId,
      );
    }
    if (name == CustomerDestination.orderTracking) {
      final services = CustomerServicesScope.maybeOf(context);
      if (services != null) {
        final subject = services.subject;
        if (arguments is CustomerOrderTrackingDestination &&
            arguments.isValid &&
            subject != null) {
          return CustomerOrderTrackingScreen(
            controller: services.orders,
            subject: subject,
            orderId: arguments.orderId,
          );
        }
        return const CustomerOrdersScreen();
      }
      if (arguments is CustomerOrderTrackingDestination) {
        return const _DestinationUnavailableScreen();
      }
    }
    if (name == CustomerDestination.orders) {
      final live = CustomerServicesScope.maybeOf(context)?.orders;
      if (DiscoveryDemoConfiguration.development.isFigmaHomeReview &&
          demo.nokOrders.isNotEmpty &&
          (live == null || live.history.isEmpty)) {
        return const NokReviewOrdersScreen();
      }
      return const CustomerOrdersScreen();
    }
    if (name == CustomerDestination.savedPlans) {
      return const CustomerSavedPlansScreen();
    }
    if (name == CustomerDestination.myTickets) {
      return const CustomerTicketsScreen();
    }
    if (!DiscoveryDemoConfiguration.development.isEnabled) {
      return const _DestinationUnavailableScreen();
    }
    final navigator = Navigator.of(context);
    final cart = CustomerDemoCommerceState.instance;
    void openCheckout(int total, {DateTime? date, String? time, int? guests}) =>
        navigator.pushNamed<void>(
          CustomerDestination.checkout,
          arguments: CustomerCheckoutPreviewArguments(
            totalNaira: total,
            bookingDate: date,
            bookingTime: time,
            guests: guests,
          ),
        );
    if (name == CustomerDestination.checkout) {
      final preview = CustomerCheckoutPreviewArguments.tryParse(arguments);
      if (preview == null) return const _DestinationUnavailableScreen();
      return CheckoutScreen(
        totalNaira: preview.totalNaira,
        bookingDate: preview.bookingDate,
        bookingTime: preview.bookingTime,
        guests: preview.guests,
        demoPreviewEnabled: DiscoveryDemoConfiguration.development.isEnabled,
        onBack: () => navigator.maybePop(),
        onPreviewConfirmation: (_) =>
            navigator.pushNamed<void>(CustomerDestination.confirmation),
      );
    }
    return switch (name) {
      CustomerDestination.reservation => ReservationScreen(
        onBack: () => navigator.maybePop(),
        onContinue: (selection) => openCheckout(
          40000,
          date: selection.date,
          time: selection.time,
          guests: selection.guests,
        ),
      ),
      CustomerDestination.cart => CartScreen(
        onBack: () => navigator.maybePop(),
        onCheckout: openCheckout,
      ),
      CustomerDestination.globalCart => GlobalCartScreen(
        onBack: () => navigator.maybePop(),
      ),
      CustomerDestination.deliveryCart => DeliveryCartScreen(
        onBack: () => navigator.maybePop(),
        onCheckout: () => openCheckout(cart.subtotalNaira + 500),
        onReviewCheckout:
            DiscoveryDemoConfiguration.development.isFigmaHomeReview
            ? (selection) => _openDeliveryReviewCheckout(context, selection)
            : null,
      ),
      CustomerDestination.confirmation => ConfirmationScreen(
        demoTicketPreviewEnabled:
            DiscoveryDemoConfiguration.development.isEnabled,
        onBack: () => navigator.maybePop(),
        onHome: () => navigator.popUntil(
          (route) => route.settings.name == FajiRoutes.userHome,
        ),
        onTickets: () =>
            navigator.pushNamed<void>(CustomerDestination.myTickets),
      ),
      CustomerDestination.myTickets => const CustomerTicketsScreen(),
      CustomerDestination.orders =>
        DiscoveryDemoConfiguration.development.isFigmaHomeReview
            ? const NokReviewOrdersScreen()
            : const CustomerOrdersScreen(),
      CustomerDestination.savedPlans => const CustomerSavedPlansScreen(),
      CustomerDestination.orderTracking => OrderTrackingScreen(
        onBack: () => navigator.maybePop(),
      ),
      _ => const _DestinationUnavailableScreen(),
    };
  },
);

Widget _offeringDestinationScreen(CustomerOfferingDestination destination) {
  if (destination.isPlaceholder &&
      destination.type == DiscoverySelectionType.event &&
      DiscoveryDemoConfiguration.development.isEnabled) {
    return EventDetailParticipationScreen(destination: destination);
  }
  return OfferingDetailScreen(destination: destination);
}

void _openDeliveryReviewCheckout(
  BuildContext context,
  DeliveryCheckoutSelection selection,
) {
  final store = CustomerDemoCommerceState.instance;
  final owner = store.accountSubject;
  if (owner == null ||
      !DiscoveryDemoConfiguration.development.isFigmaHomeReview ||
      AuthScope.maybeOf(context)?.state.session?.subject != owner) {
    return;
  }
  final nav = Navigator.of(context);
  var submitted = false;
  final quantities = <String, int>{};
  for (final line in selection.lines) {
    quantities.update(
      line.item.name,
      (q) => q + line.quantity,
      ifAbsent: () => line.quantity,
    );
  }
  nav.push<void>(
    MaterialPageRoute(
      builder: (ctx) => CheckoutScreen(
        deliveryReview: true,
        deliveryAddress: selection.address,
        deliveryLines: quantities,
        deliveryFeeNaira: selection.deliveryFeeNaira,
        totalNaira: selection.totalNaira,
        merchantName: "Domino's Pizza",
        locationLabel: 'Surulere, Lagos',
        imageAsset: 'assets/home_images/photo-1513104890138-7c749659a591.jpg',
        onBack: () => nav.maybePop(),
        onPreviewConfirmation: (preview) {
          if (submitted ||
              store.accountSubject != owner ||
              AuthScope.maybeOf(ctx)?.state.session?.subject != owner) {
            return;
          }
          final order = NokReviewOrder(
            lines: selection.lines,
            totalNaira: preview.totalNaira,
            delivery: true,
          );
          if (!store.recordNokOrder(order)) return;
          submitted = true;
          nav.pushReplacement<void, void>(
            MaterialPageRoute(
              builder: (_) => NokReviewOrderTracking(order: order),
            ),
          );
        },
      ),
    ),
  );
}

Widget _venueDestinationScreen(CustomerVenueDestination destination) {
  if (destination.isPlaceholder &&
      destination.venueId == 'demo-venue-dominos-pizza') {
    return Builder(
      builder: (context) => DeliveryRestaurantScreen(
        destination: destination,
        onOpenCart: () => Navigator.of(context).push<void>(
          MaterialPageRoute(
            builder: (_) => DeliveryCartScreen(
              onBack: () => Navigator.of(context).maybePop(),
              onReviewCheckout:
                  DiscoveryDemoConfiguration.development.isFigmaHomeReview
                  ? (selection) =>
                        _openDeliveryReviewCheckout(context, selection)
                  : null,
              onCheckout: () => Navigator.of(context).push<void>(
                MaterialPageRoute(
                  builder: (_) => CheckoutScreen(
                    totalNaira:
                        CustomerDemoCommerceState.instance.subtotalNaira + 500,
                    onBack: () => Navigator.of(context).maybePop(),
                    onPreviewConfirmation: (_) => Navigator.of(context)
                        .push<void>(
                          MaterialPageRoute(
                            builder: (_) => ConfirmationScreen(
                              demoTicketPreviewEnabled:
                                  DiscoveryDemoConfiguration
                                      .development
                                      .isEnabled,
                              onBack: () => Navigator.of(context).maybePop(),
                              onHome: () => Navigator.of(context).popUntil(
                                (route) =>
                                    route.settings.name == FajiRoutes.userHome,
                              ),
                              onTickets: () => Navigator.of(context).push<void>(
                                MaterialPageRoute(
                                  builder: (_) => MyTicketsScreen(
                                    onBack: () =>
                                        Navigator.of(context).maybePop(),
                                    onTrack: () =>
                                        Navigator.of(context).push<void>(
                                          MaterialPageRoute(
                                            builder: (_) => OrderTrackingScreen(
                                              onBack: () =>
                                                  Navigator.of(context)
                                                      .maybePop(),
                                            ),
                                          ),
                                        ),
                                  ),
                                ),
                              ),
                            ),
                          ),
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
  return VenueDetailScreen(destination: destination);
}

final navigatorKey = GlobalKey<NavigatorState>();

Route<void> _customerLoginRoute(Object? candidate) {
  final intended =
      (candidate is CustomerVenueDestination && candidate.isValid) ||
          (candidate is CustomerOfferingDestination && candidate.isValid) ||
          (candidate is CustomerSelectionHandoff && candidate.isValid)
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
  FajiRoutes.customerBrowsePlans => const BrowsePlansPrototypeScreen(),
  CustomerDestination.notifications => const NotificationsPrototypeScreen(),
  CustomerDestination.offers => const OffersPrototypeScreen(),
  CustomerDestination.inviteFriends => const InviteFriendsPrototypeScreen(),
  CustomerDestination.help => const HelpPrototypeScreen(),
  CustomerDestination.settings => const SettingsPrototypeScreen(),
  CustomerDestination.transportation => const TransportationPrototypeScreen(),
  CustomerDestination.rideOnboarding => const RideOnboardingPrototypeScreen(),
  CustomerDestination.fajiRide => const FajiRidePrototypeScreen(),
  CustomerDestination.venueDetail => const SizedBox.shrink(),
  CustomerDestination.offeringDetail => const SizedBox.shrink(),
  CustomerDestination.selectionHandoff => const SizedBox.shrink(),
  CustomerDestination.reservation => const SizedBox.shrink(),
  CustomerDestination.cart => const SizedBox.shrink(),
  CustomerDestination.globalCart => const SizedBox.shrink(),
  CustomerDestination.deliveryCart => const SizedBox.shrink(),
  CustomerDestination.checkout => const SizedBox.shrink(),
  CustomerDestination.confirmation => const SizedBox.shrink(),
  CustomerDestination.myTickets => const SizedBox.shrink(),
  CustomerDestination.orders => const SizedBox.shrink(),
  CustomerDestination.savedPlans => const SizedBox.shrink(),
  CustomerDestination.orderTracking => const SizedBox.shrink(),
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

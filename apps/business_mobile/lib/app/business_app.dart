import 'package:flutter/foundation.dart' show defaultTargetPlatform, kIsWeb, kReleaseMode;
import '../core/business_push.dart';
import '../shared/business_language.dart';
import 'package:faji_flutter_core/security_screen.dart';
import 'dart:async';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../core/business_controller.dart';
import '../core/business_api.dart';
import '../core/config.dart';
import '../core/better_auth_identity_service.dart';
import '../core/models.dart';
import '../core/services.dart';
import '../features/account.dart';
import '../features/business_onboarding.dart';
import '../features/dashboard.dart';
import '../features/menu.dart';
import '../features/merchant_inbox.dart';
import '../features/merchant_reports.dart';
import '../features/orders.dart';
import '../features/operations.dart';
import '../features/reservations.dart';
import '../features/services_page.dart';
import '../features/staff.dart';
import '../shared/business_ui.dart';
import '../shared/business_navigation_glass.dart';

const destinations = [
  '/dashboard',
  '/reservations',
  '/orders',
  '/menu',
  '/services',
];
const labels = ['Home', 'Reservations', 'Orders', 'Menu', 'Services'];
const icons = [
  Icons.grid_view_rounded,
  Icons.calendar_today_outlined,
  Icons.task_alt,
  Icons.shopping_bag_outlined,
  Icons.star_border_rounded,
];

/// Restrict saved destinations to local, known merchant routes.
String safeDestination(String? candidate) {
  if (candidate == null) return '/dashboard';
  final uri = Uri.tryParse(candidate);
  if (uri == null ||
      uri.hasScheme ||
      uri.hasAuthority ||
      !candidate.startsWith('/') ||
      candidate.startsWith('//') ||
      candidate.contains('\\')) {
    return '/dashboard';
  }
  final valid = RegExp(
    r'^/(dashboard|reservations(?:/[a-zA-Z0-9-]+)?|orders(?:/[a-zA-Z0-9-]+)?|menu(?:/[a-zA-Z0-9-]+)?|services|operations|staff|earnings|reports|profile|scan|notifications|business-setup)$',
  ).hasMatch(uri.path);
  return valid ? uri.toString() : '/dashboard';
}

GoRouter businessRouter(
  BusinessController controller, {
  String? initialLocation,
  VoidCallback? onExit,
  ValueChanged<bool>? onThemeChanged,
  bool embedded = false,
}) {
  Widget watch(Widget Function() build) =>
      AnimatedBuilder(animation: controller, builder: (_, child) => build());
  GoRoute page(String path, Widget Function(GoRouterState) build) => GoRoute(
    path: path,
    onExit: const {'/menu/new', '/menu/:id', '/operations', '/orders', '/reservations', '/profile'}.contains(path)
        ? (context, state) => controller.checkDraft(() => confirmDiscard(context))
        : null,
    pageBuilder: (_, state) =>
        NoTransitionPage(key: state.pageKey, child: watch(() => build(state))),
  );
  const restorePath = '/restore-session';
  String restoreLocation(String? from, {String? guestPage}) => Uri(
    path: restorePath,
    queryParameters: {
      if (from != null) 'from': safeDestination(from),
      if (guestPage == '/login' || guestPage == '/register')
        'guest': guestPage,
    },
  ).toString();
  return GoRouter(
    initialLocation: initialLocation ?? (embedded ? '/login' : null),
    overridePlatformDefaultLocation: embedded,
    routerNeglect: embedded,
    refreshListenable: controller,
    redirect: (context, state) async {
      final path = state.uri.path;
      final public =
          path == '/onboarding' || path == '/login' || path == '/register';
      final restoring = !controller.isSample &&
          controller.sessionRestore != SessionRestoreState.idle;
      if (path == restorePath) {
        if (restoring) return null;
        final from = state.uri.queryParameters['from'];
        if (controller.session == SessionStatus.merchant) {
          return safeDestination(from);
        }
        if (controller.session == SessionStatus.denied) return '/access-denied';
        final guest = state.uri.queryParameters['guest'];
        final guestPage = guest == '/register' ? '/register' : '/login';
        if (from != null) {
          return Uri(
            path: guestPage,
            queryParameters: {'from': safeDestination(from)},
          ).toString();
        }
        return guest == '/login' || guest == '/register' ? guestPage : '/onboarding';
      }
      if (restoring) {
        return restoreLocation(
          public || path == '/' || path == '/access-denied'
              ? state.uri.queryParameters['from']
              : state.uri.toString(),
          guestPage: public ? path : null,
        );
      }
      if (controller.session == SessionStatus.signedOut) {
        if (path == '/') return '/onboarding';
        if (public) return null;
        return Uri(
          path: '/login',
          queryParameters: {'from': safeDestination(state.uri.toString())},
        ).toString();
      }
      if (controller.session == SessionStatus.denied) {
        return path == '/access-denied' ? null : '/access-denied';
      }
      if (controller.session == SessionStatus.merchant) {
        if (path == '/access-denied') {
          return safeDestination(state.uri.queryParameters['from']);
        }
        if (public || path == '/') {
          final destination = safeDestination(state.uri.queryParameters['from']);
          if (controller.needsBusinessSetup &&
              !const {'/notifications', '/profile'}.contains(Uri.parse(destination).path)) {
            return '/business-setup';
          }
          return destination;
        }
        if (!await controller.revalidateBusinessAccess(destination: path)) {
          if (controller.sessionRestore != SessionRestoreState.idle) {
            return restoreLocation(state.uri.toString());
          }
          return controller.session == SessionStatus.signedOut
              ? '/login'
              : '/access-denied';
        }
        if (!controller.isSample) {
          final setupAllowed = const {'/business-setup', '/notifications', '/profile'}.contains(path);
          if (controller.needsBusinessSetup && !setupAllowed) return '/business-setup';

          if (path == '/scan') {
          return state.uri.queryParameters['type'] == 'order'
              ? '/orders'
              : '/reservations';
        }
        if (controller.hasBusinessScope && path == '/business-setup') {
            final correction = state.uri.queryParameters['correction'];
            final canCorrect = correction == controller.businessId &&
                controller.isBusinessOwner && controller.businessApproval == 'rejected';
            if (correction != null ? !canCorrect : state.uri.queryParameters['new'] != 'true') {
              return '/dashboard';
            }
          }
        }
        if (!controller.canTransact && path.startsWith('/reservations/')) {
          return '/reservations';
        }
        if (!controller.hasBusinessScope &&
            !const {
              '/dashboard',
              '/profile',
              '/business-setup',
              '/notifications',
            }.contains(path)) {
          return '/dashboard';
        }
        return null;
      }
      if (public || path == '/' || path == '/access-denied') {
        return safeDestination(state.uri.queryParameters['from']);
      }
      return null;
    },
    errorBuilder: (context, state) => Scaffold(
      body: SafeArea(
        child: PageBody(
          title: 'Page not found',
          subtitle: 'Choose a destination to continue.',
          children: [
            FilledButton(
              onPressed: () => context.go('/dashboard'),
              child: const Text('Go to dashboard'),
            ),
          ],
        ),
      ),
    ),
    routes: [
      page('/', (_) => WelcomePage(onExit: onExit)),
      page('/onboarding', (_) => WelcomePage(onExit: onExit)),
      page('/login', (_) => LoginPage(controller: controller, onExit: onExit)),
      page(restorePath, (_) {
        final checking = controller.sessionRestore == SessionRestoreState.checking;
        return Scaffold(
          body: SafeArea(
            child: PageBody(
              title: checking ? 'Checking your session' : 'Could not check your session',
              subtitle: checking
                  ? 'We’re checking your saved sign-in before opening your workspace.'
                  : 'Check your connection and try again. Your saved sign-in has not been removed.',
              children: [
                if (checking)
                  const LinearProgressIndicator()
                else
                  FilledButton(
                    onPressed: controller.restoreSession,
                    child: Builder(
                      builder: (context) => Text(context.businessText('Try again')),
                    ),
                  ),
              ],
            ),
          ),
        );
      }),
      page(
        '/register',
        (_) => IdentityHandoffPage(controller: controller, onExit: onExit),
      ),
      page(
        '/access-denied',
        (_) => Scaffold(
          body: SafeArea(
            child: PageBody(
              title: 'Merchant access required',
              subtitle:
                  controller.error ?? 'A valid Business session is required.',
              children: [
                if (controller.identity is BetterAuthIdentityService)
                  Builder(
                    builder: (context) => TextButton(
                      onPressed: () => Navigator.of(context).push(
                        MaterialPageRoute<void>(
                          builder: (_) => FajiSecurityScreen(
                            client:
                                (controller.identity
                                        as BetterAuthIdentityService)
                                    .client,
                          ),
                        ),
                      ),
                      child: const Text('Account security'),
                    ),
                  ),
                FilledButton(
                  onPressed: controller.logout,
                  child: const Text('Return to login'),
                ),
              ],
            ),
          ),
        ),
      ),
      page(
        '/business-setup',
        (state) => controller.isSample
            ? BusinessShell(
                controller: controller,
                location: state.uri.toString(),
                child: const BusinessSetupPage(),
              )
            : BusinessOnboardingPage(
                key: ValueKey((controller.account?.subject, state.uri.query)),
                controller: controller,
                additionalBusiness: state.uri.queryParameters['new'] == 'true',
                correctionId: controller.isBusinessOwner &&
                    controller.businessApproval == 'rejected' &&
                    state.uri.queryParameters['correction'] == controller.businessId
                    ? controller.businessId
                    : null,
              ),
      ),
      ShellRoute(
        builder: (context, state, child) => BusinessShell(
          controller: controller,
          location: state.uri.toString(),
          child: child,
        ),
        routes: [
          page(
            '/dashboard',
            (_) => DashboardPage(
              controller: controller,
              onThemeChanged: onThemeChanged,
            ),
          ),
          page('/operations', (state) {
            final requested = state.uri.queryParameters['section'];
            final section = const {'branches', 'hours', 'location'}.contains(requested)
                ? requested : null;
            return OperationsPage(
              key: ValueKey((controller.businessId, section)),
              controller: controller,
              section: section,
            );
          }),
          page('/reports', (_) => MerchantReports(
            key: ValueKey((controller.account?.subject, controller.businessId)),
            controller: controller,
          )),
          page('/staff', (_) => StaffPage(controller: controller)),
          page(
            '/reservations',
            (state) => controller.canTransact
                ? ReservationsPage(
                    controller: controller,
                    pendingOnly: state.uri.queryParameters['pending'] == 'true',
                  )
                : const PageBody(
                    title: 'Reservations',
                    subtitle:
                        'Reservations are available after business approval.',
                    children: [],
                  ),
          ),
          page(
            '/reservations/:id',
            (state) => ReservationDetailPage(
              controller: controller,
              id: state.pathParameters['id']!,
            ),
          ),
          page('/orders', (_) => OrdersPage(controller: controller)),
          page(
            '/orders/:id',
            (state) => OrderDetailPage(
              controller: controller,
              id: state.pathParameters['id']!,
            ),
          ),
          page('/menu', (_) => MenuPage(controller: controller)),
          page(
            '/menu/new',
            (state) {
              final requestedKind = state.uri.queryParameters['kind'];
              final kind = const {'product', 'service', 'event', 'package'}
                      .contains(requestedKind)
                  ? requestedKind
                  : null;
              return MenuFormPage(
                key: ValueKey((
                  'new',
                  controller.businessId,
                  controller.selectedBranchId,
                  kind,
                )),
                controller: controller,
                initialKind: kind,
              );
            },
          ),
          page(
            '/menu/:id',
            (state) => MenuFormPage(
              key: ValueKey(
                (controller.businessId, controller.selectedBranchId, state.pathParameters['id']),
              ),
              controller: controller,
              id: state.pathParameters['id']!,
            ),
          ),
          page(
            '/services',
            (_) => ServicesPage(controller: controller, onExit: onExit),
          ),
          page(
            '/earnings',
          (state) => EarningsPage(
            key: ValueKey(controller.businessId),
            controller: controller,
            withdraw: state.uri.queryParameters['withdraw'] == 'true',
          ),
          ),
          page(
            '/profile',
          (state) => ProfilePage(
            key: ValueKey((controller.account?.subject, controller.businessId,
                controller.selectedBranchId, controller.membershipRole, state.uri.query)),
            controller: controller,
            section: state.uri.queryParameters['section'],
            onThemeChanged: onThemeChanged,
          ),
          ),
          page(
            '/notifications',
            (_) => controller.isSample
              ? NotificationsPage(controller: controller)
              : MerchantInbox(key: ValueKey(controller.account?.subject), controller: controller),
          ),
          page(
            '/scan',
            (state) => ScanPage(
              key: ValueKey(
                '${controller.businessId}-${state.uri.queryParameters['type']}',
              ),
              controller: controller,
              order: state.uri.queryParameters['type'] == 'order',
            ),
          ),
        ],
      ),
    ],
  );
}

class BusinessApp extends StatefulWidget {
  const BusinessApp({
    super.key,
    this.controller,
    this.initialLocation,
    this.config = BusinessConfig.fromBuild,
    this.embedded = false,
    this.onExit,
  }) : assert(!embedded || onExit != null);
  final BusinessController? controller;
  final String? initialLocation;
  final BusinessConfig config;

  /// Hosts the merchant workspace inside another app without a second app root.
  final bool embedded;
  final VoidCallback? onExit;
  @override
  State<BusinessApp> createState() => _BusinessAppState();
}

class _BusinessAppState extends State<BusinessApp> with WidgetsBindingObserver {
  late final controller = widget.controller ?? _createController();
  late final router = businessRouter(
    controller,
    initialLocation: widget.initialLocation,
    embedded: widget.embedded,
    onExit: widget.onExit == null ? null : _exit,
    onThemeChanged: _setTheme,
  );
  final _heroes = MaterialApp.createMaterialHeroController();
  bool _leaving = false;
  ThemeMode _theme = businessThemeMode;
  bool _chosen = false;
  static const _storage = FlutterSecureStorage();
  static const _themeKey = 'fajify_business_theme';
  Future<void> _pending = Future.value();

  static const _languageKey = 'fajify_business_language';
  String _language = 'en';
  bool _languageChosen = false;

  Future<void> _restoreLanguage() async {
    try {
      final code = await _storage.read(key: _languageKey);
      if (mounted && !_languageChosen && code != null && BusinessLanguage.names.containsKey(code)) {
        setState(() => _language = code);
      }
    } on Exception {
      // English remains available without device storage.
    }
  }

  void _chooseLanguage(String code) {
    _languageChosen = true;
    setState(() => _language = code);
    if (controller.isSample) return;
    _pending = _pending.then((_) async {
      try {
        await _storage.write(key: _languageKey, value: code);
      } on Exception {
        // Keep the selection for this session.
      }
    });
  }

  Future<void> _restoreTheme() async {
    try {
      final saved = await _storage.read(key: _themeKey);
      if (mounted && !_chosen && saved == 'light') {
        setState(() => _theme = ThemeMode.light);
      }
    } on Exception {
      // Retain the app default when device storage is unavailable.
    }
  }

  void _setTheme(bool dark) {
    _chosen = true;
    final mode = dark ? ThemeMode.dark : ThemeMode.light;
    setState(() => _theme = mode);
    _pending = _pending.then((_) async {
      try {
        await _storage.write(key: _themeKey, value: mode.name);
      } on Exception {
        // The selection still applies to this session.
      }
    });
  }

  BusinessController _createController() {
    if (widget.config.useMocks) {
      return BusinessController(
        repository: MockBusinessRepository(),
        identity: MockIdentityService(),
      );
    }
    final identity = BetterAuthIdentityService(widget.config);
    final api = BusinessApiClient.withBetterAuth(
      widget.config,
      authClient: identity.client,
    );
    return BusinessController(
      identity: identity,
      push: !widget.embedded && !kIsWeb && defaultTargetPlatform == TargetPlatform.android
          ? BusinessPush(api) : null,
      repository: BusinessApiRepository(api,
        readSeatings: (key) => _storage.read(key: key),
        writeSeatings: (key, value) => _storage.write(key: key, value: value),
      ),
    );
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    if (widget.config.problem == null) {
      if (!controller.isSample) {
      unawaited(_restoreTheme());
      unawaited(_restoreLanguage());
    }
      unawaited(controller.restoreSession());
      _watchCommerce();
    }
  }

  Timer? _commerceTimer;

  void _refreshCommerce() {
    final path = router.routeInformationProvider.value.uri.path;
    if (destinations.contains(path) || path.startsWith('/orders/') ||
        path.startsWith('/reservations/')) {
      unawaited(controller.refreshCommerce());
    }
  }

  void _watchCommerce() {
    _commerceTimer?.cancel();
    if (!controller.isSample) {
      _commerceTimer = Timer.periodic(const Duration(seconds: 30), (_) => _refreshCommerce());
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _commerceTimer?.cancel();
    if (state == AppLifecycleState.resumed && widget.config.problem == null) {
      _watchCommerce();
      unawaited(controller.revalidateBusinessAccess(force: true).then((valid) async {
        if (mounted && valid) _refreshCommerce();
        final subject = controller.account?.subject;
        if (mounted && valid && subject != null) await controller.push?.resume(subject);
      }));
    }
  }

  Future<void> _exit() async {
    if (_leaving) return;
    _leaving = true;
    try {
      if (widget.config.problem == null) await controller.logout();
      if (mounted) widget.onExit?.call();
    } finally {
      _leaving = false;
    }
  }

  void _back() {
    if (widget.config.problem != null) {
      unawaited(_exit());
      return;
    }
    if (router.canPop()) {
      router.pop();
      return;
    }
    final path = router.routeInformationProvider.value.uri.path;
    for (final section in ['/orders', '/reservations', '/menu']) {
      if (path.startsWith('$section/')) {
        router.go(section);
        return;
      }
    }
    if (!controller.isSample && destinations.contains(path) && path != '/dashboard') {
      router.go('/dashboard');
      return;
    }
    if (!destinations.contains(path) &&
        ![
          '/login',
          '/register',
          '/onboarding',
          '/access-denied',
        ].contains(path)) {
      router.go('/dashboard');
      return;
    }
    _exit();
  }

  @override
  void dispose() {
    _commerceTimer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    if (widget.config.problem == null) {
      router.dispose();
      if (widget.controller == null) controller.dispose();
    }
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => BusinessLanguage(
    code: _language, choose: _chooseLanguage, child: _application(context),
  );

  Widget _application(BuildContext context) {
    final problem = widget.config.problem;
    final errorPage = Scaffold(
      body: SafeArea(
        child: Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  kReleaseMode
                      ? 'The Business app is unavailable. Contact support if this continues.'
                      : problem ?? '',
                  textAlign: TextAlign.center,
                ),
                if (widget.onExit != null)
                  TextButton(
                    onPressed: _exit,
                    child: const Text('Back to role selection'),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
    if (widget.embedded) {
      return PopScope(
        canPop: false,
        onPopInvokedWithResult: (didPop, result) {
          if (!didPop) _back();
        },
        child: AnimatedTheme(
          curve: Curves.easeInOutCubic,
          duration: const Duration(milliseconds: 650),
          data: businessTheme(
            fontPackage: 'faji_business',
            darkMode: _theme == ThemeMode.dark,
          ),
          child: EmbeddedBusinessAssets(
            child: ScaffoldMessenger(
              child: HeroControllerScope(
                controller: _heroes,
                child: problem != null
                    ? errorPage
                    : Router(
                        routeInformationProvider: router.routeInformationProvider,
                        routeInformationParser: router.routeInformationParser,
                        routerDelegate: router.routerDelegate,
                      ),
              ),
            ),
          ),
        ),
      );
    }
    if (problem != null) {
      return MaterialApp(
        theme: businessTheme(),
        darkTheme: businessTheme(darkMode: true),
        themeMode: _theme,
        home: errorPage,
      );
    }
    return MaterialApp.router(
      title: 'Fajify Business',
      debugShowCheckedModeBanner: false,
      theme: businessTheme(),
      darkTheme: businessTheme(darkMode: true),
      themeMode: _theme,
      themeAnimationCurve: Curves.easeInOutCubic,
      themeAnimationDuration: const Duration(milliseconds: 650),
      routerConfig: router,
    );
  }
}

class BusinessShell extends StatelessWidget {
  const BusinessShell({
    super.key,
    required this.controller,
    required this.location,
    required this.child,
  });
  final BusinessController controller;
  final String location;
  final Widget child;
  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: controller,
    builder: (context, _) {
      final orderScanner = location == '/scan?type=order';
      final index = orderScanner
          ? destinations.indexOf('/orders')
          : destinations.indexWhere(
              (path) => location.split('?').first == path || location.startsWith('$path/'),
            );
      final selected = index < 0 ? 0 : index;
      return LayoutBuilder(
        builder: (context, constraints) {
          final theme = Theme.of(context);
          final tokens = context.businessTokens;
          final wide = constraints.maxWidth >= 760;
          final uri = Uri.parse(location);
          final path = uri.path;
          final open = controller.openNow;
          Future<void> accountPage(String destination) async {
            if (path == '/profile' && !await controller.checkDraft(() => confirmDiscard(context))) {
              return;
            }
            if (context.mounted) context.go(destination);
          }
          final nested = path.startsWith('/orders/') || path.startsWith('/menu/') ||
              path.startsWith('/reservations/');
          final handleBack = !controller.isSample && path != '/dashboard';
          final launchedFromSettings = const {'/staff', '/earnings', '/reports', '/services'}.contains(path) &&
              uri.queryParameters['from'] == 'business-settings';
          final profileSection = path == '/profile' ? uri.queryParameters['section'] : null;
          final focusedProfile = const {'venue', 'venue-profile', 'venue-contact', 'venue-gallery',
            'verification', 'recovery', 'business-settings-recovery'}.contains(profileSection);
          final scope = controller.businessId;
          final subject = controller.account?.subject;
          final memberships =
              (controller.account?.businessMemberships ?? <String>{}).toList()
                ..sort();
          final businessName = controller.isSample
              ? controller.businessName
              : controller.hasBusinessScope
              ? controller.businessLabel(scope)
              : context.businessText('Business workspace');
          final showBranch =
              !controller.isSample &&
              controller.hasBusinessScope &&
              controller.branches.isNotEmpty;
          final scaleExtra = (MediaQuery.textScalerOf(context).scale(28) - 28)
              .clamp(0.0, 74.0)
              .toDouble();
          // The header can fit both scopes before a tablet has room for a rail.
          // Larger text gets its own branch row rather than narrower buttons.
          final inlineScopes = showBranch &&
              constraints.maxWidth >= 600 &&
              scaleExtra <= 8;
          final headerHeight = 64 + scaleExtra;
          final branchRowHeight = showBranch && !inlineScopes
              ? 56 + scaleExtra
              : 0.0;
          final insets = MediaQuery.paddingOf(context);
          final showDock = !wide && !orderScanner &&
              MediaQuery.viewInsetsOf(context).bottom == 0;
          final highContrast = MediaQuery.highContrastOf(context);
          final useDarkChrome = theme.brightness == Brightness.dark;
          final navigationInk = useDarkChrome
              ? const Color(0xFFFF908B)
              : const Color(0xFFA82222);
          final showsPageWithoutGate = const {
            '/profile',
            '/notifications',
            '/reports',
            '/staff',
            '/earnings',
          }.contains(location.split('?').first);
          // DataGate hides the ShellRoute navigator while it loads or fails.
          // Do not push a picker until that navigator can handle platform Back.
          bool canOpenScopePicker() =>
              !controller.busy &&
              (showsPageWithoutGate ||
                  controller.state == LoadState.data ||
                  controller.state == LoadState.empty);
          final canChooseBusiness =
              canOpenScopePicker() &&
              (controller.isSample || memberships.isNotEmpty);
          String approvalLabel(String? approval) =>
              context.businessText(switch (approval) {
                'approved' => 'Approved',
                'pending' => 'Under review',
                'rejected' => 'Approval declined',
                _ => 'Business setup incomplete',
              });
          String branchStatus() => controller.isSample
              ? context.businessText('Open for business')
              : !controller.canTransact
              ? approvalLabel(controller.businessApproval)
              : context.businessText(
                  controller.selectedBranch?.active == true
                      ? switch (open) {
                          true => 'Open for business',
                          false => 'Closed',
                          null => 'Hours unavailable',
                        }
                      : 'No branch selected',
                );

          bool scopeStillCurrent() =>
              context.mounted &&
              controller.session == SessionStatus.merchant &&
              controller.account?.subject == subject &&
              controller.businessId == scope &&
              canOpenScopePicker();

          Future<void> openBusinessPicker() async {
            if (!scopeStillCurrent()) return;
            final picked = await _showWorkspacePicker(
              context,
              title: context.businessText(
                controller.isSample ? 'Switch sample data' : 'Select business',
              ),
              icon: Icons.storefront_outlined,
              choices: controller.isSample
                  ? [
                      _WorkspaceChoice(
                        'demo-lagos',
                        'Sample · Lagos',
                        selected: scope == 'demo-lagos',
                      ),
                      _WorkspaceChoice(
                        'demo-island',
                        'Sample · Island',
                        selected: scope == 'demo-island',
                      ),
                    ]
                  : [
                      for (final id in memberships)
                        _WorkspaceChoice(
                          id,
                          controller.businessLabel(id),
                          detail: approvalLabel(
                            controller.account?.membershipStatuses[id],
                          ),
                          selected: id == scope,
                        ),
                    ],
            );
            // Re-selecting the current business is a no-op: do not clear its branch.
            if (picked == null || picked == scope || !scopeStillCurrent()) {
              return;
            }
            if (controller.isSample) {
              await controller.selectBusiness(picked);
              return;
            }
            if (!await controller.checkDraft(() => confirmDiscard(context)) ||
                !scopeStillCurrent() ||
                controller.account?.businessMemberships.contains(picked) !=
                    true) {
              return;
            }
            await controller.selectBusiness(picked);
            if (context.mounted) context.go('/dashboard');
          }

          Future<void> openBranchPicker() async {
            if (!scopeStillCurrent() || !controller.hasBusinessScope) return;
            final picked = await _showWorkspacePicker(
              context,
              title: context.businessText('Select branch'),
              icon: Icons.location_on_outlined,
              choices: [
                for (final branch in controller.branches)
                  _WorkspaceChoice(
                    branch.id,
                    branch.name,
                    detail: branch.active
                        ? branch.id == controller.selectedBranchId
                              ? branchStatus()
                              : null
                        : context.businessText('Inactive'),
                    selected: branch.id == controller.selectedBranchId,
                    enabled: branch.active,
                  ),
              ],
            );
            if (picked == null ||
                picked == controller.selectedBranchId ||
                !scopeStillCurrent()) {
              return;
            }
            if (!await controller.checkDraft(() => confirmDiscard(context)) ||
                !scopeStillCurrent() ||
                !controller.hasBusinessScope ||
                !controller.branches.any(
                  (branch) => branch.id == picked && branch.active,
                )) {
              return;
            }
            await controller.selectBranch(picked);
            if (context.mounted) context.go('/dashboard');
          }

          Widget branchTrigger() => _WorkspaceTrigger(
            key: const ValueKey('workspace-branch-trigger'),
            label: context.businessText('Branch'),
            title:
                controller.selectedBranch?.name ??
                context.businessText('Select branch'),
            detail: branchStatus(),
            detailColor: controller.canTransact && open == true
                ? tokens.success
                : null,
            leading: Icons.location_on_outlined,
            icon: Icons.expand_more_rounded,
            onPressed:
                canOpenScopePicker() &&
                    controller.branches.any((branch) => branch.active)
                ? openBranchPicker
                : null,
          );
          return PopScope(
            canPop: !handleBack,
            onPopInvokedWithResult: (didPop, result) {
              if (didPop || !handleBack) return;
              if (context.canPop()) {
                context.pop();
              } else if (nested) {
                context.go('/${uri.pathSegments.first}');
              } else if (launchedFromSettings || focusedProfile ||
                  (path == '/operations' && uri.queryParameters.containsKey('section'))) {
                accountPage('/profile?section=business');
              } else if (profileSection == 'management-recovery') {
                accountPage('/profile?section=management');
              } else if (profileSection == 'management') {
                accountPage('/dashboard');
              } else if (profileSection != null) {
                accountPage('/profile');
              } else {
                context.go('/dashboard');
              }
            },
            child: BusinessNavigationBackdrop(
              topExtent: orderScanner
                  ? 0
                  : insets.top + headerHeight + branchRowHeight,
              bottomExtent: showDock ? 74 + insets.bottom : 0,
              child: Scaffold(
                backgroundColor: Colors.transparent,
            appBar: orderScanner
                ? null
                : AppBar(
                    toolbarHeight: headerHeight,
                    titleSpacing: tokens.toolbarTitleSpacing,
                    backgroundColor: Colors.transparent,
                    surfaceTintColor: Colors.transparent,
                    elevation: 0,
                    scrolledUnderElevation: 0,
                    systemOverlayStyle: SystemUiOverlayStyle(
                      statusBarColor: Colors.transparent,
                      statusBarIconBrightness:
                          useDarkChrome ? Brightness.light : Brightness.dark,
                      statusBarBrightness:
                          useDarkChrome ? Brightness.dark : Brightness.light,
                    ),
                    flexibleSpace: const BusinessNavigationGlass(
                      key: ValueKey('business-glass-toolbar'),
                      topBar: true,
                      child: SizedBox.expand(),
                    ),
                    title: Row(
                      children: [
                        IconButton(
                          tooltip: context.businessText('My account'),
                          padding: EdgeInsets.zero,
                          onPressed: () => accountPage('/profile'),
                          icon: Container(
                            width: tokens.avatarSize,
                            height: tokens.avatarSize,
                            alignment: Alignment.center,
                            decoration: BoxDecoration(
                              color: theme.colorScheme.primary,
                              borderRadius: BorderRadius.circular(
                                tokens.radius12,
                              ),
                            ),
                            child: Text(
                              businessName.isEmpty
                                  ? '–'
                                  : businessName.characters.first.toUpperCase(),
                              style: theme.textTheme.titleSmall?.copyWith(
                                color: theme.colorScheme.onPrimary,
                              ),
                            ),
                          ),
                        ),
                        SizedBox(width: tokens.spacing10),
                        Expanded(
                          child: _WorkspaceTrigger(
                            key: const ValueKey('workspace-business-trigger'),
                            label: context.businessText(
                              controller.isSample
                                  ? 'Sample data'
                                  : 'Business',
                            ),
                            title: businessName,
                            detail: !showBranch ? branchStatus() : null,
                            detailColor: controller.isSample
                                ? tokens.success
                                : null,
                            icon: Icons.expand_more_rounded,
                            onPressed: canChooseBusiness
                                ? openBusinessPicker
                                : null,
                          ),
                        ),
                        if (inlineScopes) ...[
                          SizedBox(width: tokens.spacing10),
                          Expanded(child: branchTrigger()),
                        ],
                      ],
                    ),
                    bottom: showBranch && !inlineScopes
                        ? PreferredSize(
                            preferredSize: Size.fromHeight(branchRowHeight),
                            child: SafeArea(
                              top: false,
                              bottom: false,
                              child: Padding(
                                padding: EdgeInsets.fromLTRB(
                                  tokens.toolbarTitleSpacing,
                                  0,
                                  tokens.toolbarTitleSpacing,
                                  8,
                                ),
                                child: branchTrigger(),
                              ),
                            ),
                          )
                        : null,
                    actions: [
                      IconButton(
                        tooltip: context.businessText('Notifications'),
                        onPressed: () => context.go('/notifications'),
                        style: _workspaceActionStyle(theme, highContrast: highContrast),
                        icon: controller.isSample
                            ? const Icon(Icons.notifications_none)
                            : MerchantBell(
                                key: ValueKey(controller.account?.subject),
                                controller: controller,
                              ),
                      ),
                      const SizedBox(width: 4),
                      Padding(
                        padding: const EdgeInsetsDirectional.only(end: 8),
                        child: IconButton(
                          tooltip: context.businessText(
                            controller.isSample
                                ? 'Profile and settings'
                                : 'Business Management',
                          ),
                          onPressed: () => accountPage(
                            controller.isSample
                                ? '/profile'
                                : '/profile?section=management',
                          ),
                          style: _workspaceActionStyle(theme, highContrast: highContrast),
                          icon: const Icon(Icons.storefront_outlined),
                        ),
                      ),
                    ],
                  ),
            body: SafeArea(
              top: false,
              child: Row(
                children: [
                  if (wide)
                    NavigationRail(
                      selectedIndex: selected,
                      labelType: NavigationRailLabelType.all,
                      onDestinationSelected: (i) => context.go(destinations[i]),
                      destinations: List.generate(
                        5,
                        (i) => NavigationRailDestination(
                          icon: Icon(icons[i]),
                          label: Text(context.businessText(labels[i])),
                        ),
                      ),
                    ),
                  Expanded(
                    child: Column(
                      children: [
                        if (!orderScanner && controller.isSample)
                          Container(
                            color: brand.withValues(alpha: .06),
                            padding: const EdgeInsets.symmetric(
                              horizontal: 16,
                              vertical: 2,
                            ),
                            child: Row(
                              children: [
                                Expanded(
                                  child: Text(
                                    'DEMO · Sample data',
                                    style: TextStyle(
                                      color: Theme.of(
                                        context,
                                      ).colorScheme.onSurfaceVariant,
                                      fontSize: 11,
                                    ),
                                  ),
                                ),
                                  TextButton(
                                    onPressed: () =>
                                        demoControls(context, controller),
                                    child: const Text(
                                      'Demo controls',
                                      style: TextStyle(fontSize: 11),
                                    ),
                                  ),
                              ],
                            ),
                          ),
                      if (launchedFromSettings)
                        Align(
                          alignment: AlignmentDirectional.centerStart,
                          child: Padding(
                            padding: const EdgeInsetsDirectional.only(start: 12),
                            child: TextButton.icon(
                              onPressed: () {
                                if (context.canPop()) {
                                  context.pop();
                                } else {
                                  accountPage('/profile?section=business');
                                }
                              },
                              icon: const Icon(Icons.arrow_back, size: 18),
                              label: Text(context.businessText('Business settings')),
                            ),
                          ),
                        ),
                      if (controller.refreshFailed)
                        Material(color: theme.colorScheme.errorContainer,
                          child: Padding(padding: const EdgeInsets.symmetric(horizontal: 12),
                            child: Row(children: [
                              Expanded(child: Semantics(liveRegion: true, child: Text(
                                context.businessText('Updates paused. Showing saved data.'),
                                style: theme.textTheme.bodySmall?.copyWith(
                                  color: theme.colorScheme.onErrorContainer)))),
                              TextButton(onPressed: controller.busy ? null : controller.refreshCommerce,
                                  child: Text(context.businessText('Retry'))),
                            ]))),
                      if (controller.error != null &&
                            controller.state != LoadState.error)
                          Padding(
                            padding: const EdgeInsets.all(8),
                            child: Text(
                              controller.error!,
                          style: TextStyle(color: theme.colorScheme.error),
                            ),
                          ),
                        Expanded(
                          child: showsPageWithoutGate
                              ? child
                              : DataGate(
                            controller: controller,
                            child: !controller.isSample &&
                                    controller.hasBusinessScope &&
                                    destinations.contains(location.split('?').first)
                                ? RefreshIndicator(
                                  onRefresh: () async {
                                    if (controller.hasDraft) {
                                      await controller.refreshCommerce();
                                    } else {
                                      await controller.reload();
                                    }
                                  },
                                    child: child,
                                  )
                                : child,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            bottomNavigationBar: !showDock
                ? null
                : SafeArea(
                    top: false,
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(
                        constraints.maxWidth < 360 ? 10 : 16,
                        0,
                        constraints.maxWidth < 360 ? 10 : 16,
                        10,
                      ),
                      child: DecoratedBox(
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(26),
                          boxShadow: [
                            if (!highContrast)
                              BoxShadow(
                                color: Colors.black.withValues(
                                  alpha: useDarkChrome ? .34 : .14,
                                ),
                                blurRadius: 20,
                                offset: const Offset(0, 6),
                              ),
                          ],
                        ),
                        child: Material(
                          key: const ValueKey('business-floating-navigation'),
                          type: MaterialType.transparency,
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(26),
                          ),
                          clipBehavior: Clip.antiAlias,
                          child: BusinessNavigationGlass(
                            key: const ValueKey('business-glass-dock'),
                            radius: BorderRadius.circular(26),
                            child: NavigationBarTheme(
                              data: NavigationBarTheme.of(context).copyWith(
                                labelTextStyle: WidgetStateProperty.resolveWith(
                                  (states) => TextStyle(
                                    fontSize: 11,
                                    color: states.contains(WidgetState.selected)
                                        ? navigationInk : tokens.mutedText,
                                  ),
                                ),
                              ),
                              child: NavigationBar(
                                backgroundColor: Colors.transparent,
                                surfaceTintColor: Colors.transparent,
                                elevation: 0,
                                height: 64,
                                selectedIndex: selected,
                                onDestinationSelected: (i) =>
                                    context.go(destinations[i]),
                                destinations: List.generate(
                                  5,
                                  (i) => NavigationDestination(
                                    icon: Icon(
                                      icons[i],
                                      color: i == selected
                                          ? navigationInk
                                          : tokens.mutedText,
                                    ),
                                    label: context.businessText(labels[i]),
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
        },
      );
    },
  );
}

Future<void> demoControls(BuildContext context, BusinessController c) {
  final orderCode = TextEditingController();
  return showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    builder: (sheet) {
      void testOrderScan(String value) {
        final result = c.scan(order: true, code: value.trim());
        Navigator.pop(sheet);
        preview(context, 'Order scan test', result);
      }

      return SafeArea(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const Text(
                'Demo controls',
                style: TextStyle(fontSize: 22, fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: 12),
              const Text(
                'Use these controls to inspect loading, empty and error states. Changes are local to this session.',
                style: TextStyle(color: muted),
              ),
              if (c.isSample) ...[
                const SizedBox(height: 16),
                const Text(
                  'Order scanner tests',
                  style: TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        key: const ValueKey('demo-order-sample-code'),
                        controller: orderCode,
                        decoration: const InputDecoration(
                          hintText: 'Sample order code',
                          isDense: true,
                        ),
                        onSubmitted: testOrderScan,
                      ),
                    ),
                    const SizedBox(width: 8),
                    FilledButton(
                      onPressed: () => testOrderScan(orderCode.text),
                      child: const Text('Check'),
                    ),
                  ],
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  children: [
                    for (final entry in const {
                      'Valid': 'order-1',
                      'Invalid': 'INVALID',
                      'Already used': 'USED',
                      'Failure': 'FAIL',
                    }.entries)
                      OutlinedButton(
                        onPressed: () => testOrderScan(entry.value),
                        child: Text(entry.key),
                      ),
                  ],
                ),
              ],
              const SizedBox(height: 12),
              for (final scenario in DemoScenario.values)
                ListTile(
                  title: Text('Load ${scenario.name} scenario'),
                  enabled: !c.busy,
                  onTap: () {
                    Navigator.pop(sheet);
                    c.scenario(scenario);
                  },
                ),
              ListTile(
                title: const Text('Fail next sample write'),
                enabled: !c.busy && c.repository is MockBusinessRepository,
                onTap: () {
                  (c.repository as MockBusinessRepository).failNextWrite = true;
                  Navigator.pop(sheet);
                  preview(
                    context,
                    'Failure armed',
                    'The next menu, order or service change will fail without changing its data.',
                  );
                },
              ),
              ListTile(
                title: const Text('Reset sample data'),
                enabled: !c.busy,
                onTap: () {
                  Navigator.pop(sheet);
                  c.reset();
                },
              ),
              ListTile(
                title: const Text('Log Out'),
                onTap: () {
                  Navigator.pop(sheet);
                  c.logout();
                },
              ),
            ],
          ),
        ),
      );
    },
  ).whenComplete(orderCode.dispose);
}

ButtonStyle _workspaceActionStyle(
  ThemeData theme, {
  required bool highContrast,
}) => IconButton.styleFrom(
  backgroundColor: theme.colorScheme.surfaceContainerHighest.withValues(
    alpha: highContrast ? 1 : .76,
  ),
  foregroundColor: theme.colorScheme.onSurface,
  shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
  minimumSize: const Size(48, 48),
  padding: EdgeInsets.zero,
);

class _WorkspaceTrigger extends StatelessWidget {
  const _WorkspaceTrigger({
    super.key,
    required this.label,
    required this.title,
    required this.icon,
    required this.onPressed,
    this.leading,
    this.detail,
    this.detailColor,
  });

  final String label;
  final String title;
  final IconData icon;
  final VoidCallback? onPressed;
  final IconData? leading;
  final String? detail;
  final Color? detailColor;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    final radius = BorderRadius.circular(16);
    return Tooltip(
      message: [label, title, if (detail != null) detail!].join(' · '),
      excludeFromSemantics: true,
      child: Material(
        color: colors.surfaceContainerHighest.withValues(
          alpha: MediaQuery.highContrastOf(context) ? 1 : .76,
        ),
        borderRadius: radius,
        child: InkWell(
          borderRadius: radius,
          focusColor: colors.primary.withValues(alpha: .18),
          onTap: onPressed,
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 48),
            child: Padding(
              padding: const EdgeInsetsDirectional.fromSTEB(12, 4, 10, 4),
              child: Row(
                children: [
                  if (leading != null) ...[
                    Icon(leading, size: 17, color: colors.onSurfaceVariant),
                    const SizedBox(width: 7),
                  ],
                  Expanded(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text.rich(
                          TextSpan(
                            text: label,
                            children: [
                              if (detail != null)
                                TextSpan(
                                  text: ' · $detail',
                                  style: TextStyle(color: detailColor),
                                ),
                            ],
                          ),
                          style: theme.textTheme.labelSmall?.copyWith(
                            color: colors.onSurfaceVariant,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                        Text(
                          title,
                          style: theme.textTheme.titleSmall?.copyWith(
                            fontWeight: FontWeight.w700,
                          ),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                        ),
                      ],
                    ),
                  ),
                  if (onPressed != null) ...[
                    const SizedBox(width: 4),
                    Icon(icon, size: 18, color: colors.onSurfaceVariant),
                  ],
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _WorkspaceChoice {
  const _WorkspaceChoice(
    this.id,
    this.label, {
    this.detail,
    this.selected = false,
    this.enabled = true,
  });

  final String id;
  final String label;
  final String? detail;
  final bool selected;
  final bool enabled;
}

Future<String?> _showWorkspacePicker(
  BuildContext context, {
  required String title,
  required IconData icon,
  required List<_WorkspaceChoice> choices,
}) {
  final media = MediaQuery.of(context);
  final colors = Theme.of(context).colorScheme;
  final close = context.businessText('Close');
  final material = MaterialLocalizations.of(context);
  // Keep the current item visible and focusable even for long membership lists.
  final ordered = [
    ...choices.where((choice) => choice.selected),
    ...choices.where((choice) => !choice.selected),
  ];
  final focusChoice =
      ordered
          .where((choice) => choice.selected && choice.enabled)
          .firstOrNull ??
      ordered.where((choice) => choice.enabled).firstOrNull;
  final wide = media.size.width >= 760;
  final reduced = media.disableAnimations || media.accessibleNavigation;
  final radius = BorderRadius.circular(26);

  Widget panel(BuildContext routeContext) => CallbackShortcuts(
    bindings: {
      const SingleActivator(LogicalKeyboardKey.escape): () =>
          Navigator.pop(routeContext),
    },
    child: FocusScope(
      child: ConstrainedBox(
        key: const ValueKey('workspace-picker-panel'),
        constraints: BoxConstraints(
          maxHeight: media.size.height * (wide ? .74 : .72),
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (!wide)
              ExcludeSemantics(
                child: Container(
                  width: 32,
                  height: 4,
                  margin: const EdgeInsets.only(top: 9),
                  decoration: BoxDecoration(
                    color: colors.outlineVariant,
                    borderRadius: BorderRadius.circular(4),
                  ),
                ),
              ),
            Padding(
              padding: const EdgeInsetsDirectional.fromSTEB(16, 8, 8, 8),
              child: Row(
                children: [
                  Container(
                    width: 40,
                    height: 40,
                    decoration: BoxDecoration(
                      color: colors.primary.withValues(alpha: .10),
                      borderRadius: BorderRadius.circular(13),
                    ),
                    child: Icon(icon, color: colors.primary, size: 22),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Semantics(
                      header: true,
                      namesRoute: true,
                      child: Text(
                        title,
                        style: Theme.of(routeContext).textTheme.titleLarge,
                      ),
                    ),
                  ),
                  IconButton(
                    tooltip: close,
                    onPressed: () => Navigator.pop(routeContext),
                    icon: const Icon(Icons.close_rounded),
                  ),
                ],
              ),
            ),
            Flexible(
              child: ListView(
                primary: false,
                shrinkWrap: true,
                padding: const EdgeInsets.fromLTRB(10, 0, 10, 10),
                children: [
                  for (final choice in ordered)
                    Padding(
                      padding: const EdgeInsets.only(bottom: 4),
                      child: ListTile(
                        key: ValueKey('workspace-choice-${choice.id}'),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(15),
                        ),
                        selected: choice.selected,
                        selectedTileColor: colors.primary.withValues(
                          alpha: .10,
                        ),
                        autofocus: identical(choice, focusChoice),
                        enabled: choice.enabled,
                        title: Text(
                          choice.label,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                        ),
                        subtitle: choice.detail == null
                            ? null
                            : Text(choice.detail!),
                        trailing: choice.selected
                            ? Icon(
                                Icons.check_circle_rounded,
                                color: colors.primary,
                              )
                            : null,
                        onTap: choice.enabled
                            ? () => Navigator.pop(routeContext, choice.id)
                            : null,
                      ),
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    ),
  );

  if (wide) {
    return showDialog<String>(
      context: context,
      barrierLabel: material.modalBarrierDismissLabel,
      animationStyle: reduced ? AnimationStyle.noAnimation : null,
      builder: (routeContext) => Dialog(
        key: const ValueKey('workspace-picker-dialog'),
        constraints: const BoxConstraints(maxWidth: 480),
        insetPadding: const EdgeInsets.all(24),
        shape: RoundedRectangleBorder(borderRadius: radius),
        clipBehavior: Clip.antiAlias,
        backgroundColor: colors.surface,
        child: panel(routeContext),
      ),
    );
  }
  return showModalBottomSheet<String>(
    context: context,
    useSafeArea: true,
    isScrollControlled: true,
    barrierLabel: material.modalBarrierDismissLabel,
    backgroundColor: Colors.transparent,
    constraints: const BoxConstraints(maxWidth: 520),
    sheetAnimationStyle: reduced ? AnimationStyle.noAnimation : null,
    builder: (routeContext) => SafeArea(
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(10, 0, 10, 8),
        child: Material(
          key: const ValueKey('workspace-picker-sheet'),
          color: colors.surface,
          borderRadius: radius,
          clipBehavior: Clip.antiAlias,
          elevation: 12,
          child: panel(routeContext),
        ),
      ),
    ),
  );
}

import 'package:flutter/foundation.dart' show defaultTargetPlatform, kIsWeb, kReleaseMode;
import '../core/business_push.dart';
import '../shared/business_language.dart';
import 'package:faji_flutter_core/security_screen.dart';
import 'dart:async';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';

import 'package:flutter/material.dart';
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
  return GoRouter(
    initialLocation: initialLocation ?? (embedded ? '/login' : null),
    overridePlatformDefaultLocation: embedded,
    routerNeglect: embedded,
    refreshListenable: controller,
    redirect: (context, state) async {
      final path = state.uri.path;
      final public =
          path == '/onboarding' || path == '/login' || path == '/register';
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
            child: Scaffold(
            appBar: orderScanner
                ? null
                : AppBar(
                    toolbarHeight: tokens.toolbarHeight,
                    titleSpacing: tokens.toolbarTitleSpacing,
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
                      controller.businessName.characters.first.toUpperCase(),
                            style: theme.textTheme.titleSmall?.copyWith(
                              color: theme.colorScheme.onPrimary,
                            ),
                          ),
                    ),
                  ),
                        SizedBox(width: tokens.spacing10),
                        Expanded(
                          child: PopupMenuButton<String>(
                            tooltip: controller.isSample
                                ? 'Switch sample data'
                                : 'Select business or branch',
                            enabled:
                                !controller.busy &&
                                (controller.hasBusinessScope ||
                                    controller
                                            .account
                                            ?.businessMemberships
                                            .isNotEmpty ==
                                        true),
                      onSelected: (value) async {
                        if (controller.isSample) {
                          await controller.selectBusiness(value);
                          return;
                        }
                        if (controller.busy) return;
                          if (!await controller.checkDraft(() => confirmDiscard(context)) ||
                              !context.mounted || controller.busy) { return; }
                          if (value.startsWith('business:')) {
                          final id = value.substring(9);
                          if (id == controller.businessId) return;
                          await controller.selectBusiness(id);
                        } else {
                          if (value == controller.selectedBranchId) return;
                          await controller.selectBranch(value);
                        }
                        if (context.mounted) context.go('/dashboard');
                      },
                            itemBuilder: (_) => controller.isSample
                                ? const [
                                    PopupMenuItem(
                                      value: 'demo-lagos',
                                      child: Text('Sample · Lagos'),
                                    ),
                                    PopupMenuItem(
                                      value: 'demo-island',
                                      child: Text('Sample · Island'),
                                    ),
                                  ]
                                : [
                                    for (final business
                                        in (controller
                                                    .account
                                                    ?.businessMemberships ??
                                                {})
                                            .toList()
                                          ..sort())
                              CheckedPopupMenuItem(
                                value: 'business:$business',
                                checked: controller.businessId == business,
                                child: Text(controller.businessLabel(business)),
                              ),
                            if (controller.branches.isNotEmpty) const PopupMenuDivider(),
                            for (final branch in controller.branches)
                              CheckedPopupMenuItem(
                                value: branch.id,
                                enabled: branch.active,
                                checked: controller.selectedBranchId == branch.id,
                                child: Text('Branch · ${branch.name}'),
                              ),
                                  ],
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Row(
                                  children: [
                                    Flexible(
                                      child: Text(
                                        controller.businessName,
                                        style: theme.textTheme.labelLarge,
                                        overflow: TextOverflow.ellipsis,
                                      ),
                                    ),
                                    Icon(
                                      Icons.expand_more,
                                      size: tokens.spacing16,
                                    ),
                                  ],
                                ),
                                Row(
                                  children: [
                                    Icon(
                                      Icons.circle,
                                      size: tokens.businessStatusDotSize,
                                  color: controller.canTransact && open == true
                                          ? tokens.success
                                          : theme.colorScheme.onSurfaceVariant,
                                    ),
                                    SizedBox(width: tokens.spacing4),
                                    Flexible(
                                      child: Text(
                                        controller.isSample
                                            ? 'Open for business'
                                            : switch (controller.businessApproval) {
                                      'approved' => controller.selectedBranch?.active == true
                                      ? context.businessText(switch (open) {
                                          true => 'Open for business',
                                          false => 'Closed',
                                          null => 'Hours unavailable',
                                        }) : context.businessText('No branch selected'),
                                                'pending' => context.businessText('Under review'),
                                                'rejected' => context.businessText('Approval declined'),
                                                _ => context.businessText('Business setup incomplete'),
                                              },
                                        maxLines: 1,
                                        overflow: TextOverflow.ellipsis,
                                        style: theme.textTheme.labelSmall?.copyWith(
                                    color: controller.canTransact && open == true
                                              ? tokens.success
                                              : theme.colorScheme.onSurfaceVariant,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
            bottom: !controller.isSample && controller.branches.where((b) => b.active).length > 1
                ? PreferredSize(
                    preferredSize: const Size.fromHeight(46),
                    child: Padding(
                      padding: const EdgeInsets.symmetric(horizontal: 18),
                      child: DropdownButtonHideUnderline(child: DropdownButton<String>(
                        isExpanded: true,
                        value: controller.selectedBranchId,
                    hint: Text(context.businessText('Select branch')),
                        items: [
                          for (final branch in controller.branches)
                            DropdownMenuItem(value: branch.id, enabled: branch.active,
                              child: Text(branch.name, overflow: TextOverflow.ellipsis)),
                        ],
                        onChanged: controller.busy ? null : (id) async {
                        if (id == null || id == controller.selectedBranchId) return;
                        if (!await controller.checkDraft(() => confirmDiscard(context)) ||
                            !context.mounted || controller.busy) { return; }
                        await controller.selectBranch(id);
                          if (context.mounted) context.go('/dashboard');
                        },
                      )),
                    ),
                  ) : null,
            actions: [
                      IconButton(
                        tooltip: 'Notifications',
                        onPressed: () => context.go('/notifications'),
                        style: IconButton.styleFrom(
                          backgroundColor: Theme.of(
                            context,
                          ).colorScheme.surfaceContainerHighest,
                          shape: const CircleBorder(),
                          fixedSize: Size(
                            tokens.actionButtonSize,
                            tokens.actionButtonSize,
                          ),
                          padding: EdgeInsets.zero,
                        ),
                        icon: controller.isSample
                            ? const Icon(Icons.notifications_none)
                            : MerchantBell(key: ValueKey(controller.account?.subject), controller: controller),
                      ),
                      IconButton(
                tooltip: controller.isSample ? 'Profile and settings' : 'Business Management',
                    onPressed: () => accountPage(controller.isSample ? '/profile' : '/profile?section=management'),
                        style: IconButton.styleFrom(
                          backgroundColor: Theme.of(
                            context,
                          ).colorScheme.surfaceContainerHighest,
                          shape: const CircleBorder(),
                          fixedSize: Size(
                            tokens.actionButtonSize,
                            tokens.actionButtonSize,
                          ),
                          padding: EdgeInsets.zero,
                        ),
                icon: const Icon(Icons.storefront_outlined),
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
                          child: const ['/profile', '/notifications', '/reports', '/staff', '/earnings'].contains(location.split('?').first)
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
            bottomNavigationBar:
                wide || orderScanner || MediaQuery.viewInsetsOf(context).bottom > 0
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
                      child: Material(
                        key: const ValueKey('business-floating-navigation'),
                        color: tokens.surface,
                        surfaceTintColor: Colors.transparent,
                        shadowColor: Colors.black.withValues(
                          alpha: Theme.of(context).brightness == Brightness.dark
                              ? .40
                              : .14,
                        ),
                        elevation: 8,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(26),
                          side: BorderSide(color: tokens.border),
                        ),
                        clipBehavior: Clip.antiAlias,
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
                                color: i == selected ? brand : tokens.mutedText,
                              ),
                              label: context.businessText(labels[i]),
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

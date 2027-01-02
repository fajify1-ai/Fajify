import 'dart:async';

import '../../../profile/application/customer_avatar_store.dart';
import '../../../profile/presentation/customer_avatar.dart';
import '../../../customer_app_services.dart';
import '../../data/repositories/customer_profile_repository.dart';
import '../../../auth/presentation/auth_scope.dart';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';

class HomeHeader extends StatefulWidget {
  const HomeHeader({
    super.key,
    this.repository,
    this.figmaReview = false,
    this.clock,
  });
  final DateTime Function()? clock;
  final bool figmaReview;
  final CustomerProfileRepository? repository;

  @override
  State<HomeHeader> createState() => _HomeHeaderState();
}

class _HomeHeaderState extends State<HomeHeader> with WidgetsBindingObserver {
  late String _greeting = greetingForTime(_now());
  Timer? _clockTimer;
  String? _subject;
  CustomerProfileRepository? _activeRepository;
  DateTime _now() => widget.clock?.call() ?? DateTime.now();

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    CustomerAvatarStore.instance.addListener(_profileChanged);
    _clockTimer = Timer.periodic(const Duration(minutes: 1), (_) {
      _refreshGreeting();
      _refreshUnread();
    });
  }

  void _refreshGreeting() {
    final value = greetingForTime(_now());
    if (mounted && value != _greeting) setState(() => _greeting = value);
  }

  void _refreshUnread() {
    if (!mounted ||
        _subject == null ||
        ModalRoute.of(context)?.isCurrent == false ||
        WidgetsBinding.instance.lifecycleState == AppLifecycleState.paused ||
        WidgetsBinding.instance.lifecycleState == AppLifecycleState.detached) {
      return;
    }
    final services = context
        .getInheritedWidgetOfExactType<CustomerServicesScope>()
        ?.services;
    final controller = services?.notifications;
    if (controller != null &&
        controller.subject == _subject &&
        !controller.loading &&
        !controller.writing) {
      unawaited(controller.refreshUnread());
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      _refreshGreeting();
      _profileChanged();
      _refreshUnread();
    }
  }

  void _profileChanged() {
    final repository = _activeRepository;
    if (mounted && repository != null) {
      unawaited(_loadHeader(repository, retain: true));
    }
  }

  @override
  void dispose() {
    _clockTimer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    CustomerAvatarStore.instance.removeListener(_profileChanged);
    ++_request;
    super.dispose();
  }

  String _name = '';
  String? _photoUrl;
  bool _loading = true;

  Object? _session;
  bool _allowed = false;
  bool _initialized = false;
  int _request = 0;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _resolveProfile();
  }

  @override
  void didUpdateWidget(HomeHeader oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository ||
        oldWidget.figmaReview != widget.figmaReview) {
      _initialized = false;
      _resolveProfile();
    }
  }

  void _resolveProfile() {
    final auth = context
        .dependOnInheritedWidgetOfExactType<AuthScope>()
        ?.notifier;
    final subject = auth?.canAccessCustomer == true
        ? auth?.state.session?.subject
        : null;
    _subject = subject;
    final injected = widget.repository;
    if (injected != null) {
      if (!_initialized) {
        _initialized = true;
        _activeRepository = injected;
        unawaited(_loadHeader(injected));
      }
      return;
    }
    if (auth == null) {
      if (!_initialized) {
        _initialized = true;
        _activeRepository = null;
        _name = 'Welcome';
        _photoUrl = null;
        _loading = false;
        ++_request;
      }
      return;
    }
    final session = subject;
    final allowed = auth.canAccessCustomer;
    if (!_initialized || session != _session || allowed != _allowed) {
      _initialized = true;
      _session = session;
      _allowed = allowed;
      _activeRepository = AuthenticatedCustomerProfileRepository(auth);
      unawaited(_loadHeader(_activeRepository!));
    }
  }

  Future<void> _loadHeader(
    CustomerProfileRepository repository, {
    bool retain = false,
  }) async {
    final request = ++_request;
    if (!retain) {
      _name = '';
      _photoUrl = null;
      _loading = true;
    }
    CustomerProfile? profile;
    try {
      profile = await repository.loadCurrentProfile();
    } catch (_) {
      // A real network/profile error can fail independently of sign-in.
    }
    if (!mounted || request != _request) return;
    setState(() {
      _greeting = greetingForTime(_now());
      _name =
          profile?.fullName ??
          (retain && _name.isNotEmpty ? _name : 'Profile unavailable');
      _photoUrl = profile?.photoUrl;
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    return Row(
      key: const ValueKey('home-header'),
      crossAxisAlignment: CrossAxisAlignment.center,
      children: [
        if (_subject != null && _photoUrl == null && !_loading)
          CustomerAvatar(
            subject: _subject,
            displayName: _name,
            size: 48,
            borderWidth: 2,
          )
        else
          _ProfileAvatar(name: _name, photoUrl: _photoUrl, loading: _loading),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  Flexible(
                    child: Text(
                      _greeting,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: dark
                            ? FajiColors.darkInk
                            : const Color(0xff1a1a1a),
                        fontFamily: FajiTypography.bodyFamily,
                        fontSize: 20,
                        fontWeight: FontWeight.w700,
                        letterSpacing: -0.7,
                      ),
                    ),
                  ),
                  const SizedBox(width: 5),
                  const Icon(
                    Icons.auto_awesome,
                    color: FajiColors.primary,
                    size: 16,
                  ),
                ],
              ),
              const SizedBox(height: 4),
              _loading
                  ? Semantics(
                      key: const ValueKey('loading'),
                      label: 'Loading customer profile',
                      liveRegion: true,
                      child: const SizedBox(
                        width: 112,
                        height: 14,
                        child: DecoratedBox(
                          decoration: BoxDecoration(
                            color: FajiColors.mutedSurface,
                            borderRadius: BorderRadius.all(Radius.circular(8)),
                          ),
                        ),
                      ),
                    )
                  : Text(
                      _name,
                      key: const ValueKey('name'),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: dark
                            ? FajiColors.darkMutedForeground
                            : const Color(0xff777777),
                        fontFamily: FajiTypography.bodyFamily,
                        fontSize: 14,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
            ],
          ),
        ),
        const SizedBox(width: 12),
        Builder(
          builder: (context) {
            final controller = CustomerServicesScope.maybeOf(context)
                ?.notifications;
            void open() {
              HapticFeedback.lightImpact();
              Navigator.of(context).pushNamed('/customer/notifications');
            }

            if (controller == null) return _NotificationButton(onTap: open);
            return AnimatedBuilder(
              animation: controller,
              builder: (context, _) => _NotificationButton(
                onTap: open,
                unread: controller.subject == _subject
                    ? controller.unread ?? 0
                    : 0,
              ),
            );
          },
        ),
      ],
    );
  }
}

String greetingForTime(DateTime time) {
  if (time.hour >= 5 && time.hour < 12) return 'Good morning';
  if (time.hour >= 12 && time.hour < 17) return 'Good afternoon';
  if (time.hour >= 17 && time.hour < 22) return 'Good evening';
  return 'Good night';
}

class _ProfileAvatar extends StatelessWidget {
  const _ProfileAvatar({
    required this.name,
    required this.photoUrl,
    required this.loading,
  });

  final String name;
  final String? photoUrl;
  final bool loading;

  @override
  Widget build(BuildContext context) {
    if (loading) {
      return const CircleAvatar(
        radius: 24,
        backgroundColor: FajiColors.mutedSurface,
      );
    }
    final fallback = _InitialsAvatar(name: name);
    final url = photoUrl;
    if (url == null || url.isEmpty) {
      return CircleAvatar(
        radius: 24,
        backgroundColor: Colors.white,
        child: fallback,
      );
    }

    return CircleAvatar(
      radius: 24,
      backgroundColor: Colors.white,
      child: Padding(
        padding: const EdgeInsets.all(2),
        child: ClipOval(
          child: Image.network(
            url,
            width: 44,
            height: 44,
            fit: BoxFit.cover,
            loadingBuilder: (context, child, progress) =>
                progress == null ? child : fallback,
            errorBuilder: (_, _, _) => fallback,
          ),
        ),
      ),
    );
  }
}

class _InitialsAvatar extends StatelessWidget {
  const _InitialsAvatar({required this.name});

  final String name;

  @override
  Widget build(BuildContext context) {
    final parts = name
        .trim()
        .split(RegExp(r'\s+'))
        .where((part) => part.isNotEmpty)
        .toList();
    final initials = parts.isEmpty
        ? 'F'
        : parts.take(2).map((part) => part[0]).join().toUpperCase();
    return CircleAvatar(
      radius: 24,
      backgroundColor: FajiColors.surface,
      child: Text(
        initials,
        style: const TextStyle(
          color: FajiColors.textPrimary,
          fontSize: 17,
          fontWeight: FontWeight.w800,
        ),
      ),
    );
  }
}

class _NotificationButton extends StatelessWidget {
  const _NotificationButton({required this.onTap, this.unread = 0});
  final int unread;

  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: FajiColors.surface,
      shape: CircleBorder(side: BorderSide(color: FajiColors.border)),
      elevation: 1,
      shadowColor: const Color(0x1f000000),
      child: InkWell(
        onTap: onTap,
        customBorder: const CircleBorder(),
        child: Tooltip(
          message: 'Notifications',
          child: Semantics(
            label: 'Notifications',
            button: true,
            child: SizedBox(
              width: 44,
              height: 44,
              child: Stack(
                children: [
                  const Center(
                    child: Icon(
                      Icons.notifications_none_rounded,
                      color: FajiColors.primary,
                      size: 20,
                    ),
                  ),
                  if (unread > 0)
                    Positioned(
                      top: 9,
                      right: 9,
                      child: Container(
                        width: 8,
                        height: 8,
                        decoration: BoxDecoration(
                          color: FajiColors.primary,
                          shape: BoxShape.circle,
                          border: Border.all(
                            color: FajiColors.surface,
                            width: 2,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}

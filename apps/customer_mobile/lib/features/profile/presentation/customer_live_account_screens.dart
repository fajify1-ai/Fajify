import 'package:flutter/material.dart';

import '../../../core/theme/faji_colors.dart';
import '../../auth/presentation/customer_auth_navigation.dart';
import '../../customer_app_services.dart';
import '../../events/customer_hosted_events_screens.dart';
import '../../legal/presentation/legal_routes.dart';

import '../../auth/presentation/auth_scope.dart';
import '../../home/data/development_discovery_placeholders.dart';
import '../../home/presentation/widgets/floating_home_nav.dart';
import '../application/customer_theme_preferences.dart';
import 'customer_profile_content.dart';

/// Settings mirrors the Figma Account, Notifications, Preferences and Info
/// groups. Appearance is a device setting. Unsupported provider preferences
/// are intentionally disabled in live mode and interactive in design review.
class CustomerLiveSettingsScreen extends StatefulWidget {
  const CustomerLiveSettingsScreen({
    super.key,
    this.demoConfiguration = DiscoveryDemoConfiguration.development,
  });
  final DiscoveryDemoConfiguration demoConfiguration;
  @override
  State<CustomerLiveSettingsScreen> createState() =>
      _CustomerLiveSettingsScreenState();
}

class _CustomerLiveSettingsScreenState
    extends State<CustomerLiveSettingsScreen> {
  bool _push = true, _email = false, _location = true;
  String _language = 'English', _currency = 'NGN ₦';
  bool get _preview => widget.demoConfiguration.isFigmaHomeReview;
  bool get _dark => Theme.of(context).brightness == Brightness.dark;
  Color get _surface => _dark ? const Color(0xFF1C1C1C) : Colors.white;
  Color get _bg => _dark ? const Color(0xFF0F0F0F) : const Color(0xFFF8F8F8);
  Color get _border =>
      _dark ? const Color(0xFF2A2A2A) : const Color(0xFFE8E8E8);
  Color get _muted => _dark ? const Color(0xFF888888) : const Color(0xFF777477);
  void _go(String name) => Navigator.of(context).pushNamed<void>(name);
  void _detail(String title, Widget body) => Navigator.of(context).push<void>(
    MaterialPageRoute(
      builder: (_) => Scaffold(
        appBar: AppBar(
          title: Text(
            title,
            style: const TextStyle(fontWeight: FontWeight.w800),
          ),
        ),
        body: ListView(padding: const EdgeInsets.all(20), children: [body]),
      ),
    ),
  );
  void _personal() {
    if (AuthScope.maybeOf(context)?.canAccessCustomer != true) {
      _go(CustomerDestination.profile);
      return;
    }
    Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => const Scaffold(appBar: null, body: _PersonalInfoPage()),
      ),
    );
  }

  Future<void> _pick(
    String title,
    List<String> options,
    String current,
    ValueChanged<String> select,
  ) async {
    final choice = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      useSafeArea: true,
      backgroundColor: _surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      builder: (sheet) => SafeArea(
        top: false,
        child: ListView(
          shrinkWrap: true,
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
              child: Text(
                title,
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w900,
                ),
              ),
            ),
            for (final option in options) ...[
              Divider(height: 1, color: Theme.of(sheet).dividerColor),
              ListTile(
                contentPadding: const EdgeInsets.symmetric(horizontal: 20),
                title: Text(
                  option,
                  style: const TextStyle(fontWeight: FontWeight.w600),
                ),
                trailing: current == option
                    ? const Icon(Icons.check, color: FajiColors.primary)
                    : null,
                onTap: () => Navigator.pop(sheet, option),
              ),
            ],
          ],
        ),
      ),
    );
    if (mounted && choice != null) select(choice);
  }

  void _emailPreferences() => _detail(
    'Email Preferences',
    Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Stay in the loop',
          style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 10),
        const Text(
          'Manage optional promotional email updates. Essential order, security and booking communications are separate.',
        ),
        const SizedBox(height: 18),
        Card(
          child: StatefulBuilder(
            builder: (context, update) => SwitchListTile(
              title: const Text('Email Updates'),
              subtitle: Text(
                _preview
                    ? 'Design preview only'
                    : 'Server preferences are not configured',
              ),
              value: _preview && _email,
              onChanged: !_preview
                  ? null
                  : (v) {
                      if (mounted) setState(() => _email = v);
                      update(() {});
                    },
            ),
          ),
        ),
      ],
    ),
  );

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: _bg,
    appBar: AppBar(
      title: const Text(
        'Settings',
        style: TextStyle(
          fontSize: 24,
          fontWeight: FontWeight.w900,
          letterSpacing: -.7,
        ),
      ),
      toolbarHeight: 64,
      backgroundColor: _surface,
      shape: Border(bottom: BorderSide(color: _border)),
    ),
    bottomNavigationBar: AuthScope.maybeOf(context)?.canAccessCustomer != true
        ? null
        : SizedBox(
            height: 94 + MediaQuery.viewPaddingOf(context).bottom,
            child: FloatingHomeNav(
              currentItem: HomeNavItem.profile,
              showQuickActions: false,
              onPlanForMe: () {},
              onBrowsePlans: () {},
              onNavigation: (item) {
                final nav = Navigator.of(context);
                switch (item) {
                  case HomeNavItem.home:
                    nav.popUntil(
                      (route) =>
                          route.settings.name == CustomerDestination.home ||
                          route.isFirst,
                    );
                  case HomeNavItem.profile:
                    nav.maybePop();
                  case HomeNavItem.wishlist:
                    nav.pushReplacementNamed(CustomerDestination.wishlist);
                  case HomeNavItem.bookings:
                    nav.pushReplacementNamed(CustomerDestination.bookings);
                }
              },
            ),
          ),
    body: ListView(
      padding: const EdgeInsets.fromLTRB(20, 20, 20, 32),
      children: [
        _section('ACCOUNT', [
          _row(Icons.person_outline_rounded, 'Personal Information', _personal),
          _row(
            Icons.lock_outline_rounded,
            'Change Password',
            () => _detail(
              'Change Password',
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Protect your account',
                    style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800),
                  ),
                  const SizedBox(height: 12),
                  const Text(
                    'Use the secure account recovery flow to reset your password when the identity provider supports it. Never share your password or reset code.',
                  ),
                  const SizedBox(height: 20),
                  FilledButton(
                    onPressed: () => _go('/account-recovery'),
                    child: const Text('Continue to account recovery'),
                  ),
                  TextButton(
                    onPressed: () => _go(CustomerDestination.accountSecurity),
                    child: const Text('Account Security'),
                  ),
                ],
              ),
            ),
          ),
          _row(
            Icons.mail_outline_rounded,
            'Email Preferences',
            _emailPreferences,
          ),
          _row(
            Icons.phone_outlined,
            'Phone Number',
            () => _go(CustomerDestination.accountSecurity),
          ),
        ]),
        _section('NOTIFICATIONS', [
          _switch(
            Icons.notifications_none_rounded,
            'Push Notifications',
            _push,
            (v) => setState(() => _push = v),
          ),
          _switch(
            Icons.mail_outline_rounded,
            'Email Updates',
            _email,
            (v) => setState(() => _email = v),
          ),
          _switch(
            Icons.location_on_outlined,
            'Location Services',
            _location,
            (v) => setState(() => _location = v),
          ),
        ]),
        _section('PREFERENCES', [
          _row(Icons.language_rounded, 'Language', () {
            if (_preview) {
              _pick(
                'Language',
                const [
                  'English',
                  'Yoruba',
                  'Igbo',
                  'Hausa',
                  'Pidgin',
                  'French',
                ],
                _language,
                (v) => setState(() => _language = v),
              );
            } else {
              _detail(
                'Language',
                const Text(
                  'English is available in this app. Additional translations will be available when their language resources are connected.',
                ),
              );
            }
          }, value: _language),
          _row(Icons.account_balance_wallet_outlined, 'Currency', () {
            if (_preview) {
              _pick(
                'Currency',
                const ['NGN ₦', 'USD \$', 'GBP £', 'EUR €', 'GHS ₵', 'KES KSh'],
                _currency,
                (v) => setState(() => _currency = v),
              );
            } else {
              _detail(
                'Currency',
                const Text(
                  'Prices and payments use the currency supplied by each business. The current default is NGN ₦. Currency conversion is not available.',
                ),
              );
            }
          }, value: _currency),
          _theme(),
        ]),
        _section('INFO', [
          _row(
            Icons.favorite_border_rounded,
            'About fajify',
            () => _detail(
              'About fajify',
              const Column(
                children: [
                  SizedBox(height: 12),
                  CircleAvatar(
                    radius: 35,
                    backgroundColor: FajiColors.secondary,
                    child: Icon(
                      Icons.favorite,
                      color: FajiColors.primary,
                      size: 34,
                    ),
                  ),
                  SizedBox(height: 16),
                  Text(
                    'fajify',
                    style: TextStyle(
                      color: FajiColors.primary,
                      fontSize: 26,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  SizedBox(height: 8),
                  Text(
                    'Discover experiences, book reservations, and plan moments together.',
                    textAlign: TextAlign.center,
                  ),
                  SizedBox(height: 12),
                  Text('Version 1.0.0'),
                ],
              ),
            ),
          ),
          _row(
            Icons.description_outlined,
            'Terms & Conditions',
            () => _go(LegalRoutes.terms),
          ),
          _row(
            Icons.verified_user_outlined,
            'Privacy Policy',
            () => _go(LegalRoutes.privacy),
          ),
        ]),
        _section('SUPPORT', [
          _row(
            Icons.security_outlined,
            'Account Security',
            () => _go(CustomerDestination.accountSecurity),
          ),
          _row(
            Icons.support_agent_outlined,
            'Help & Support',
            () => _go(CustomerDestination.help),
          ),
        ]),
        Text(
          _preview
              ? 'Design preview: notification, language, currency and location choices are not sent to the server.'
              : 'Notification and location permissions are not configured in this app build. No switch changes device permissions or account data.',
          style: TextStyle(color: _muted, fontSize: 11, height: 1.5),
          textAlign: TextAlign.center,
        ),
        const SizedBox(height: 14),
        Text(
          'fajify · Version 1.0.0',
          textAlign: TextAlign.center,
          style: TextStyle(color: _muted, fontSize: 12),
        ),
      ],
    ),
  );

  Widget _section(String name, List<Widget> rows) => Padding(
    padding: const EdgeInsets.only(bottom: 20),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: const EdgeInsets.only(left: 4, bottom: 10),
          child: Text(
            name,
            style: TextStyle(
              color: _muted,
              fontWeight: FontWeight.w700,
              fontSize: 11,
              letterSpacing: 1.1,
            ),
          ),
        ),
        Material(
          color: _surface,
          clipBehavior: Clip.antiAlias,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
            side: BorderSide(color: _border),
          ),
          child: Column(
            children: [
              for (int i = 0; i < rows.length; i++) ...[
                if (i > 0)
                  Divider(
                    height: 1,
                    color: _dark ? _border : const Color(0xFFF3F3F3),
                  ),
                rows[i],
              ],
            ],
          ),
        ),
      ],
    ),
  );

  Widget _icon(IconData icon) => Container(
    width: 36,
    height: 36,
    alignment: Alignment.center,
    decoration: BoxDecoration(
      color: _dark ? const Color(0xFF2A2A2A) : const Color(0xFFFFF1F0),
      borderRadius: BorderRadius.circular(10),
    ),
    child: Icon(icon, color: FajiColors.primary, size: 18),
  );
  Widget _row(
    IconData icon,
    String title,
    VoidCallback action, {
    String? value,
  }) => ListTile(
    minTileHeight: 68,
    contentPadding: const EdgeInsets.symmetric(horizontal: 16),
    leading: _icon(icon),
    title: Text(
      title,
      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
    ),
    trailing: Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        if (value != null)
          Text(
            value,
            style: TextStyle(
              color: _muted,
              fontSize: 13,
              fontWeight: FontWeight.w600,
            ),
          ),
        const SizedBox(width: 6),
        Icon(Icons.chevron_right, size: 20, color: _muted),
      ],
    ),
    onTap: action,
  );
  Widget _switch(
    IconData icon,
    String title,
    bool value,
    ValueChanged<bool> onChange,
  ) => SwitchListTile(
    contentPadding: const EdgeInsets.symmetric(horizontal: 16),
    secondary: _icon(icon),
    title: Text(
      title,
      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
    ),
    value: _preview && value,
    onChanged: _preview ? onChange : null,
    activeThumbColor: Colors.white,
    activeTrackColor: FajiColors.primary,
  );
  Widget _theme() => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
    child: Row(
      children: [
        _icon(Icons.dark_mode_outlined),
        const SizedBox(width: 12),
        const Expanded(
          child: Text(
            'Theme',
            style: TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
          ),
        ),
        ValueListenableBuilder<ThemeMode>(
          valueListenable: CustomerThemePreferences.instance,
          builder: (context, mode, _) => Container(
            padding: const EdgeInsets.all(3),
            decoration: BoxDecoration(
              color: _dark ? const Color(0xFF2A2A2A) : const Color(0xFFEDEDED),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Wrap(
              spacing: 2,
              children: [
                for (final choice in [
                  ThemeMode.light,
                  ThemeMode.dark,
                  ThemeMode.system,
                ])
                  InkWell(
                    onTap: () =>
                        CustomerThemePreferences.instance.select(choice),
                    borderRadius: BorderRadius.circular(8),
                    child: Semantics(
                      selected: mode == choice,
                      button: true,
                      child: Container(
                        key: ValueKey('settings-theme-${choice.name}'),
                        padding: const EdgeInsets.symmetric(
                          horizontal: 8,
                          vertical: 7,
                        ),
                        decoration: BoxDecoration(
                          borderRadius: BorderRadius.circular(8),
                          color: mode == choice ? _surface : Colors.transparent,
                        ),
                        child: Text(
                          switch (choice) {
                            ThemeMode.light => '☀ Light',
                            ThemeMode.dark => '◗ Dark',
                            ThemeMode.system => '⊙ System',
                          },
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w700,
                            color: mode == choice
                                ? Theme.of(context).colorScheme.onSurface
                                : _muted,
                          ),
                        ),
                      ),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ],
    ),
  );
}

class _PersonalInfoPage extends StatelessWidget {
  const _PersonalInfoPage();
  @override
  Widget build(BuildContext context) => Column(
    children: [
      SafeArea(
        bottom: false,
        child: Row(
          children: [
            IconButton(
              onPressed: () => Navigator.pop(context),
              icon: const Icon(Icons.arrow_back),
            ),
            const Expanded(
              child: Text(
                'Personal Information',
                style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
              ),
            ),
          ],
        ),
      ),
      const Expanded(
        child: CustomerProfileContent(personalInformationOnly: true),
      ),
    ],
  );
}

/// Uses the supplied Make artwork; generic referral rewards are unavailable
/// until a real referral contract issues an account-specific code.
class CustomerLiveInviteFriendsScreen extends StatelessWidget {
  const CustomerLiveInviteFriendsScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(
      title: const Text(
        'Invite Friends',
        style: TextStyle(fontSize: 24, fontWeight: FontWeight.w700),
      ),
      toolbarHeight: 64,
      titleSpacing: 20,
    ),
    body: ListView(
      padding: const EdgeInsets.fromLTRB(24, 28, 24, 36),
      children: [
        Center(
          child: SizedBox(
            width: 200,
            height: 150,
            child: Stack(
              alignment: Alignment.center,
              children: [
                Positioned(
                  left: 16,
                  top: 20,
                  child: Transform.rotate(
                    angle: -0.10,
                    child: _photo('photo-1529156069898-49953e39b3ac.jpg'),
                  ),
                ),
                Positioned(
                  right: 16,
                  top: 10,
                  child: Transform.rotate(
                    angle: 0.09,
                    child: _photo('photo-1543269865-cbf427effbad.jpg'),
                  ),
                ),
                const Positioned(
                  bottom: 0,
                  child: CircleAvatar(
                    radius: 20,
                    backgroundColor: FajiColors.primary,
                    child: Icon(Icons.favorite, color: Colors.white),
                  ),
                ),
              ],
            ),
          ),
        ),
        const SizedBox(height: 18),
        const Text(
          'Invite Friends,\nEarn Rewards',
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 12),
        const Text(
          'Share great experiences with people you care about.',
          textAlign: TextAlign.center,
          style: TextStyle(color: FajiColors.textSecondary, height: 1.6),
        ),
        const SizedBox(height: 24),
        Card(
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(18),
            side: const BorderSide(color: FajiColors.border),
          ),
          child: const ListTile(
            title: Text('Your referral code'),
            subtitle: Text(
              'Not issued — referral rewards are not available yet.',
            ),
            trailing: Icon(Icons.lock_outline),
          ),
        ),
        const SizedBox(height: 16),
        const Text(
          'Friends invited and rewards will appear when the referral program is connected.',
          textAlign: TextAlign.center,
          style: TextStyle(color: FajiColors.textSecondary),
        ),
        if (CustomerServicesScope.maybeOf(context)?.subject != null) ...[
          const SizedBox(height: 24),
          const Text(
            'Event invitations',
            style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17),
          ),
          const Text(
            'Invite a guest to an event you host, or join an event using a private invitation.',
          ),
          FilledButton(
            onPressed: () {
              final events = CustomerServicesScope.maybeOf(context)
                  ?.hostedEvents;
              if (events?.subject == null) return;
              Navigator.of(context).push<void>(
                MaterialPageRoute(
                  builder: (_) =>
                      CustomerHostedEventsScreen(controller: events!),
                ),
              );
            },
            child: const Text('My events'),
          ),
          OutlinedButton(
            onPressed: () {
              final events = CustomerServicesScope.maybeOf(context)
                  ?.hostedEvents;
              if (events?.subject == null) return;
              Navigator.of(context).push<void>(
                MaterialPageRoute(
                  builder: (_) => CustomerJoinEventScreen(controller: events!),
                ),
              );
            },
            child: const Text('Join with invitation'),
          ),
        ],
      ],
    ),
  );

  static Widget _photo(String name) => Container(
    width: 90,
    height: 110,
    padding: const EdgeInsets.all(3),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(20),
      boxShadow: const [BoxShadow(color: Color(0x22000000), blurRadius: 16)],
    ),
    child: ClipRRect(
      borderRadius: BorderRadius.circular(17),
      child: Image.asset(
        'assets/home_images/$name',
        fit: BoxFit.cover,
        errorBuilder: (_, _, _) => const ColoredBox(
          color: FajiColors.secondary,
          child: Icon(Icons.group_outlined),
        ),
      ),
    ),
  );
}

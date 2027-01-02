import 'package:flutter/material.dart';
import 'package:image_picker/image_picker.dart';

import '../../activity/customer_activity_hub.dart';

import '../../customer_app_services.dart';
import '../application/customer_avatar_store.dart';
import 'customer_avatar.dart';
import 'customer_activity_summary_strip.dart';
import '../../events/customer_hosted_events_screens.dart';
import 'customer_reviews_screen.dart';

import '../../../core/theme/faji_colors.dart';
import '../../../core/theme/faji_tokens.dart';
import '../../auth/application/auth_controller.dart';
import '../../auth/presentation/auth_scope.dart';
import '../../legal/presentation/legal_links_card.dart';
import '../application/customer_profile_controller.dart';
import '../domain/customer_profile.dart';

class CustomerProfileContent extends StatefulWidget {
  const CustomerProfileContent({
    super.key,
    this.onBookings,
    this.onRide,
    this.onTickets,
    this.onOrders,
    this.onSavedPlans,
    this.onOffers,
    this.onInviteFriends,
    this.onNotifications,
    this.onHelp,
    this.onSettings,
    this.onMySpace,
    this.personalInformationOnly = false,
  });

  final VoidCallback? onBookings;
  final VoidCallback? onRide;
  final VoidCallback? onTickets;
  final VoidCallback? onOrders;
  final VoidCallback? onSavedPlans;
  final VoidCallback? onOffers;
  final VoidCallback? onInviteFriends;
  final VoidCallback? onNotifications;
  final VoidCallback? onHelp;
  final VoidCallback? onSettings;
  final VoidCallback? onMySpace;
  final bool personalInformationOnly;

  @override
  State<CustomerProfileContent> createState() => _CustomerProfileContentState();
}

class _CustomerProfileContentState extends State<CustomerProfileContent> {
  AuthController? _auth;
  CustomerProfileController? _profile;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final next = context
        .dependOnInheritedWidgetOfExactType<AuthScope>()
        ?.notifier;
    if (identical(next, _auth)) return;
    _profile?.dispose();
    _auth = next;
    _profile = next == null
        ? null
        : CustomerProfileController(next, next.customerProfileRepository);
  }

  @override
  void dispose() {
    _profile?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: _profile ?? _NoopListenable.instance,
    builder: (context, _) {
      final controller = _profile;
      final profile = controller?.profile;
      final dark = Theme.of(context).brightness == Brightness.dark;
      final surface = dark ? FajiColors.darkSurface : FajiColors.surface;
      final border = dark ? FajiColors.darkBorder : const Color(0xFFE8E8E8);
      return ColoredBox(
        color: dark ? FajiColors.darkBackground : FajiColors.background,
        child: SafeArea(
          child: ListView(
            padding: const EdgeInsets.only(bottom: 150),
            children: [
              Container(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 24),
                decoration: BoxDecoration(
                  color: surface,
                  border: Border(bottom: BorderSide(color: border)),
                ),
                child: Column(
                  children: [
                    _profileCard(
                      profile,
                      controller,
                      onSettings: widget.onSettings,
                    ),
                    if (profile != null && !widget.personalInformationOnly) ...[
                      const SizedBox(height: 24),
                      _activityStrip(),
                    ],
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(20, 20, 20, 0),
                child: Column(
                  children: [
                    if (controller?.status == CustomerProfileStatus.loading)
                      const _ProfileLoading()
                    else if (controller?.status ==
                        CustomerProfileStatus.failure)
                      _ProfileFailure(
                        message:
                            controller?.errorMessage ??
                            'Profile is unavailable.',
                        onRetry: controller?.load,
                      ),
                    if (controller?.status != CustomerProfileStatus.loaded &&
                        controller != null)
                      const SizedBox(height: 12),
                    if (!widget.personalInformationOnly) ...[
                      _menuCard(context),
                      const SizedBox(height: 16),
                      _logoutCard(context),
                    ],
                    if (profile != null) ...[
                      const SizedBox(height: 20),
                      _AccountInformation(profile: profile),
                    ],
                    const SizedBox(height: 16),
                    if (!widget.personalInformationOnly) const LegalLinksCard(),
                  ],
                ),
              ),
            ],
          ),
        ),
      );
    },
  );

  Widget _profileCard(
    CustomerProfile? profile,
    CustomerProfileController? controller, {
    VoidCallback? onSettings,
  }) => Row(
    children: [
      InkWell(
        customBorder: const CircleBorder(),
        onTap: _subject == null ? null : () => _editPhoto(context),
        child: Stack(
          clipBehavior: Clip.none,
          children: [
            CustomerAvatar(
              subject: _subject,
              displayName: profile?.displayName,
              size: 72,
              showStatus: true,
            ),
            if (_subject != null)
              Positioned(
                left: -2,
                bottom: -2,
                child: DecoratedBox(
                  decoration: BoxDecoration(
                    shape: BoxShape.circle,
                    color: FajiColors.primary,
                    border: Border.all(
                      color: Theme.of(context).colorScheme.surface,
                      width: 2,
                    ),
                  ),
                  child: const Padding(
                    padding: EdgeInsets.all(4),
                    child: Icon(
                      Icons.camera_alt_outlined,
                      size: 13,
                      color: Colors.white,
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
      const SizedBox(width: 14),
      Expanded(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              controller?.status == CustomerProfileStatus.loading
                  ? 'Loading profile…'
                  : controller?.status == CustomerProfileStatus.failure
                  ? 'Profile unavailable'
                  : profile?.displayName.isNotEmpty == true
                  ? profile!.displayName
                  : 'Name not provided',
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w900),
            ),
            const SizedBox(height: 4),
            Semantics(
              button: onSettings != null,
              label: 'Open Settings from account email',
              child: InkWell(
                key: const ValueKey('profile-email-settings'),
                onTap: onSettings,
                child: Padding(
                  padding: const EdgeInsets.symmetric(vertical: 2),
                  child: Text(
                    profile?.email ??
                        (controller?.status == CustomerProfileStatus.loading
                            ? 'Loading account…'
                            : controller?.status ==
                                  CustomerProfileStatus.failure
                            ? ' '
                            : 'Email unavailable'),
                    maxLines: 2,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: FajiColors.textSecondary,
                      fontSize: 13,
                    ),
                  ),
                ),
              ),
            ),
            if (profile != null) ...[
              const SizedBox(height: 6),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 10,
                  vertical: 3,
                ),
                decoration: BoxDecoration(
                  color: FajiColors.primary,
                  borderRadius: BorderRadius.circular(20),
                ),
                child: const Text(
                  'fajify Member',
                  style: TextStyle(
                    color: Colors.white,
                    fontWeight: FontWeight.w700,
                    fontSize: 11,
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
      const SizedBox(width: 4),
      Container(
        width: 40,
        height: 40,
        decoration: BoxDecoration(
          shape: BoxShape.circle,
          color: Theme.of(context).scaffoldBackgroundColor,
          border: Border.all(color: Theme.of(context).dividerColor),
        ),
        child: IconButton(
          tooltip: onSettings != null ? 'Open Settings' : 'Edit display name',
          constraints: const BoxConstraints.tightFor(width: 40, height: 40),
          padding: EdgeInsets.zero,
          onPressed:
              onSettings ??
              (profile == null || controller == null || controller.isSaving
                  ? null
                  : () => _editProfile(context, controller, profile)),
          icon: Icon(
            onSettings != null ? Icons.settings_outlined : Icons.edit_outlined,
            size: 19,
          ),
        ),
      ),
    ],
  );

  Widget _activityStrip() => CustomerActivitySummaryStrip(
    subject: _subject,
    onBookings: widget.onBookings,
    onEvents:
        CustomerServicesScope.maybeOf(context)?.subject == _subject &&
            _subject != null
        ? () => Navigator.of(context).push<void>(
            MaterialPageRoute(
              builder: (_) => CustomerHostedEventsScreen(
                controller: CustomerServicesScope.maybeOf(context)!
                    .hostedEvents,
              ),
            ),
          )
        : widget.onMySpace,
    onReviews: _reviewsAction,
  );

  VoidCallback? get _reviewsAction =>
      _subject != null &&
          CustomerServicesScope.maybeOf(context)?.subject == _subject
      ? () => Navigator.of(context).push<void>(
          MaterialPageRoute(builder: (_) => const CustomerReviewsScreen()),
        )
      : null;

  Widget _menuCard(BuildContext context) {
    final rows =
        <({IconData icon, String label, bool active, VoidCallback? onTap})>[
          (
            icon: Icons.space_dashboard_outlined,
            label: 'My Space',
            active: widget.onMySpace != null,
            onTap: widget.onMySpace,
          ),
          (
            icon: Icons.event_note_outlined,
            label: 'Saved Plans',
            active: widget.onSavedPlans != null,
            onTap: widget.onSavedPlans,
          ),
          if (_subject != null &&
              CustomerServicesScope.maybeOf(context)?.subject == _subject)
            (
              icon: Icons.history_rounded,
              label: 'My Activity',
              active: true,
              onTap: () => Navigator.of(context).push<void>(
                MaterialPageRoute(builder: (_) => const CustomerActivityHub()),
              ),
            ),
          (
            icon: Icons.receipt_long_outlined,
            label: 'My Orders',
            active: widget.onOrders != null,
            onTap: widget.onOrders,
          ),
          if (widget.onRide != null)
            (
              icon: Icons.directions_car_outlined,
              label: 'Transportation',
              active: true,
              onTap: widget.onRide,
            ),
          (
            icon: Icons.confirmation_number_outlined,
            label: 'My Tickets',
            active: true,
            onTap: widget.onTickets,
          ),
          (
            icon: Icons.local_offer_outlined,
            label: 'Offers & Promos',
            active: widget.onOffers != null,
            onTap: widget.onOffers,
          ),
          (
            icon: Icons.group_add_outlined,
            label: 'Invite Friends',
            active: widget.onInviteFriends != null,
            onTap: widget.onInviteFriends,
          ),
          (
            icon: Icons.star_outline_rounded,
            label: 'My Reviews',
            active: _reviewsAction != null,
            onTap: _reviewsAction,
          ),
          (
            icon: Icons.notifications_none_rounded,
            label: 'Notifications',
            active: widget.onNotifications != null,
            onTap: widget.onNotifications,
          ),
          (
            icon: Icons.support_agent_outlined,
            label: 'Help & Support',
            active: widget.onHelp != null,
            onTap: widget.onHelp,
          ),
          (
            icon: Icons.security_outlined,
            label: 'Account Security',
            active: _auth != null,
            onTap: _auth == null
                ? null
                : () => Navigator.of(context).pushNamed('/account-security'),
          ),
          (
            icon: Icons.settings_outlined,
            label: 'Settings',
            active: widget.onSettings != null,
            onTap: widget.onSettings,
          ),
        ];
    const prototypeOrder = [
      'My Tickets',
      'Offers & Promos',
      'Invite Friends',
      'My Reviews',
      'Notifications',
      'Help & Support',
      'Settings',
    ];
    final ordered = [
      for (final label in prototypeOrder)
        rows.firstWhere((row) => row.label == label),
      ...rows.where((row) => !prototypeOrder.contains(row.label)),
    ];
    // Preserve all existing live navigation destinations beneath the original menu.
    return _ProfileCard(
      child: Column(
        children: [
          for (var index = 0; index < ordered.length; index++) ...[
            _ProfileMenuRow(
              icon: ordered[index].icon,
              label: ordered[index].label,
              enabled: ordered[index].active,
              onTap: ordered[index].onTap,
            ),
            if (index < ordered.length - 1)
              const Divider(height: 1, indent: 68, color: Color(0xFFF3F3F3)),
          ],
        ],
      ),
    );
  }

  Widget _logoutCard(BuildContext context) => _ProfileCard(
    borderColor: const Color(0xFFFFE5E5),
    child: ListTile(
      minVerticalPadding: 10,
      leading: const _MenuIcon(icon: Icons.logout_rounded),
      title: const Text(
        'Log Out',
        style: TextStyle(
          color: FajiColors.primary,
          fontSize: 14,
          fontWeight: FontWeight.w700,
        ),
      ),
      trailing: _auth?.isBusy == true
          ? const SizedBox.square(
              dimension: 20,
              child: CircularProgressIndicator(strokeWidth: 2),
            )
          : null,
      enabled: _auth != null && _auth?.isBusy != true,
      onTap: _auth == null || _auth?.isBusy == true
          ? null
          : () => _auth!.signOut(),
    ),
  );

  String? get _subject =>
      _auth?.canAccessCustomer == true ? _auth?.state.session?.subject : null;

  Future<void> _editPhoto(BuildContext context) async {
    final subject = _subject;
    if (subject == null) return;
    final choice = await showModalBottomSheet<String>(
      context: context,
      showDragHandle: true,
      builder: (ctx) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Padding(
              padding: EdgeInsets.fromLTRB(20, 8, 20, 12),
              child: Text(
                'Profile picture',
                style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800),
              ),
            ),
            const Padding(
              padding: EdgeInsets.symmetric(horizontal: 20),
              child: Text(
                'This optional picture is saved for your account on this device only.',
              ),
            ),
            ListTile(
              leading: const Icon(
                Icons.photo_library_outlined,
                color: FajiColors.primary,
              ),
              title: const Text('Choose from gallery'),
              onTap: () => Navigator.pop(ctx, 'choose'),
            ),
            ListTile(
              leading: const Icon(
                Icons.delete_outline,
                color: FajiColors.primary,
              ),
              title: const Text('Remove photo'),
              onTap: () => Navigator.pop(ctx, 'remove'),
            ),
            const SizedBox(height: 12),
          ],
        ),
      ),
    );
    if (!mounted || _subject != subject || choice == null) return;
    var ok = false;
    try {
      if (choice == 'remove') {
        ok = await CustomerAvatarStore.instance.remove(
          subject,
          currentSubject: () => _subject,
        );
      } else {
        final file = await ImagePicker().pickImage(
          source: ImageSource.gallery,
          maxWidth: 500,
          maxHeight: 500,
          imageQuality: 85,
        );
        if (file == null || !mounted || _subject != subject) return;
        if (await file.length() > CustomerAvatarStore.maxInputBytes) {
          if (mounted) {
            ScaffoldMessenger.of(this.context).showSnackBar(
              const SnackBar(
                content: Text('Choose an image smaller than 8 MB.'),
              ),
            );
          }
          return;
        }
        ok = await CustomerAvatarStore.instance.save(
          subject,
          await file.readAsBytes(),
          currentSubject: () => _subject,
        );
      }
    } catch (_) {}
    if (mounted && _subject == subject) {
      ScaffoldMessenger.of(this.context).showSnackBar(
        SnackBar(
          content: Text(
            ok
                ? (choice == 'remove'
                      ? 'Profile picture removed.'
                      : 'Profile picture saved on this device.')
                : 'Could not change the picture. Please try again.',
          ),
        ),
      );
    }
  }

  Future<void> _editProfile(
    BuildContext context,
    CustomerProfileController controller,
    CustomerProfile profile,
  ) async {
    var input = profile.displayName;
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      useSafeArea: true,
      backgroundColor: FajiColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(
          top: Radius.circular(FajiRadii.sheet),
        ),
      ),
      builder: (sheetContext) => Padding(
        padding: EdgeInsets.fromLTRB(
          24,
          20,
          24,
          24 + MediaQuery.viewInsetsOf(sheetContext).bottom,
        ),
        child: ListenableBuilder(
          listenable: controller,
          builder: (context, _) => SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Center(
                  child: Container(
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(
                      color: FajiColors.border,
                      borderRadius: BorderRadius.circular(4),
                    ),
                  ),
                ),
                const SizedBox(height: 20),
                const Text(
                  'Edit profile',
                  style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 18),
                TextFormField(
                  initialValue: profile.displayName,
                  onChanged: (value) => input = value,
                  autofocus: true,
                  maxLength: 120,
                  textCapitalization: TextCapitalization.words,
                  textInputAction: TextInputAction.done,
                  decoration: const InputDecoration(
                    labelText: 'Display name',
                    hintText: 'Enter your display name',
                  ),
                ),
                if (controller.errorMessage != null) ...[
                  const SizedBox(height: 6),
                  Semantics(
                    liveRegion: true,
                    child: Text(
                      controller.errorMessage!,
                      style: const TextStyle(color: FajiColors.error),
                    ),
                  ),
                ],
                const SizedBox(height: 12),
                FilledButton(
                  onPressed: controller.isSaving
                      ? null
                      : () async {
                          final saved = await controller.updateDisplayName(
                            input,
                          );
                          if (saved && sheetContext.mounted) {
                            Navigator.of(sheetContext).pop();
                          }
                        },
                  child: controller.isSaving
                      ? const SizedBox.square(
                          dimension: 20,
                          child: CircularProgressIndicator(strokeWidth: 2),
                        )
                      : const Text('Save changes'),
                ),
                TextButton(
                  onPressed: controller.isSaving
                      ? null
                      : () => Navigator.of(sheetContext).pop(),
                  child: const Text('Cancel'),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _AccountInformation extends StatelessWidget {
  const _AccountInformation({required this.profile});
  final CustomerProfile profile;

  @override
  Widget build(BuildContext context) => _ProfileCard(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Padding(
          padding: EdgeInsets.fromLTRB(16, 15, 16, 7),
          child: Text(
            'Account information',
            style: TextStyle(fontSize: 14, fontWeight: FontWeight.w800),
          ),
        ),
        _InformationRow(
          icon: Icons.mail_outline_rounded,
          label: 'Email',
          value: profile.email ?? 'Not provided',
        ),
        _InformationRow(
          icon: Icons.calendar_month_outlined,
          label: 'Customer since',
          value: _monthYear(profile.createdAt),
          last: true,
        ),
      ],
    ),
  );

  String _monthYear(DateTime date) {
    const months = [
      'January',
      'February',
      'March',
      'April',
      'May',
      'June',
      'July',
      'August',
      'September',
      'October',
      'November',
      'December',
    ];
    return '${months[date.toLocal().month - 1]} ${date.toLocal().year}';
  }
}

class _InformationRow extends StatelessWidget {
  const _InformationRow({
    required this.icon,
    required this.label,
    required this.value,
    this.last = false,
  });
  final IconData icon;
  final String label;
  final String value;
  final bool last;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 13),
    decoration: BoxDecoration(
      border: last
          ? null
          : const Border(bottom: BorderSide(color: Color(0xFFF3F3F3))),
    ),
    child: Row(
      children: [
        Icon(icon, size: 19, color: FajiColors.primary),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: const TextStyle(
                  fontSize: 12,
                  color: FajiColors.textSecondary,
                ),
              ),
              const SizedBox(height: 3),
              Text(
                value,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class _ProfileLoading extends StatelessWidget {
  const _ProfileLoading();
  @override
  Widget build(BuildContext context) => Padding(
    padding: EdgeInsets.symmetric(vertical: 24),
    child: Center(
      child: Semantics(
        label: 'Loading customer profile',
        child: CircularProgressIndicator(color: FajiColors.primary),
      ),
    ),
  );
}

class _ProfileFailure extends StatelessWidget {
  const _ProfileFailure({required this.message, required this.onRetry});
  final String message;
  final VoidCallback? onRetry;
  @override
  Widget build(BuildContext context) => _ProfileCard(
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            message,
            style: const TextStyle(color: FajiColors.textSecondary),
          ),
          if (onRetry != null) ...[
            const SizedBox(height: 8),
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: onRetry,
                icon: const Icon(Icons.refresh_rounded),
                label: const Text('Retry'),
              ),
            ),
          ],
        ],
      ),
    ),
  );
}

class _ProfileCard extends StatelessWidget {
  const _ProfileCard({
    required this.child,
    this.borderColor = FajiColors.border,
  });
  final Widget child;
  final Color borderColor;
  @override
  Widget build(BuildContext context) => Material(
    color: Theme.of(context).colorScheme.surface,
    shape: RoundedRectangleBorder(
      side: BorderSide(
        color: Theme.of(context).brightness == Brightness.dark
            ? FajiColors.darkBorder
            : borderColor,
      ),
      borderRadius: BorderRadius.circular(FajiRadii.card),
    ),
    clipBehavior: Clip.antiAlias,
    child: child,
  );
}

class _ProfileMenuRow extends StatelessWidget {
  const _ProfileMenuRow({
    required this.icon,
    required this.label,
    required this.enabled,
    required this.onTap,
  });
  final IconData icon;
  final String label;
  final bool enabled;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) => ListTile(
    minVerticalPadding: 7,
    leading: _MenuIcon(icon: icon),
    title: Text(
      label,
      style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w600),
    ),
    trailing: enabled
        ? const Icon(
            Icons.chevron_right_rounded,
            size: 20,
            color: FajiColors.textSecondary,
          )
        : null,
    enabled: enabled,
    onTap: onTap,
  );
}

class _MenuIcon extends StatelessWidget {
  const _MenuIcon({required this.icon});
  final IconData icon;
  @override
  Widget build(BuildContext context) => Container(
    width: 40,
    height: 40,
    decoration: BoxDecoration(
      color: Theme.of(context).brightness == Brightness.dark
          ? const Color(0xFF2A2A2A)
          : const Color(0xFFF5F5F5),
      borderRadius: BorderRadius.circular(12),
    ),
    alignment: Alignment.center,
    child: Icon(icon, size: 20, color: FajiColors.primary),
  );
}

class _NoopListenable extends ChangeNotifier {
  static final instance = _NoopListenable();
}

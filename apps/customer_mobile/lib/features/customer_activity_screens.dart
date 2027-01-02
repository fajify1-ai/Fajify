import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import 'activity/customer_activity_controller.dart';
import 'activity/customer_activity_hub.dart';
import 'activity/customer_activity_repository.dart';

import '../core/theme/faji_colors.dart';
import '../core/theme/faji_typography.dart';
import 'auth/presentation/customer_auth_navigation.dart';
import 'customer_app_services.dart';
import 'notifications/application/customer_notifications_controller.dart';
import 'notifications/data/repositories/customer_notifications_repository.dart';
import 'home/presentation/widgets/floating_home_nav.dart';
import 'offers/application/customer_promotions_controller.dart';
import 'notifications/data/models/customer_notification.dart';
import 'offers/data/models/customer_promotion.dart';
import 'support/data/models/customer_support.dart';
import 'support/application/customer_support_controller.dart';
import 'plans/application/plans_controller.dart';
import 'plans/data/models/package_models.dart';
import 'cart/application/cart_controller.dart';
import 'cart/data/cart_models.dart';
import 'cart/presentation/cart_quote_thumbnail.dart';
import 'home/data/development_discovery_placeholders.dart';
import 'plans/presentation/screens/demo_browse_plans_section.dart';
import 'plans/presentation/screens/customer_package_quote_screen.dart';

class CustomerNotificationsScreen extends StatefulWidget {
  const CustomerNotificationsScreen({
    super.key,
    this.controller,
    this.demoConfiguration = DiscoveryDemoConfiguration.development,
  });
  final CustomerNotificationsController? controller;
  final DiscoveryDemoConfiguration demoConfiguration;

  @override
  State<CustomerNotificationsScreen> createState() =>
      _CustomerNotificationsScreenState();
}

class _CustomerNotificationsScreenState
    extends State<CustomerNotificationsScreen> {
  CustomerAppServices? _services;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (widget.controller != null) return;
    final next = CustomerServicesScope.maybeOf(context);
    if (identical(next, _services)) return;
    _services = next;
    if (next?.subject != null) {
      // Shared services normally load once on sign-in. Refresh on entering the
      // inbox, but never replace an actual backend event with sample data.
      final controller = next!.notifications;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted || _services != next || next.subject == null) return;
        unawaited(controller.load());
        unawaited(controller.refreshUnread());
      });
    }
  }

  bool _showPreview(CustomerNotificationsController? controller) =>
      widget.controller == null &&
      widget.demoConfiguration.isFigmaHomeReview &&
      (controller == null ||
          (!controller.loading &&
              !controller.writing &&
              !controller.hasReceivedLiveNotifications &&
              controller.notifications.isEmpty &&
              controller.filter == CustomerNotificationFilter.all &&
              (controller.hasLoaded || controller.error != null)));

  @override
  Widget build(BuildContext context) {
    final controller = widget.controller ?? _services?.notifications;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final palette = _NotificationPalette(dark);
    return Scaffold(
      backgroundColor: palette.bg,
      body: Stack(
        fit: StackFit.expand,
        children: [
          Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 430),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  _header(context, palette),
                  Expanded(
                    child: controller == null
                        ? _feed(context, palette, null)
                        : AnimatedBuilder(
                            animation: controller,
                            builder: (context, _) =>
                                _feed(context, palette, controller),
                          ),
                  ),
                ],
              ),
            ),
          ),
          Positioned.fill(
            child: FloatingHomeNav(
              showQuickActions: false,
              currentItem: HomeNavItem.home,
              onNavigation: (item) => _navigateTab(context, item),
              onPlanForMe: () {},
              onBrowsePlans: () {},
            ),
          ),
        ],
      ),
    );
  }

  Widget _header(BuildContext context, _NotificationPalette palette) =>
      DecoratedBox(
        decoration: BoxDecoration(
          color: palette.surface,
          border: Border(bottom: BorderSide(color: palette.border)),
        ),
        child: Padding(
          padding: EdgeInsets.fromLTRB(
            18,
            MediaQuery.viewPaddingOf(context).top + 16 > 52
                ? MediaQuery.viewPaddingOf(context).top + 16
                : 52,
            18,
            16,
          ),
          child: Row(
            children: [
              Expanded(
                child: Text(
                  'Notifications',
                  style: TextStyle(
                    fontFamily: FajiTypography.bodyFamily,
                    fontSize: 24,
                    fontWeight: FontWeight.w700,
                    color: palette.ink,
                  ),
                ),
              ),
              Material(
                shape: const CircleBorder(),
                color: palette.dark
                    ? const Color(0xFF2A2A2A)
                    : const Color(0xFFF3F3F3),
                child: InkWell(
                  customBorder: const CircleBorder(),
                  onTap: () =>
                      Navigator.of(context)
                          .pushNamed(CustomerDestination.settings),
                  child: Tooltip(
                    message: 'Settings',
                    child: SizedBox.square(
                      dimension: 44,
                      child: Icon(
                        Icons.settings_outlined,
                        color: palette.ink,
                        size: 18,
                      ),
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      );

  Widget _feed(
    BuildContext context,
    _NotificationPalette palette,
    CustomerNotificationsController? controller,
  ) {
    final preview = _showPreview(controller);
    final safeBottom = MediaQuery.viewPaddingOf(context).bottom;
    final groups = preview
        ? _previewNotificationGroups
        : _groups(controller?.notifications ?? const [], DateTime.now());
    final list = ListView(
      key: const ValueKey('notification-feed'),
      physics: const AlwaysScrollableScrollPhysics(),
      padding: EdgeInsets.fromLTRB(18, 18, 18, 100 + safeBottom),
      children: [
        if (preview) ...[
          Text(
            'DESIGN PREVIEW · SAMPLE NOTIFICATIONS',
            style: TextStyle(
              color: palette.muted,
              fontSize: 10,
              fontWeight: FontWeight.w700,
              letterSpacing: .5,
            ),
          ),
          const SizedBox(height: 12),
        ] else if (controller != null) ...[
          _liveControls(controller, palette),
          const SizedBox(height: 18),
        ],
        if (controller?.error != null)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: _ActivityError(
              message: controller!.error!,
              retry: controller.load,
            ),
          ),
        if (!preview && controller == null)
          const _ActivityMessage(
            'Notifications are unavailable until API_BASE_URL is configured.',
          )
        else if (!preview &&
            controller!.loading &&
            controller.notifications.isEmpty)
          const Center(
            child: Padding(
              padding: EdgeInsets.all(40),
              child: CircularProgressIndicator(),
            ),
          )
        else if (!preview && controller!.notifications.isEmpty)
          _ActivityMessage(switch (controller.filter) {
            CustomerNotificationFilter.unread => 'You’re all caught up.',
            CustomerNotificationFilter.read => 'No read notifications yet.',
            CustomerNotificationFilter.all => 'You’re all caught up.',
          }),
        for (final entry in groups.entries)
          if (entry.value.isNotEmpty) ...[
            Text(
              entry.key.toUpperCase(),
              style: TextStyle(
                fontFamily: FajiTypography.bodyFamily,
                color: palette.muted,
                fontSize: 11,
                fontWeight: FontWeight.w700,
                letterSpacing: .77,
              ),
            ),
            const SizedBox(height: 12),
            for (final item in entry.value)
              Padding(
                padding: const EdgeInsets.only(bottom: 10),
                child: _NotificationCard(
                  item: item,
                  palette: palette,
                  onOpen: preview
                      ? () => _openExample(context, item)
                      : () => _openLive(context, controller!, item),
                  onRead: !preview && item.unread
                      ? controller!.loading || controller.writing
                            ? null
                            : () => controller.markRead(item.id)
                      : null,
                ),
              ),
            const SizedBox(height: 14),
          ],
        if (!preview && controller?.nextOffset != null)
          TextButton(
            onPressed: controller!.loading || controller.writing
                ? null
                : () => controller.load(more: true),
            child: const Text('Load more'),
          ),
      ],
    );
    if (controller == null) return list;
    return RefreshIndicator(
      color: FajiColors.primary,
      onRefresh: () async {
        await controller.load();
        await controller.refreshUnread();
      },
      child: list,
    );
  }

  Widget _liveControls(
    CustomerNotificationsController controller,
    _NotificationPalette palette,
  ) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Row(
        children: [
          Expanded(
            child: Text(
              controller.unread == null
                  ? 'Unread count unavailable'
                  : '${controller.unread} unread',
              style: TextStyle(
                fontFamily: FajiTypography.bodyFamily,
                fontSize: 12,
                fontWeight: FontWeight.w600,
                color: palette.muted,
              ),
            ),
          ),
          TextButton(
            onPressed:
                controller.writing ||
                    controller.loading ||
                    (controller.unread ?? 0) == 0
                ? null
                : controller.markAllRead,
            child: const Text('Mark all read'),
          ),
        ],
      ),
      Wrap(
        spacing: 8,
        children: [
          for (final filter in CustomerNotificationFilter.values)
            ChoiceChip(
              key: ValueKey('notification-filter-${filter.name}'),
              label: Text(
                switch (filter) {
                  CustomerNotificationFilter.all => 'All',
                  CustomerNotificationFilter.unread => 'Unread',
                  CustomerNotificationFilter.read => 'Read',
                },
                style: TextStyle(
                  fontSize: 12,
                  fontFamily: FajiTypography.bodyFamily,
                  fontWeight: controller.filter == filter
                      ? FontWeight.w700
                      : FontWeight.w500,
                  color: controller.filter == filter
                      ? FajiColors.primary
                      : palette.ink,
                ),
              ),
              selected: controller.filter == filter,
              showCheckmark: false,
              selectedColor: palette.dark
                  ? const Color(0xFF2A1010)
                  : const Color(0xFFFFF2F1),
              backgroundColor: palette.surface,
              side: BorderSide(
                color: controller.filter == filter
                    ? FajiColors.primary
                    : palette.border,
              ),
              onSelected: controller.loading || controller.writing
                  ? null
                  : (_) => controller.setFilter(filter),
            ),
        ],
      ),
    ],
  );

  Future<void> _openLive(
    BuildContext context,
    CustomerNotificationsController controller,
    _NotificationPresentation item,
  ) async {
    final owner = controller.subject;
    if (item.unread) await controller.markRead(item.id);
    if (!mounted || !context.mounted || owner != controller.subject) return;
    final services = _services ?? CustomerServicesScope.maybeOf(context);
    final kind = item.activityKind;
    final resource = item.resourceId;
    if (owner != null &&
        services?.subject == owner &&
        kind != null &&
        resource != null) {
      final activity = CustomerActivityController(
        CustomerActivityRepository(services!.api),
        () => services.subject,
      )..bind(owner);
      Navigator.of(context).push<void>(
        MaterialPageRoute(
          builder: (_) => CustomerActivityDetail(
            controller: activity,
            kind: kind,
            id: resource,
            owner: owner,
            support: services.support,
            disposeController: true,
          ),
        ),
      );
      return;
    }
    if (item.destination != null) {
      Navigator.of(context).pushNamed(item.destination!);
    }
  }

  void _openExample(BuildContext context, _NotificationPresentation item) {
    // Sample notices are not real bookings, payments or redeemable discounts.
    // A dialog acknowledges the tap without an API read or write.
    showDialog<void>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: Text(item.title),
        content: Text(
          '${item.body}\n\nThis is a design example, not an actual notification.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }

  void _navigateTab(BuildContext context, HomeNavItem item) {
    final route = switch (item) {
      HomeNavItem.home => CustomerDestination.home,
      HomeNavItem.wishlist => CustomerDestination.wishlist,
      HomeNavItem.bookings => CustomerDestination.bookings,
      HomeNavItem.profile => CustomerDestination.profile,
    };
    Navigator.of(context).pushReplacementNamed(route);
  }

  Map<String, List<_NotificationPresentation>> _groups(
    List<CustomerNotification> items,
    DateTime now,
  ) {
    final today = DateTime(now.year, now.month, now.day);
    final yesterday = DateTime(now.year, now.month, now.day - 1);
    final groups = <String, List<_NotificationPresentation>>{
      'Today': [],
      'Yesterday': [],
      'Earlier': [],
    };
    final sorted = [...items]
      ..sort((a, b) => b.createdAt.compareTo(a.createdAt));
    for (final item in sorted) {
      final local = item.createdAt.toLocal();
      final day = DateTime(local.year, local.month, local.day);
      final period = day == today
          ? 'Today'
          : day == yesterday
          ? 'Yesterday'
          : 'Earlier';
      groups[period]!.add(_NotificationPresentation.live(item, now, period));
    }
    return groups;
  }
}

class _NotificationPalette {
  const _NotificationPalette(this.dark);
  final bool dark;
  Color get bg => dark ? const Color(0xFF0F0F0F) : const Color(0xFFF8F8F8);
  Color get surface => dark ? const Color(0xFF1C1C1C) : Colors.white;
  Color get ink => dark ? const Color(0xFFF0F0F0) : const Color(0xFF1F1F1F);
  Color get muted => dark ? const Color(0xFF888888) : const Color(0xFF777477);
  Color get border => dark ? const Color(0xFF2A2A2A) : const Color(0xFFE8E8E8);
}

class _NotificationStyle {
  const _NotificationStyle(this.icon, this.color, this.bg, this.darkBg);
  final IconData icon;
  final Color color;
  final Color bg;
  final Color darkBg;

  static const booking = _NotificationStyle(
    Icons.confirmation_number_outlined,
    Color(0xFFFA3F38),
    Color(0xFFFFF2F1),
    Color(0xFF2A1010),
  );
  static const promo = _NotificationStyle(
    Icons.sell_outlined,
    Color(0xFFE8A045),
    Color(0xFFFFF9EE),
    Color(0xFF2A2010),
  );
  static const movie = _NotificationStyle(
    Icons.confirmation_number_outlined,
    Color(0xFF6366F1),
    Color(0xFFEEF2FF),
    Color(0xFF10102A),
  );
  static const social = _NotificationStyle(
    Icons.favorite_border,
    Color(0xFFEF4444),
    Color(0xFFFEF2F2),
    Color(0xFF2A1010),
  );
  static const payment = _NotificationStyle(
    Icons.credit_card_outlined,
    Color(0xFF22C55E),
    Color(0xFFF0FDF4),
    Color(0xFF0A2A10),
  );
  static const welcome = _NotificationStyle(
    Icons.celebration_outlined,
    Color(0xFFFA3F38),
    Color(0xFFFFF2F1),
    Color(0xFF2A1010),
  );
  static const review = _NotificationStyle(
    Icons.emoji_events_outlined,
    Color(0xFFE8A045),
    Color(0xFFFFF9EE),
    Color(0xFF2A2010),
  );
  static const venue = _NotificationStyle(
    Icons.location_on_outlined,
    Color(0xFF8B5CF6),
    Color(0xFFF5F3FF),
    Color(0xFF1A102A),
  );
  static const cancelled = _NotificationStyle(
    Icons.cancel_outlined,
    Color(0xFFEF4444),
    Color(0xFFFEF2F2),
    Color(0xFF2A1010),
  );
  static const order = _NotificationStyle(
    Icons.shopping_bag_outlined,
    Color(0xFFFA3F38),
    Color(0xFFFFF2F1),
    Color(0xFF2A1010),
  );
}

class _NotificationPresentation {
  const _NotificationPresentation({
    required this.id,
    required this.title,
    required this.body,
    required this.time,
    required this.style,
    this.unread = false,
    this.destination,
    this.activityKind,
    this.resourceId,
  });

  final ActivityKind? activityKind;
  final String? resourceId;
  final String id;
  final String title;
  final String body;
  final String time;
  final _NotificationStyle style;
  final bool unread;
  final String? destination;

  factory _NotificationPresentation.live(
    CustomerNotification item,
    DateTime now,
    String period,
  ) {
    final isBooking =
        item.resourceType == CustomerNotificationResourceType.reservation;
    final status = item.status.toLowerCase();
    final description = isBooking
        ? switch (status) {
            'confirmed' => 'Your reservation has been confirmed. View your booking for details.',
            'cancelled' => 'Your reservation has been cancelled. View your booking for details.',
            'checked_in' => 'Your reservation has been checked in.',
            'completed' =>
              'Your reservation is complete. View your booking for details.',
            'missed_order' => 'Your reservation was marked as missed.',
            _ => 'There is an update to your reservation. View your booking for details.',
          }
        : switch (status) {
            'placed' =>
              'Your order has been placed. View your order for details.',
            'accepted' => 'Your order has been accepted by the business.',
            'preparing' => 'The business is preparing your order.',
            'ready' => 'Your order is ready.',
            'fulfilled' => 'Your order has been fulfilled.',
            'cancelled' => 'Your order has been cancelled.',
            _ =>
              'There is an update to your order. View your order for details.',
          };
    return _NotificationPresentation(
      id: item.id,
      title: item.title,
      body: description,
      time: _timeLabel(item.createdAt.toLocal(), now, period),
      style: status == 'cancelled'
          ? _NotificationStyle.cancelled
          : isBooking
          ? _NotificationStyle.booking
          : _NotificationStyle.order,
      unread: item.readAt == null,
      activityKind: isBooking ? ActivityKind.reservation : ActivityKind.order,
      resourceId: item.resourceId,
      destination: isBooking
          ? CustomerDestination.bookings
          : CustomerDestination.orders,
    );
  }

  static String _timeLabel(DateTime time, DateTime now, String period) {
    final age = now.difference(time);
    if (period == 'Today') {
      if (age.inMinutes < 1) return 'Just now';
      if (age.inHours < 1) return '${age.inMinutes}m ago';
      return '${age.inHours}h ago';
    }
    if (period == 'Yesterday') {
      final hour = time.hour % 12 == 0 ? 12 : time.hour % 12;
      final minute = time.minute == 0
          ? ''
          : ':${time.minute.toString().padLeft(2, '0')}';
      return 'Yesterday $hour$minute${time.hour < 12 ? 'am' : 'pm'}';
    }
    final days = DateTime(
      now.year,
      now.month,
      now.day,
    ).difference(DateTime(time.year, time.month, time.day)).inDays;
    if (days >= 2 && days < 7) return '$days days ago';
    if (days >= 7 && days < 28) {
      final weeks = days ~/ 7;
      return weeks == 1 ? '1 week ago' : '$weeks weeks ago';
    }
    return '${time.day}/${time.month}/${time.year}';
  }
}

// Kept outside the API response shape: these are explicit design-review
// examples only, never merged with or persisted as account notifications.
const _previewNotificationGroups = <String, List<_NotificationPresentation>>{
  'Today': [
    _NotificationPresentation(
      id: 'preview-confirmed',
      title: 'Booking Confirmed!',
      body: 'Your reservation at Shiro Lagos on Sep 6 is confirmed. Get ready for an amazing evening.',
      time: '2m ago',
      style: _NotificationStyle.booking,
    ),
    _NotificationPresentation(
      id: 'preview-promotion',
      title: 'Special Discount Just for You',
      body: 'Use code DATE10 for 10% off your next date booking. Valid until Sunday!',
      time: '1h ago',
      style: _NotificationStyle.promo,
    ),
    _NotificationPresentation(
      id: 'preview-movie',
      title: 'Movie Reminder',
      body: 'Karate Kid screening tomorrow at 7:30 PM. Don’t forget to pick up your tickets.',
      time: '3h ago',
      style: _NotificationStyle.movie,
    ),
  ],
  'Yesterday': [
    _NotificationPresentation(
      id: 'preview-social',
      title: 'Someone liked your hangout',
      body: 'Marcus T. joined your "Friday Jazz Night" event at Terra Kulture.',
      time: 'Yesterday 6pm',
      style: _NotificationStyle.social,
    ),
    _NotificationPresentation(
      id: 'preview-payment',
      title: 'Payment Successful',
      body: 'Your payment of ₦35,000 for Ilashe Beach Day has been processed successfully.',
      time: 'Yesterday 2pm',
      style: _NotificationStyle.payment,
    ),
    _NotificationPresentation(
      id: 'preview-cancelled',
      title: 'Booking Cancelled',
      body: 'Your reservation was cancelled. View your booking for details.',
      time: 'Yesterday 10am',
      style: _NotificationStyle.cancelled,
    ),
  ],
  'Earlier': [
    _NotificationPresentation(
      id: 'preview-welcome',
      title: 'Welcome to fajify!',
      body: 'Start planning unforgettable outings. Browse restaurants, parks, beaches and events near you.',
      time: '3 days ago',
      style: _NotificationStyle.welcome,
    ),
    _NotificationPresentation(
      id: 'preview-review',
      title: 'Leave a Review',
      body: 'How was your experience at Sky Bar Lagos? Share your thoughts to help others.',
      time: '5 days ago',
      style: _NotificationStyle.review,
    ),
    _NotificationPresentation(
      id: 'preview-venue',
      title: 'New Venue Near You',
      body: 'Ilashe Beach Resort is now on fajify! Perfect for a weekend getaway.',
      time: '1 week ago',
      style: _NotificationStyle.venue,
    ),
  ],
};

class _NotificationCard extends StatelessWidget {
  const _NotificationCard({
    required this.item,
    required this.palette,
    required this.onOpen,
    this.onRead,
  });
  final _NotificationPresentation item;
  final _NotificationPalette palette;
  final VoidCallback onOpen;
  final VoidCallback? onRead;

  @override
  Widget build(BuildContext context) => Material(
    color: palette.surface,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(14),
      side: BorderSide(color: palette.border),
    ),
    clipBehavior: Clip.antiAlias,
    child: InkWell(
      key: ValueKey('notification-card-${item.id}'),
      onTap: onOpen,
      child: Padding(
        padding: const EdgeInsets.all(14),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 42,
              height: 42,
              decoration: BoxDecoration(
                shape: BoxShape.circle,
                color: palette.dark ? item.style.darkBg : item.style.bg,
              ),
              child: Icon(item.style.icon, color: item.style.color, size: 20),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: Text(
                          item.title,
                          style: TextStyle(
                            color: palette.ink,
                            fontFamily: FajiTypography.bodyFamily,
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Flexible(
                        flex: 0,
                        child: Text(
                          item.time,
                          style: TextStyle(
                            color: palette.muted,
                            fontFamily: FajiTypography.bodyFamily,
                            fontSize: 10,
                          ),
                          textAlign: TextAlign.end,
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    item.body,
                    style: TextStyle(
                      color: palette.muted,
                      fontFamily: FajiTypography.bodyFamily,
                      fontSize: 12,
                      height: 1.5,
                    ),
                  ),
                  if (item.unread)
                    Wrap(
                      spacing: 6,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        const Icon(
                          Icons.circle,
                          color: FajiColors.primary,
                          size: 7,
                        ),
                        const SizedBox(width: 5),
                        Text(
                          'Unread',
                          style: TextStyle(color: palette.muted, fontSize: 11),
                        ),
                        Tooltip(
                          message: 'Mark read',
                          child: TextButton.icon(
                            onPressed: onRead,
                            label: const Text('Mark read'),
                            icon: const Icon(Icons.done, size: 16),
                          ),
                        ),
                      ],
                    ),
                ],
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

class CustomerPromotionsScreen extends StatefulWidget {
  const CustomerPromotionsScreen({
    super.key,
    this.controller,
    this.demoConfiguration = DiscoveryDemoConfiguration.development,
  });
  final CustomerPromotionsController? controller;
  final DiscoveryDemoConfiguration demoConfiguration;
  @override
  State<CustomerPromotionsScreen> createState() =>
      _CustomerPromotionsScreenState();
}

class _CustomerPromotionsScreenState extends State<CustomerPromotionsScreen> {
  CustomerAppServices? _services;

  // A Figma review build must open the prototype's Offers page even when
  // there is a real signed-in backend controller. Explicitly supplied live
  // controllers still win, and release builds cannot enable prototype mode.
  bool get _figmaPreview =>
      widget.controller == null && widget.demoConfiguration.isFigmaHomeReview;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (widget.controller != null || _figmaPreview) return;
    final next = CustomerServicesScope.maybeOf(context);
    if (!identical(next, _services)) {
      _services = next;
      if (next?.subject != null) next!.promotions.load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final controller = _figmaPreview
        ? null
        : widget.controller ?? _services?.promotions;
    return Scaffold(
      backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      appBar: AppBar(
        title: const Text(
          'Offers & Promos',
          style: TextStyle(fontSize: 24, fontWeight: FontWeight.w700),
        ),
        toolbarHeight: 64,
        titleSpacing: 20,
        backgroundColor: Theme.of(context).scaffoldBackgroundColor,
      ),
      body: controller == null
          ? widget.demoConfiguration.isEnabled
                ? const _CustomerDemoPromotions()
                : const _ActivityMessage(
                    'Promotions are unavailable until API_BASE_URL is configured.',
                  )
          : AnimatedBuilder(
              animation: controller,
              builder: (context, _) => RefreshIndicator(
                onRefresh: controller.load,
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.all(20),
                  children: [
                    const Text(
                      'Exclusive deals for unforgettable experiences',
                      style: TextStyle(color: FajiColors.textSecondary),
                    ),
                    const SizedBox(height: 14),
                    if (controller.error != null)
                      _ActivityError(
                        message: controller.error!,
                        retry: controller.load,
                      ),
                    if (controller.loading && controller.promotions.isEmpty)
                      const Center(
                        child: Padding(
                          padding: EdgeInsets.all(40),
                          child: CircularProgressIndicator(),
                        ),
                      )
                    else if (!controller.promotions.any((p) => !p.isExpired))
                      const _ActivityMessage('There are no current promotions.')
                    else
                      ...controller.promotions
                          .where((p) => !p.isExpired)
                          .map(
                            (promotion) => _promotionTile(context, promotion),
                          ),
                    if (controller.nextOffset != null)
                      TextButton(
                        onPressed: controller.loading
                            ? null
                            : () => controller.load(more: true),
                        child: const Text('Load more'),
                      ),
                  ],
                ),
              ),
            ),
    );
  }

  Widget _promotionTile(BuildContext context, CustomerPromotion promotion) {
    final expiry = MaterialLocalizations.of(context)
        .formatMediumDate(promotion.expiresAt.toLocal());
    return Card(
      margin: const EdgeInsets.only(bottom: 14),
      color: FajiColors.surface,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: const BorderSide(color: FajiColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          DecoratedBox(
            decoration: const BoxDecoration(
              gradient: LinearGradient(
                colors: [FajiColors.primary, Color(0xffa03a10)],
              ),
            ),
            child: ListTile(
              contentPadding: const EdgeInsets.symmetric(
                horizontal: 20,
                vertical: 12,
              ),
              title: Text(
                promotion.title,
                style: const TextStyle(
                  color: Colors.white,
                  fontSize: 20,
                  fontWeight: FontWeight.w800,
                ),
              ),
              trailing: const Icon(
                Icons.local_offer_outlined,
                color: Colors.white,
                size: 32,
              ),
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(18, 14, 18, 16),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  promotion.description,
                  style: const TextStyle(
                    color: FajiColors.textSecondary,
                    fontSize: 13,
                    height: 1.55,
                  ),
                ),
                const SizedBox(height: 12),
                Text(
                  'Expires $expiry',
                  style: const TextStyle(
                    fontSize: 11,
                    color: FajiColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _CustomerDemoPromotions extends StatefulWidget {
  const _CustomerDemoPromotions();

  @override
  State<_CustomerDemoPromotions> createState() =>
      _CustomerDemoPromotionsState();
}

class _CustomerDemoPromotionsState extends State<_CustomerDemoPromotions> {
  String? _copiedCode;
  Timer? _copyReset;

  // Exact card copy, gradient and icon mapping from the supplied OffersScreen.tsx.
  // All values remain local demonstration content, never live coupons.
  static const _promotions = [
    (
      pct: '10% OFF',
      title: 'Get 10% Off on Date Bookings',
      description: 'Book any restaurant or venue for a date and get 10% off your total bill. Valid on all venues.',
      code: 'DATE10',
      expiry: 'Expires Aug 31, 2026',
      colors: [Color(0xfffa3f38), Color(0xffa03a10)],
      icon: Icons.restaurant_outlined,
    ),
    (
      pct: '15% OFF',
      title: 'Weekend Special on All Events',
      description: 'Attend any event on the weekend and enjoy 15% off. Perfect for movie nights, concerts and more.',
      code: 'EVENT15',
      expiry: 'Expires Sep 7, 2026',
      colors: [Color(0xffe8a045), Color(0xffc97a1e)],
      icon: Icons.celebration_outlined,
    ),
    (
      pct: '₦2,000 OFF',
      title: 'Flat ₦2,000 Off on Park Bookings',
      description: 'Book a park visit and save ₦2,000. Great for a picnic or an afternoon adventure.',
      code: 'PARK2000',
      expiry: 'Expires Aug 15, 2026',
      colors: [Color(0xff16a34a), Color(0xff14532d)],
      icon: Icons.public,
    ),
    (
      pct: '20% OFF',
      title: 'First Booking Discount',
      description: 'New to fajify? Get 20% off your very first reservation. No minimum spend required.',
      code: 'NEWFAJIFY',
      expiry: 'One-time use',
      colors: [Color(0xff6366f1), Color(0xff4338ca)],
      icon: Icons.favorite_border,
    ),
  ];

  Future<void> _copy(String code) async {
    await Clipboard.setData(
      const ClipboardData(text: 'DEMO ONLY · NOT REDEEMABLE'),
    );
    if (!mounted) return;
    _copyReset?.cancel();
    setState(() => _copiedCode = code);
    _copyReset = Timer(const Duration(seconds: 2), () {
      if (mounted) setState(() => _copiedCode = null);
    });
  }

  @override
  void dispose() {
    _copyReset?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final dark = Theme.of(context).brightness == Brightness.dark;
    final muted = dark
        ? FajiColors.darkMutedForeground
        : const Color(0xff777477);
    final codeBg = dark ? FajiColors.darkBorder : FajiColors.background;
    return ListView(
      key: const ValueKey('figma-offers-list'),
      padding: const EdgeInsets.fromLTRB(18, 4, 18, 30),
      children: [
        Text(
          'Exclusive deals for unforgettable experiences',
          style: TextStyle(
            color: muted,
            fontFamily: FajiTypography.bodyFamily,
            fontSize: 13,
          ),
        ),
        const SizedBox(height: 18),
        for (final offer in _promotions)
          Card(
            key: ValueKey('figma-offer-${offer.code}'),
            margin: const EdgeInsets.only(bottom: 14),
            color: scheme.surface,
            clipBehavior: Clip.antiAlias,
            elevation: 0,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(18),
              side: BorderSide(color: scheme.outline),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Container(
                  width: double.infinity,
                  padding: const EdgeInsets.symmetric(
                    horizontal: 20,
                    vertical: 18,
                  ),
                  decoration: BoxDecoration(
                    gradient: LinearGradient(
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                      colors: offer.colors,
                    ),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              offer.pct,
                              style: const TextStyle(
                                color: Colors.white,
                                fontFamily: FajiTypography.bodyFamily,
                                fontSize: 28,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              offer.title,
                              style: const TextStyle(
                                color: Colors.white70,
                                fontFamily: FajiTypography.bodyFamily,
                                fontSize: 13,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(width: 10),
                      Icon(offer.icon, size: 32, color: Colors.white70),
                    ],
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(18, 14, 18, 16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        offer.description,
                        style: TextStyle(
                          color: muted,
                          fontFamily: FajiTypography.bodyFamily,
                          fontSize: 13,
                          height: 1.55,
                        ),
                      ),
                      const SizedBox(height: 10),
                      const Text(
                        'DEMONSTRATION ONLY · NOT REDEEMABLE',
                        style: TextStyle(
                          color: FajiColors.primary,
                          fontFamily: FajiTypography.bodyFamily,
                          fontSize: 10,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 3,
                        ),
                        decoration: BoxDecoration(
                          color: codeBg,
                          border: Border.all(color: scheme.outline),
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Row(
                          children: [
                            Expanded(
                              child: Text(
                                offer.code,
                                style: TextStyle(
                                  color: scheme.onSurface,
                                  fontFamily: FajiTypography.bodyFamily,
                                  fontSize: 15,
                                  fontWeight: FontWeight.w800,
                                  letterSpacing: 1.2,
                                ),
                              ),
                            ),
                            TextButton(
                              key: ValueKey(
                                'demo-promotion-copy-${offer.code}',
                              ),
                              onPressed: () => _copy(offer.code),
                              style: TextButton.styleFrom(
                                textStyle: const TextStyle(
                                  fontFamily: FajiTypography.bodyFamily,
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              child: Text(
                                _copiedCode == offer.code
                                    ? '✓ Copied!'
                                    : 'Copy',
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 8),
                      Text(
                        offer.expiry,
                        style: TextStyle(
                          fontFamily: FajiTypography.bodyFamily,
                          fontSize: 11,
                          color: muted,
                        ),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
      ],
    );
  }
}

class CustomerSupportScreen extends StatefulWidget {
  const CustomerSupportScreen({super.key, this.controller});
  final CustomerSupportController? controller;
  @override
  State<CustomerSupportScreen> createState() => _CustomerSupportScreenState();
}

class CustomerBrowsePlansScreen extends StatefulWidget {
  const CustomerBrowsePlansScreen({super.key, this.controller});
  final BrowsePlansController? controller;
  @override
  State<CustomerBrowsePlansScreen> createState() =>
      _CustomerBrowsePlansScreenState();
}

class CustomerCartScreen extends StatelessWidget {
  const CustomerCartScreen({super.key, this.controller, this.onReviewBranch, this.onExplore});
  final CartController? controller;
  final ValueChanged<String>? onReviewBranch;
  final VoidCallback? onExplore;

  @override
  Widget build(BuildContext context) {
    final services = CustomerServicesScope.maybeOf(context);
    final controller = this.controller ?? services?.cart;
    return Scaffold(
      backgroundColor: FajiColors.background,
      appBar: AppBar(
        title: controller == null
            ? const Text('My Cart')
            : AnimatedBuilder(
                animation: controller,
                builder: (context, _) {
                  final cart = controller.cart;
                  final itemIds = cart?.items.map((line) => line.catalogueId).toSet() ?? <String>{};
                  final places = cart?.quotes.where((quote) => itemIds.contains(quote.catalogueId))
                    .map((quote) => quote.branchId).toSet().length ?? 0;
                  final count = cart?.items.fold<int>(0, (sum, line) => sum + line.quantity) ?? 0;
                  return Column(mainAxisSize: MainAxisSize.min, children: [
                    const Text('My Cart', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                    if (count > 0)
                      Text('$count items from $places places',
                        style: const TextStyle(fontSize: 12, color: FajiColors.textSecondary)),
                  ]);
                },
              ),
        centerTitle: true,
        toolbarHeight: 76,
        titleSpacing: 20,
        backgroundColor: FajiColors.surface,
        bottom: const PreferredSize(preferredSize: Size.fromHeight(1),
          child: Divider(height: 1, color: FajiColors.border)),
      ),
      body: controller == null
          ? const _ActivityMessage(
              'Cart is unavailable until API_BASE_URL is configured.',
            )
          : AnimatedBuilder(
              animation: controller,
              builder: (context, _) {
                final cart = controller.cart;
                if (controller.state == CartLoadState.loading && cart == null) {
                  return const Center(child: CircularProgressIndicator());
                }
                if (controller.state == CartLoadState.failed && cart == null) {
                  return _ActivityError(
                    message: controller.errorMessage ?? 'Cart is unavailable.',
                    retry: ({bool more = false}) async {
                      final subject = controller.subject;
                      if (subject != null) await controller.load(subject);
                    },
                  );
                }
                if (cart == null || cart.items.isEmpty) {
                  return Center(
                    child: Padding(
                      padding: const EdgeInsets.all(24),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Icon(Icons.shopping_cart_outlined,
                              size: 54, color: FajiColors.primary),
                          const SizedBox(height: 12),
                          const Text('Your cart is empty.',
                            style: TextStyle(fontWeight: FontWeight.w800, fontSize: 20),
                          ),
                          const SizedBox(height: 8),
                          const Text('Browse restaurants and add items to start your order.',
                              textAlign: TextAlign.center,
                              style: TextStyle(color: FajiColors.textSecondary)),
                          if (services != null || onExplore != null) ...[
                            const SizedBox(height: 20),
                            FilledButton(
                              onPressed: onExplore ?? () => Navigator.of(context)
                                  .pushNamedAndRemoveUntil(CustomerDestination.home, (route) => false),
                              child: const Text('Explore restaurants'),
                            ),
                          ],
                        ],
                      ),
                    ),
                  );
                }
                final quotes = {
                  for (final quote in cart.quotes) quote.catalogueId: quote,
                };
                final groups = <String?, List<CartLine>>{};
                for (final line in cart.items) {
                  final branch = quotes[line.catalogueId]?.branchId;
                  groups.putIfAbsent(branch, () => []).add(line);
                }
                final saving = controller.state == CartLoadState.saving;
                return Column(children: [
                  Expanded(child: ListView(
                  padding: const EdgeInsets.all(20),
                  children: [
                    for (final entry in groups.entries)
                      Card(
                        key: ValueKey('cart-branch-${entry.key ?? "unquoted"}'),
                        margin: const EdgeInsets.only(bottom: 14),
                        color: FajiColors.surface,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(20),
                          side: const BorderSide(color: FajiColors.border),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            ListTile(
                              leading: Container(
                                width: 44, height: 44,
                                decoration: BoxDecoration(color: FajiColors.secondary, borderRadius: BorderRadius.circular(12)),
                                child: const Icon(Icons.restaurant_outlined, color: FajiColors.primary),
                              ),
                              title: Text(
                                quotes[entry.value.first.catalogueId]?.branchName
                                    ?? 'Items awaiting a quote',
                                style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14),
                              ),
                              subtitle: Text(
                                _branchSummary(entry.value, quotes),
                                style: const TextStyle(fontSize: 12, color: FajiColors.textSecondary),
                              ),
                              trailing: entry.key == null ? null : IconButton(
                                tooltip: 'Remove venue items',
                                onPressed: saving
                                    ? null
                                    : () => _confirmRemoveBranch(
                                        context, controller, entry.key!,
                                      ),
                                icon: const Icon(Icons.close, color: FajiColors.primary),
                              ),
                            ),
                            const Divider(height: 1),
                            for (final line in entry.value) ...[
                              _cartLine(controller, line, quotes[line.catalogueId]),
                              if (line != entry.value.last) const Divider(height: 1),
                            ],
                            if ((services != null || onReviewBranch != null) && entry.key != null) ...[
                              const Divider(height: 1),
                              Padding(padding: const EdgeInsets.fromLTRB(16, 4, 12, 8),
                                child: TextButton(
                                  key: ValueKey('review-branch-${entry.key}'),
                                  onPressed: saving ? null : () {
                                    final review = onReviewBranch;
                                    if (review != null) {
                                      review(entry.key!);
                                    } else {
                                      Navigator.of(context).pushNamed<void>(
                                        CustomerDestination.checkout,
                                        arguments: CustomerLiveCheckoutDestination(branchId: entry.key!),
                                      );
                                    }
                                  },
                                  style: TextButton.styleFrom(
                                    alignment: Alignment.centerLeft, padding: const EdgeInsets.all(12),
                                    backgroundColor: FajiColors.secondary,
                                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(12))),
                                  child: const Row(children: [
                                    Icon(Icons.receipt_long_outlined, size: 18),
                                    SizedBox(width: 10),
                                    Expanded(child: Text('Review order')),
                                    Icon(Icons.chevron_right),
                                  ]),
                                ),
                              ),
                            ],
                          ],
                        ),
                      ),
                    if (controller.errorMessage != null)
                      _ActivityError(
                        message: controller.errorMessage!,
                        retry: ({bool more = false}) async {
                          final subject = controller.subject;
                          if (subject != null) await controller.load(subject);
                        },
                      ),
                    if (controller.state == CartLoadState.saving)
                      const LinearProgressIndicator(),
                  ],
                  )),
                  Container(
                    decoration: const BoxDecoration(
                      color: FajiColors.surface,
                      border: Border(top: BorderSide(color: FajiColors.border)),
                    ),
                    padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
                    child: SafeArea(top: false, child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        const Text(
                          'Review each venue order. Payment collection is not enabled.',
                          textAlign: TextAlign.center,
                          style: TextStyle(fontSize: 12, color: FajiColors.textSecondary),
                        ),
                        const SizedBox(height: 8),
                        Container(
                          decoration: BoxDecoration(
                            color: FajiColors.mutedSurface,
                            borderRadius: BorderRadius.circular(28),
                          ),
                          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
                          child: Row(children: [
                            const Icon(Icons.shopping_bag_outlined, color: FajiColors.textSecondary, size: 20),
                            const SizedBox(width: 8),
                            const Expanded(child: Text('Server subtotal', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700))),
                            Flexible(child: Text('${cart.currency ?? '—'} ${cart.subtotalMinor == null ? 'Unavailable' : _majorAmount(cart.subtotalMinor!)}',
                              textAlign: TextAlign.right,
                              style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w800, color: FajiColors.primary))),
                          ]),
                        ),
                      ],
                    )),
                  ),
                ]);
              },
            ),
    );
  }

  String _branchSummary(List<CartLine> lines, Map<String, CartQuote> quotes) {
    final quantity = lines.fold<int>(0, (sum, line) => sum + line.quantity);
    final label = '$quantity item${quantity == 1 ? '' : 's'}';
    final branchQuotes = lines.map((line) => quotes[line.catalogueId]).toList();
    if (branchQuotes.any((quote) => quote == null)) return label;
    final currencies = branchQuotes.map((quote) => quote!.currency).toSet();
    if (currencies.length != 1) return label;
    final subtotal = lines.fold<BigInt>(BigInt.zero,
      (sum, line) => sum + quotes[line.catalogueId]!.unitPriceMinor * BigInt.from(line.quantity));
    return '$label · ${formatMinorUnitsBigInt(subtotal, currencies.single)}';
  }

  Widget _cartLine(CartController controller, CartLine line, CartQuote? quote) {
    final saving = controller.state == CartLoadState.saving;
    return Padding(
      key: ValueKey('cart-line-${line.catalogueId}'),
      padding: const EdgeInsets.fromLTRB(12, 10, 8, 10),
      child: Row(
        children: [
          CartQuoteThumbnail(quote: quote, size: 58),
          const SizedBox(width: 10),
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(quote?.name ?? 'Item price unavailable',
                    style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13)),
                Text(
                  quote == null
                      ? 'Awaiting a current server quote'
                      : '${quote.currency} ${_majorAmount(quote.unitPriceMinor * BigInt.from(line.quantity))}',
                  style: const TextStyle(color: FajiColors.primary),
                ),
              ],
            ),
          ),
          IconButton(
            tooltip: 'Remove one',
            onPressed: saving ? null : () => controller.setQuantity(
              line.catalogueId, line.quantity - 1,
            ),
            icon: const Icon(Icons.remove_circle_outline, color: FajiColors.primary, size: 26),
            constraints: const BoxConstraints(minWidth: 40, minHeight: 44),
            padding: EdgeInsets.zero,
          ),
          Text('${line.quantity}'),
          IconButton(
            tooltip: 'Add one',
            onPressed: saving || line.quantity >= 100
                ? null
                : () => controller.setQuantity(line.catalogueId, line.quantity + 1),
            icon: const Icon(Icons.add_circle, color: FajiColors.primary, size: 28),
            constraints: const BoxConstraints(minWidth: 40, minHeight: 44),
            padding: EdgeInsets.zero,
          ),
          IconButton(
            tooltip: 'Remove item',
            onPressed: saving ? null : () => controller.remove(line.catalogueId),
            icon: const Icon(Icons.delete_outline, size: 19),
            constraints: const BoxConstraints(minWidth: 32, minHeight: 44),
            padding: EdgeInsets.zero,
          ),
        ],
      ),
    );
  }

  Future<void> _confirmRemoveBranch(
    BuildContext context,
    CartController controller,
    String branchId,
  ) async {
    final subject = controller.subject;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialogContext) => AlertDialog(
        title: const Text('Remove these venue items?'),
        content: const Text('Other venues in your cart will stay unchanged.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(false),
            child: const Text('Cancel'),
          ),
          TextButton(
            onPressed: () => Navigator.of(dialogContext).pop(true),
            child: const Text('Remove'),
          ),
        ],
      ),
    );
    if (confirmed == true && context.mounted && controller.subject == subject) {
      await controller.removeBranch(branchId);
    }
  }

}

class _CustomerBrowsePlansScreenState extends State<CustomerBrowsePlansScreen> {
  CustomerAppServices? _services;
  final _query = TextEditingController();
  BigInt? _maximum = BigInt.from(10000000);
  bool get _figmaPreview => widget.controller == null &&
      DiscoveryDemoConfiguration.development.isEnabled &&
      const bool.fromEnvironment('FAJIFY_FIGMA_HOME_REVIEW');
  bool _openingPackage = false;
  BrowsePlansController? get _controller => widget.controller ?? _services?.browsePlans;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (widget.controller != null || _figmaPreview) return;
    final next = CustomerServicesScope.maybeOf(context);
    if (!identical(next, _services)) {
      _services = next;
      if (next != null) _search();
    }
  }

  Future<void> _search() async {
    await _controller?.search(
      PlanSearchFilters(
        query: _query.text.trim().isEmpty ? null : _query.text.trim(),
        maximumBudgetMinor: _maximum == null ? null : _maximum! - BigInt.one,
        currency: 'NGN',
      ),
    );
  }

  @override
  void dispose() {
    _query.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final controller = _figmaPreview ? null : _controller;
    return Scaffold(
      backgroundColor: FajiColors.background,
      appBar: AppBar(
        title: const Text('Browse Plans', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700)),
        toolbarHeight: 64,
        titleSpacing: 20,
        backgroundColor: FajiColors.background,
      ),
      body: controller == null
          ? DiscoveryDemoConfiguration.development.isEnabled
                ? ListView(
                    padding: const EdgeInsets.fromLTRB(16, 0, 16, 24),
                    children: const [DemoBrowsePlansSection()],
                  )
                : const _ActivityMessage(
                    'Plans are unavailable until API_BASE_URL is configured.',
                  )
          : AnimatedBuilder(
              animation: controller,
              builder: (context, _) => RefreshIndicator(
                onRefresh: _search,
                child: ListView(
                  padding: const EdgeInsets.all(20),
                  children: [
                    TextField(
                      controller: _query,
                      textInputAction: TextInputAction.search,
                      onSubmitted: (_) => _search(),
                      decoration: InputDecoration(
                        hintText: 'Search packages',
                        prefixIcon: const Icon(Icons.search),
                        suffixIcon: IconButton(
                          onPressed: _search,
                          icon: const Icon(Icons.arrow_forward),
                        ),
                        filled: true,
                        fillColor: Colors.white,
                        border: OutlineInputBorder(
                          borderRadius: BorderRadius.circular(14),
                          borderSide: BorderSide.none,
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Wrap(
                      spacing: 8,
                      children: [
                        _budgetChip('Under ₦100k', BigInt.from(10000000)),
                        _budgetChip('Under ₦500k', BigInt.from(50000000)),
                        _budgetChip('Under ₦50k', BigInt.from(5000000)),
                        _budgetChip('Under ₦1M', BigInt.from(100000000)),
                        _budgetChip('All plans', null),
                      ],
                    ),
                    if (controller.state == PlansLoadState.loading &&
                        controller.packages.isEmpty)
                      const Center(
                        child: Padding(
                          padding: EdgeInsets.all(40),
                          child: CircularProgressIndicator(),
                        ),
                      )
                    else if (controller.state == PlansLoadState.error)
                      _ActivityError(
                        message: '${controller.error}',
                        retry: ({bool more = false}) => _search(),
                      )
                    else if (controller.state == PlansLoadState.empty)
                      const _ActivityMessage('No packages match these filters.')
                    else
                      ...controller.packages.map(_packageCard),
                    if (controller.nextOffset != null)
                      TextButton(
                        onPressed: controller.state == PlansLoadState.loading
                            ? null
                            : controller.loadNextPage,
                        child: const Text('Load more'),
                      ),
                  ],
                ),
              ),
            ),
    );
  }

  Widget _budgetChip(String label, BigInt? value) => ChoiceChip(
    label: Text(label),
    showCheckmark: false,
    shape: const StadiumBorder(side: BorderSide(color: FajiColors.primary, width: 2)),
    backgroundColor: Colors.white,
    selectedColor: FajiColors.primary,
    labelStyle: TextStyle(color: _maximum == value ? Colors.white : FajiColors.primary, fontWeight: FontWeight.w700),
    selected: _maximum == value,
    onSelected: (_) => setState(() {
      _maximum = value;
      _search();
    }),
  );
  Widget _packageCard(PlanPackage item) => Card(
    color: Colors.white,
    margin: const EdgeInsets.only(top: 12),
    clipBehavior: Clip.antiAlias,
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20),
      side: const BorderSide(color: FajiColors.border)),
    child: InkWell(onTap: _openingPackage ? null : () => _showPackage(item),
      child: IntrinsicHeight(child: Row(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      // The public package contract has no image. Reserve the source's artwork
      // column with a neutral illustration until the merchant provides media.
      Container(
        width: 104,
        color: FajiColors.secondary,
        alignment: Alignment.center,
        child: const Icon(Icons.celebration_outlined, size: 36, color: FajiColors.primary),
      ),
      Expanded(child: Padding(
        padding: const EdgeInsets.all(14),
        child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(item.name, style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 14)),
          const SizedBox(height: 8),
          Text(item.businessName, style: const TextStyle(fontSize: 12, color: FajiColors.textSecondary)),
          Text(item.branchName, style: const TextStyle(fontSize: 12, color: FajiColors.textSecondary)),
          if (item.description != null && item.description!.isNotEmpty)
            Text(item.description!, maxLines: 2, overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 12, color: FajiColors.textSecondary)),
          const SizedBox(height: 10),
          Wrap(spacing: 9, runSpacing: 4, crossAxisAlignment: WrapCrossAlignment.center, children: [
            Text('${item.minGuests}–${item.maxGuests} guests', style: const TextStyle(fontSize: 11)),
            Text('${item.currency} ${_majorAmount(item.groupTotalMinor)}${item.pricingModel == PackagePricingModel.perGuest ? ' for ${item.minGuests}' : ''}',
              style: const TextStyle(color: FajiColors.primary, fontWeight: FontWeight.w800, fontSize: 15)),
          ]),
          const SizedBox(height: 8),
          SizedBox(width: double.infinity, child: FilledButton(
            onPressed: _openingPackage ? null : () => _showPackage(item),
            style: FilledButton.styleFrom(minimumSize: const Size(48, 44),
              shape: const StadiumBorder()),
            child: const Text('View plan', style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
          )),
        ]),
      )),
    ]))),
  );
  Future<void> _showPackage(PlanPackage item) async {
    final services = _services;
    final owner = services?.subject;
    if (services == null || owner == null || _openingPackage) return;
    setState(() => _openingPackage = true);
    final selection = services.packageSelection;
    try {
      final details = await services.packages.details(item.id);
      if (!mounted || services.subject != owner) return;
      selection.selectPackage(details.package, addons: details.addOns);
      await Navigator.of(context).push<void>(
        MaterialPageRoute(builder: (_) => CustomerPackageQuoteScreen(
          details: details, selection: selection,
        )),
      );
    } catch (_) {
      if (mounted && services.subject == owner) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Package details are unavailable. Please retry.')),
        );
      }
    } finally {
      if (mounted) setState(() => _openingPackage = false);
    }
  }

}

String _majorAmount(BigInt minor) =>
    '${minor ~/ BigInt.from(100)}.${(minor % BigInt.from(100)).toString().padLeft(2, '0')}';

class _CustomerSupportScreenState extends State<CustomerSupportScreen> {
  String _helpQuery = '';
  static const _helpTopics = <(String, String)>[
    (
      'Bookings and reservations',
      'View reservations in Bookings. Availability and cancellation options depend on the venue and the live reservation status.',
    ),
    (
      'Payments and refunds',
      'Payments are confirmed by the payment provider. Refund eligibility and progress are shown by the server when available.',
    ),
    (
      'Orders and delivery',
      'Order status comes from the server. Live courier tracking is not currently available in this app.',
    ),
    (
      'Plans and packages',
      'Plans can be saved and quoted. Package checkout is unavailable until the backend supports it.',
    ),
    (
      'Account and verification',
      'Email verification, one-time codes and multi-factor checks are required when requested by your account.',
    ),
    (
      'Promotions',
      'You can view offers, but coupon redemption and referral rewards are not currently supported.',
    ),
  ];
  static const _topicIcons = [
    Icons.calendar_month_outlined, Icons.credit_card, Icons.local_shipping_outlined,
    Icons.event_note_outlined, Icons.person_outline, Icons.local_offer_outlined,
  ];
  CustomerAppServices? _services;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (widget.controller != null) return;
    final next = CustomerServicesScope.maybeOf(context);
    if (!identical(next, _services)) {
      _services = next;
      if (next?.subject != null) next!.support.loadCases();
    }
  }

  @override
  Widget build(BuildContext context) {
    final controller = widget.controller ?? _services?.support;
    return Scaffold(
      backgroundColor: FajiColors.background,
      appBar: AppBar(
        title: const Text('Help & Support', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w700)),
        toolbarHeight: 64,
        titleSpacing: 20,
        backgroundColor: FajiColors.background,
      ),
      body: controller == null
          ? _helpList(null)
          : AnimatedBuilder(
              animation: controller,
              builder: (context, _) => RefreshIndicator(
                onRefresh: controller.loadCases,
                child: _helpList(controller),
              ),
            ),
    );
  }

  Widget _helpList(CustomerSupportController? controller) => ListView(
    physics: const AlwaysScrollableScrollPhysics(),
    padding: const EdgeInsets.all(20),
    children: [
      const Text('How can we help you today?', style: TextStyle(color: FajiColors.textSecondary)),
      const SizedBox(height: 10),
      TextField(
        onChanged: (value) =>
            setState(() => _helpQuery = value.trim().toLowerCase()),
        decoration: const InputDecoration(
          prefixIcon: Icon(Icons.search),
          hintText: 'Search for help...',
          border: OutlineInputBorder(),
        ),
      ),
      const SizedBox(height: 12),
      const Text('POPULAR TOPICS', style: TextStyle(fontWeight: FontWeight.w700,
        fontSize: 12, color: FajiColors.textSecondary)),
      const SizedBox(height: 8),
      ..._helpTopics
          .where(
            (topic) =>
                _helpQuery.isEmpty ||
                topic.$1.toLowerCase().contains(_helpQuery) ||
                topic.$2.toLowerCase().contains(_helpQuery),
          )
          .map(
            (topic) => Card(
              color: Colors.white,
              child: ListTile(
                leading: Container(width: 42, height: 42, alignment: Alignment.center,
                  decoration: BoxDecoration(color: FajiColors.mutedSurface, borderRadius: BorderRadius.circular(12)),
                  child: Icon(_topicIcons[_helpTopics.indexOf(topic)], color: FajiColors.primary)),
                title: Text(topic.$1),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => showModalBottomSheet<void>(
                  context: context,
                  builder: (context) => SafeArea(
                    child: Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            topic.$1,
                            style: Theme.of(context).textTheme.titleLarge,
                          ),
                          const SizedBox(height: 12),
                          Text(topic.$2),
                          const SizedBox(height: 12),
                          TextButton(
                            onPressed: () => Navigator.pop(context),
                            child: const Text('Close'),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
      const SizedBox(height: 12),
      if (controller != null) Container(
        decoration: BoxDecoration(borderRadius: BorderRadius.circular(18),
          gradient: const LinearGradient(colors: [FajiColors.primary, FajiColors.accent])),
        padding: const EdgeInsets.all(20),
        child: Column(children: [
          const Icon(Icons.chat_bubble_outline, color: Colors.white, size: 32),
          const Text('Still need help?', style: TextStyle(color: Colors.white, fontSize: 19, fontWeight: FontWeight.w800)),
          const Text('Send a request to the support team. Response times may vary.',
            textAlign: TextAlign.center, style: TextStyle(color: Colors.white)),
          const SizedBox(height: 12),
          FilledButton(style: FilledButton.styleFrom(backgroundColor: Colors.white, foregroundColor: FajiColors.primary),
            onPressed: controller.writing || controller.subject == null ? null : () => _newCase(controller),
            child: const Text('Chat with Support')),
        ]),
      ),
      const SizedBox(height: 12),
      const Text(
        'Your support cases',
        style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
      ),
      if (controller == null)
        const _ActivityMessage(
          'Sign in with API access to view support requests.',
        )
      else if (controller.error != null)
        _ActivityError(message: controller.error!, retry: controller.loadCases)
      else if (controller.loading && controller.cases.isEmpty)
        const Center(
          child: Padding(
            padding: EdgeInsets.all(40),
            child: CircularProgressIndicator(),
          ),
        )
      else if (controller.cases.isEmpty)
        const _ActivityMessage('No support requests yet.')
      else
        ...controller.cases.map(
          (item) => Card(
            color: Colors.white,
            child: ListTile(
              leading: const Icon(
                Icons.support_agent,
                color: FajiColors.primary,
              ),
              title: Text(item.subject),
              subtitle: Text('${item.category.name} · ${item.status.name}'),
              onTap: () => _openCase(item),
            ),
          ),
        ),
      if (controller != null && controller.nextOffset != null)
        TextButton(onPressed: controller.loading ? null : () => controller.loadCases(more: true),
          child: const Text('Load more requests')),
      const SizedBox(height: 80),
    ],
  );

  Future<void> _newCase(CustomerSupportController controller) async {
    final owner = controller.subject;
    if (owner == null || controller.writing) return;
    final subject = TextEditingController();
    final message = TextEditingController();
    final accepted = await showDialog<bool>(
      context: context,
      builder: (context) => AnimatedBuilder(animation: controller, builder: (context, _) =>
        controller.subject != owner ? AlertDialog(title: const Text('Account changed'),
          actions: [TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Close'))])
        : AlertDialog(
        title: const Text('New support request'),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            TextField(
              controller: subject,
              decoration: const InputDecoration(labelText: 'Subject'),
            ),
            TextField(
              controller: message,
              minLines: 2,
              maxLines: 5,
              decoration: const InputDecoration(labelText: 'How can we help?'),
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Send'),
          ),
        ],
      )),
    );
    if (accepted != true || !mounted || controller.subject != owner) return;
    final key = 'support_${DateTime.now().microsecondsSinceEpoch}';
    await controller.create(
      requestKey: key,
      category: SupportCategory.account,
      subjectText: subject.text,
      message: message.text,
    );
  }

  Future<void> _openCase(CustomerSupportCase item) async {
    final controller = widget.controller ?? _services!.support;
    final owner = controller.subject;
    if (owner == null) return;
    final current = await controller.loadCaseDetail(item.id);
    if (!mounted || controller.subject != owner || current == null) return;
    await controller.loadConversation(item.id);
    if (!mounted || controller.subject != owner) return;
    final reply = TextEditingController();
    await showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (context) => AnimatedBuilder(
        animation: controller,
        builder: (context, _) {
          if (controller.subject != owner) {
            return const SafeArea(child: Padding(
              padding: EdgeInsets.all(24), child: Text('Account changed. Reopen your support case.')));
          }
          final currentCase = controller.cases.firstWhere(
            (candidate) => candidate.id == item.id,
            orElse: () => current,
          );
          return SafeArea(
            child: Padding(
              padding: EdgeInsets.fromLTRB(
                18,
                18,
                18,
                18 + MediaQuery.viewInsetsOf(context).bottom,
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Text(
                    currentCase.subject,
                    style: const TextStyle(
                      fontSize: 18,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 12),
                  ...?controller.conversations[item.id]?.map(
                    (message) => ListTile(
                      title: Text(message.body),
                      subtitle: Text(message.createdAt.toLocal().toString()),
                    ),
                  ),
                  if (currentCase.status == SupportCaseStatus.open) ...[
                    Row(
                      children: [
                        Expanded(
                          child: TextField(
                            controller: reply,
                            decoration: const InputDecoration(
                              labelText: 'Reply',
                            ),
                          ),
                        ),
                        IconButton(
                          tooltip: 'Send reply',
                          onPressed: controller.writing || controller.subject != owner
                              ? null
                              : () => controller.reply(
                                  item.id,
                                  requestKey:
                                      'reply_${DateTime.now().microsecondsSinceEpoch}',
                                  message: reply.text,
                                ),
                          icon: const Icon(Icons.send),
                        ),
                      ],
                    ),
                    TextButton.icon(
                      onPressed: controller.writing || controller.subject != owner
                          ? null
                          : () => controller.close(item.id),
                      icon: const Icon(Icons.check_circle_outline),
                      label: const Text('Close support case'),
                    ),
                  ] else
                    const Text('This support case is closed.'),
                  if (controller.error != null)
                    Text(
                      controller.error!,
                      style: const TextStyle(color: FajiColors.primary),
                    ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

class _ActivityError extends StatelessWidget {
  const _ActivityError({required this.message, required this.retry});
  final String message;
  final Future<void> Function({bool more}) retry;
  @override
  Widget build(BuildContext context) => Column(
    children: [
      Text(message, textAlign: TextAlign.center),
      TextButton(onPressed: () => retry(), child: const Text('Try again')),
    ],
  );
}

class _ActivityMessage extends StatelessWidget {
  const _ActivityMessage(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(28),
      child: Text(
        text,
        textAlign: TextAlign.center,
        style: const TextStyle(color: FajiColors.textSecondary),
      ),
    ),
  );
}

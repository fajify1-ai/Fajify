import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../core/theme/faji_colors.dart';
import 'auth/presentation/customer_auth_navigation.dart';
import 'customer_app_services.dart';
import 'notifications/application/customer_notifications_controller.dart';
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
  const CustomerNotificationsScreen({super.key, this.controller});
  final CustomerNotificationsController? controller;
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
      next!.notifications.load();
      next.notifications.refreshUnread();
    }
  }

  @override
  Widget build(BuildContext context) {
    final controller = widget.controller ?? _services?.notifications;
    return Scaffold(
      backgroundColor: FajiColors.background,
      appBar: AppBar(
        title: const Text('Notifications', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w700)),
        toolbarHeight: 64,
        titleSpacing: 20,
        backgroundColor: FajiColors.background,
        actions: [
          IconButton(
            tooltip: 'Settings',
            icon: const Icon(Icons.settings_outlined),
            onPressed: () =>
                Navigator.of(context).pushNamed(CustomerDestination.settings),
          ),
        ],
      ),
      body: controller == null
          ? const _ActivityMessage(
              'Notifications are unavailable until API_BASE_URL is configured.',
            )
          : AnimatedBuilder(
              animation: controller,
              builder: (context, _) => RefreshIndicator(
                onRefresh: () async {
                  await controller.load();
                  await controller.refreshUnread();
                },
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.all(20),
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            '${controller.unread ?? 0} unread',
                            style: const TextStyle(color: FajiColors.textSecondary),
                          ),
                        ),
                        TextButton(
                          onPressed: controller.writing ||
                                  controller.loading ||
                                  (controller.unread ?? 0) == 0
                              ? null
                              : controller.markAllRead,
                          child: const Text('Mark all read'),
                        ),
                      ],
                    ),
                    if (controller.error != null)
                      _ActivityError(
                        message: controller.error!,
                        retry: controller.load,
                      ),
                    if (controller.loading && controller.notifications.isEmpty)
                      const Center(
                        child: Padding(
                          padding: EdgeInsets.all(40),
                          child: CircularProgressIndicator(),
                        ),
                      )
                    else if (controller.notifications.isEmpty)
                      const _ActivityMessage('You’re all caught up.')
                    else
                      ..._notificationSections(controller),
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

  List<Widget> _notificationSections(
    CustomerNotificationsController controller,
  ) {
    final now = DateTime.now();
    final today = DateTime(now.year, now.month, now.day);
    final yesterday = DateTime(now.year, now.month, now.day - 1);
    final groups = <String, List<CustomerNotification>>{
      'Today': [],
      'Yesterday': [],
      'Earlier': [],
    };
    for (final item in controller.notifications) {
      final local = item.createdAt.toLocal();
      final day = DateTime(local.year, local.month, local.day);
      final group = day == today ? 'Today' : day == yesterday ? 'Yesterday' : 'Earlier';
      groups[group]!.add(item);
    }
    return [
      for (final entry in groups.entries)
        if (entry.value.isNotEmpty) ...[
          Padding(
            padding: const EdgeInsets.fromLTRB(0, 12, 0, 10),
            child: Text(
              entry.key.toUpperCase(),
              style: const TextStyle(
                color: FajiColors.textSecondary,
                fontSize: 11,
                fontWeight: FontWeight.w700,
                letterSpacing: .77,
              ),
            ),
          ),
          for (final item in entry.value) _notificationTile(controller, item),
        ],
    ];
  }

  Widget _notificationTile(
    CustomerNotificationsController controller,
    CustomerNotification item,
  ) => Card(
    color: Colors.white,
    margin: const EdgeInsets.only(bottom: 10),
    elevation: 0,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(14),
      side: const BorderSide(color: FajiColors.border),
    ),
    child: ListTile(
      contentPadding: const EdgeInsets.all(14),
      leading: Container(
        width: 42,
        height: 42,
        decoration: const BoxDecoration(
          shape: BoxShape.circle,
          color: FajiColors.secondary,
        ),
        child: Icon(
          item.readAt == null
              ? Icons.notifications_active_outlined
              : Icons.notifications_none,
          color: FajiColors.primary,
          size: 20,
        ),
      ),
      title: Text(item.title, style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700)),
      subtitle: Builder(
        builder: (context) {
          final local = item.createdAt.toLocal();
          final localization = MaterialLocalizations.of(context);
          final date = localization.formatShortDate(local);
          final time = localization.formatTimeOfDay(TimeOfDay.fromDateTime(local));
          return Text(
            '${item.resourceType.name} · ${item.status.replaceAll('_', ' ')}\n$date · $time',
            style: const TextStyle(fontSize: 12, color: FajiColors.textSecondary),
          );
        },
      ),
      onTap: () => Navigator.of(context).pushNamed(
        item.resourceType == CustomerNotificationResourceType.reservation
            ? CustomerDestination.bookings
            : CustomerDestination.orders,
      ),
      trailing: item.readAt == null
          ? IconButton(
              tooltip: 'Mark read',
              icon: const Icon(Icons.done),
              onPressed: controller.writing || controller.loading
                  ? null
                  : () => controller.markRead(item.id),
            )
          : null,
    ),
  );
}

class CustomerPromotionsScreen extends StatefulWidget {
  const CustomerPromotionsScreen({super.key, this.controller});
  final CustomerPromotionsController? controller;
  @override
  State<CustomerPromotionsScreen> createState() =>
      _CustomerPromotionsScreenState();
}

class _CustomerPromotionsScreenState extends State<CustomerPromotionsScreen> {
  CustomerAppServices? _services;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (widget.controller != null) return;
    final next = CustomerServicesScope.maybeOf(context);
    if (!identical(next, _services)) {
      _services = next;
      if (next?.subject != null) next!.promotions.load();
    }
  }

  @override
  Widget build(BuildContext context) {
    final controller = widget.controller ?? _services?.promotions;
    return Scaffold(
      backgroundColor: FajiColors.background,
      appBar: AppBar(
        title: const Text('Offers & Promos', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w700)),
        toolbarHeight: 64,
        titleSpacing: 20,
        backgroundColor: FajiColors.background,
      ),
      body: controller == null
          ? DiscoveryDemoConfiguration.development.isEnabled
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
                          .map((promotion) => _promotionTile(context, promotion)),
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
    final expiry = MaterialLocalizations.of(context).formatMediumDate(
      promotion.expiresAt.toLocal(),
    );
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

  static const _promotions = [
    (
      '10% OFF',
      'Get 10% Off on Date Bookings',
      'DATE10',
      'Expires Aug 31, 2026',
    ),
    (
      '15% OFF',
      'Weekend Special on All Events',
      'EVENT15',
      'Expires Sep 7, 2026',
    ),
    (
      '₦2,000 OFF',
      'Flat ₦2,000 Off on Park Bookings',
      'PARK2000',
      'Expires Aug 15, 2026',
    ),
    ('20% OFF', 'First Booking Discount', 'NEWFAJIFY', 'One-time use'),
  ];

  Future<void> _copy(String code) async {
    await Clipboard.setData(
      const ClipboardData(text: 'DEMO ONLY · NOT REDEEMABLE'),
    );
    if (mounted) setState(() => _copiedCode = code);
  }

  @override
  Widget build(BuildContext context) => ListView(
    padding: const EdgeInsets.all(20),
    children: [
      const Text(
        'Exclusive deals for unforgettable experiences',
        style: TextStyle(color: FajiColors.textSecondary),
      ),
      const SizedBox(height: 10),
      for (final offer in _promotions)
        Card(
          clipBehavior: Clip.antiAlias,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Container(
                width: double.infinity,
                padding: const EdgeInsets.all(20),
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    colors: [FajiColors.primary, Color(0xffa03a10)],
                  ),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      offer.$1,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 25,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    Text(offer.$2, style: const TextStyle(color: Colors.white)),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'DEMONSTRATION ONLY · NOT REDEEMABLE',
                      style: TextStyle(
                        color: FajiColors.primary,
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Row(
                      children: [
                        Expanded(
                          child: Text(
                            offer.$3,
                            style: const TextStyle(
                              fontWeight: FontWeight.w800,
                              letterSpacing: 1.2,
                            ),
                          ),
                        ),
                        TextButton(
                          key: ValueKey('demo-promotion-copy-${offer.$3}'),
                          onPressed: () => _copy(offer.$3),
                          child: Text(
                            _copiedCode == offer.$3 ? '✓ Copied!' : 'Copy',
                          ),
                        ),
                      ],
                    ),
                    Text(
                      offer.$4,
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
        ),
    ],
  );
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
  bool _openingPackage = false;
  BrowsePlansController? get _controller => widget.controller ?? _services?.browsePlans;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (widget.controller != null) return;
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
        maximumBudgetMinor: _maximum,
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
    final controller = _controller;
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
                    padding: const EdgeInsets.all(20),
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
                        _budgetChip('Under ₦50k', BigInt.from(5000000)),
                        _budgetChip('Under ₦100k', BigInt.from(10000000)),
                        _budgetChip('Under ₦500k', BigInt.from(50000000)),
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
            Text('${item.currency} ${_majorAmount(item.priceMinor)}',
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

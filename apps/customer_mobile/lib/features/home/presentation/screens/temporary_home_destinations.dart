import 'dart:async';

import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../auth/presentation/screens/user_home_screen.dart';
import '../../../auth/presentation/customer_auth_navigation.dart';
import '../../../bookings/data/models/booking_draft.dart';
import '../../../bookings/presentation/screens/customer_booking_history.dart';
import '../../../bookings/presentation/screens/booking_reservation_screen.dart';
import '../../../bookings/presentation/widgets/booking_date_sheet.dart';
import '../../../bookings/presentation/widgets/booking_time_sheet.dart';
import '../widgets/floating_home_nav.dart';
import '../../../wishlist/data/models/wishlist_item.dart';
import '../../../wishlist/data/repositories/wishlist_repository.dart';
import '../../../profile/presentation/customer_profile_content.dart';
import '../../../commerce/presentation/screens/cinema_ticket_review_screen.dart';
import '../../../home/data/models/discovery_presentations.dart';
import '../../../home/data/development_discovery_placeholders.dart';
import 'customer_prototype_screens.dart';
import '../../../plans/data/data_sources/placeholder_plan_data.dart';
import '../../../plans/data/models/plan_option.dart';
import 'plan_for_me_step_one_screen.dart';

class WishlistScreen extends StatefulWidget {
  const WishlistScreen({super.key, this.homeScreenBuilder});

  /// Allows the Explore action to be tested without starting a live discovery
  /// request. Production uses [UserHomeScreen] when no builder is supplied.
  final Widget Function()? homeScreenBuilder;

  @override
  State<WishlistScreen> createState() => _WishlistScreenState();
}

class _WishlistScreenState extends State<WishlistScreen> {
  late Future<void> _load;

  @override
  void initState() {
    super.initState();
    _load = Future<void>.value();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (!mounted) return;
      final load = WishlistRepository.instance.loadForCurrentUser();
      setState(() {
        _load = load;
      });
    });
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    body: _withNavigation(
      SafeArea(
        child: FutureBuilder<void>(
          future: _load,
          builder: (context, snapshot) => AnimatedBuilder(
            animation: WishlistRepository.instance,
            builder: (context, _) => _WishlistContent(
              items: WishlistRepository.instance.items,
              loading: snapshot.connectionState != ConnectionState.done,
              error: WishlistRepository.instance.isDemoOnly
                  ? null
                  : WishlistRepository.instance.loadError,
              onRetry: _retry,
              canLoadMore: WishlistRepository.instance.nextOffset != null,
              loadingMore: WishlistRepository.instance.isLoading,
              onLoadMore: WishlistRepository.instance.loadMore,
              onOpen: (item) => _openItem(context, item),
              onExplore: () => _replaceTopLevel(
                context,
                HomeNavItem.home,
                homeScreenBuilder: widget.homeScreenBuilder,
              ),
            ),
          ),
        ),
      ),
      context,
      HomeNavItem.wishlist,
    ),
  );

  void _retry() {
    final load = WishlistRepository.instance.loadForCurrentUser();
    setState(() {
      _load = load;
    });
  }

  void _openItem(BuildContext context, WishlistItem item) {
    final catalogueId = item.catalogueId;
    if (item.isPlaceholder && item.sourceType == WishlistSourceType.menuItem) {
      Navigator.of(context).pushNamed(
        CustomerDestination.venueDetail,
        arguments: CustomerVenueDestination(
          venueId: item.branchId,
          businessId: item.businessId,
          isPlaceholder: true,
        ),
      );
      return;
    }
    if (item.isPlaceholder && item.sourceType == WishlistSourceType.event) {
      final events = DiscoveryDemoPlaceholders.whatsOn.where(
        (candidate) => candidate.id == item.sourceId,
      );
      if (events.isNotEmpty) {
        Navigator.of(context).push<void>(
          MaterialPageRoute<void>(
            builder: (_) => CustomerDemoEventDetailScreen(
              item: events.first,
              demoConfiguration: DiscoveryDemoConfiguration.development,
            ),
          ),
        );
        return;
      }
    }
    if (item.sourceType == WishlistSourceType.business &&
        catalogueId != null &&
        item.businessId.isNotEmpty) {
      final type = switch (item.category) {
        'event' => DiscoverySelectionType.event,
        'service' => DiscoverySelectionType.service,
        'package' => DiscoverySelectionType.package,
        _ => DiscoverySelectionType.product,
      };
      Navigator.of(context).pushNamed(
        CustomerDestination.offeringDetail,
        arguments: CustomerOfferingDestination(
          offeringId: catalogueId,
          businessId: item.businessId,
          branchId: item.branchId,
          type: type,
          isPlaceholder: item.isPlaceholder,
        ),
      );
      return;
    }
    if (item.isPlaceholder && item.sourceType == WishlistSourceType.plan) {
      unawaited(_openDemoPlan(context, item));
      return;
    }
    if (item.isPlaceholder && item.sourceType == WishlistSourceType.venue) {
      Navigator.of(context).pushNamed(
        CustomerDestination.venueDetail,
        arguments: CustomerVenueDestination(
          venueId: item.sourceId,
          businessId: item.businessId,
          isPlaceholder: true,
        ),
      );
      return;
    }
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(
        content: Text('This saved preview cannot be opened as a live listing.'),
      ),
    );
  }

  Future<void> _openDemoPlan(BuildContext context, WishlistItem item) async {
    PlanOption? plan;
    for (final candidate in placeholderPlans) {
      if (candidate.id == item.sourceId) plan = candidate;
    }
    if (plan == null) return;
    final flow =
        PlanForMeFlowState(
            planType: plan.planTypes.first,
            exactPeopleCount: plan.minimumGuests,
          )
          ..selectedVibes = plan.vibes.toSet()
          ..selectedLocation = plan.location
          ..selectedDateOption = PlanDateOption.custom
          ..selectedDate = DateTime.now().add(const Duration(days: 1))
          ..selectedTimeOfDay = plan.supportedTimes.first;
    DateTime? selectedDate;
    while (context.mounted) {
      final draft = await showModalBottomSheet<BookingDraft>(
        context: context,
        isScrollControlled: true,
        backgroundColor: Colors.transparent,
        builder: (_) => BookingDateSheet(
          plan: plan!,
          flowState: flow,
          initialDate: selectedDate,
        ),
      );
      if (!context.mounted || draft == null) return;
      selectedDate = draft.bookingDate;
      final choice = await showModalBottomSheet<Object?>(
        context: context,
        isScrollControlled: true,
        backgroundColor: Colors.transparent,
        builder: (_) => BookingTimeSheet(draft: draft),
      );
      if (!context.mounted || choice == null) return;
      if (choice is BookingTimeSheetResult) continue;
      if (choice is BookingDraft) {
        Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => BookingReservationScreen(draft: choice),
          ),
        );
      }
      return;
    }
  }
}

class _WishlistContent extends StatelessWidget {
  const _WishlistContent({
    required this.items,
    required this.loading,
    required this.error,
    required this.onRetry,
    required this.canLoadMore,
    required this.loadingMore,
    required this.onLoadMore,
    required this.onOpen,
    required this.onExplore,
  });
  final List<WishlistItem> items;
  final bool loading;
  final String? error;
  final VoidCallback onRetry;
  final bool canLoadMore, loadingMore;
  final Future<void> Function() onLoadMore;
  final ValueChanged<WishlistItem> onOpen;
  final VoidCallback onExplore;

  @override
  Widget build(BuildContext context) {
    final count = items.length;
    return ListView(
      padding: const EdgeInsets.fromLTRB(20, 28, 20, 150),
      children: [
        const Text(
          'My Wishlist',
          style: TextStyle(
            color: FajiColors.textPrimary,
            fontSize: 25,
            fontWeight: FontWeight.w500,
          ),
        ),
        const SizedBox(height: 6),
        Text(
          '$count saved ${count == 1 ? 'place' : 'places'}',
          style: const TextStyle(color: FajiColors.textSecondary, fontSize: 14),
        ),
        const SizedBox(height: 20),
        if (loading)
          const SizedBox(
            height: 520,
            child: Center(
              child: CircularProgressIndicator(color: FajiColors.primary),
            ),
          )
        else if (error != null && items.isEmpty)
          _WishlistError(message: error!, onRetry: onRetry)
        else if (items.isEmpty)
          _WishlistEmptyState(onExplore: onExplore)
        else if (error != null && items.isNotEmpty)
          Padding(
            padding: const EdgeInsets.only(bottom: 12),
            child: Text(
              'Live wishlist could not refresh. Showing saved demonstration items and cached live items.',
              style: const TextStyle(color: FajiColors.textSecondary),
            ),
          ),
        ...items.map(
          (item) => Padding(
            padding: const EdgeInsets.only(bottom: 14),
            child: _WishlistCard(item: item, onOpen: () => onOpen(item)),
          ),
        ),
        if (canLoadMore)
          TextButton(onPressed: loadingMore ? null : onLoadMore,
            child: Text(loadingMore ? 'Loading…' : 'Load more saved places')),
      ],
    );
  }
}

class _WishlistError extends StatelessWidget {
  const _WishlistError({required this.message, required this.onRetry});
  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => SizedBox(
    height: 520,
    child: Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(
            message,
            textAlign: TextAlign.center,
            style: const TextStyle(
              color: FajiColors.textSecondary,
              fontSize: 15,
            ),
          ),
          const SizedBox(height: 14),
          TextButton(
            onPressed: onRetry,
            child: const Text(
              'Try again',
              style: TextStyle(color: FajiColors.primary, fontSize: 15),
            ),
          ),
        ],
      ),
    ),
  );
}

class _WishlistEmptyState extends StatelessWidget {
  const _WishlistEmptyState({required this.onExplore});

  final VoidCallback onExplore;

  @override
  Widget build(BuildContext context) => SizedBox(
    height: 620,
    child: Column(
      mainAxisAlignment: MainAxisAlignment.center,
      children: [
        Container(
          width: 80,
          height: 80,
          decoration: const BoxDecoration(
            color: Color(0xfffff3f3),
            shape: BoxShape.circle,
          ),
          child: const Icon(
            Icons.favorite_border,
            color: FajiColors.primary,
            size: 48,
          ),
        ),
        const SizedBox(height: 22),
        const Text(
          'Nothing saved yet',
          style: TextStyle(
            color: FajiColors.textPrimary,
            fontSize: 21,
            fontWeight: FontWeight.w500,
          ),
        ),
        const SizedBox(height: 10),
        const Text(
          'Tap the heart on any venue or\nevent to save it here.',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: FajiColors.textSecondary,
            fontSize: 15,
            height: 1.45,
          ),
        ),
        const SizedBox(height: 24),
        FilledButton(
          onPressed: onExplore,
          style: FilledButton.styleFrom(
            backgroundColor: FajiColors.primary,
            padding: const EdgeInsets.symmetric(horizontal: 25, vertical: 14),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(14),
            ),
          ),
          child: const Text('Explore places', style: TextStyle(fontSize: 15)),
        ),
      ],
    ),
  );
}

class _WishlistCard extends StatelessWidget {
  const _WishlistCard({required this.item, required this.onOpen});
  final WishlistItem item;
  final VoidCallback onOpen;

  String _money(int value) =>
      '₦${value.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (match) => ',')}+';

  @override
  Widget build(BuildContext context) {
    final priceLabel = item.isPlaceholder && item.price != null
        ? _money(item.price!)
        : item.livePrice?.formatted;
    final imageUri = Uri.tryParse(item.imageUrl);
    final safeRemoteImage = imageUri != null && imageUri.scheme == 'https' &&
      imageUri.host.isNotEmpty && imageUri.userInfo.isEmpty;
    return Container(
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: FajiColors.surface,
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: FajiColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            height: 170,
            width: double.infinity,
            child: Stack(
              fit: StackFit.expand,
              children: [
                safeRemoteImage
                    ? Image.network(
                        item.imageUrl,
                        fit: BoxFit.cover,
                        errorBuilder: (_, _, _) =>
                            const _WishlistImageFallback(),
                      )
                    : item.isPlaceholder && item.imageUrl.startsWith('assets/')
                    ? Image.asset(item.imageUrl, fit: BoxFit.cover,
                        errorBuilder: (_, _, _) => const _WishlistImageFallback())
                    : const _WishlistImageFallback(),
                if (safeRemoteImage || (item.isPlaceholder && item.imageUrl.startsWith('assets/')))
                  const IgnorePointer(child: DecoratedBox(
                    decoration: BoxDecoration(gradient: LinearGradient(
                      begin: Alignment.topCenter, end: Alignment.bottomCenter,
                      colors: [Colors.transparent, Colors.transparent, Color(0x66000000)],
                    )),
                  )),
                Positioned(
                  left: 12,
                  bottom: 12,
                  child: Container(
                    padding: const EdgeInsets.symmetric(
                      horizontal: 10,
                      vertical: 6,
                    ),
                    decoration: BoxDecoration(
                      color: Colors.white.withValues(alpha: .9),
                      borderRadius: BorderRadius.circular(14),
                    ),
                    child: Text(
                      item.category,
                      style: const TextStyle(
                        color: Colors.black87,
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                ),
                Positioned(
                  right: 10,
                  top: 10,
                  child: Material(
                    color: Colors.white,
                    shape: const CircleBorder(),
                    child: InkWell(
                      key: ValueKey('wishlist-remove-${item.id}'),
                      onTap: () => WishlistRepository.instance.remove(item.id),
                      customBorder: const CircleBorder(),
                      child: const SizedBox(
                        width: 42,
                        height: 42,
                        child: Icon(
                          Icons.favorite,
                          color: FajiColors.primary,
                          size: 23,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(14, 12, 14, 14),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(
                      child: Text(
                        item.title,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: FajiColors.textPrimary,
                          fontSize: 17,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                    ),
                    if (priceLabel != null)
                      Text(
                        priceLabel,
                        style: const TextStyle(
                          color: FajiColors.primary,
                          fontSize: 14,
                          fontWeight: FontWeight.w600,
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 5),
                Row(children: [
                  const Icon(Icons.location_on_outlined, size: 16, color: FajiColors.textSecondary),
                  const SizedBox(width: 4),
                  Expanded(child: Text(
                    item.location,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: FajiColors.textSecondary,
                      fontSize: 13,
                    ),
                  )),
                ]),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(child: item.rating == null ? const SizedBox.shrink() : Text(
                      '★ ${item.rating!.toStringAsFixed(1)}',
                      style: const TextStyle(color: Color(0xffffb629), fontSize: 13),
                    )),
                    Flexible(
                      flex: 2,
                      child: FilledButton(
                        onPressed: onOpen,
                        style: FilledButton.styleFrom(
                          backgroundColor: FajiColors.primary,
                          minimumSize: const Size(48, 44),
                          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 8),
                          shape: const StadiumBorder(),
                        ),
                        child: Text(
                          item.sourceType == WishlistSourceType.event
                              ? 'View Event'
                              : item.sourceType == WishlistSourceType.plan
                              ? 'Book Now →'
                              : 'View / Book',
                          style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
                          textAlign: TextAlign.center,
                        ),
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _WishlistImageFallback extends StatelessWidget {
  const _WishlistImageFallback();
  @override
  Widget build(BuildContext context) => const ColoredBox(
    color: FajiColors.border,
    child: Icon(
      Icons.image_not_supported_outlined,
      color: FajiColors.textSecondary,
    ),
  );
}

class BookingsScreen extends StatelessWidget {
  const BookingsScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    body: _withNavigation(
      CustomerBookingHistory(
        onExplore: () => _replaceTopLevel(context, HomeNavItem.home),
        demoTicketAction: (ticketContext, booking) =>
            DiscoveryDemoConfiguration.development.isFigmaHomeReview &&
                    isVenueReviewBooking(booking)
                ? OutlinedButton(
                    onPressed: () => showCinemaReviewTicket(ticketContext, booking),
                    child: const Text('View ticket / receipt'),
                  )
                : null,
      ),
      context,
      HomeNavItem.bookings,
    ),
  );
}

class ProfileScreen extends StatelessWidget {
  const ProfileScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    body: _withNavigation(
      CustomerProfileContent(
        onBookings: () =>
            Navigator.of(context).pushNamed(CustomerDestination.bookings),
        onRide: () =>
            Navigator.of(context).pushNamed(CustomerDestination.transportation),
        onTickets: () =>
            Navigator.of(context).pushNamed(CustomerDestination.myTickets),
        onOrders: () =>
            Navigator.of(context).pushNamed(CustomerDestination.orders),
        onSavedPlans: () =>
            Navigator.of(context).pushNamed(CustomerDestination.savedPlans),
        onOffers: () =>
            Navigator.of(context).pushNamed(CustomerDestination.offers),
        onInviteFriends: () =>
            Navigator.of(context).pushNamed(CustomerDestination.inviteFriends),
        onNotifications: () =>
            Navigator.of(context).pushNamed(CustomerDestination.notifications),
        onHelp: () => Navigator.of(context).pushNamed(CustomerDestination.help),
        onSettings: () =>
            Navigator.of(context).pushNamed(CustomerDestination.settings),
        onMySpace: () => Navigator.of(context).push<void>(
          MaterialPageRoute<void>(
            builder: (_) => const CustomerMySpaceScreen(),
          ),
        ),
      ),
      context,
      HomeNavItem.profile,
    ),
  );
}

class PlanForMeScreen extends StatelessWidget {
  const PlanForMeScreen({super.key});
  @override
  Widget build(BuildContext context) =>
      const _TemporaryScreen(title: 'Plan For Me');
}

class BrowsePlansScreen extends StatelessWidget {
  const BrowsePlansScreen({super.key});
  @override
  Widget build(BuildContext context) => const BrowsePlansPrototypeScreen();
}

class _TemporaryScreen extends StatelessWidget {
  const _TemporaryScreen({required this.title});
  final String title;

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(backgroundColor: FajiColors.background, title: Text(title)),
    body: _temporaryBody,
  );

  Widget get _temporaryBody => Center(
    child: Text(
      '$title coming soon',
      style: const TextStyle(
        color: FajiColors.textPrimary,
        fontSize: 22,
        fontWeight: FontWeight.w700,
      ),
    ),
  );
}

Widget _withNavigation(
  Widget body,
  BuildContext context,
  HomeNavItem currentItem,
) {
  return Stack(
    children: [
      Positioned.fill(child: body),
      Positioned.fill(
        child: FloatingHomeNav(
          currentItem: currentItem,
          showQuickActions: false,
          onNavigation: (item) => _replaceTopLevel(context, item),
          onPlanForMe: () {},
          onBrowsePlans: () {},
        ),
      ),
    ],
  );
}

void _replaceTopLevel(
  BuildContext context,
  HomeNavItem item, {
  Widget Function()? homeScreenBuilder,
}) {
  final Widget destination;
  switch (item) {
    case HomeNavItem.home:
      destination = homeScreenBuilder?.call() ?? const UserHomeScreen();
    case HomeNavItem.wishlist:
      destination = const WishlistScreen();
    case HomeNavItem.bookings:
      destination = const BookingsScreen();
    case HomeNavItem.profile:
      destination = const ProfileScreen();
  }
  Navigator.of(context)
      .pushReplacement(MaterialPageRoute(builder: (_) => destination));
}

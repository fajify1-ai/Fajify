import 'dart:async';

import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../auth/presentation/screens/user_home_screen.dart';
import '../../../auth/presentation/customer_auth_navigation.dart';
import '../../../bookings/data/repositories/booking_repository.dart';
import '../../../bookings/data/models/confirmed_booking.dart';
import '../../../bookings/presentation/screens/booking_ticket_screen.dart';
import '../../../bookings/data/models/booking_draft.dart';
import '../../../bookings/presentation/screens/booking_reservation_screen.dart';
import '../../../bookings/presentation/widgets/booking_date_sheet.dart';
import '../../../bookings/presentation/widgets/booking_time_sheet.dart';
import '../widgets/floating_home_nav.dart';
import '../../../wishlist/data/models/wishlist_item.dart';
import '../../../wishlist/data/repositories/wishlist_repository.dart';
import '../../../profile/presentation/customer_profile_content.dart';
import '../../../customer_app_services.dart';
import '../../../commerce/data/customer_demo_commerce_state.dart';
import '../../../customer_transactions_screens.dart';
import '../../../bookings/application/reservation_controller.dart';
import '../../../bookings/data/models/customer_reservation.dart';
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

class BookingsScreen extends StatefulWidget {
  const BookingsScreen({super.key});

  @override
  State<BookingsScreen> createState() => _BookingsScreenState();
}

class _BookingsScreenState extends State<BookingsScreen> {
  int _tab = 0;
  bool _loading = true;

  static const _tabs = ['Upcoming', 'Orders', 'Completed', 'Cancelled'];

  @override
  void initState() {
    super.initState();
    _loadBookings();
  }

  Future<void> _loadBookings() async {
    final services = CustomerServicesScope.maybeOf(context);
    if (services?.subject != null) {
      await services!.reservation.refreshHistory();
      if (mounted) setState(() => _loading = false);
      return;
    }
    await BookingRepository.instance.loadForCurrentUser();
    if (mounted) setState(() => _loading = false);
  }

  List<ConfirmedBooking> _visibleBookings() {
    final bookings = BookingRepository.instance.currentUserBookings;
    if (_tab == 0) return bookings.where(_isUpcoming).toList();
    if (_tab == 2) {
      return bookings
          .where(
            (booking) =>
                booking.bookingStatus == 'completed' || _hasPassed(booking),
          )
          .toList();
    }
    if (_tab == 3) {
      return bookings
          .where((booking) => booking.bookingStatus == 'cancelled')
          .toList();
    }
    return const [];
  }

  bool _isUpcoming(ConfirmedBooking booking) {
    if (booking.bookingStatus != 'upcoming' &&
        booking.bookingStatus != 'confirmed') {
      return false;
    }
    return !_hasPassed(booking);
  }

  bool _hasPassed(ConfirmedBooking booking) {
    final endHour = booking.bookingTimePeriod.endHour ?? 23;
    final end = DateTime(
      booking.bookingDate.year,
      booking.bookingDate.month,
      booking.bookingDate.day,
      endHour,
    );
    return !end.isAfter(DateTime.now());
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      backgroundColor: FajiColors.background,
      body: AnimatedBuilder(
        animation: CustomerDemoCommerceState.instance,
        builder: (context, _) =>
            _withNavigation(_content(context), context, HomeNavItem.bookings),
      ),
    );
  }

  Widget _content(BuildContext context) {
    final services = CustomerServicesScope.maybeOf(context);
    final liveReservations = (services?.reservation.reservations ?? const [])
        .where(
          (reservation) => switch (_tab) {
            0 =>
              reservation.status == ReservationStatus.confirmed ||
                  reservation.status == ReservationStatus.checkedIn,
            2 => reservation.status == ReservationStatus.completed,
            3 => reservation.status == ReservationStatus.cancelled,
            _ => false,
          },
        )
        .toList(growable: false);
    final demoReservations = CustomerDemoCommerceState.instance.reservations
        .where(
          (booking) => switch (_tab) {
            0 => booking.status == 'upcoming',
            2 =>
              booking.status == 'completed' ||
                  booking.date.isBefore(DateTime.now()),
            3 => booking.status == 'cancelled',
            _ => false,
          },
        )
        .toList(growable: false);
    final bookings = _visibleBookings();
    final emptyTitle = switch (_tab) {
      0 => 'No bookings yet',
      1 => 'Orders unavailable',
      2 => 'Bookings unavailable',
      _ => 'Bookings unavailable',
    };
    final emptyBody = services?.subject == null
        ? 'Sign in to see your reservations.'
        : services!.reservation.historyState == ReservationLoadState.failed
        ? services.reservation.historyError ?? 'Please try again.'
        : services.reservation.historyState == ReservationLoadState.empty
        ? 'Your reservations will appear here.'
        : _tab == 0
        ? 'No confirmed reservations.'
        : _tab == 2
        ? 'No completed reservations.'
        : 'No cancelled reservations.';

    return SafeArea(
      child: RefreshIndicator(
        color: FajiColors.primary,
        backgroundColor: FajiColors.surface,
        onRefresh: _loadBookings,
        child: ListView(
          padding: const EdgeInsets.fromLTRB(20, 24, 20, 150),
          children: [
            const Text(
              'My Tickets',
              style: TextStyle(
                color: FajiColors.textPrimary,
                fontSize: 24,
                fontWeight: FontWeight.w500,
              ),
            ),
            const SizedBox(height: 20),
            _TicketTabs(
              selected: _tab,
              tabs: _tabs,
              onSelected: (value) {
                if (value == 1) {
                  Navigator.of(context).push<void>(
                    MaterialPageRoute(
                      builder: (_) => const CustomerOrdersScreen(),
                    ),
                  );
                } else {
                  setState(() => _tab = value);
                }
              },
            ),
            const SizedBox(height: 16),
            ...demoReservations.map(
              (booking) => Card(
                margin: const EdgeInsets.only(bottom: 12),
                child: ListTile(
                  leading: const Icon(
                    Icons.event_available_outlined,
                    color: FajiColors.primary,
                  ),
                  title: Text(booking.title),
                  subtitle: Text(
                    'DEMO · ${booking.status} · ${booking.date.day}/${booking.date.month}/${booking.date.year} · ${booking.time} · ${booking.guests} guests',
                  ),
                  trailing: booking.status == 'cancelled'
                      ? null
                      : TextButton(
                          onPressed: () async {
                            final confirmed = await showDialog<bool>(
                              context: context,
                              builder: (dialogContext) => AlertDialog(
                                title: const Text(
                                  'Cancel demonstration reservation?',
                                ),
                                content: const Text(
                                  'This only updates the local demonstration record.',
                                ),
                                actions: [
                                  TextButton(
                                    onPressed: () =>
                                        Navigator.pop(dialogContext, false),
                                    child: const Text('Keep'),
                                  ),
                                  FilledButton(
                                    onPressed: () =>
                                        Navigator.pop(dialogContext, true),
                                    child: const Text('Cancel reservation'),
                                  ),
                                ],
                              ),
                            );
                            if (confirmed == true) {
                              CustomerDemoCommerceState.instance
                                  .cancelReservation(booking.id);
                            }
                          },
                          child: const Text('Cancel'),
                        ),
                  onTap: () => showModalBottomSheet<void>(
                    context: context,
                    builder: (_) => SafeArea(
                      child: Padding(
                        padding: const EdgeInsets.all(24),
                        child: Text(
                          '${booking.title}\nDEMONSTRATION ONLY\n${booking.location}\n${booking.date.day}/${booking.date.month}/${booking.date.year} · ${booking.time}\n${booking.guests} guests',
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
            if (_loading && demoReservations.isEmpty)
              const SizedBox(
                height: 300,
                child: Center(
                  child: CircularProgressIndicator(color: FajiColors.primary),
                ),
              )
            else if (services?.reservation.historyState ==
                    ReservationLoadState.failed &&
                liveReservations.isEmpty &&
                demoReservations.isEmpty)
              _EmptyBookings(
                title: 'Bookings could not load',
                message:
                    services!.reservation.historyError ?? 'Please try again.',
                onExplore: _loadBookings,
              )
            else if (liveReservations.isNotEmpty)
              ...liveReservations.map(
                (record) => Card(
                  margin: const EdgeInsets.only(bottom: 12),
                  child: ListTile(
                    leading: const Icon(
                      Icons.event_available_outlined,
                      color: FajiColors.primary,
                    ),
                    title: Text(
                      'Reservation · ${record.guests} ${record.guests == 1 ? 'guest' : 'guests'}',
                    ),
                    subtitle: Text(
                      '${record.status.wireValue.replaceAll('_', ' ')} · requested ${record.createdAt.toLocal()} · event date is not provided by the reservations API',
                    ),
                    trailing: record.cancellationMayBeAttempted
                        ? TextButton(
                            onPressed: () async {
                              final confirmed = await showDialog<bool>(
                                context: context,
                                builder: (dialogContext) => AlertDialog(
                                  title: const Text('Cancel reservation?'),
                                  content: const Text(
                                    'This sends a cancellation request to the reservations service.',
                                  ),
                                  actions: [
                                    TextButton(
                                      onPressed: () =>
                                          Navigator.pop(dialogContext, false),
                                      child: const Text('Keep reservation'),
                                    ),
                                    FilledButton(
                                      onPressed: () =>
                                          Navigator.pop(dialogContext, true),
                                      child: const Text('Cancel reservation'),
                                    ),
                                  ],
                                ),
                              );
                              if (confirmed != true || !context.mounted) return;
                              try {
                                await services!.reservation.cancel(record.id);
                              } catch (error) {
                                if (context.mounted) {
                                  ScaffoldMessenger.of(context).showSnackBar(
                                    SnackBar(
                                      content: Text(
                                        'Cancellation failed: $error',
                                      ),
                                    ),
                                  );
                                }
                              }
                            },
                            child: const Text('Cancel'),
                          )
                        : null,
                    onTap: () async {
                      try {
                        final detail = await services!.reservation.loadDetail(
                          record.id,
                        );
                        if (!context.mounted) return;
                        showModalBottomSheet<void>(
                          context: context,
                          builder: (_) => Padding(
                            padding: const EdgeInsets.all(24),
                            child: Text(
                              'Reservation ${detail.id}\nStatus: ${detail.status.wireValue}\nGuests: ${detail.guests}\nBusiness: ${detail.businessId}',
                            ),
                          ),
                        );
                      } catch (error) {
                        if (context.mounted) {
                          ScaffoldMessenger.of(context).showSnackBar(
                            SnackBar(
                              content: Text(
                                'Reservation details failed: $error',
                              ),
                            ),
                          );
                        }
                      }
                    },
                  ),
                ),
              )
            else if (bookings.isEmpty && demoReservations.isEmpty)
              _EmptyBookings(
                title: emptyTitle,
                message: emptyBody,
                onExplore: _tab == 0
                    ? () => _replaceTopLevel(context, HomeNavItem.home)
                    : null,
              )
            else
              ...bookings.map(
                (booking) => Padding(
                  padding: const EdgeInsets.only(bottom: 12),
                  child: _TicketCard(
                    booking: booking,
                    onTap: () => Navigator.of(context).push(
                      MaterialPageRoute(
                        builder: (_) => BookingTicketScreen(booking: booking),
                      ),
                    ),
                  ),
                ),
              ),
            const SizedBox(height: 18),
            _HelpCard(
              onTap: () => ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('Faji support will be available here.'),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _TicketTabs extends StatelessWidget {
  const _TicketTabs({
    required this.selected,
    required this.tabs,
    required this.onSelected,
  });
  final int selected;
  final List<String> tabs;
  final ValueChanged<int> onSelected;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      for (var index = 0; index < tabs.length; index++)
        Expanded(
          child: GestureDetector(
            onTap: () => onSelected(index),
            child: Container(
              padding: const EdgeInsets.only(bottom: 12),
              decoration: BoxDecoration(
                border: Border(
                  bottom: BorderSide(
                    color: index == selected
                        ? FajiColors.primary
                        : FajiColors.border,
                    width: index == selected ? 2 : 1,
                  ),
                ),
              ),
              child: Text(
                tabs[index],
                textAlign: TextAlign.center,
                style: TextStyle(
                  color: index == selected
                      ? FajiColors.primary
                      : FajiColors.textSecondary,
                  fontSize: 12,
                  fontWeight: index == selected
                      ? FontWeight.w600
                      : FontWeight.w400,
                ),
              ),
            ),
          ),
        ),
    ],
  );
}

class _EmptyBookings extends StatelessWidget {
  const _EmptyBookings({
    required this.title,
    required this.message,
    this.onExplore,
  });
  final String title;
  final String message;
  final VoidCallback? onExplore;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.fromLTRB(22, 54, 22, 54),
    decoration: BoxDecoration(
      color: FajiColors.surface,
      borderRadius: BorderRadius.circular(18),
      border: Border.all(color: FajiColors.border),
    ),
    child: Column(
      children: [
        const Icon(
          Icons.confirmation_number_outlined,
          color: FajiColors.textSecondary,
          size: 44,
        ),
        const SizedBox(height: 16),
        Text(
          title,
          textAlign: TextAlign.center,
          style: const TextStyle(
            color: FajiColors.textPrimary,
            fontSize: 17,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 8),
        Text(
          message,
          textAlign: TextAlign.center,
          style: const TextStyle(color: FajiColors.textSecondary, fontSize: 13),
        ),
        if (onExplore != null) ...[
          const SizedBox(height: 20),
          TextButton(
            onPressed: onExplore,
            child: const Text(
              'Explore places',
              style: TextStyle(color: FajiColors.primary, fontSize: 14),
            ),
          ),
        ],
      ],
    ),
  );
}

class _TicketCard extends StatelessWidget {
  const _TicketCard({required this.booking, required this.onTap});
  final ConfirmedBooking booking;
  final VoidCallback onTap;

  String _date(DateTime date) =>
      '${_weekday(date.weekday)}, ${date.day} ${_month(date.month)} ${date.year}';
  String _weekday(int value) =>
      const ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'][value - 1];
  String _month(int value) => const [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
  ][value - 1];
  String _money(int value) =>
      '₦${value.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (match) => ',')}';

  @override
  Widget build(BuildContext context) {
    final image = booking.plan.imageUrl.isNotEmpty
        ? booking.plan.imageUrl
        : booking.plan.imageAsset;
    final isCancelled = booking.bookingStatus == 'cancelled';
    final status = isCancelled
        ? 'Cancelled'
        : booking.bookingStatus == 'completed'
        ? 'Completed'
        : 'Upcoming';
    return Container(
      height: 124,
      clipBehavior: Clip.antiAlias,
      decoration: BoxDecoration(
        color: FajiColors.surface,
        borderRadius: BorderRadius.circular(17),
        border: Border.all(color: FajiColors.border),
      ),
      child: Row(
        children: [
          SizedBox(
            width: 96,
            height: double.infinity,
            child: image.startsWith('http')
                ? Image.network(
                    image,
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) =>
                        const ColoredBox(color: FajiColors.border),
                  )
                : Image.asset(
                    image,
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) =>
                        const ColoredBox(color: FajiColors.border),
                  ),
          ),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(12, 10, 10, 9),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          booking.plan.title,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: FajiColors.textPrimary,
                            fontSize: 15,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      _StatusPill(label: status, cancelled: isCancelled),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Text(
                    booking.plan.location,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: FajiColors.textSecondary,
                      fontSize: 12,
                    ),
                  ),
                  Text(
                    '${_date(booking.bookingDate)} · ${booking.bookingTimePeriod.label}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      color: FajiColors.textSecondary,
                      fontSize: 11,
                    ),
                  ),
                  const Spacer(),
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          _money(booking.totalPrice),
                          style: const TextStyle(
                            color: FajiColors.primary,
                            fontSize: 15,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                      GestureDetector(
                        onTap: onTap,
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: 10,
                            vertical: 7,
                          ),
                          decoration: BoxDecoration(
                            color: isCancelled
                                ? FajiColors.border
                                : FajiColors.decorativeRed,
                            borderRadius: BorderRadius.circular(16),
                          ),
                          child: Text(
                            'View Ticket →',
                            style: TextStyle(
                              color: isCancelled
                                  ? FajiColors.textSecondary
                                  : FajiColors.primary,
                              fontSize: 11,
                              fontWeight: FontWeight.w600,
                            ),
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
    );
  }
}

class _StatusPill extends StatelessWidget {
  const _StatusPill({required this.label, required this.cancelled});
  final String label;
  final bool cancelled;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
    decoration: BoxDecoration(
      color: cancelled ? FajiColors.decorativeRed : const Color(0xFFE9F8EF),
      borderRadius: BorderRadius.circular(12),
    ),
    child: Text(
      label,
      style: TextStyle(
        color: cancelled ? FajiColors.primary : const Color(0xFF11B95A),
        fontSize: 10,
      ),
    ),
  );
}

class _HelpCard extends StatelessWidget {
  const _HelpCard({required this.onTap});
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.fromLTRB(16, 14, 12, 14),
    decoration: BoxDecoration(
      color: FajiColors.decorativeRed,
      border: Border.all(color: const Color(0xFFFFD3D1)),
      borderRadius: BorderRadius.circular(16),
    ),
    child: Row(
      children: [
        const Expanded(
          child: Text(
            'Need help with a ticket or order?',
            style: TextStyle(color: FajiColors.textSecondary, fontSize: 12),
          ),
        ),
        TextButton(
          onPressed: onTap,
          style: TextButton.styleFrom(
            backgroundColor: FajiColors.primary,
            foregroundColor: Colors.white,
            padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 10),
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(20),
            ),
          ),
          child: const Text('Get Help', style: TextStyle(fontSize: 12)),
        ),
      ],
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

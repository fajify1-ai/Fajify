import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../auth/presentation/auth_scope.dart';
import '../../../auth/presentation/customer_auth_navigation.dart';
import '../../../commerce/data/customer_demo_commerce_state.dart';
import '../../../customer_app_services.dart';
import '../../../events/customer_hosted_events.dart';
import '../../../events/customer_hosted_events_screens.dart';
import '../../../home/data/development_discovery_placeholders.dart';
import '../../../home/data/models/discovery_presentations.dart';
import '../../../home/data/repositories/home_business_repository.dart';
import '../../../tickets/data/customer_ticket.dart';
import '../../../rides/customer_booking_ride_repository.dart';
import '../../../rides/customer_booking_ride_screen.dart';
import '../../../rides/customer_rides_repository.dart';
import '../../application/reservation_controller.dart';
import '../../data/models/customer_reservation.dart';

/// Account-owned bookings, event attendance and hosted events. This page never
/// generates tickets or creates a booking merely because the history is empty.
class CustomerBookingHistory extends StatefulWidget {
  const CustomerBookingHistory({
    required this.onExplore,
    this.demoTicketAction,
    super.key,
  });
  final VoidCallback onExplore;

  /// The existing richer review-document route is supplied by the host app.
  final Widget? Function(BuildContext, CustomerDemoReservation)?
  demoTicketAction;
  @override
  State<CustomerBookingHistory> createState() => _CustomerBookingHistoryState();
}

class _CustomerBookingHistoryState extends State<CustomerBookingHistory> {
  static const _tabs = ['Upcoming', 'Orders', 'Completed', 'Cancelled'];
  final _demo = CustomerDemoCommerceState.instance;
  int _tab = 0;
  CustomerAppServices? _services;
  String? _owner;
  List<CustomerTicket> _tickets = const [];
  int? _nextTicket;
  bool _ticketLoading = false;
  String? _ticketError;
  int _generation = 0;
  final _venueDetails = <String, VenueSummary>{};
  final _venueRequests = <String>{};
  final _discovery = HomeBusinessRepository();

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final auth = AuthScope.maybeOf(context);
    final services = CustomerServicesScope.maybeOf(context);
    final owner = auth != null
        ? (auth.canAccessCustomer ? auth.state.session?.subject : null)
        : services?.subject ??
              (DiscoveryDemoConfiguration.development.isEnabled
                  ? _demo.accountSubject
                  : null);
    if (_owner == owner && identical(_services, services)) return;
    _owner = owner;
    _services = services;
    _generation++;
    _tickets = const [];
    _venueDetails.clear();
    _venueRequests.clear();
    _nextTicket = null;
    _ticketError = null;
    _ticketLoading = false;
    _tab = 0;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && _owner == owner && owner != null) _refresh();
    });
  }

  bool _active(String? owner) =>
      mounted &&
      owner != null &&
      _owner == owner &&
      (_services == null || _services!.subject == owner);

  bool get _demoActive =>
      _owner != null &&
      DiscoveryDemoConfiguration.development.isEnabled &&
      _demo.accountSubject == _owner;

  Future<void> _refresh() async {
    final services = _services;
    final owner = _owner;
    if (!_active(owner)) return;
    if (services == null) {
      await _demo.flushPersistence();
      return;
    }
    await Future.wait([
      if (_demoActive) _demo.flushPersistence(),
      _loadReservations(),
      services.hostedEvents.load(),
      _loadTickets(),
      if (!services.orders.busy) services.orders.loadHistory(owner!),
    ]);
  }

  Future<void> _loadReservations({bool more = false}) async {
    final services = _services, owner = _owner;
    if (services == null || !_active(owner)) return;
    if (more) {
      await services.reservation.loadMoreHistory();
    } else {
      await services.reservation.refreshHistory();
    }
    if (!_active(owner)) return;
    final generation = _generation;
    // Read only the exact public venue already referenced by an owned booking.
    // A removed/unpublished venue keeps the reservation's honest reference.
    for (final record in services.reservation.reservations) {
      final id = record.branchId;
      if (!isUuid(id) || !_venueRequests.add(id)) continue;
      try {
        final venue = await _discovery.loadVenue(id);
        if (!_active(owner) || generation != _generation) return;
        if (venue.id == id && venue.businessId == record.businessId) {
          setState(() => _venueDetails[id] = venue);
        }
      } catch (_) {
        if (!_active(owner) || generation != _generation) return;
        _venueRequests.remove(id);
      }
    }
  }

  String? _venueImage(VenueSummary? venue) {
    final cover = venue?.cover;
    if (cover == null || cover.url.isEmpty) return null;
    final uri = Uri.tryParse(cover.url);
    return uri?.scheme == 'https' ? cover.url : null;
  }

  Future<void> _loadTickets({bool more = false}) async {
    final services = _services;
    final owner = _owner;
    final offset = more ? _nextTicket : 0;
    if (services == null ||
        !_active(owner) ||
        offset == null ||
        _ticketLoading) {
      return;
    }
    final generation = _generation;
    setState(() {
      _ticketLoading = true;
      _ticketError = null;
    });
    try {
      final page = await services.tickets.list(offset: offset);
      if (!_active(owner) || generation != _generation) return;
      setState(() {
        _tickets = [
          ...{
            if (more)
              for (final t in _tickets) t.id: t,
            for (final t in page.items) t.id: t,
          }.values,
        ];
        _nextTicket = page.nextOffset;
      });
    } catch (_) {
      if (_active(owner) && generation == _generation) {
        setState(() => _ticketError = 'Event tickets could not load.');
      }
    } finally {
      if (_active(owner) && generation == _generation) {
        setState(() => _ticketLoading = false);
      }
    }
  }

  // A date-only preview is not expired at midnight on its own booking date.
  // Only a cancellation or an older calendar day leaves Upcoming.
  int _demoTab(CustomerDemoReservation item) {
    if (item.status == 'cancelled') return 3;
    if (item.status == 'completed' ||
        DateUtils.dateOnly(item.date)
            .isBefore(DateUtils.dateOnly(DateTime.now()))) {
      return 2;
    }
    return 0;
  }

  int _reservationTab(ReservationRecord item) => switch (item.status) {
    ReservationStatus.cancelled => 3,
    ReservationStatus.completed => 2,
    _ => 0,
  };

  int _ticketTab(CustomerTicket item) => switch (item.status) {
    'revoked' => 3,
    'redeemed' => 2,
    _ => item.eventHasEndedByClock ? 2 : 0,
  };

  int _eventTab(CustomerHostedEvent item) =>
      item.endsAt.isBefore(DateTime.now()) ? 2 : 0;

  String _date(BuildContext context, DateTime date) =>
      MaterialLocalizations.of(context).formatMediumDate(date.toLocal());
  String _dateTime(BuildContext context, DateTime date) =>
      '${_date(context, date)} · ${TimeOfDay.fromDateTime(date.toLocal()).format(context)}';
  String _ref(String id) =>
      id.length > 8 ? id.substring(0, 8).toUpperCase() : id;
  String _status(ReservationStatus status) => switch (status) {
    ReservationStatus.checkedIn => 'Checked in',
    ReservationStatus.unknown => 'Status unknown',
    ReservationStatus.confirmed => 'Confirmed',
    ReservationStatus.completed => 'Completed',
    ReservationStatus.cancelled => 'Cancelled',
  };
  String? _demoImage(CustomerDemoReservation item) {
    final title = item.title.trim().toLowerCase();
    final location = item.location.trim().toLowerCase();
    for (final plan in DiscoveryDemoPlaceholders.browsePlans) {
      if (plan.name.toLowerCase() == title) return plan.imageAsset;
    }
    for (final venue in DiscoveryDemoPlaceholders.venues) {
      final name = venue.summary.name.toLowerCase();
      if (title == name ||
          location == name ||
          title == venue.summary.businessName.toLowerCase() ||
          location == venue.summary.businessName.toLowerCase()) {
        return venue.presentation.imageAsset;
      }
    }
    return null;
  }

  // Older persisted preview records do not have a total. Newer builds store
  // it in their serialized record; never infer the price from a current menu.
  String _demoAmount(CustomerDemoReservation record) {
    final amount = record.toJson()['totalNaira'];
    if (amount is! num) return 'Total not recorded';
    return '₦${amount.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',')}';
  }

  Future<bool> _confirmCancel(String title, String description) async =>
      await showDialog<bool>(
        context: context,
        builder: (ctx) => AlertDialog(
          title: Text(title),
          content: Text(description),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx, false),
              child: const Text('Keep booking'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(ctx, true),
              child: const Text('Cancel booking'),
            ),
          ],
        ),
      ) ==
      true;

  Future<void> _openDemo(CustomerDemoReservation booking) async {
    final owner = _owner;
    if (!_demoActive) return;
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => AnimatedBuilder(
          animation: _demo,
          builder: (context, _) {
            if (!_active(owner) || !_demoActive) {
              return const Scaffold(
                body: Center(child: Text('Sign in to view this booking.')),
              );
            }
            final item = _demo.reservations
                .where((r) => r.id == booking.id)
                .firstOrNull;
            if (item == null) {
              return const Scaffold(
                body: Center(child: Text('Booking unavailable.')),
              );
            }
            final status = _tabs[_demoTab(item)];
            final ticketAction = widget.demoTicketAction?.call(context, item);
            return _BookingDetails(
              title: item.title,
              image: _demoImage(item),
              status: status,
              reference: item.id,
              rows: {
                'Venue': item.location,
                'Date': _date(context, item.date),
                'Time': item.time,
                'Guests': '${item.guests}',
                'Recorded total': _demoAmount(item),
              },
              notice:
                  'DEMONSTRATION ONLY · No redeemable ticket or real payment.',
              action: Column(
                children: [
                  ?ticketAction,
                  if (_demoTab(item) == 0)
                    OutlinedButton(
                      onPressed: () async {
                        final confirmed = await _confirmCancel(
                          'Cancel demonstration booking?',
                          'Only your local preview record will change.',
                        );
                        if (confirmed && _active(owner) && _demoActive) {
                          _demo.cancelReservation(item.id);
                        }
                      },
                      child: const Text('Cancel booking'),
                    ),
                ],
              ),
            );
          },
        ),
      ),
    );
  }

  Future<void> _openReservation(ReservationRecord summary) async {
    final services = _services;
    final owner = _owner;
    if (services == null || !_active(owner)) return;
    final generation = _generation;
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => _LiveReservationDetails(
          controller: services.reservation,
          summary: summary,
          active: () => _active(owner) && generation == _generation,
          links: CustomerBookingRideRepository(services.api),
          rides: CustomerRidesRepository(services.api),
          venue: _venueDetails[summary.branchId],
        ),
      ),
    );
  }

  Future<void> _openEvent(CustomerHostedEvent event) async {
    final controller = _services?.hostedEvents;
    if (controller == null || !_active(_owner)) return;
    await Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => CustomerHostedEventDetail(
          controller: controller,
          eventId: event.id,
        ),
      ),
    );
  }

  void _openTicket(CustomerTicket ticket) {
    final owner = _owner;
    Navigator.of(context).push<void>(
      MaterialPageRoute(
        builder: (_) => AnimatedBuilder(
          animation: Listenable.merge([
            _demo,
            if (_services != null) _services!.reservation,
          ]),
          builder: (context, _) {
            if (!_active(owner)) {
              return const Scaffold(
                body: Center(child: Text('Sign in to open your ticket.')),
              );
            }
            return _BookingDetails(
              title: 'Event ticket ${_ref(ticket.id)}',
              status: ticket.status,
              reference: ticket.id,
              rows: {
                'Event starts': _dateTime(context, ticket.startsAt),
                'Event ends': _dateTime(context, ticket.endsAt),
              },
              notice: 'Open My Tickets for the current server-issued entry credential.',
              action: FilledButton(
                onPressed: () =>
                    Navigator.of(context)
                        .pushNamed(CustomerDestination.myTickets),
                child: const Text('Open My Tickets'),
              ),
            );
          },
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final services = _services;
    return AnimatedBuilder(
      animation: Listenable.merge([
        _demo,
        if (services != null) ...[
          services.reservation,
          services.hostedEvents,
          services.orders,
        ],
      ]),
      builder: (context, _) {
        if (!_active(_owner)) {
          return const Center(child: Text('Sign in to view your bookings.'));
        }
        final local = _demoActive
            ? _demo.reservations.where((r) => _demoTab(r) == _tab).toList()
            : <CustomerDemoReservation>[];
        final reservations =
            services?.reservation.reservations
                .where((r) => _reservationTab(r) == _tab)
                .toList() ??
            <ReservationRecord>[];
        final events =
            services?.hostedEvents.events
                .where((e) => _eventTab(e) == _tab)
                .toList() ??
            <CustomerHostedEvent>[];
        final tickets = _tickets.where((t) => _ticketTab(t) == _tab).toList();
        final loading =
            _ticketLoading ||
            services?.hostedEvents.loading == true ||
            services?.reservation.historyState == ReservationLoadState.loading;
        final hasError =
            _ticketError != null ||
            services?.hostedEvents.error != null ||
            services?.reservation.historyState == ReservationLoadState.failed;
        return SafeArea(
          child: RefreshIndicator(
            onRefresh: _refresh,
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.fromLTRB(16, 22, 16, 144),
              children: [
                const Text(
                  'Bookings',
                  style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 16),
                Row(
                  children: [
                    for (var i = 0; i < _tabs.length; i++)
                      Expanded(
                        child: Semantics(
                          selected: i == _tab,
                          button: true,
                          child: InkWell(
                            key: ValueKey('bookings-tab-${_tabs[i]}'),
                            onTap: () => setState(() => _tab = i),
                            child: Container(
                              padding: const EdgeInsets.symmetric(vertical: 12),
                              decoration: BoxDecoration(
                                border: Border(
                                  bottom: BorderSide(
                                    color: i == _tab
                                        ? FajiColors.primary
                                        : FajiColors.border,
                                    width: i == _tab ? 2 : 1,
                                  ),
                                ),
                              ),
                              child: Text(
                                _tabs[i],
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  fontSize: 12,
                                  fontWeight: i == _tab
                                      ? FontWeight.w700
                                      : FontWeight.w500,
                                  color: i == _tab
                                      ? FajiColors.primary
                                      : FajiColors.textSecondary,
                                ),
                              ),
                            ),
                          ),
                        ),
                      ),
                  ],
                ),
                const SizedBox(height: 15),
                if (_tab == 1) ...[
                  if (services != null) ...[
                    for (final order in services.orders.history)
                      _HistoryCard(
                        title: 'Order ${_ref(order.id)}',
                        subtitle: _dateTime(context, order.createdAt),
                        amount:
                            '${order.currency} ${BigInt.parse(order.totalMinor) ~/ BigInt.from(100)}.${(BigInt.parse(order.totalMinor) % BigInt.from(100)).toString().padLeft(2, '0')}',
                        status: order.status.name,
                        actionLabel: 'View orders',
                        icon: Icons.shopping_bag_outlined,
                        onTap: () =>
                            Navigator.of(context)
                                .pushNamed(CustomerDestination.orders),
                      ),
                    if (services.orders.busy) const LinearProgressIndicator(),
                    if (services.orders.errorMessage != null)
                      TextButton(
                        onPressed: _refresh,
                        child: const Text('Orders could not load. Retry'),
                      ),
                    if (!services.orders.busy &&
                        services.orders.errorMessage == null &&
                        services.orders.history.isEmpty)
                      const _EmptyHistory(label: 'orders'),
                    if (services.orders.nextOffset != null)
                      TextButton(
                        onPressed: services.orders.busy
                            ? null
                            : () => services.orders.loadHistory(
                                _owner!,
                                offset: services.orders.nextOffset!,
                              ),
                        child: const Text('Load more orders'),
                      ),
                  ] else if (!_demoActive)
                    const _EmptyHistory(label: 'orders'),
                  if (_demoActive)
                    _HistoryCard(
                      title: 'Local preview orders',
                      subtitle: 'View orders previously saved in your demonstration account.',
                      status: 'Preview',
                      actionLabel: 'My Tickets',
                      icon: Icons.receipt_long_outlined,
                      onTap: () =>
                          Navigator.of(context)
                              .pushNamed(CustomerDestination.myTickets),
                    ),
                ] else ...[
                  for (final item in local)
                    _HistoryCard(
                      title: item.title,
                      subtitle:
                          '${item.location}\n${_date(context, item.date)} · ${item.time} · ${item.guests} guest(s)',
                      status: _tabs[_demoTab(item)],
                      amount: _demoAmount(item),
                      image: _demoImage(item),
                      preview: true,
                      actionLabel: _tab == 0 ? 'View booking' : 'View details',
                      onTap: () => _openDemo(item),
                    ),
                  for (final item in reservations)
                    _HistoryCard(
                      title:
                          _venueDetails[item.branchId]?.name ??
                          'Reservation ${_ref(item.id)}',
                      image: _venueImage(_venueDetails[item.branchId]),
                      subtitle:
                          '${_venueDetails[item.branchId]?.address ?? ''}${_venueDetails[item.branchId]?.address != null ? '\n' : ''}${item.guests} guest(s) · Requested ${_date(context, item.createdAt)}',
                      status: _status(item.status),
                      icon: Icons.event_available_outlined,
                      actionLabel: 'View booking',
                      onTap: () => _openReservation(item),
                    ),
                  for (final event in events)
                    _HistoryCard(
                      title: event.name,
                      subtitle:
                          '${event.location}\n${_dateTime(context, event.startsAt)}',
                      status: event.isOwner == true
                          ? 'Hosted'
                          : event.isOwner == false
                          ? 'Joined'
                          : 'Event',
                      actionLabel: 'View event',
                      icon: Icons.celebration_outlined,
                      onTap: () => _openEvent(event),
                    ),
                  for (final ticket in tickets)
                    _HistoryCard(
                      title: 'Event ticket ${_ref(ticket.id)}',
                      subtitle: _dateTime(context, ticket.startsAt),
                      status: ticket.status == 'revoked'
                          ? 'Revoked'
                          : ticket.status == 'redeemed'
                          ? 'Redeemed'
                          : 'Issued',
                      actionLabel: 'View ticket',
                      icon: Icons.confirmation_number_outlined,
                      onTap: () => _openTicket(ticket),
                    ),
                  if (loading)
                    const Padding(
                      padding: EdgeInsets.all(12),
                      child: Center(child: CircularProgressIndicator()),
                    ),
                  if (hasError)
                    OutlinedButton.icon(
                      onPressed: _refresh,
                      icon: const Icon(Icons.refresh),
                      label: const Text('Some bookings could not load. Retry'),
                    ),
                  if (!loading &&
                      !hasError &&
                      local.isEmpty &&
                      reservations.isEmpty &&
                      events.isEmpty &&
                      tickets.isEmpty)
                    _EmptyHistory(
                      label: _tabs[_tab],
                      onExplore: _tab == 0 ? widget.onExplore : null,
                    ),
                  if (services?.reservation.historyNextOffset != null)
                    TextButton(
                      onPressed: loading
                          ? null
                          : () => _loadReservations(more: true),
                      child: const Text('Load more reservations'),
                    ),
                  if (services?.hostedEvents.nextOffset != null)
                    TextButton(
                      onPressed: loading
                          ? null
                          : () => services!.hostedEvents.load(more: true),
                      child: const Text('Load more events'),
                    ),
                  if (_nextTicket != null)
                    TextButton(
                      onPressed: _ticketLoading
                          ? null
                          : () => _loadTickets(more: true),
                      child: const Text('Load more tickets'),
                    ),
                ],
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  onPressed: () =>
                      Navigator.of(context)
                          .pushNamed(CustomerDestination.myTickets),
                  icon: const Icon(Icons.confirmation_number_outlined),
                  label: const Text('My Tickets'),
                ),
                const SizedBox(height: 12),
                Container(
                  padding: const EdgeInsets.all(12),
                  decoration: BoxDecoration(
                    color: FajiColors.decorativeRed,
                    borderRadius: BorderRadius.circular(16),
                  ),
                  child: Row(
                    children: [
                      const Expanded(
                        child: Text(
                          'Need help with a ticket or order?',
                          style: TextStyle(fontSize: 12),
                        ),
                      ),
                      FilledButton(
                        onPressed: () =>
                            Navigator.of(context)
                                .pushNamed(CustomerDestination.help),
                        child: const Text('Get Help'),
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _HistoryCard extends StatelessWidget {
  const _HistoryCard({
    required this.title,
    required this.subtitle,
    required this.status,
    required this.actionLabel,
    required this.onTap,
    this.image,
    this.amount,
    this.preview = false,
    this.icon = Icons.calendar_month_outlined,
  });
  final String title, subtitle, status, actionLabel;
  final String? image, amount;
  final bool preview;
  final IconData icon;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Card(
    margin: const EdgeInsets.only(bottom: 12),
    color: FajiColors.surface,
    clipBehavior: Clip.antiAlias,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(18),
      side: const BorderSide(color: FajiColors.border),
    ),
    child: InkWell(
      onTap: onTap,
      child: Padding(
        padding: const EdgeInsets.all(10),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            ClipRRect(
              borderRadius: BorderRadius.circular(12),
              child: SizedBox(
                height: 94,
                width: 86,
                child: _BookingImage(image: image, icon: icon),
              ),
            ),
            const SizedBox(width: 10),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    style: const TextStyle(
                      fontWeight: FontWeight.w800,
                      fontSize: 15,
                    ),
                  ),
                  const SizedBox(height: 5),
                  Text(
                    subtitle,
                    style: const TextStyle(
                      fontSize: 12,
                      color: FajiColors.textSecondary,
                    ),
                  ),
                  const SizedBox(height: 7),
                  Wrap(
                    spacing: 6,
                    runSpacing: 4,
                    children: [
                      _BookingBadge(status),
                      if (preview) const _BookingBadge('Demo'),
                    ],
                  ),
                  const SizedBox(height: 6),
                  Wrap(
                    spacing: 8,
                    runSpacing: 4,
                    crossAxisAlignment: WrapCrossAlignment.center,
                    children: [
                      if (amount != null)
                        Text(
                          amount!,
                          style: const TextStyle(
                            color: FajiColors.primary,
                            fontWeight: FontWeight.w800,
                            fontSize: 12,
                          ),
                        ),
                      TextButton(
                        onPressed: onTap,
                        style: TextButton.styleFrom(
                          minimumSize: const Size(44, 36),
                          backgroundColor: FajiColors.decorativeRed,
                          padding: const EdgeInsets.symmetric(
                            horizontal: 12,
                            vertical: 6,
                          ),
                          shape: const StadiumBorder(),
                        ),
                        child: Text(
                          '$actionLabel →',
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w700,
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
      ),
    ),
  );
}

class _BookingImage extends StatelessWidget {
  const _BookingImage({this.image, required this.icon});
  final String? image;
  final IconData icon;
  @override
  Widget build(BuildContext context) {
    final fallback = ColoredBox(
      color: FajiColors.decorativeRed,
      child: Center(child: Icon(icon, size: 32, color: FajiColors.primary)),
    );
    if (image != null && image!.startsWith('https://')) {
      return Image.network(
        image!,
        fit: BoxFit.cover,
        errorBuilder: (_, _, _) => fallback,
      );
    }
    return image == null || image!.isEmpty
        ? fallback
        : Image.asset(
            image!,
            fit: BoxFit.cover,
            errorBuilder: (_, _, _) => fallback,
          );
  }
}

class _BookingBadge extends StatelessWidget {
  const _BookingBadge(this.label);
  final String label;
  @override
  Widget build(BuildContext context) {
    final cancelled = ['cancelled', 'revoked'].contains(label.toLowerCase());
    final completed = [
      'completed',
      'redeemed',
      'demo',
      'status unknown',
    ].contains(label.toLowerCase());
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
      decoration: BoxDecoration(
        color: cancelled
            ? FajiColors.decorativeRed
            : completed
            ? const Color(0xffeeeeee)
            : const Color(0xffe9f8ef),
        borderRadius: BorderRadius.circular(99),
      ),
      child: Text(
        label,
        style: TextStyle(
          fontSize: 10,
          fontWeight: FontWeight.w700,
          color: cancelled
              ? FajiColors.primary
              : completed
              ? FajiColors.textSecondary
              : const Color(0xff16813e),
        ),
      ),
    );
  }
}

class _EmptyHistory extends StatelessWidget {
  const _EmptyHistory({required this.label, this.onExplore});
  final String label;
  final VoidCallback? onExplore;
  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(32),
      child: Column(
        children: [
          const Icon(
            Icons.calendar_month_outlined,
            size: 42,
            color: FajiColors.textSecondary,
          ),
          const SizedBox(height: 12),
          Text(
            'No ${label.toLowerCase()} bookings',
            style: const TextStyle(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 8),
          const Text(
            'Your reservations and events will appear here.',
            textAlign: TextAlign.center,
          ),
          if (onExplore != null)
            TextButton(
              onPressed: onExplore,
              child: const Text('Explore places'),
            ),
        ],
      ),
    ),
  );
}

class _BookingDetails extends StatelessWidget {
  const _BookingDetails({
    required this.title,
    required this.status,
    required this.reference,
    required this.rows,
    required this.notice,
    this.image,
    this.action,
  });
  final String title, status, reference, notice;
  final Map<String, String> rows;
  final String? image;
  final Widget? action;
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(title: const Text('Booking details')),
    body: ListView(
      padding: const EdgeInsets.all(18),
      children: [
        Card(
          clipBehavior: Clip.antiAlias,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(20),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (image != null)
                SizedBox(
                  height: 170,
                  width: double.infinity,
                  child: _BookingImage(image: image, icon: Icons.event),
                ),
              Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text(
                      'FAJI',
                      style: TextStyle(
                        color: FajiColors.primary,
                        fontWeight: FontWeight.w900,
                        fontSize: 22,
                      ),
                    ),
                    const SizedBox(height: 12),
                    Text(
                      title,
                      style: const TextStyle(
                        fontSize: 20,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 8),
                    _BookingBadge(status),
                    const Divider(height: 24),
                    for (final row in rows.entries)
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 6),
                        child: Row(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Expanded(
                              child: Text(
                                row.key,
                                style: const TextStyle(
                                  color: FajiColors.textSecondary,
                                ),
                              ),
                            ),
                            const SizedBox(width: 12),
                            Expanded(
                              child: Text(
                                row.value,
                                textAlign: TextAlign.right,
                                style: const TextStyle(
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ),
                          ],
                        ),
                      ),
                    const Divider(height: 24),
                    const Text(
                      'Booking reference',
                      style: TextStyle(
                        fontSize: 12,
                        color: FajiColors.textSecondary,
                      ),
                    ),
                    SelectableText(
                      reference,
                      style: const TextStyle(fontWeight: FontWeight.w800),
                    ),
                    const SizedBox(height: 14),
                    Text(
                      notice,
                      style: const TextStyle(
                        fontSize: 12,
                        color: FajiColors.textSecondary,
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        if (action != null) ...[const SizedBox(height: 12), action!],
      ],
    ),
  );
}

class _LiveReservationDetails extends StatefulWidget {
  const _LiveReservationDetails({
    required this.controller,
    required this.summary,
    required this.active,
    required this.links,
    required this.rides,
    this.venue,
  });
  final ReservationController controller;
  final ReservationRecord summary;
  final bool Function() active;
  final CustomerBookingRideRepository links;
  final CustomerRidesRepository rides;
  final VenueSummary? venue;
  @override
  State<_LiveReservationDetails> createState() =>
      _LiveReservationDetailsState();
}

class _LiveReservationDetailsState extends State<_LiveReservationDetails> {
  ReservationRecord? _detail;
  String? _error;
  bool _busy = true;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _load();
    });
  }

  Future<void> _load() async {
    if (!widget.active()) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final detail = await widget.controller.loadDetail(widget.summary.id);
      if (mounted && widget.active() && detail.id == widget.summary.id) {
        setState(() => _detail = detail);
      }
    } catch (_) {
      if (mounted && widget.active()) {
        setState(
          () => _error = 'Could not load booking details. Please retry.',
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _cancel() async {
    final yes = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Cancel reservation?'),
        content: const Text(
          'This sends a cancellation request to the reservation service.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Keep booking'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Cancel reservation'),
          ),
        ],
      ),
    );
    if (yes != true ||
        !mounted ||
        !widget.active() ||
        _detail?.cancellationMayBeAttempted != true) {
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final result = await widget.controller.cancel(widget.summary.id);
      if (mounted && widget.active()) {
        setState(() => _detail = result.reservation);
      }
    } catch (_) {
      if (mounted && widget.active()) {
        setState(
          () => _error =
              'Cancellation was not confirmed. Refresh before retrying.',
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: widget.controller,
    builder: (context, _) {
      if (!widget.active()) {
        return const Scaffold(
          body: Center(child: Text('Sign in to open this booking.')),
        );
      }
      final record = _detail ?? widget.summary;
      return _BookingDetails(
        title:
            widget.venue?.name ??
            'Reservation ${record.id.substring(0, record.id.length < 8 ? record.id.length : 8)}',
        status: record.status.wireValue.replaceAll('_', ' '),
        reference: record.id,
        rows: {
          if (widget.venue?.address != null) 'Venue': widget.venue!.address!,
          'Guests': '${record.guests}',
          if (record.guestName != null) 'Guest': record.guestName!,
          'Requested': MaterialLocalizations.of(context)
              .formatMediumDate(record.createdAt.toLocal()),
          'Event date': 'Not supplied by the reservation service',
        },
        notice: 'Reservation status is supplied by the server. This is not a payment receipt or QR ticket.',
        action: Column(
          children: [
            if (_busy) const LinearProgressIndicator(),
            if (_error != null) ...[
              Text(_error!),
              TextButton(
                onPressed: _busy ? null : _load,
                child: const Text('Retry'),
              ),
            ],
            if (!_busy &&
                _error == null &&
                _detail != null &&
                isUuid(record.id))
              OutlinedButton(
                onPressed: () => Navigator.of(context).push<void>(
                  MaterialPageRoute(
                    builder: (_) => CustomerBookingRideScreen(
                      reservationId: record.id,
                      mayLink: const [
                        ReservationStatus.confirmed,
                        ReservationStatus.checkedIn,
                        ReservationStatus.completed,
                      ].contains(record.status),
                      links: widget.links,
                      rides: widget.rides,
                      active: widget.active,
                      accountChanges: widget.controller,
                    ),
                  ),
                ),
                child: const Text('Manage linked ride'),
              ),
            if (!_busy &&
                _error == null &&
                _detail?.cancellationMayBeAttempted == true)
              OutlinedButton(
                onPressed: _cancel,
                child: const Text('Cancel reservation'),
              ),
          ],
        ),
      );
    },
  );
}

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:shared_preferences/shared_preferences.dart';

import 'dart:convert';

import '../../../tickets/presentation/ticket_visuals.dart';

import '../../data/customer_demo_commerce_state.dart';
import 'nok_review_cart_screen.dart';
import '../../../auth/presentation/auth_scope.dart';
import '../../../home/data/development_discovery_placeholders.dart';

const _red = Color(0xfffa3f38);
const _cinemaImage = 'assets/home_images/photo-1489599849927-2ee91cede3ba.jpg';
String _money(int value) =>
    '₦${value.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',')}';
String _when(CustomerDemoReservation b) => '${_date(b.date)} · ${b.time}';
String _date(DateTime d) {
  const names = [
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
  ];
  return '${d.day} ${names[d.month - 1]} ${d.year}';
}

bool isCinemaReviewBooking(CustomerDemoReservation b) =>
    b.title.endsWith(' · Filmhouse Cinemas') ||
    b.title.endsWith(' · Silverbird Cinemas');
bool isNokReviewBooking(CustomerDemoReservation b) => b.title == 'Nok by Alara';
bool isSkyReviewBooking(CustomerDemoReservation b) =>
    b.title == 'Sky Bar Lagos';
bool isDiningReviewBooking(CustomerDemoReservation b) =>
    isNokReviewBooking(b) ||
    isSkyReviewBooking(b) ||
    b.title == 'Shiro Lagos' ||
    b.title == 'Hard Rock Cafe' ||
    b.title.contains('Ilashe Beach Resort') ||
    b.title.contains('The Island Club') ||
    b.title == 'Muri Okunola Park' ||
    b.title.endsWith(' · Muri Okunola Park') ||
    b.title == 'Landmark Beach' ||
    b.title.endsWith(' · Landmark Beach');
bool isVenueReviewBooking(CustomerDemoReservation b) =>
    isCinemaReviewBooking(b) || isDiningReviewBooking(b);
String _guestLabel(CustomerDemoReservation b) =>
    isDiningReviewBooking(b) ? 'Guests' : 'Tickets';
String _venueImage(CustomerDemoReservation b) =>
    b.title.contains('Silverbird Cinemas')
    ? silverbirdVenueImage
    : b.title.contains('Ilashe Beach Resort')
    ? landmarkVenueImage
    : b.title.contains('The Island Club')
    ? 'assets/home_images/photo-1566417713940-fe7c737a9ef2.jpg'
    : b.title.contains('Muri Okunola Park')
    ? parkVenueImage
    : b.title == 'Hard Rock Cafe'
    ? hardRockVenueImage
    : b.title == 'Shiro Lagos'
    ? shiroVenueImage
    : b.title.contains('Landmark Beach')
    ? landmarkVenueImage
    : isSkyReviewBooking(b)
    ? skyVenueImage
    : isNokReviewBooking(b)
    ? 'assets/home_images/photo-1649970967701-7ad717f520a4.jpg'
    : _cinemaImage;

bool _hasAccess(BuildContext context) =>
    DiscoveryDemoConfiguration.development.isFigmaHomeReview &&
    (AuthScope.maybeOf(context)?.canAccessCustomer ?? false) &&
    CustomerDemoCommerceState.instance.accountSubject != null &&
    CustomerDemoCommerceState.instance.accountSubject ==
        AuthScope.maybeOf(context)?.state.session?.subject;

Future<void> _copy(BuildContext context, CustomerDemoReservation b) async {
  if (!_hasAccess(context)) return;
  await Clipboard.setData(
    ClipboardData(
      text:
          'DEMONSTRATION ONLY · NOT REDEEMABLE\n${b.title}\n${_when(b)}\n${b.guests} ${isDiningReviewBooking(b) ? 'guest(s)' : 'ticket(s)'}\n${b.location}',
    ),
  );
  if (context.mounted) {
    ScaffoldMessenger.of(context).showSnackBar(
      const SnackBar(content: Text('Demo booking details copied')),
    );
  }
}

Widget _detail(String name, String value) => Padding(
  padding: const EdgeInsets.symmetric(vertical: 6),
  child: Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Expanded(child: Text(name, style: const TextStyle(fontSize: 12))),
      const SizedBox(width: 12),
      Expanded(
        child: Text(
          value,
          textAlign: TextAlign.end,
          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
        ),
      ),
    ],
  ),
);

Widget _panel(BuildContext context, Widget child) => Container(
  padding: const EdgeInsets.all(18),
  decoration: BoxDecoration(
    color: Theme.of(context).colorScheme.surface,
    border: Border.all(color: Theme.of(context).colorScheme.outlineVariant),
    borderRadius: BorderRadius.circular(18),
  ),
  child: Material(color: Colors.transparent, child: child),
);

Future<void> showCinemaReviewTicket(
  BuildContext context,
  CustomerDemoReservation booking,
) async {
  if (!_hasAccess(context)) return;
  await showDialog<void>(
    context: context,
    builder: (_) => _ReviewTicket(booking: booking),
  );
}

class CinemaReviewConfirmation extends StatefulWidget {
  const CinemaReviewConfirmation({
    super.key,
    required this.booking,
    required this.onHome,
  });
  final CustomerDemoReservation booking;
  final VoidCallback onHome;
  @override
  State<CinemaReviewConfirmation> createState() =>
      _CinemaReviewConfirmationState();
}

class _CinemaReviewConfirmationState extends State<CinemaReviewConfirmation> {
  CustomerDemoReservation get booking => widget.booking;
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) async {
      if (!mounted || !_hasAccess(context)) return;
      await showCinemaReviewTicket(context, booking);
      if (mounted && _hasAccess(context)) {
        Navigator.of(context).push(
          MaterialPageRoute<void>(
            builder: (_) => const CinemaReviewTicketsScreen(),
          ),
        );
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    if (!_hasAccess(context)) {
      return const Scaffold(
        body: Center(child: Text('Demo booking unavailable.')),
      );
    }
    return Scaffold(
      appBar: AppBar(
        centerTitle: true,
        title: const Text(
          'Booking Preview',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const Center(
            child: CircleAvatar(
              radius: 48,
              backgroundColor: Color(0xffffe8e8),
              child: Icon(Icons.check_rounded, size: 52, color: _red),
            ),
          ),
          const SizedBox(height: 20),
          const Center(
            child: Text(
              'Your booking preview is ready!',
              textAlign: TextAlign.center,
              style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800),
            ),
          ),
          const SizedBox(height: 14),
          _panel(
            context,
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  'Reservation Summary',
                  style: TextStyle(fontSize: 16, fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 12),
                if (isDiningReviewBooking(booking))
                  _detail('Venue', booking.title)
                else ...[
                  _detail('Cinema', booking.title.split(' · ').last),
                  _detail('Movie', booking.title.split(' · ').first),
                ],
                _detail('Date & Time', _when(booking)),
                _detail(_guestLabel(booking), '${booking.guests}'),
                if (isDiningReviewBooking(booking) &&
                    booking.menuQuantities.isNotEmpty) ...[
                  const Divider(),
                  const Text(
                    'Selected extras',
                    style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
                  ),
                  for (final item in booking.menuQuantities.entries)
                    _detail(item.key, '× ${item.value}'),
                ],
                if (booking.totalNaira != null)
                  _detail('Preview total', _money(booking.totalNaira!)),
                if (booking.rideSummary != null)
                  _detail('Ride preview', booking.rideSummary!),
                const Divider(),
                Row(
                  children: [
                    const Expanded(
                      child: Text(
                        'Reference',
                        style: TextStyle(fontWeight: FontWeight.w700),
                      ),
                    ),
                    const Text(
                      'DEMO PREVIEW',
                      style: TextStyle(
                        color: _red,
                        fontWeight: FontWeight.w800,
                        fontSize: 12,
                      ),
                    ),
                    IconButton(
                      tooltip: 'Copy booking details',
                      onPressed: () => _copy(context, booking),
                      icon: const Icon(Icons.copy, size: 18),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: 12),
          _panel(
            context,
            const Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Icon(Icons.info_outline, color: _red),
                SizedBox(width: 10),
                Expanded(
                  child: Text(
                    'Demo only. No payment, live booking or redeemable ticket was created.',
                    style: TextStyle(fontSize: 12),
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: 16),
          FilledButton.icon(
            key: const ValueKey('cinema-preview-ticket'),
            onPressed: () => showCinemaReviewTicket(context, booking),
            icon: const Icon(Icons.confirmation_number_outlined),
            label: const Text('View ticket preview'),
            style: FilledButton.styleFrom(
              backgroundColor: _red,
              foregroundColor: Colors.white,
            ),
          ),
          const SizedBox(height: 14),
          const Text(
            "What's Next?",
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 10),
          _action(
            context,
            Icons.directions_car_outlined,
            'Book a Ride',
            isDiningReviewBooking(booking)
                ? 'Preview a ride to ${booking.title}'
                : 'Preview a ride to ${booking.title.split(' · ').last}',
            () => _showRide(context, booking),
          ),
          const SizedBox(height: 10),
          _action(
            context,
            Icons.receipt_long,
            'View My Booking',
            'Find this demo ticket in My Tickets',
            () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => const CinemaReviewTicketsScreen(),
              ),
            ),
          ),
          const SizedBox(height: 10),
          _action(
            context,
            Icons.share_outlined,
            'Share Reservation',
            'Copy the non-redeemable booking details',
            () => _copy(context, booking),
          ),
          const SizedBox(height: 18),
          FilledButton(
            key: const ValueKey('cinema-return-home'),
            onPressed: widget.onHome,
            style: FilledButton.styleFrom(
              backgroundColor: _red,
              foregroundColor: Colors.white,
              padding: const EdgeInsets.all(16),
            ),
            child: const Text(
              'Back to Home',
              style: TextStyle(fontWeight: FontWeight.w800),
            ),
          ),
        ],
      ),
    );
  }

  Widget _action(
    BuildContext context,
    IconData icon,
    String title,
    String subtitle,
    VoidCallback action,
  ) => _panel(
    context,
    ListTile(
      contentPadding: EdgeInsets.zero,
      leading: Icon(icon, color: _red),
      title: Text(
        title,
        style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 14),
      ),
      subtitle: Text(subtitle, style: const TextStyle(fontSize: 12)),
      trailing: const Icon(Icons.chevron_right),
      onTap: action,
    ),
  );
}

Future<void> _showRide(BuildContext context, CustomerDemoReservation booking) =>
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      builder: (_) => _PostBookingRide(booking: booking),
    );

class _PostBookingRide extends StatefulWidget {
  const _PostBookingRide({required this.booking});
  final CustomerDemoReservation booking;
  @override
  State<_PostBookingRide> createState() => _PostBookingRideState();
}

class _PostBookingRideState extends State<_PostBookingRide> {
  String car = 'Comfort';
  String provider = 'Uber';
  static const rates = {'Economy': 6500, 'Comfort': 8500, 'Premium': 14000};
  @override
  Widget build(BuildContext context) => SafeArea(
    child: SingleChildScrollView(
      padding: const EdgeInsets.all(20),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              const Expanded(
                child: Text(
                  'Ride preview',
                  style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                ),
              ),
              IconButton(
                tooltip: 'Close ride preview',
                onPressed: () => Navigator.pop(context),
                icon: const Icon(Icons.close),
              ),
            ],
          ),
          Text(
            isDiningReviewBooking(widget.booking)
                ? 'Destination: ${widget.booking.title}, ${widget.booking.location}'
                : 'Destination: ${widget.booking.title.split(' · ').last}, ${widget.booking.location}',
          ),
          const SizedBox(height: 12),
          Wrap(
            spacing: 8,
            children: [
              for (final p in ['Uber', 'Bolt'])
                ChoiceChip(
                  label: Text(p),
                  selected: provider == p,
                  onSelected: (_) => setState(() => provider = p),
                ),
            ],
          ),
          for (final item in rates.entries)
            ListTile(
              contentPadding: EdgeInsets.zero,
              selected: car == item.key,
              leading: Icon(
                Icons.directions_car_outlined,
                color: car == item.key ? _red : null,
              ),
              title: Text(item.key),
              trailing: Text(_money(item.value)),
              onTap: () => setState(() => car = item.key),
            ),
          const Text(
            'Illustrative fare only. No ride is requested or added to your booking.',
          ),
          SizedBox(
            width: double.infinity,
            child: FilledButton(
              onPressed: () => Navigator.pop(context),
              child: Text('Done · $provider · $car'),
            ),
          ),
        ],
      ),
    ),
  );
}

class _ReviewTicket extends StatelessWidget {
  const _ReviewTicket({required this.booking});
  final CustomerDemoReservation booking;
  @override
  Widget build(BuildContext context) {
    if (!_hasAccess(context) ||
        !CustomerDemoCommerceState.instance.reservations.any(
          (b) => b.id == booking.id,
        )) {
      return AlertDialog(
        title: const Text('Demo ticket unavailable'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Close'),
          ),
        ],
      );
    }
    return Dialog(
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(28)),
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            ColoredBox(
              color: _red,
              child: Padding(
                padding: const EdgeInsets.all(18),
                child: Row(
                  children: [
                    const Icon(
                      Icons.confirmation_number_outlined,
                      color: Colors.white,
                      size: 28,
                    ),
                    const SizedBox(width: 10),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'BOOKING TICKET · DEMO',
                            style: TextStyle(
                              fontSize: 10,
                              color: Colors.white70,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          Text(
                            booking.title,
                            style: const TextStyle(
                              fontSize: 16,
                              color: Colors.white,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: 'Close ticket preview',
                      onPressed: () => Navigator.pop(context),
                      icon: const Icon(Icons.close, color: Colors.white),
                    ),
                  ],
                ),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(18),
              child: Column(
                children: [
                  _detail('When', _when(booking)),
                  _detail(_guestLabel(booking), '${booking.guests}'),
                  _detail('Venue', booking.location),
                  const Divider(),
                  const Icon(Icons.qr_code_2, size: 150, color: Colors.grey),
                  const Text(
                    'DEMONSTRATION ONLY',
                    style: TextStyle(color: _red, fontWeight: FontWeight.w800),
                  ),
                  const Text(
                    'Not scannable or redeemable',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 12),
                  ),
                  if (booking.rideSummary == null)
                    Padding(
                      padding: const EdgeInsets.only(top: 10),
                      child: OutlinedButton.icon(
                        onPressed: () => _showRide(context, booking),
                        icon: const Icon(Icons.directions_car_outlined),
                        label: const Text('Preview a ride'),
                      ),
                    )
                  else
                    Text('Ride preview: ${booking.rideSummary}'),
                  const SizedBox(height: 8),
                  FilledButton(
                    onPressed: () => _copy(context, booking),
                    child: const Text('Copy demo details'),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class CinemaReviewTicketsScreen extends StatefulWidget {
  const CinemaReviewTicketsScreen({super.key});
  @override
  State<CinemaReviewTicketsScreen> createState() =>
      _CinemaReviewTicketsScreenState();
}

String _reviewStatus(CustomerDemoReservation b) => switch (b.status) {
  'cancelled' => 'Cancelled',
  'completed' => 'Completed',
  _ => 'Upcoming',
};

String? _reviewImage(CustomerDemoReservation b) =>
    isVenueReviewBooking(b) ? _venueImage(b) : null;
String _reviewAmount(CustomerDemoReservation b) =>
    b.totalNaira != null ? _money(b.totalNaira!) : 'Total not recorded';
String _reviewType(CustomerDemoReservation b) => isCinemaReviewBooking(b)
    ? 'CINEMA'
    : b.title.toLowerCase().contains('beach')
    ? 'BEACH'
    : 'BOOKING';
String? _orderImage(NokReviewOrder o) => o.delivery
    ? 'assets/home_images/photo-1513104890138-7c749659a591.jpg'
    : o.sky
    ? skyVenueImage
    : o.shiro
    ? shiroVenueImage
    : o.hardRock
    ? hardRockVenueImage
    : nokVenueImage;

class _CinemaReviewTicketsScreenState extends State<CinemaReviewTicketsScreen> {
  int tab = 0;
  @override
  Widget build(BuildContext context) {
    if (!_hasAccess(context)) {
      return const Scaffold(
        body: Center(child: Text('Demo tickets unavailable.')),
      );
    }
    final store = CustomerDemoCommerceState.instance;
    return AnimatedBuilder(
      animation: store,
      builder: (context, _) {
        if (!_hasAccess(context)) {
          return const Scaffold(
            body: Center(child: Text('Demo tickets unavailable.')),
          );
        }
        final rows = store.reservations
            .where((b) => tab != 1 && _reviewStatus(b) == ticketTabs[tab])
            .toList();
        final orders = tab == 1 ? store.nokOrders : const <NokReviewOrder>[];
        return Scaffold(
          backgroundColor: ticketBg(context),
          appBar: ticketListHeader(
            context,
            tab,
            (i) => setState(() => tab = i),
          ),
          bottomNavigationBar: const TicketBottomNav(),
          body: ListView(
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 18),
            children: [
              const Padding(
                padding: EdgeInsets.only(bottom: 12),
                child: Text(
                  'Figma review · your demonstration bookings only',
                  style: TextStyle(
                    color: ticketRed,
                    fontSize: 11,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              if (rows.isEmpty && orders.isEmpty)
                TicketEmpty(
                  title: tab == 1
                      ? (store.reservations.any(isDiningReviewBooking)
                            ? 'No food order previews yet.'
                            : 'No cinema orders. This is a booking preview.')
                      : 'No ${ticketTabs[tab]} tickets',
                ),
              for (final b in rows)
                TicketListTile(
                  key: ValueKey('demo-ticket-${b.id}'),
                  title: b.title,
                  venue: b.location,
                  date: _when(b),
                  status: _reviewStatus(b),
                  amount: _reviewAmount(b),
                  imageAsset: _reviewImage(b),
                  action: b.status == 'upcoming'
                      ? 'View ticket'
                      : 'View receipt',
                  onOpen: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => _DemoTicketDocuments(booking: b),
                    ),
                  ),
                  onCancel: b.status == 'upcoming'
                      ? () => _cancel(context, b)
                      : null,
                ),
              for (final o in orders)
                TicketListTile(
                  title: '${o.merchantName} Order',
                  venue: o.merchantName,
                  date: '${o.count} items · demo only',
                  itemsPreview: [
                    for (final line in o.lines)
                      '${line.quantity} × ${line.item.name}',
                  ],
                  status: 'Preview',
                  amount: _money(o.totalNaira),
                  imageAsset: _orderImage(o),
                  action: 'Track Order →',
                  icon: Icons.restaurant_outlined,
                  onOpen: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => _DemoOrderDocuments(order: o),
                    ),
                  ),
                ),
              const TicketHelpCard(),
            ],
          ),
        );
      },
    );
  }

  Future<void> _cancel(BuildContext context, CustomerDemoReservation b) async {
    final owner = CustomerDemoCommerceState.instance.accountSubject;
    final ok = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Cancel demo ticket?'),
        content: const Text('Only this local preview will be cancelled.'),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Keep'),
          ),
          TextButton(
            onPressed: () => Navigator.pop(ctx, true),
            child: const Text('Cancel ticket'),
          ),
        ],
      ),
    );
    if (ok == true &&
        context.mounted &&
        _hasAccess(context) &&
        CustomerDemoCommerceState.instance.accountSubject == owner) {
      CustomerDemoCommerceState.instance.cancelReservation(b.id);
    }
  }
}

class _DemoTicketDocuments extends StatefulWidget {
  const _DemoTicketDocuments({required this.booking});
  final CustomerDemoReservation booking;
  @override
  State<_DemoTicketDocuments> createState() => _DemoTicketDocumentsState();
}

class _DemoTicketDocumentsState extends State<_DemoTicketDocuments> {
  late bool receipt = widget.booking.status != 'upcoming';
  bool arrived = false, busy = false;
  late final String? owner = CustomerDemoCommerceState.instance.accountSubject;
  String get arrivalKey =>
      'fajify.demo.arrival.${base64Url.encode(utf8.encode('$owner:${widget.booking.id}'))}';
  bool get active =>
      _hasAccess(context) &&
      owner == CustomerDemoCommerceState.instance.accountSubject &&
      CustomerDemoCommerceState.instance.reservations.any(
        (b) => b.id == widget.booking.id,
      );
  @override
  void initState() {
    super.initState();
    _restoreArrival();
  }

  Future<void> _restoreArrival() async {
    if (owner == null) return;
    try {
      final pref = await SharedPreferences.getInstance();
      if (mounted && active) {
        setState(() => arrived = pref.getBool(arrivalKey) ?? false);
      }
    } catch (_) {}
  }

  Future<void> _markArrival() async {
    if (!active || busy || arrived) return;
    setState(() => busy = true);
    try {
      final pref = await SharedPreferences.getInstance();
      if (!mounted || !active) return;
      final saved = await pref.setBool(arrivalKey, true);
      if (mounted && active && saved) setState(() => arrived = true);
    } catch (_) {
      if (mounted && active) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Could not save local arrival.')),
        );
      }
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (!active) {
      return const Scaffold(
        body: Center(child: Text('Demo ticket unavailable.')),
      );
    }
    final b = CustomerDemoCommerceState.instance.reservations.firstWhere(
      (x) => x.id == widget.booking.id,
    );
    final upcoming = b.status == 'upcoming';
    return Scaffold(
      backgroundColor: ticketBg(context),
      appBar: AppBar(
        backgroundColor: ticketBg(context),
        surfaceTintColor: Colors.transparent,
        title: const Text(
          'My Tickets',
          style: TextStyle(fontSize: 15, fontWeight: FontWeight.w700),
        ),
        leading: IconButton(
          tooltip: 'Close ticket preview',
          icon: const Icon(Icons.arrow_back),
          onPressed: () => Navigator.pop(context),
        ),
        actions: [
          Padding(
            padding: const EdgeInsets.only(right: 16),
            child: TicketStatusChip(_reviewStatus(b)),
          ),
        ],
      ),
      bottomNavigationBar: upcoming && !receipt
          ? SafeArea(
              top: false,
              child: Padding(
                padding: const EdgeInsets.fromLTRB(20, 4, 20, 12),
                child: Container(
                  decoration: BoxDecoration(
                    color: ticketSurface(context),
                    borderRadius: BorderRadius.circular(22),
                    border: Border.all(color: ticketBorder(context)),
                    boxShadow: [
                      BoxShadow(
                        color: Colors.black.withValues(alpha: .12),
                        blurRadius: 15,
                      ),
                    ],
                  ),
                  padding: const EdgeInsets.all(12),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        'At the venue? Record a demo arrival on this device only.',
                        style: TextStyle(
                          fontSize: 11,
                          color: ticketMuted(context),
                        ),
                      ),
                      const SizedBox(height: 7),
                      FilledButton.icon(
                        onPressed: arrived || busy ? null : _markArrival,
                        style: FilledButton.styleFrom(
                          backgroundColor: ticketRed,
                          disabledBackgroundColor: arrived
                              ? const Color(0xff16a34a)
                              : null,
                          disabledForegroundColor: Colors.white,
                        ),
                        icon: Icon(
                          arrived ? Icons.check : Icons.location_on_outlined,
                        ),
                        label: Text(
                          arrived ? 'Arrival recorded' : "I've arrived",
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            )
          : null,
      body: ListView(
        padding: const EdgeInsets.fromLTRB(20, 8, 20, 18),
        children: [
          ticketDocumentTabs(
            context,
            receipt,
            (value) => setState(() => receipt = value),
          ),
          const SizedBox(height: 16),
          if (receipt)
            _receiptCard(
              context,
              title: b.title,
              venue: b.location,
              date: _when(b),
              status: _reviewStatus(b),
              reference: b.id,
              amount: _reviewAmount(b),
              items: [
                for (final item in b.menuQuantities.entries)
                  '${item.value} × ${item.key}',
                if (b.rideSummary != null) b.rideSummary!,
              ],
            )
          else ...[
            Container(
              clipBehavior: Clip.antiAlias,
              decoration: BoxDecoration(
                color: ticketSurface(context),
                borderRadius: BorderRadius.circular(24),
                border: Border.all(color: ticketBorder(context)),
                boxShadow: [
                  BoxShadow(
                    color: Colors.black.withValues(alpha: .08),
                    blurRadius: 20,
                  ),
                ],
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  ticketDocumentBand(context, 'Booking ticket'),
                  SizedBox(
                    height: 170,
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        if (_reviewImage(b) != null)
                          Image.asset(
                            _reviewImage(b)!,
                            fit: BoxFit.cover,
                            errorBuilder: (_, _, _) =>
                                const ColoredBox(color: Color(0xff3d251f)),
                          )
                        else
                          const ColoredBox(color: Color(0xff3d251f)),
                        const DecoratedBox(
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              colors: [Colors.transparent, Color(0xdd000000)],
                              begin: Alignment.topCenter,
                              end: Alignment.bottomCenter,
                            ),
                          ),
                        ),
                        Align(
                          alignment: Alignment.bottomLeft,
                          child: Padding(
                            padding: const EdgeInsets.all(16),
                            child: Column(
                              mainAxisSize: MainAxisSize.min,
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Text(
                                  b.title,
                                  style: const TextStyle(
                                    fontSize: 20,
                                    fontWeight: FontWeight.w900,
                                    color: Colors.white,
                                  ),
                                ),
                                Text(
                                  b.location,
                                  style: const TextStyle(
                                    fontSize: 13,
                                    color: Colors.white,
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                  TicketPerforation(),
                  Padding(
                    padding: const EdgeInsets.all(18),
                    child: Column(
                      children: [
                        _documentField(context, 'Date & Time', _when(b)),
                        _documentField(context, 'Reference', b.id),
                        _documentField(context, 'Type', _reviewType(b)),
                        _documentField(context, _guestLabel(b), '${b.guests}'),
                      ],
                    ),
                  ),
                  TicketPerforation(),
                  if (upcoming)
                    Padding(
                      padding: const EdgeInsets.all(20),
                      child: Column(
                        children: [
                          const Text(
                            'DEMONSTRATION ONLY',
                            style: TextStyle(
                              color: ticketRed,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          const Text(
                            'Not scannable or redeemable',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 12),
                          ),
                          const SizedBox(height: 10),
                          Container(
                            padding: const EdgeInsets.all(14),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              borderRadius: BorderRadius.circular(16),
                              border: Border.all(
                                color: const Color(0xffffdedb),
                                width: 3,
                              ),
                            ),
                            child: const Icon(
                              Icons.qr_code_2,
                              size: 140,
                              color: Colors.grey,
                            ),
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ),
            if (upcoming && b.location.isNotEmpty) ...[
              const SizedBox(height: 16),
              Container(
                padding: const EdgeInsets.all(14),
                decoration: BoxDecoration(
                  color: ticketSurface(context),
                  borderRadius: BorderRadius.circular(24),
                  border: Border.all(color: ticketBorder(context)),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'Get Directions',
                                style: TextStyle(
                                  fontWeight: FontWeight.w800,
                                  fontSize: 14,
                                ),
                              ),
                              Text(
                                b.location,
                                style: TextStyle(
                                  fontSize: 11,
                                  color: ticketMuted(context),
                                ),
                              ),
                            ],
                          ),
                        ),
                        OutlinedButton(
                          onPressed: () async {
                            if (!active) return;
                            final link = Uri.https(
                              'www.google.com',
                              '/maps/search/',
                              {'api': '1', 'query': b.location},
                            );
                            await Clipboard.setData(
                              ClipboardData(text: '$link'),
                            );
                            if (context.mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                const SnackBar(
                                  content: Text(
                                    'Maps link copied. Open it in your maps app.',
                                  ),
                                ),
                              );
                            }
                          },
                          child: const Text('Copy Maps link'),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    Container(
                      height: 125,
                      width: double.infinity,
                      decoration: BoxDecoration(
                        color: ticketDark(context)
                            ? const Color(0xff202a25)
                            : const Color(0xffe8f0e8),
                        borderRadius: BorderRadius.circular(12),
                      ),
                      child: const Column(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Icon(
                            Icons.location_on_rounded,
                            color: ticketRed,
                            size: 35,
                          ),
                          Text(
                            'Venue location',
                            style: TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          Text(
                            'No live route or ETA',
                            style: TextStyle(fontSize: 10),
                          ),
                        ],
                      ),
                    ),
                    if (b.rideSummary == null)
                      TextButton.icon(
                        onPressed: () => _showRide(context, b),
                        icon: const Icon(Icons.directions_car_outlined),
                        label: const Text('Preview a ride'),
                      ),
                  ],
                ),
              ),
            ],
          ],
          const SizedBox(height: 14),
          OutlinedButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Close'),
          ),
        ],
      ),
    );
  }
}

Widget _documentField(BuildContext context, String label, String value) =>
    Padding(
      padding: const EdgeInsets.symmetric(vertical: 5),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            flex: 2,
            child: Text(
              label,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w600,
                color: ticketMuted(context),
              ),
            ),
          ),
          const SizedBox(width: 8),
          Expanded(
            flex: 3,
            child: Text(
              value,
              textAlign: TextAlign.end,
              style: TextStyle(
                fontSize: 13,
                fontWeight: FontWeight.w700,
                color: ticketInk(context),
              ),
            ),
          ),
        ],
      ),
    );

Widget _receiptCard(
  BuildContext context, {
  required String title,
  required String venue,
  required String date,
  required String status,
  required String reference,
  required String amount,
  required List<String> items,
}) => Container(
  clipBehavior: Clip.antiAlias,
  decoration: BoxDecoration(
    borderRadius: BorderRadius.circular(24),
    color: ticketSurface(context),
    border: Border.all(color: ticketBorder(context)),
  ),
  child: Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      ticketDocumentBand(context, 'Receipt'),
      Padding(
        padding: const EdgeInsets.all(20),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              title,
              style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w900),
            ),
            Text(
              venue,
              style: TextStyle(fontSize: 13, color: ticketMuted(context)),
            ),
            const SizedBox(height: 18),
            _documentField(context, 'Reference', reference),
            _documentField(context, 'Date & time', date),
            _documentField(context, 'Status', status),
            if (items.isNotEmpty) ...[
              const Divider(),
              for (final item in items)
                Padding(
                  padding: const EdgeInsets.symmetric(vertical: 2),
                  child: Text(item, style: const TextStyle(fontSize: 13)),
                ),
            ],
            const Divider(),
            _documentField(context, 'Recorded total', amount),
            const SizedBox(height: 10),
            Text(
              'Demonstration summary only; not independent proof of payment.',
              style: TextStyle(fontSize: 12, color: ticketMuted(context)),
            ),
          ],
        ),
      ),
    ],
  ),
);

class _DemoOrderDocuments extends StatelessWidget {
  const _DemoOrderDocuments({required this.order});
  final NokReviewOrder order;
  @override
  Widget build(BuildContext context) {
    if (!_hasAccess(context) ||
        !CustomerDemoCommerceState.instance.nokOrders.contains(order)) {
      return const Scaffold(
        body: Center(child: Text('Demo order unavailable.')),
      );
    }
    return Scaffold(
      backgroundColor: ticketBg(context),
      appBar: AppBar(
        title: const Text('Order preview'),
        actions: const [
          Padding(
            padding: EdgeInsets.only(right: 14),
            child: TicketStatusChip('Preview'),
          ),
        ],
      ),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          ExpansionTile(
            title: const Text(
              'View receipt',
              style: TextStyle(fontWeight: FontWeight.w700),
            ),
            children: [
              _receiptCard(
                context,
                title: '${order.merchantName} Order',
                venue: order.merchantName,
                date: 'Date not recorded',
                status: 'Preview',
                reference: 'Local demonstration',
                amount: _money(order.totalNaira),
                items: [
                  for (final line in order.lines)
                    '${line.quantity} × ${line.item.name}',
                ],
              ),
            ],
          ),
          const SizedBox(height: 12),
          NokReviewOrderCard(order: order),
          const SizedBox(height: 12),
          const Text(
            'Local order preview. No live delivery or courier is connected.',
            style: TextStyle(fontSize: 12),
          ),
          const SizedBox(height: 8),
          FilledButton(
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => NokReviewOrderTracking(order: order),
              ),
            ),
            child: const Text('Track Order'),
          ),
        ],
      ),
    );
  }
}

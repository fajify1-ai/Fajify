import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../auth/presentation/customer_auth_navigation.dart';
import '../../../home/data/development_discovery_placeholders.dart';

/// Screens whose prototype contains demonstration content without a live API
/// contract. Every sample-only surface checks the same debug opt-in gate.
class EventDetailParticipationScreen extends StatefulWidget {
  const EventDetailParticipationScreen({super.key, required this.destination});
  final CustomerOfferingDestination destination;

  @override
  State<EventDetailParticipationScreen> createState() =>
      _EventDetailParticipationScreenState();
}

class _EventDetailParticipationScreenState
    extends State<EventDetailParticipationScreen> {
  bool joined = false;
  @override
  Widget build(BuildContext context) {
    final event = DiscoveryDemoConfiguration.development.isEnabled
        ? DiscoveryDemoPlaceholders.offeringById(widget.destination.offeringId)
        : null;
    if (event == null || !widget.destination.isPlaceholder) {
      return const _Unavailable(title: 'Event details');
    }
    final asset = event.detail.media.isNotEmpty
        ? event.detail.media.first.url
        : '';
    final date = event.detail.event?.startsAt;
    final dateLabel = date == null
        ? 'Date to be announced'
        : '${date.day} ${_month(date.month)} · ${_time(date)}';
    return Scaffold(
      backgroundColor: FajiColors.background,
      body: SafeArea(
        child: Column(
          children: [
            Expanded(
              child: ListView(
                padding: EdgeInsets.zero,
                children: [
                  SizedBox(
                    height: 280,
                    child: Stack(
                      fit: StackFit.expand,
                      children: [
                        asset.isNotEmpty
                            ? Image.asset(
                                asset,
                                fit: BoxFit.cover,
                                errorBuilder: (_, _, _) =>
                                    const _HeroFallback(),
                              )
                            : const _HeroFallback(),
                        const DecoratedBox(
                          decoration: BoxDecoration(
                            gradient: LinearGradient(
                              begin: Alignment.topCenter,
                              end: Alignment.bottomCenter,
                              colors: [
                                Color(0x77000000),
                                Color(0x00000000),
                                Color(0xB5000000),
                              ],
                            ),
                          ),
                        ),
                        Positioned(
                          left: 16,
                          top: 28,
                          child: _CircleButton(
                            icon: Icons.arrow_back,
                            onTap: () => Navigator.maybePop(context),
                          ),
                        ),
                        const Positioned(
                          right: 16,
                          top: 28,
                          child: _TicketPriceBadge(),
                        ),
                        Positioned(
                          left: 20,
                          right: 20,
                          bottom: 18,
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                event.detail.name,
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 24,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                              const SizedBox(height: 8),
                              Text(
                                '$dateLabel · ${event.detail.branchName}',
                                style: const TextStyle(
                                  color: Colors.white,
                                  fontSize: 13,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.all(20),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Container(
                          width: double.infinity,
                          padding: const EdgeInsets.symmetric(
                            horizontal: 16,
                            vertical: 14,
                          ),
                          decoration: _card(),
                          child: Row(
                            children: [
                              const CircleAvatar(
                                backgroundColor: FajiColors.decorativeRed,
                                child: Text(
                                  'SL',
                                  style: TextStyle(
                                    color: FajiColors.primary,
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const Text(
                                      'HOSTED BY',
                                      style: TextStyle(
                                        color: FajiColors.textSecondary,
                                        fontSize: 11,
                                        fontWeight: FontWeight.w700,
                                        letterSpacing: 1,
                                      ),
                                    ),
                                    const SizedBox(height: 2),
                                    Text(
                                      event.detail.businessName,
                                      style: const TextStyle(
                                        fontSize: 15,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              OutlinedButton(
                                onPressed: () => ScaffoldMessenger.of(context)
                                    .showSnackBar(
                                      const SnackBar(
                                        content: Text(
                                          'Messaging is not available in this preview.',
                                        ),
                                      ),
                                    ),
                                style: OutlinedButton.styleFrom(
                                  shape: const StadiumBorder(),
                                  padding: const EdgeInsets.symmetric(
                                    horizontal: 16,
                                  ),
                                ),
                                child: const Text('Message'),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 20),
                        Container(
                          padding: const EdgeInsets.all(16),
                          decoration: _card(),
                          child: Text(
                            event.detail.description ??
                                'An intimate evening of live music and dining.',
                            style: const TextStyle(
                              color: FajiColors.textPrimary,
                              fontSize: 14,
                              height: 1.65,
                            ),
                          ),
                        ),
                        const SizedBox(height: 18),
                        Container(
                          padding: const EdgeInsets.all(16),
                          decoration: _card(),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      '${event.eventAvailability?.issued ?? 14} going',
                                      style: const TextStyle(
                                        fontSize: 13,
                                        fontWeight: FontWeight.w700,
                                      ),
                                    ),
                                  ),
                                  Text(
                                    '${event.eventAvailability?.remaining ?? 6} spots left',
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: FajiColors.textSecondary,
                                      fontWeight: FontWeight.w600,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 12),
                              ClipRRect(
                                borderRadius: BorderRadius.circular(99),
                                child: LinearProgressIndicator(
                                  value:
                                      ((event.eventAvailability?.issued ?? 14) /
                                              (event
                                                      .eventAvailability
                                                      ?.capacity ??
                                                  20))
                                          .clamp(0.0, 1.0),
                                  minHeight: 6,
                                  backgroundColor: const Color(0xFFEFEFEF),
                                  color: FajiColors.primary,
                                ),
                              ),
                              const SizedBox(height: 12),
                              const Row(
                                children: [
                                  CircleAvatar(
                                    radius: 17,
                                    backgroundImage: AssetImage(
                                      'assets/home_images/photo-1472099645785-5658abf4ff4e.jpg',
                                    ),
                                  ),
                                  SizedBox(width: 4),
                                  CircleAvatar(
                                    radius: 17,
                                    backgroundImage: AssetImage(
                                      'assets/home_images/photo-1438761681033-6461ffad8d80.jpg',
                                    ),
                                  ),
                                  SizedBox(width: 4),
                                  CircleAvatar(
                                    radius: 17,
                                    backgroundImage: AssetImage(
                                      'assets/home_images/photo-1472099645785-5658abf4ff4e.jpg',
                                    ),
                                  ),
                                  SizedBox(width: 4),
                                  CircleAvatar(
                                    radius: 17,
                                    backgroundImage: AssetImage(
                                      'assets/home_images/photo-1534528741775-53994a69daeb.jpg',
                                    ),
                                  ),
                                  SizedBox(width: 8),
                                  Text(
                                    '+10 more',
                                    style: TextStyle(
                                      color: FajiColors.textSecondary,
                                      fontSize: 12,
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 18),
                        Container(
                          padding: const EdgeInsets.all(16),
                          decoration: _card(),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'VENUE',
                                style: TextStyle(
                                  color: FajiColors.textSecondary,
                                  fontSize: 11,
                                  fontWeight: FontWeight.w700,
                                  letterSpacing: 1,
                                ),
                              ),
                              const SizedBox(height: 8),
                              Text(
                                event.detail.branchName,
                                style: const TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                              const SizedBox(height: 6),
                              OutlinedButton(
                                onPressed: () =>
                                    Navigator.of(context).pushNamed(
                                      CustomerDestination.venueDetail,
                                      arguments: CustomerVenueDestination(
                                        venueId: event.detail.branchId,
                                        businessId: event.detail.businessId,
                                        isPlaceholder: true,
                                      ),
                                    ),
                                child: const Text('View restaurant →'),
                              ),
                            ],
                          ),
                        ),
                        const SizedBox(height: 12),
                        const Text(
                          'DEVELOPMENT PREVIEW · Participation is local only. No ticket is issued.',
                          style: TextStyle(
                            color: FajiColors.textSecondary,
                            fontSize: 10,
                          ),
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
            Container(
              padding: const EdgeInsets.fromLTRB(18, 14, 18, 20),
              decoration: const BoxDecoration(
                color: Colors.white,
                border: Border(top: BorderSide(color: FajiColors.border)),
              ),
              child: joined
                  ? Row(
                      children: [
                        const Expanded(
                          child: Center(
                            child: Text(
                              '✓ You’re going!',
                              style: TextStyle(
                                color: Color(0xFF16A34A),
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ),
                        OutlinedButton(
                          onPressed: () => setState(() => joined = false),
                          child: const Text('Cancel'),
                        ),
                      ],
                    )
                  : SizedBox(
                      width: double.infinity,
                      height: 50,
                      child: FilledButton(
                        onPressed: () => setState(() => joined = true),
                        child: const Text('Get Ticket — €35 · Preview'),
                      ),
                    ),
            ),
          ],
        ),
      ),
    );
  }
}

class BrowsePlansPrototypeScreen extends StatefulWidget {
  const BrowsePlansPrototypeScreen({super.key});
  @override
  State<BrowsePlansPrototypeScreen> createState() =>
      _BrowsePlansPrototypeScreenState();
}

class _BrowsePlansPrototypeScreenState
    extends State<BrowsePlansPrototypeScreen> {
  String budget = 'Under ₦100k';
  final Map<String, String> guests = {};
  String? selectedPlanId;
  @override
  Widget build(BuildContext context) {
    final demo = DiscoveryDemoConfiguration.development.isEnabled;
    const budgets = [
      'Under ₦100k',
      'Under ₦500k',
      'Under ₦50k',
      'Under ₦1M',
      'All Plans',
    ];
    final plans = demo
        ? DiscoveryDemoPlaceholders.browsePlans.where(_withinBudget).toList()
        : const <DemoBrowsePlanPresentation>[];
    return Scaffold(
      backgroundColor: FajiColors.background,
      appBar: AppBar(
        leading: IconButton(
          tooltip: 'Back',
          onPressed: () => Navigator.maybePop(context),
          icon: const Icon(Icons.arrow_back),
        ),
        title: const Text(
          'Browse Plans',
          style: TextStyle(fontSize: 20, fontWeight: FontWeight.w900),
        ),
        backgroundColor: FajiColors.background,
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(16, 4, 16, 30),
        children: [
          SizedBox(
            height: 54,
            child: ListView(
              scrollDirection: Axis.horizontal,
              children: budgets
                  .map(
                    (value) => Padding(
                      padding: const EdgeInsets.only(right: 12),
                      child: ChoiceChip(
                        label: Text(value),
                        selected: budget == value,
                        onSelected: (_) => setState(() => budget = value),
                        selectedColor: FajiColors.primary,
                        labelStyle: TextStyle(
                          color: budget == value
                              ? Colors.white
                              : FajiColors.primary,
                          fontWeight: FontWeight.w700,
                        ),
                        backgroundColor: Colors.white,
                        side: const BorderSide(
                          color: FajiColors.primary,
                          width: 2,
                        ),
                      ),
                    ),
                  )
                  .toList(),
            ),
          ),
          if (demo) const _DemoDisclosure(),
          if (demo && plans.isEmpty)
            const _UnavailableInline(
              message: 'No plans in this range · Try a higher budget filter.',
            ),
          if (demo)
            ...plans.map(
              (plan) => _BrowsePlanCard(
                plan: plan,
                guests: guests[plan.id] ?? '2 people',
                selected: selectedPlanId == plan.id,
                onGuests: (value) => setState(() => guests[plan.id] = value),
                onSelect: () {
                  setState(() => selectedPlanId = plan.id);
                  ScaffoldMessenger.of(context).showSnackBar(
                    const SnackBar(
                      content: Text(
                        'Sample package selected. No reservation was created.',
                      ),
                    ),
                  );
                },
              ),
            ),
          if (!demo)
            const _UnavailableInline(
              message: 'Plan catalogue is not connected yet.',
            ),
        ],
      ),
    );
  }

  bool _withinBudget(DemoBrowsePlanPresentation plan) {
    final ceiling = switch (budget) {
      'Under ₦50k' => 50000,
      'Under ₦500k' => 500000,
      'Under ₦1M' => 1000000,
      'All Plans' => null,
      _ => 100000,
    };
    return ceiling == null || plan.priceNaira <= ceiling;
  }
}

class NotificationsPrototypeScreen extends StatelessWidget {
  const NotificationsPrototypeScreen({super.key});
  @override
  Widget build(BuildContext context) => _SampleFeedPage(
    title: 'Notifications',
    subtitle: 'Stay up to date with your activity',
    icon: Icons.notifications_none,
    rows: const [
      (
        'Today',
        'Booking Confirmed!',
        'Your reservation at Shiro Lagos on Sep 6 is confirmed. Get ready for an amazing evening.',
        '2m ago',
      ),
      (
        'Today',
        'Special Discount Just for You',
        'Use code DATE10 for 10% off your next date booking. Valid until Sunday!',
        '1h ago',
      ),
      (
        'Today',
        'Movie Reminder',
        'Karate Kid screening tomorrow at 7:30 PM. Don’t forget to pick up your tickets.',
        '3h ago',
      ),
      (
        'Yesterday',
        'Someone liked your hangout',
        'Marcus T. joined your Friday Jazz Night event at Terra Kulture.',
        'Yesterday 6pm',
      ),
      (
        'Yesterday',
        'Payment Successful',
        'Your payment of ₦35,000 for Ilashe Beach Day has been processed successfully.',
        'Yesterday 2pm',
      ),
      (
        'Earlier',
        'Welcome to fajify!',
        'Start planning unforgettable outings. Browse restaurants, parks, beaches and events near you.',
        '3 days ago',
      ),
      (
        'Earlier',
        'Leave a Review',
        'How was your experience at Sky Bar Lagos? Share your thoughts to help others.',
        '5 days ago',
      ),
      (
        'Earlier',
        'New Venue Near You',
        'Ilashe Beach Resort is now on fajify! Perfect for a weekend getaway.',
        '1 week ago',
      ),
    ],
  );
}

class OffersPrototypeScreen extends StatelessWidget {
  const OffersPrototypeScreen({super.key});
  @override
  Widget build(BuildContext context) => _OffersPage();
}

class InviteFriendsPrototypeScreen extends StatelessWidget {
  const InviteFriendsPrototypeScreen({super.key});
  @override
  Widget build(BuildContext context) => _InvitePage();
}

class HelpPrototypeScreen extends StatelessWidget {
  const HelpPrototypeScreen({super.key});
  @override
  Widget build(BuildContext context) => _HelpPage();
}

class SettingsPrototypeScreen extends StatefulWidget {
  const SettingsPrototypeScreen({super.key});
  @override
  State<SettingsPrototypeScreen> createState() =>
      _SettingsPrototypeScreenState();
}

class _SettingsPrototypeScreenState extends State<SettingsPrototypeScreen> {
  bool push = true;
  bool email = false;
  bool location = true;
  String language = 'English';
  String currency = 'NGN ₦';

  Future<void> _pick(
    String title,
    List<String> options,
    String current,
    ValueChanged<String> select,
  ) async {
    final choice = await showModalBottomSheet<String>(
      context: context,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
      ),
      builder: (context) => SafeArea(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Padding(
              padding: const EdgeInsets.all(20),
              child: Text(
                title,
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
            for (final option in options)
              ListTile(
                title: Text(option),
                trailing: option == current
                    ? const Icon(Icons.check, color: FajiColors.primary)
                    : null,
                onTap: () => Navigator.pop(context, option),
              ),
            const SizedBox(height: 12),
          ],
        ),
      ),
    );
    if (choice != null) select(choice);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(
      title: const Text('Settings'),
      backgroundColor: FajiColors.background,
    ),
    body: ListView(
      padding: const EdgeInsets.all(18),
      children: [
        const _SectionTitle('Preferences'),
        SwitchListTile(
          title: const Text('Push notifications'),
          value: push,
          onChanged: (value) => setState(() => push = value),
        ),
        SwitchListTile(
          title: const Text('Email updates'),
          value: email,
          onChanged: (value) => setState(() => email = value),
        ),
        SwitchListTile(
          title: const Text('Location Services'),
          value: location,
          onChanged: (value) => setState(() => location = value),
        ),
        const _SectionTitle('App'),
        ListTile(
          leading: Icon(Icons.language),
          title: Text('Language'),
          trailing: Text(language),
          onTap: () => _pick(
            'Language',
            const ['English', 'Yoruba', 'Igbo', 'Hausa', 'Pidgin', 'French'],
            language,
            (value) => setState(() => language = value),
          ),
        ),
        ListTile(
          leading: Icon(Icons.payments_outlined),
          title: Text('Currency'),
          trailing: Text(currency),
          onTap: () => _pick(
            'Currency',
            const ['NGN ₦', 'USD \$', 'GBP £', 'EUR €', 'GHS ₵', 'KES KSh'],
            currency,
            (value) => setState(() => currency = value),
          ),
        ),
        const ListTile(
          leading: Icon(Icons.palette_outlined),
          title: Text('Appearance'),
          trailing: Text('System'),
        ),
        const SizedBox(height: 14),
        const Text(
          'Preferences are stored for this preview session only.',
          style: TextStyle(color: FajiColors.textSecondary, fontSize: 12),
        ),
      ],
    ),
  );
}

class TransportationPrototypeScreen extends StatelessWidget {
  const TransportationPrototypeScreen({super.key});
  @override
  Widget build(BuildContext context) => const _TransportationDemo();
}

class _TransportationDemo extends StatefulWidget {
  const _TransportationDemo();
  @override
  State<_TransportationDemo> createState() => _TransportationDemoState();
}

class _TransportationDemoState extends State<_TransportationDemo> {
  bool? wantsRide;
  bool pickupDate = false;
  bool previewShown = false;
  String provider = 'Uber';
  String car = 'Comfort';
  final pickup = TextEditingController();
  final destination = TextEditingController();
  final cars = const [
    ('Economy', '4 seats · Standard', 6500),
    ('Comfort', '4 seats · AC · Spacious', 8500),
    ('Premium', '4 seats · Luxury sedan', 14000),
    ('Premium Van', '7 seats · Luxury MPV', 22000),
  ];

  @override
  void dispose() {
    pickup.dispose();
    destination.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (!DiscoveryDemoConfiguration.development.isEnabled) {
      return const _Unavailable(title: 'Transportation');
    }
    final selectedCar = cars.firstWhere((item) => item.$1 == car);
    return Scaffold(
      backgroundColor: FajiColors.background,
      appBar: AppBar(
        title: const Text('Transportation'),
        backgroundColor: FajiColors.background,
      ),
      body: ListView(
        padding: const EdgeInsets.fromLTRB(18, 10, 18, 24),
        children: [
          const _DemoDisclosure(),
          if (wantsRide == null)
            Container(
              padding: const EdgeInsets.all(18),
              decoration: BoxDecoration(
                color: const Color(0xFF18202D),
                borderRadius: BorderRadius.circular(20),
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'ADD-ON',
                    style: TextStyle(
                      color: Colors.white70,
                      fontSize: 11,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 1,
                    ),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Need a ride to the venue?',
                    style: TextStyle(
                      color: Colors.white,
                      fontSize: 18,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 6),
                  const Text(
                    'Preview transportation options · no booking is made',
                    style: TextStyle(color: Colors.white70, fontSize: 12),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          onPressed: () => setState(() => wantsRide = false),
                          child: const Text('No Thanks'),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Expanded(
                        child: FilledButton(
                          onPressed: () => setState(() => wantsRide = true),
                          child: const Text('Preview ride'),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            )
          else if (wantsRide == false)
            ListTile(
              title: const Text('Changed your mind?'),
              subtitle: const Text('Add a ride preview'),
              trailing: FilledButton(
                onPressed: () => setState(() => wantsRide = true),
                child: const Text('Add Ride'),
              ),
            )
          else ...[
            _section(
              'Provider',
              Row(
                children: [
                  for (final value in ['Uber', 'Bolt'])
                    Expanded(
                      child: Padding(
                        padding: const EdgeInsets.all(4),
                        child: ChoiceChip(
                          label: Text(value),
                          selected: provider == value,
                          onSelected: (_) => setState(() => provider = value),
                        ),
                      ),
                    ),
                ],
              ),
            ),
            _section(
              'Pickup and venue',
              Column(
                children: [
                  TextField(
                    controller: pickup,
                    onChanged: (_) => setState(() => previewShown = false),
                    decoration: const InputDecoration(
                      labelText: 'Pickup location',
                      hintText: 'Enter a pickup point',
                    ),
                  ),
                  const SizedBox(height: 10),
                  TextField(
                    controller: destination,
                    onChanged: (_) => setState(() => previewShown = false),
                    decoration: const InputDecoration(
                      labelText: 'Venue',
                      hintText: 'Enter a venue',
                    ),
                  ),
                ],
              ),
            ),
            CheckboxListTile(
              contentPadding: EdgeInsets.zero,
              title: const Text('Pick up my date too'),
              subtitle: const Text('Add a second pickup stop'),
              value: pickupDate,
              onChanged: (v) => setState(() => pickupDate = v ?? false),
            ),
            if (pickupDate)
              const TextField(
                decoration: InputDecoration(
                  labelText: 'Second pickup location',
                ),
              ),
            _section(
              'Car Type',
              Column(
                children: [
                  for (final item in cars)
                    Card(
                      color: car == item.$1
                          ? FajiColors.decorativeRed
                          : Colors.white,
                      child: ListTile(
                        onTap: () => setState(() => car = item.$1),
                        title: Text(
                          item.$1,
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                        subtitle: Text(item.$2),
                        trailing: Text('₦${item.$3.toString()}'),
                      ),
                    ),
                ],
              ),
            ),
            _section(
              'Payment Type',
              const Column(
                children: [
                  ListTile(
                    title: Text('Fixed Price'),
                    subtitle: Text('Preview estimate; no charge'),
                  ),
                  ListTile(
                    title: Text('Pay After Ride'),
                    subtitle: Text('Unavailable in this preview'),
                  ),
                ],
              ),
            ),
            _section(
              'Order Summary',
              ListTile(
                title: Text('$provider · ${selectedCar.$1}'),
                subtitle: Text(
                  '${pickup.text.isEmpty ? 'Pickup not set' : pickup.text} → ${destination.text.isEmpty ? 'Venue not set' : destination.text}',
                ),
                trailing: Text('₦${selectedCar.$3}'),
              ),
            ),
            FilledButton(
              onPressed: () => setState(() => previewShown = true),
              child: const Text('Preview route'),
            ),
            if (previewShown)
              const Padding(
                padding: EdgeInsets.all(12),
                child: Text(
                  'Route preview only. No trip request or payment has been created.',
                  textAlign: TextAlign.center,
                ),
              ),
          ],
        ],
      ),
    );
  }

  Widget _section(String title, Widget content) => Container(
    margin: const EdgeInsets.only(top: 12),
    padding: const EdgeInsets.all(14),
    decoration: _card(),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title.toUpperCase(),
          style: const TextStyle(
            fontSize: 11,
            fontWeight: FontWeight.w800,
            color: FajiColors.textSecondary,
            letterSpacing: 1,
          ),
        ),
        const SizedBox(height: 10),
        content,
      ],
    ),
  );
}

class RideOnboardingPrototypeScreen extends StatelessWidget {
  const RideOnboardingPrototypeScreen({super.key});
  @override
  Widget build(BuildContext context) => const _RideOnboardingDemo();
}

class _RideOnboardingDemo extends StatefulWidget {
  const _RideOnboardingDemo();
  @override
  State<_RideOnboardingDemo> createState() => _RideOnboardingDemoState();
}

class _RideOnboardingDemoState extends State<_RideOnboardingDemo> {
  int step = 0;
  static const steps = [
    "Personal Info",
    "Driver's License",
    'Vehicle Info',
    'Bank & Payout',
    'Verification',
    'Review',
  ];
  static const icons = [
    Icons.person_outline,
    Icons.badge_outlined,
    Icons.directions_car_outlined,
    Icons.account_balance_outlined,
    Icons.verified_user_outlined,
    Icons.fact_check_outlined,
  ];
  @override
  Widget build(BuildContext context) {
    if (!DiscoveryDemoConfiguration.development.isEnabled) {
      return const _Unavailable(title: 'Ride onboarding');
    }
    return Scaffold(
      backgroundColor: FajiColors.background,
      appBar: AppBar(
        title: const Text('Become a FajiRide driver'),
        backgroundColor: FajiColors.background,
      ),
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(18, 8, 18, 14),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      IconButton(
                        onPressed: () => step > 0
                            ? setState(() => step--)
                            : Navigator.maybePop(context),
                        icon: const Icon(Icons.arrow_back),
                      ),
                      Expanded(
                        child: ClipRRect(
                          borderRadius: BorderRadius.circular(8),
                          child: LinearProgressIndicator(
                            value: (step + 1) / steps.length,
                            color: const Color(0xFF22C55E),
                            minHeight: 6,
                          ),
                        ),
                      ),
                      const SizedBox(width: 10),
                      Text(
                        '${step + 1}/6',
                        style: const TextStyle(
                          fontSize: 11,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                    ],
                  ),
                  Text(
                    steps[step].toUpperCase(),
                    style: const TextStyle(
                      color: Color(0xFF22C55E),
                      fontWeight: FontWeight.w800,
                      fontSize: 11,
                      letterSpacing: 1.2,
                    ),
                  ),
                ],
              ),
            ),
            const _DemoDisclosure(),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(22, 24, 22, 20),
                children: [
                  Icon(icons[step], size: 58, color: const Color(0xFF22C55E)),
                  const SizedBox(height: 18),
                  Text(
                    steps[step],
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      fontSize: 23,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    _stepDescription(step),
                    textAlign: TextAlign.center,
                    style: const TextStyle(
                      color: FajiColors.textSecondary,
                      height: 1.5,
                    ),
                  ),
                  const SizedBox(height: 20),
                  Container(
                    padding: const EdgeInsets.all(16),
                    decoration: _card(),
                    child: Text(
                      _stepPreview(step),
                      textAlign: TextAlign.center,
                      style: const TextStyle(color: FajiColors.textSecondary),
                    ),
                  ),
                  const SizedBox(height: 16),
                  const Text(
                    'This secure onboarding flow is not connected. Do not provide real identity, licence, vehicle, bank or biometric details.',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 12, color: FajiColors.primary),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(18),
              child: SizedBox(
                width: double.infinity,
                height: 52,
                child: FilledButton(
                  onPressed: step < steps.length - 1
                      ? () => setState(() => step++)
                      : null,
                  style: FilledButton.styleFrom(
                    backgroundColor: const Color(0xFF22C55E),
                  ),
                  child: Text(
                    step < steps.length - 1
                        ? 'Continue preview'
                        : 'Submission unavailable',
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  String _stepDescription(int step) => switch (step) {
    0 => 'Add your personal information and contact details.',
    1 => 'Provide driving licence details and documents.',
    2 => 'Tell us about your vehicle.',
    3 => 'Add your payout account details.',
    4 => 'Complete identity and face verification.',
    _ => 'Review your application before submitting.',
  };
  String _stepPreview(int step) => switch (step) {
    0 => 'Full name · Email · Phone · Date of birth · Gender · Home address',
    1 => 'Licence number · Issuing state · Expiry date · Licence upload',
    2 => 'Vehicle type · Make · Model · Year · Colour · Plate number',
    3 => 'Bank · Account number · Account name · BVN',
    4 => 'NIN · Document upload · Face verification',
    _ => 'Your application details would be reviewed here.',
  };
}

class FajiRidePrototypeScreen extends StatelessWidget {
  const FajiRidePrototypeScreen({super.key});
  @override
  Widget build(BuildContext context) => const _FajiRideDashboard();
}

class _FajiRideDashboard extends StatefulWidget {
  const _FajiRideDashboard();
  @override
  State<_FajiRideDashboard> createState() => _FajiRideDashboardState();
}

class _FajiRideDashboardState extends State<_FajiRideDashboard> {
  int tab = 0;
  @override
  Widget build(BuildContext context) {
    if (!DiscoveryDemoConfiguration.development.isEnabled) {
      return const _Unavailable(title: 'FajiRide');
    }
    const titles = ['Dashboard', 'My Trips', 'Earnings', 'Profile'];
    return Scaffold(
      backgroundColor: FajiColors.background,
      appBar: AppBar(
        title: Text(titles[tab]),
        backgroundColor: FajiColors.background,
        actions: [
          TextButton(
            onPressed: () =>
                Navigator.of(context)
                    .pushNamed(CustomerDestination.rideOnboarding),
            child: const Text('Driver preview'),
          ),
        ],
      ),
      body: Column(
        children: [
          const _DemoDisclosure(),
          Expanded(
            child: ListView(
              padding: const EdgeInsets.all(18),
              children: [
                if (tab == 0) ...[
                  Container(
                    padding: const EdgeInsets.all(18),
                    decoration: _card(),
                    child: const Row(
                      children: [
                        Icon(Icons.circle, size: 11, color: Colors.grey),
                        SizedBox(width: 8),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'You are offline',
                                style: TextStyle(
                                  fontSize: 16,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                              Text(
                                'Ride requests are disabled in this preview.',
                                style: TextStyle(
                                  color: FajiColors.textSecondary,
                                  fontSize: 11,
                                ),
                              ),
                            ],
                          ),
                        ),
                        FilledButton(onPressed: null, child: Text('Go online')),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  const Row(
                    children: [
                      Expanded(
                        child: _RideStat(value: '3', label: 'Completed'),
                      ),
                      SizedBox(width: 8),
                      Expanded(
                        child: _RideStat(
                          value: '₦38,500',
                          label: 'Earned today',
                        ),
                      ),
                      SizedBox(width: 8),
                      Expanded(
                        child: _RideStat(value: '4h 22m', label: 'Online time'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(18),
                    decoration: _card(),
                    child: const Row(
                      children: [
                        SizedBox(
                          width: 64,
                          height: 64,
                          child: Stack(
                            fit: StackFit.expand,
                            children: [
                              CircularProgressIndicator(
                                value: .97,
                                strokeWidth: 6,
                                color: Color(0xFF22C55E),
                              ),
                              Center(
                                child: Text(
                                  '97',
                                  style: TextStyle(
                                    fontWeight: FontWeight.w900,
                                    fontSize: 18,
                                  ),
                                ),
                              ),
                            ],
                          ),
                        ),
                        SizedBox(width: 14),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                'Ride health',
                                style: TextStyle(fontWeight: FontWeight.w800),
                              ),
                              Text(
                                'Sample score · no driver record connected',
                                style: TextStyle(
                                  color: FajiColors.textSecondary,
                                  fontSize: 11,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  const ListTile(
                    leading: Icon(
                      Icons.directions_car_outlined,
                      color: FajiColors.primary,
                    ),
                    title: Text('Today’s activity'),
                    subtitle: Text('Sample dashboard information · not live'),
                  ),
                ] else if (tab == 1) ...[
                  const Text(
                    'Recent trips',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                  ),
                  for (final item in const [
                    ('Eko Atlantic', 'Shiro Lagos, VI', '₦8,500'),
                    ('Surulere', 'Landmark Beach, Lekki', '₦12,000'),
                    ('Ikeja', 'Muri Okunola Park, VI', '₦6,500'),
                  ])
                    ListTile(
                      leading: const CircleAvatar(child: Icon(Icons.route)),
                      title: Text('${item.$1} → ${item.$2}'),
                      trailing: Text(item.$3),
                      subtitle: const Text('Sample trip · not a real ride'),
                    ),
                ] else if (tab == 2) ...[
                  const Text(
                    'Earnings',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
                  ),
                  const _RideStat(
                    value: '₦112,700',
                    label: 'Sample weekly earnings',
                  ),
                  const SizedBox(height: 14),
                  const Text(
                    'Daily Earnings',
                    style: TextStyle(fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 8),
                  const Row(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      _Bar(height: 36, label: 'M'),
                      _Bar(height: 56, label: 'T'),
                      _Bar(height: 42, label: 'W'),
                      _Bar(height: 70, label: 'T'),
                      _Bar(height: 50, label: 'F'),
                      _Bar(height: 64, label: 'S'),
                      _Bar(height: 22, label: 'S'),
                    ],
                  ),
                  const SizedBox(height: 14),
                  const Text(
                    'Payout and cash-out are disabled.',
                    style: TextStyle(color: FajiColors.textSecondary),
                  ),
                ] else ...[
                  const ListTile(
                    leading: CircleAvatar(child: Icon(Icons.person)),
                    title: Text('Driver profile'),
                    subtitle: Text(
                      'Sample profile · no personal information is saved',
                    ),
                  ),
                  ListTile(
                    leading: const Icon(Icons.drive_eta_outlined),
                    title: const Text('Complete driver onboarding'),
                    onTap: () =>
                        Navigator.of(context)
                            .pushNamed(CustomerDestination.rideOnboarding),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
      bottomNavigationBar: NavigationBar(
        selectedIndex: tab,
        onDestinationSelected: (index) => setState(() => tab = index),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), label: 'Home'),
          NavigationDestination(
            icon: Icon(Icons.route_outlined),
            label: 'Trips',
          ),
          NavigationDestination(
            icon: Icon(Icons.wallet_outlined),
            label: 'Earnings',
          ),
          NavigationDestination(
            icon: Icon(Icons.person_outline),
            label: 'Profile',
          ),
        ],
      ),
    );
  }
}

class _RideStat extends StatelessWidget {
  const _RideStat({required this.value, required this.label});
  final String value, label;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(12),
    decoration: _card(),
    child: Column(
      children: [
        Text(
          value,
          style: const TextStyle(fontWeight: FontWeight.w900, fontSize: 14),
        ),
        const SizedBox(height: 4),
        Text(
          label,
          textAlign: TextAlign.center,
          style: const TextStyle(color: FajiColors.textSecondary, fontSize: 10),
        ),
      ],
    ),
  );
}

class _Bar extends StatelessWidget {
  const _Bar({required this.height, required this.label});
  final double height;
  final String label;
  @override
  Widget build(BuildContext context) => Expanded(
    child: Column(
      mainAxisAlignment: MainAxisAlignment.end,
      children: [
        Container(
          height: height,
          margin: const EdgeInsets.symmetric(horizontal: 4),
          decoration: BoxDecoration(
            color: FajiColors.primary.withValues(alpha: .7),
            borderRadius: BorderRadius.circular(5),
          ),
        ),
        const SizedBox(height: 5),
        Text(label, style: const TextStyle(fontSize: 10)),
      ],
    ),
  );
}

class _SampleFeedPage extends StatelessWidget {
  const _SampleFeedPage({
    required this.title,
    required this.subtitle,
    required this.icon,
    required this.rows,
  });
  final String title, subtitle;
  final IconData icon;
  final List<(String, String, String, String)> rows;
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(
      title: Text(title),
      backgroundColor: FajiColors.background,
      actions: title == 'Notifications'
          ? [
              IconButton(
                tooltip: 'Settings',
                onPressed: () =>
                    Navigator.of(context)
                        .pushNamed(CustomerDestination.settings),
                icon: const Icon(Icons.settings_outlined),
              ),
            ]
          : null,
    ),
    body: DiscoveryDemoConfiguration.development.isEnabled
        ? ListView(
            padding: const EdgeInsets.all(18),
            children: [
              Text(
                subtitle,
                style: const TextStyle(color: FajiColors.textSecondary),
              ),
              const SizedBox(height: 14),
              const _DemoDisclosure(),
              for (final period in const ['Today', 'Yesterday', 'Earlier']) ...[
                if (rows.any((row) => row.$1 == period))
                  Padding(
                    padding: const EdgeInsets.only(top: 10, bottom: 8),
                    child: Text(
                      period.toUpperCase(),
                      style: const TextStyle(
                        color: FajiColors.textSecondary,
                        fontSize: 11,
                        fontWeight: FontWeight.w700,
                        letterSpacing: 1,
                      ),
                    ),
                  ),
                for (final row in rows.where((row) => row.$1 == period))
                  Container(
                    margin: const EdgeInsets.only(bottom: 10),
                    padding: const EdgeInsets.all(15),
                    decoration: _card(),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Icon(icon, color: FajiColors.primary),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Row(
                                children: [
                                  Expanded(
                                    child: Text(
                                      row.$2,
                                      style: const TextStyle(
                                        fontWeight: FontWeight.w600,
                                      ),
                                    ),
                                  ),
                                  Text(
                                    row.$4,
                                    style: const TextStyle(
                                      color: FajiColors.textSecondary,
                                      fontSize: 10,
                                    ),
                                  ),
                                ],
                              ),
                              const SizedBox(height: 5),
                              Text(
                                row.$3,
                                style: const TextStyle(
                                  color: FajiColors.textSecondary,
                                  fontSize: 12,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
              ],
            ],
          )
        : const _Unavailable(title: 'This feed is not available'),
  );
}

class _OffersPage extends StatelessWidget {
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(
      title: const Text('Offers & Promos'),
      backgroundColor: FajiColors.background,
    ),
    body: DiscoveryDemoConfiguration.development.isEnabled
        ? ListView(
            padding: const EdgeInsets.all(18),
            children: [
              const Text(
                'Special offers for your next experience',
                style: TextStyle(color: FajiColors.textSecondary),
              ),
              const SizedBox(height: 12),
              const _DemoDisclosure(),
              for (final offer in const [
                (
                  '10% OFF',
                  'Get 10% Off on Date Bookings',
                  'DATE10',
                  'Book any restaurant or venue for a date and get 10% off your total bill.',
                  'Expires Aug 31, 2026',
                ),
                (
                  '15% OFF',
                  'Weekend Special on All Events',
                  'EVENT15',
                  'Attend any event on the weekend and enjoy 15% off.',
                  'Expires Sep 7, 2026',
                ),
                (
                  '₦2,000 OFF',
                  'Flat ₦2,000 Off on Park Bookings',
                  'PARK2000',
                  'Book a park visit and save ₦2,000.',
                  'Expires Aug 15, 2026',
                ),
                (
                  '20% OFF',
                  'First Booking Discount',
                  'NEWFAJIFY',
                  'Get 20% off your first reservation.',
                  'One-time use',
                ),
              ])
                Container(
                  margin: const EdgeInsets.only(bottom: 12),
                  padding: const EdgeInsets.all(18),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                    border: Border.all(color: FajiColors.border),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        width: double.infinity,
                        padding: const EdgeInsets.all(16),
                        decoration: BoxDecoration(
                          color: FajiColors.primary,
                          borderRadius: BorderRadius.circular(12),
                        ),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              offer.$1,
                              style: const TextStyle(
                                color: Colors.white,
                                fontSize: 25,
                                fontWeight: FontWeight.w900,
                              ),
                            ),
                            const SizedBox(height: 4),
                            Text(
                              offer.$2,
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                      ),
                      const SizedBox(height: 12),
                      Text(
                        offer.$4,
                        style: const TextStyle(
                          color: FajiColors.textSecondary,
                          height: 1.5,
                        ),
                      ),
                      const SizedBox(height: 10),
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              offer.$3,
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                                letterSpacing: 1,
                              ),
                            ),
                          ),
                          TextButton(
                            onPressed: () async {
                              await Clipboard.setData(
                                ClipboardData(text: offer.$3),
                              );
                              if (context.mounted) {
                                ScaffoldMessenger.of(context).showSnackBar(
                                  const SnackBar(
                                    content: Text(
                                      'Preview code copied. It cannot be applied to checkout.',
                                    ),
                                  ),
                                );
                              }
                            },
                            child: const Text('Copy'),
                          ),
                        ],
                      ),
                      Text(
                        offer.$5,
                        style: const TextStyle(
                          fontSize: 11,
                          color: FajiColors.textSecondary,
                        ),
                      ),
                    ],
                  ),
                ),
            ],
          )
        : const _Unavailable(title: 'Offers are unavailable'),
  );
}

class _InvitePage extends StatelessWidget {
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(
      title: const Text('Invite Friends'),
      backgroundColor: FajiColors.background,
    ),
    body: ListView(
      padding: const EdgeInsets.all(22),
      children: [
        const SizedBox(height: 18),
        const Icon(
          Icons.group_add_outlined,
          size: 72,
          color: FajiColors.primary,
        ),
        const SizedBox(height: 16),
        const Text(
          'Invite Friends, Earn Rewards',
          textAlign: TextAlign.center,
          style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 10),
        const Text(
          'Share great experiences with people you care about.',
          textAlign: TextAlign.center,
          style: TextStyle(color: FajiColors.textSecondary),
        ),
        const SizedBox(height: 24),
        if (!DiscoveryDemoConfiguration.development.isEnabled)
          const _UnavailableInline(
            message: 'Referral programme is not connected.',
          ),
        if (DiscoveryDemoConfiguration.development.isEnabled) ...[
          const _DemoDisclosure(),
          const SizedBox(height: 12),
          Container(
            padding: const EdgeInsets.all(16),
            decoration: _card(),
            child: Row(
              children: [
                const Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        'Your Referral Code',
                        style: TextStyle(
                          fontSize: 11,
                          color: FajiColors.textSecondary,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                      SizedBox(height: 8),
                      Text(
                        'LOVE1234',
                        style: TextStyle(
                          fontSize: 24,
                          fontWeight: FontWeight.w900,
                          letterSpacing: 2,
                        ),
                      ),
                    ],
                  ),
                ),
                TextButton(
                  onPressed: () async {
                    await Clipboard.setData(
                      const ClipboardData(text: 'LOVE1234'),
                    );
                    if (context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text(
                            'Sample referral code copied; referrals are not active.',
                          ),
                        ),
                      );
                    }
                  },
                  child: const Text('Copy'),
                ),
              ],
            ),
          ),
          const SizedBox(height: 14),
          const Text(
            'Sample stats only · Friends invited: 3 · Credits: ₦6,000',
            textAlign: TextAlign.center,
            style: TextStyle(color: FajiColors.textSecondary, fontSize: 12),
          ),
        ],
      ],
    ),
  );
}

class _HelpPage extends StatefulWidget {
  @override
  State<_HelpPage> createState() => _HelpPageState();
}

class _HelpPageState extends State<_HelpPage> {
  String query = '';
  final topics = const [
    (
      'How to make a booking',
      'Step-by-step guide to reserving tables, events and venues',
      Icons.calendar_month_outlined,
    ),
    (
      'Payment & Refunds',
      'Accepted payment methods, refund timelines and policies',
      Icons.credit_card_outlined,
    ),
    (
      'Cancellations',
      'How to cancel a booking and understand our cancellation policy',
      Icons.more_horiz,
    ),
    (
      'How to use promo codes',
      'Apply discount codes and check their validity',
      Icons.sell_outlined,
    ),
    (
      'Account & Profile',
      'Edit your profile, change email, password and preferences',
      Icons.person_outline,
    ),
    (
      'Other Questions',
      'Browse all FAQs or ask us anything',
      Icons.chat_bubble_outline,
    ),
  ];
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(
      title: const Text('Help & Support'),
      backgroundColor: FajiColors.background,
    ),
    body: ListView(
      padding: const EdgeInsets.all(18),
      children: [
        const Text(
          'How can we help you?',
          style: TextStyle(fontSize: 21, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 14),
        TextField(
          onChanged: (v) => setState(() => query = v),
          decoration: const InputDecoration(
            hintText: 'Search for help',
            prefixIcon: Icon(Icons.search),
          ),
        ),
        const SizedBox(height: 20),
        const Text(
          'Popular topics',
          style: TextStyle(fontSize: 17, fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 8),
        for (final topic in topics.where(
          (t) => t.$1.toLowerCase().contains(query.toLowerCase()),
        ))
          Container(
            margin: const EdgeInsets.only(bottom: 10),
            decoration: _card(),
            child: ListTile(
              leading: CircleAvatar(
                backgroundColor: FajiColors.decorativeRed,
                child: Icon(topic.$3, color: FajiColors.primary, size: 20),
              ),
              title: Text(
                topic.$1,
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w600,
                ),
              ),
              subtitle: Text(
                topic.$2,
                style: const TextStyle(
                  fontSize: 12,
                  color: FajiColors.textSecondary,
                ),
              ),
              trailing: const Icon(Icons.chevron_right),
              onTap: () => ScaffoldMessenger.of(context).showSnackBar(
                const SnackBar(
                  content: Text('Help article service is not connected yet.'),
                ),
              ),
            ),
          ),
        const SizedBox(height: 16),
        FilledButton.icon(
          onPressed: () => ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(content: Text('Live support is not connected yet.')),
          ),
          icon: const Icon(Icons.chat_bubble_outline),
          label: const Text('Chat with us'),
        ),
      ],
    ),
  );
}

class _BrowsePlanCard extends StatelessWidget {
  const _BrowsePlanCard({
    required this.plan,
    required this.guests,
    required this.selected,
    required this.onGuests,
    required this.onSelect,
  });
  final DemoBrowsePlanPresentation plan;
  final String guests;
  final bool selected;
  final ValueChanged<String> onGuests;
  final VoidCallback onSelect;
  static const peopleOptions = [
    '1 person',
    '2 people',
    '3–4 people',
    '5–6 people',
    '7–10 people',
    '10+ people',
  ];
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 16),
    clipBehavior: Clip.antiAlias,
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(20),
      border: Border.all(
        color: selected ? FajiColors.primary : FajiColors.border,
        width: selected ? 2 : 1,
      ),
    ),
    child: SizedBox(
      height: 175,
      child: Row(
        children: [
          SizedBox(
            width: 130,
            height: double.infinity,
            child: Image.asset(
              plan.imageAsset,
              fit: BoxFit.cover,
              errorBuilder: (_, _, _) => const _HeroFallback(),
            ),
          ),
          Expanded(
            child: Padding(
              padding: const EdgeInsets.all(12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    plan.name,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                      fontSize: 14,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        for (final line in plan.inclusions.take(4))
                          Padding(
                            padding: const EdgeInsets.only(bottom: 2),
                            child: Text(
                              '· $line',
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 10,
                                color: FajiColors.textSecondary,
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                  Row(
                    children: [
                      Expanded(
                        child: DropdownButtonHideUnderline(
                          child: DropdownButton<String>(
                            isExpanded: true,
                            value: peopleOptions.contains(guests)
                                ? guests
                                : '2 people',
                            items: peopleOptions
                                .map(
                                  (item) => DropdownMenuItem(
                                    value: item,
                                    child: Text(
                                      item,
                                      style: const TextStyle(fontSize: 10),
                                    ),
                                  ),
                                )
                                .toList(),
                            onChanged: (value) {
                              if (value != null) onGuests(value);
                            },
                          ),
                        ),
                      ),
                      const SizedBox(width: 6),
                      Flexible(
                        child: Text(
                          _money(plan.priceNaira),
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            color: FajiColors.primary,
                            fontSize: 13,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                      ),
                    ],
                  ),
                  SizedBox(
                    height: 34,
                    width: double.infinity,
                    child: FilledButton(
                      onPressed: onSelect,
                      style: FilledButton.styleFrom(
                        padding: EdgeInsets.zero,
                        shape: const StadiumBorder(),
                      ),
                      child: Text(
                        selected ? 'Selected' : 'Book Now',
                        style: const TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w800,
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
    ),
  );
  String _money(int amount) =>
      '₦${amount.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (match) => ',')}';
}

class _DemoDisclosure extends StatelessWidget {
  const _DemoDisclosure();
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.symmetric(vertical: 10),
    padding: const EdgeInsets.all(10),
    decoration: BoxDecoration(
      color: const Color(0xFFFFF5E5),
      borderRadius: BorderRadius.circular(10),
    ),
    child: const Text(
      'DEVELOPMENT PREVIEW · Sample content only. No real booking, payment or notification is created.',
      style: TextStyle(fontSize: 11, color: Color(0xFF805400)),
    ),
  );
}

class _Unavailable extends StatelessWidget {
  const _Unavailable({required this.title});
  final String title;
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(title: Text(title)),
    body: const Center(child: Text('This feature is not available yet.')),
  );
}

class _UnavailableInline extends StatelessWidget {
  const _UnavailableInline({required this.message});
  final String message;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.all(20),
    child: Text(
      message,
      textAlign: TextAlign.center,
      style: const TextStyle(color: FajiColors.textSecondary),
    ),
  );
}

class _SectionTitle extends StatelessWidget {
  const _SectionTitle(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 20, bottom: 8),
    child: Text(
      text,
      style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 17),
    ),
  );
}

class _CircleButton extends StatelessWidget {
  const _CircleButton({required this.icon, required this.onTap});
  final IconData icon;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Material(
    color: Colors.white,
    borderRadius: BorderRadius.circular(22),
    child: IconButton(onPressed: onTap, icon: Icon(icon, size: 20)),
  );
}

class _TicketPriceBadge extends StatelessWidget {
  const _TicketPriceBadge();
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 7),
    decoration: BoxDecoration(
      color: FajiColors.primary,
      borderRadius: BorderRadius.circular(999),
    ),
    child: const Text(
      '€35 / person',
      style: TextStyle(
        color: Colors.white,
        fontSize: 13,
        fontWeight: FontWeight.w700,
      ),
    ),
  );
}

class _HeroFallback extends StatelessWidget {
  const _HeroFallback();
  @override
  Widget build(BuildContext context) => const ColoredBox(
    color: Color(0xFF3B2430),
    child: Center(child: Icon(Icons.event, size: 60, color: Colors.white70)),
  );
}

BoxDecoration _card() => BoxDecoration(
  color: Colors.white,
  borderRadius: BorderRadius.circular(16),
  border: Border.all(color: FajiColors.border),
);
String _month(int m) => const [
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
][m - 1];
String _time(DateTime d) =>
    '${d.hour % 12 == 0 ? 12 : d.hour % 12}:${d.minute.toString().padLeft(2, '0')} ${d.hour >= 12 ? 'PM' : 'AM'}';

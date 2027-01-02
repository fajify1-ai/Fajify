import 'package:flutter/material.dart';

import '../../../home/presentation/widgets/cinema_booking_sheet.dart';

/// Figma checkout presentation. Payment controls are visual only; this widget
/// never collects card details or calls a payment provider.
class CheckoutScreen extends StatefulWidget {
  const CheckoutScreen({
    super.key,
    required this.totalNaira,
    required this.onBack,
    required this.onPreviewConfirmation,
    this.bookingDate,
    this.bookingTime,
    this.guests,
    this.merchantName = 'Shiro Restaurant',
    this.locationLabel = 'Victoria Island, Lagos',
    this.imageAsset = 'assets/home_images/photo-1559339352-11d035aa65de.jpg',
    this.demoMenu = const [],
    this.perGuestNaira,
    this.bookingItemLabel,
    this.demoPreviewEnabled = true,
    this.cinemaReview = false,
    this.cinemaPackage = false,
    this.nokReview = false,
    this.skyReview = false,
    this.shiroReview = false,
    this.landmarkReview = false,
    this.parkReview = false,
    this.hardRockReview = false,
    this.silverbirdReview = false,
    this.ilasheReview = false,
    this.clubReview = false,
    this.deliveryReview = false,
    this.deliveryAddress,
    this.deliveryLines = const {},
    this.deliveryFeeNaira = 0,
    this.previewBaseDiscountNaira = 0,
    this.initialMenuQuantities = const {},
  });
  final int totalNaira;
  final int? perGuestNaira;
  final String? bookingItemLabel;
  final VoidCallback onBack;
  final ValueChanged<CheckoutPreviewSelection> onPreviewConfirmation;
  final DateTime? bookingDate;
  final String? bookingTime;
  final int? guests;
  final String merchantName;
  final String locationLabel;
  final String imageAsset;
  final List<CheckoutDemoItem> demoMenu;
  final bool demoPreviewEnabled;
  final bool cinemaReview;
  final bool cinemaPackage;
  final bool nokReview;
  final bool skyReview;
  final bool shiroReview;
  final bool landmarkReview;
  final bool parkReview;
  final bool hardRockReview;
  final bool silverbirdReview;
  final bool ilasheReview;
  final bool clubReview;
  final bool deliveryReview;
  final String? deliveryAddress;
  final Map<String, int> deliveryLines;
  final int deliveryFeeNaira;
  final int previewBaseDiscountNaira;
  final Map<String, int> initialMenuQuantities;
  @override
  State<CheckoutScreen> createState() => _CheckoutScreenState();
}

class CheckoutDemoItem {
  const CheckoutDemoItem({
    required this.name,
    required this.priceNaira,
    this.description = '',
    this.emoji = '🍽️',
    this.imageAsset,
  });
  final String name;
  final int priceNaira;
  final String description;
  final String emoji;
  final String? imageAsset;
}

class CheckoutPreviewSelection {
  const CheckoutPreviewSelection({
    required this.date,
    required this.time,
    required this.guests,
    required this.totalNaira,
    required this.menuQuantities,
    this.rideSummary,
  });
  final DateTime date;
  final String time;
  final int guests;
  final int totalNaira;
  final Map<String, int> menuQuantities;
  final String? rideSummary;
}

class _CheckoutScreenState extends State<CheckoutScreen> {
  static const _red = Color(0xfffa3f38);
  bool get _figmaReview =>
      widget.cinemaReview ||
      widget.nokReview ||
      widget.skyReview ||
      widget.shiroReview ||
      widget.landmarkReview ||
      widget.parkReview ||
      widget.hardRockReview ||
      widget.silverbirdReview ||
      widget.ilasheReview ||
      widget.clubReview ||
      widget.deliveryReview;
  bool _nokOffer = false;
  late String _payment = _figmaReview ? '' : 'card';
  late int _guests = (widget.guests ?? 2).clamp(1, 20);
  late DateTime _bookingDate = widget.bookingDate ?? DateTime(2025, 9, 9);
  late String _bookingTime = widget.bookingTime ?? '06:00 PM';
  String _rideState = 'offer';
  String _provider = 'Uber';
  String _car = 'Comfort';
  bool _savedAddress = true;
  String _selectedSavedAddress = 'Home';
  String _newPickup = '';
  final TextEditingController _pickupController = TextEditingController();
  final Map<String, int> _menuQuantities = {};
  static const _carNames = ['Economy', 'Comfort', 'Premium'];
  static const _carPrices = [6500, 8500, 14000];
  static const _savedAddresses = {
    'Home': '14/16 Kularu St, Eko Atlantic, Lagos',
    'Work': '3 Idowu Taylor St, Victoria Island, Lagos',
  };
  static const _prototypeMenus = <String, List<CheckoutDemoItem>>{
    'Shiro Lagos': [
      CheckoutDemoItem(
        name: 'Wagyu Beef Tenderloin',
        description: 'Premium cut, seared to perfection',
        priceNaira: 35000,
        emoji: '🥩',
      ),
      CheckoutDemoItem(
        name: 'Grilled Lobster',
        description: 'Fresh Atlantic lobster, garlic butter',
        priceNaira: 45000,
        emoji: '🦞',
      ),
      CheckoutDemoItem(
        name: 'Truffle Pasta',
        description: 'House-made tagliatelle, black truffle',
        priceNaira: 28000,
        emoji: '🍝',
      ),
      CheckoutDemoItem(
        name: 'Tuna Tartare',
        description: 'Sashimi-grade tuna, avocado',
        priceNaira: 18000,
        emoji: '🐟',
      ),
      CheckoutDemoItem(
        name: 'Chocolate Fondant',
        description: 'Warm dark chocolate, vanilla ice cream',
        priceNaira: 12000,
        emoji: '🍫',
      ),
    ],
    'Shiro Restaurant': [
      CheckoutDemoItem(
        name: 'Wagyu Beef Tenderloin',
        description: 'Premium cut, seared to perfection',
        priceNaira: 35000,
        emoji: '🥩',
      ),
      CheckoutDemoItem(
        name: 'Grilled Lobster',
        description: 'Fresh Atlantic lobster, garlic butter',
        priceNaira: 45000,
        emoji: '🦞',
      ),
      CheckoutDemoItem(
        name: 'Truffle Pasta',
        description: 'House-made tagliatelle, black truffle',
        priceNaira: 28000,
        emoji: '🍝',
      ),
      CheckoutDemoItem(
        name: 'Tuna Tartare',
        description: 'Sashimi-grade tuna, avocado',
        priceNaira: 18000,
        emoji: '🐟',
      ),
      CheckoutDemoItem(
        name: 'Chocolate Fondant',
        description: 'Warm dark chocolate, vanilla ice cream',
        priceNaira: 12000,
        emoji: '🍫',
      ),
    ],
    'Landmark Beach': [
      CheckoutDemoItem(
        name: 'Chilled Coconut',
        description: 'Fresh coconut served chilled at the beach',
        priceNaira: 3500,
        emoji: '🥥',
      ),
      CheckoutDemoItem(
        name: 'Beach BBQ Platter',
        description: 'Grilled meats, pepper sauce, plantain',
        priceNaira: 18000,
        emoji: '🍖',
      ),
      CheckoutDemoItem(
        name: 'Tropical Cocktail',
        description: 'Mango, passionfruit, coconut rum',
        priceNaira: 7500,
        emoji: '🍹',
      ),
    ],
    'Filmhouse Cinemas': [
      CheckoutDemoItem(
        name: 'Large Popcorn',
        description: 'Buttered or caramel',
        priceNaira: 3500,
        emoji: '🍿',
        imageAsset: 'assets/home_images/photo-1585647347483-22b66260dfff.jpg',
      ),
      CheckoutDemoItem(
        name: 'Combo Meal',
        description: 'Popcorn + nachos + 2 drinks',
        priceNaira: 8500,
        emoji: '🥤',
        imageAsset: 'assets/home_images/photo-1600891964599-f61ba0e24092.jpg',
      ),
      CheckoutDemoItem(
        name: 'Hot Dog',
        description: 'Classic cinema hot dog, mustard & ketchup',
        priceNaira: 4000,
        emoji: '🌭',
      ),
    ],
    'Nok by Alara': [
      CheckoutDemoItem(
        name: 'Jollof Rice (Premium)',
        description: 'Party jollof, assorted proteins',
        priceNaira: 12000,
        emoji: '🍛',
      ),
      CheckoutDemoItem(
        name: 'Oxtail Pepper Soup',
        description: 'Rich palm oil broth, uziza leaves',
        priceNaira: 15000,
        emoji: '🍲',
      ),
      CheckoutDemoItem(
        name: 'Signature Cocktail',
        description: 'House specialty — ask your server',
        priceNaira: 9000,
        emoji: '🍸',
      ),
    ],
    'Hard Rock Cafe': [
      CheckoutDemoItem(
        name: 'Classic Cheeseburger',
        description: 'Angus beef, cheddar, special sauce',
        priceNaira: 9500,
        emoji: '🍔',
      ),
      CheckoutDemoItem(
        name: 'Signature Cocktail',
        description: 'Rock & Roll mojito or Old Fashioned',
        priceNaira: 8000,
        emoji: '🍸',
      ),
      CheckoutDemoItem(
        name: 'Loaded Nachos',
        description: 'Jalapeño, cheese sauce, guacamole',
        priceNaira: 7000,
        emoji: '🌮',
      ),
    ],
    'The Island Club': [
      CheckoutDemoItem(
        name: 'Bottle of Hennessy',
        description: 'VS Cognac 700ml, mixers included',
        priceNaira: 55000,
        emoji: '🥃',
      ),
      CheckoutDemoItem(
        name: 'Champagne (Moët)',
        description: 'Moët Impérial 750ml',
        priceNaira: 75000,
        emoji: '🍾',
      ),
      CheckoutDemoItem(
        name: 'VIP Snack Platter',
        description: 'Finger foods, wings, spring rolls',
        priceNaira: 18000,
        emoji: '🍗',
      ),
    ],
    'Sky Bar Lagos': [
      CheckoutDemoItem(
        name: 'Welcome Cocktail',
        description: 'House signature, passionfruit & gin',
        priceNaira: 8500,
        emoji: '🍹',
      ),
    ],
  };

  List<CheckoutDemoItem> get _demoMenu => widget.deliveryReview
      ? const []
      : widget.demoMenu.isNotEmpty
      ? widget.demoMenu
      : (_prototypeMenus[widget.merchantName] ?? const []);

  int get _menuTotal => _demoMenu.fold<int>(
    0,
    (sum, item) => sum + item.priceNaira * (_menuQuantities[item.name] ?? 0),
  );

  int get _reservationTotal => widget.perGuestNaira == null
      ? widget.totalNaira
      : widget.perGuestNaira! * _guests;
  int get _rideTotal => _figmaReview && _rideState == 'preview'
      ? _carPrices[_carNames.indexOf(_car)]
      : 0;
  int get _discount => widget.nokReview && _nokOffer
      ? _reservationTotal ~/ 2
      : widget.previewBaseDiscountNaira;
  int get _total => _reservationTotal + _menuTotal + _rideTotal - _discount;
  String _displayAmount(int amount) =>
      widget.perGuestNaira == null && !_figmaReview
      ? '$amount'
      : '$amount'.replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',');

  String get _currentPickup =>
      _savedAddress ? _savedAddresses[_selectedSavedAddress]! : _newPickup;

  @override
  void initState() {
    super.initState();
    for (final item in _demoMenu) {
      _menuQuantities[item.name] = widget.initialMenuQuantities[item.name] ?? 0;
    }
  }

  Future<void> _editDateTime() async {
    if (_figmaReview) {
      final selection = await showModalBottomSheet<CinemaBookingSelection>(
        context: context,
        isScrollControlled: true,
        backgroundColor: Colors.transparent,
        builder: (_) => CinemaBookingSheet(
          title:
              widget.shiroReview ||
                  widget.landmarkReview ||
                  widget.parkReview ||
                  widget.hardRockReview ||
                  widget.silverbirdReview ||
                  widget.ilasheReview ||
                  widget.clubReview
              ? widget.merchantName
              : widget.skyReview
              ? 'Sky Bar Lagos'
              : widget.nokReview
              ? 'Nok by Alara'
              : (widget.bookingItemLabel ?? 'Cinema tickets'),
          restaurant: widget.nokReview || widget.shiroReview,
          bar: widget.skyReview || widget.hardRockReview,
          park: widget.parkReview,
          beach: widget.landmarkReview || widget.ilasheReview,
          club: widget.clubReview,
        ),
      );
      if (!mounted || selection == null) return;
      setState(() {
        _bookingDate = selection.date;
        _bookingTime = selection.time;
      });
      return;
    }
    final date = await showDatePicker(
      context: context,
      initialDate: _bookingDate,
      firstDate: DateTime(2020),
      lastDate: DateTime(2035),
      helpText: 'Choose reservation date',
    );
    if (!mounted || date == null) return;
    final time = await showModalBottomSheet<String>(
      context: context,
      builder: (sheetContext) => SafeArea(
        child: ListView(
          shrinkWrap: true,
          children: [
            const ListTile(title: Text('Choose a time')),
            for (final slot in const [
              '10:00 AM',
              '11:00 AM',
              '12:00 PM',
              '01:00 PM',
              '02:00 PM',
              '03:00 PM',
              '04:00 PM',
              '05:00 PM',
              '06:00 PM',
              '07:00 PM',
              '08:00 PM',
              '09:00 PM',
              '10:00 PM',
            ])
              ListTile(
                title: Text(slot),
                trailing: slot == _bookingTime ? const Icon(Icons.check) : null,
                onTap: () => Navigator.pop(sheetContext, slot),
              ),
          ],
        ),
      ),
    );
    if (!mounted || time == null) return;
    setState(() {
      _bookingDate = date;
      _bookingTime = time;
    });
  }

  Future<void> _showNewCardNotice() async {
    await showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Card setup unavailable'),
        content: const Text(
          'This is a demonstration checkout. Card number, expiry, security code, and payment details are not collected.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Got it'),
          ),
        ],
      ),
    );
  }

  @override
  void dispose() {
    _pickupController.dispose();
    super.dispose();
  }

  Widget _ridePanel() {
    if (_figmaReview && _rideState == 'offer') {
      return ClipRRect(
        borderRadius: BorderRadius.circular(20),
        child: Stack(
          children: [
            Positioned.fill(
              child: Image.asset(
                'assets/home_images/photo-1494976388531-d1058494cdd8.jpg',
                fit: BoxFit.cover,
              ),
            ),
            Positioned.fill(
              child: ColoredBox(
                color: const Color(0xff050f23).withValues(alpha: .82),
              ),
            ),
            Padding(
              padding: const EdgeInsets.all(18),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    '🚗  ADD-ON',
                    style: TextStyle(
                      color: Colors.white70,
                      fontSize: 12,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 8),
                  const Text(
                    'Need a ride to the venue?',
                    style: TextStyle(
                      color: Colors.white,
                      fontSize: 16,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                  const SizedBox(height: 5),
                  const Text(
                    'Preview transport · from ₦6,500 round trip',
                    style: TextStyle(color: Colors.white70, fontSize: 12),
                  ),
                  const SizedBox(height: 12),
                  Row(
                    children: [
                      Expanded(
                        child: OutlinedButton(
                          key: const ValueKey('checkout-ride-no-thanks'),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: Colors.white,
                            side: const BorderSide(color: Colors.white54),
                          ),
                          onPressed: () =>
                              setState(() => _rideState = 'declined'),
                          child: const Text('No Thanks'),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: FilledButton(
                          key: const ValueKey('checkout-ride-yes'),
                          style: FilledButton.styleFrom(
                            backgroundColor: _red,
                            foregroundColor: Colors.white,
                          ),
                          onPressed: widget.demoPreviewEnabled
                              ? () => setState(() => _rideState = 'configuring')
                              : null,
                          child: const Text(
                            'Book a Ride',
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
    return _panel(
      Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Transportation',
            style: TextStyle(fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 6),
          const Text(
            'Preview ride choices only. No ride, reservation, or payment will be requested.',
            style: TextStyle(fontSize: 12, color: Colors.black54),
          ),
          const SizedBox(height: 8),
          if (_rideState == 'offer' || _rideState == 'declined')
            Wrap(
              spacing: 8,
              children: [
                OutlinedButton(
                  key: const ValueKey('checkout-ride-no-thanks'),
                  onPressed: () => setState(() => _rideState = 'declined'),
                  child: const Text('No Thanks'),
                ),
                FilledButton(
                  key: const ValueKey('checkout-ride-yes'),
                  onPressed: widget.demoPreviewEnabled
                      ? () => setState(() => _rideState = 'configuring')
                      : null,
                  child: Text(
                    _rideState == 'declined' ? 'Add ride' : 'Yes, Book a Ride',
                  ),
                ),
              ],
            ),
          if (_rideState == 'configuring') ...[
            Align(
              alignment: Alignment.centerRight,
              child: IconButton(
                key: const ValueKey('checkout-ride-close'),
                tooltip: 'Close ride options',
                onPressed: () => setState(() => _rideState = 'declined'),
                icon: const Icon(Icons.close),
              ),
            ),
            const Text(
              'Provider',
              style: TextStyle(fontWeight: FontWeight.w700),
            ),
            SegmentedButton<String>(
              key: const ValueKey('checkout-ride-provider'),
              segments: const [
                ButtonSegment(value: 'Uber', label: Text('Uber')),
                ButtonSegment(value: 'Bolt', label: Text('Bolt')),
              ],
              selected: {_provider},
              onSelectionChanged: (values) =>
                  setState(() => _provider = values.single),
            ),
            const SizedBox(height: 8),
            SegmentedButton<bool>(
              key: const ValueKey('checkout-ride-address-mode'),
              segments: const [
                ButtonSegment(value: true, label: Text('Saved')),
                ButtonSegment(value: false, label: Text('New address')),
              ],
              selected: {_savedAddress},
              onSelectionChanged: (values) =>
                  setState(() => _savedAddress = values.single),
            ),
            if (_savedAddress)
              Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  TextButton(
                    key: const ValueKey('checkout-pickup-open-editor'),
                    onPressed: () => setState(() => _savedAddress = false),
                    child: const Text('Pick up'),
                  ),
                  Wrap(
                    spacing: 8,
                    children: [
                      for (final address in _savedAddresses.entries)
                        ChoiceChip(
                          key: ValueKey('checkout-pickup-${address.key}'),
                          label: Text(address.key),
                          selected: _selectedSavedAddress == address.key,
                          onSelected: (_) => setState(() {
                            _selectedSavedAddress = address.key;
                          }),
                        ),
                    ],
                  ),
                  TextButton(
                    key: const ValueKey('checkout-change-pickup'),
                    onPressed: () => setState(() => _savedAddress = false),
                    child: const Text('Change'),
                  ),
                ],
              )
            else
              TextField(
                key: const ValueKey('checkout-new-pickup'),
                decoration: InputDecoration(
                  labelText: 'Pickup address',
                  suffixIcon: _newPickup.isEmpty
                      ? null
                      : IconButton(
                          key: const ValueKey('checkout-clear-pickup'),
                          tooltip: 'Clear pickup address',
                          onPressed: () => setState(() {
                            _newPickup = '';
                            _pickupController.clear();
                          }),
                          icon: const Icon(Icons.close),
                        ),
                ),
                controller: _pickupController,
                onChanged: (value) => setState(() => _newPickup = value),
              ),
            const SizedBox(height: 8),
            const Text(
              'Car type',
              style: TextStyle(fontWeight: FontWeight.w700),
            ),
            Wrap(
              spacing: 8,
              children: [
                for (var i = 0; i < _carNames.length; i++)
                  ChoiceChip(
                    key: ValueKey('checkout-car-${_carNames[i]}'),
                    label: Text('${_carNames[i]} · ₦${_carPrices[i]}'),
                    selected: _car == _carNames[i],
                    onSelected: (_) => setState(() => _car = _carNames[i]),
                  ),
              ],
            ),
            FilledButton.tonal(
              key: const ValueKey('checkout-ride-local-preview'),
              onPressed: _figmaReview && _currentPickup.trim().isEmpty
                  ? null
                  : () => setState(() => _rideState = 'preview'),
              child: const Text('Preview selected ride · no ride requested'),
            ),
          ],
          if (_rideState == 'preview')
            ListTile(
              key: const ValueKey('checkout-ride-summary'),
              contentPadding: EdgeInsets.zero,
              title: Text('$_provider · $_car'),
              subtitle: Text(
                _currentPickup.isEmpty
                    ? 'Pickup address not set'
                    : _currentPickup,
              ),
              trailing: TextButton(
                key: const ValueKey('checkout-ride-edit'),
                onPressed: () => setState(() => _rideState = 'configuring'),
                child: const Text('Edit'),
              ),
            ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: _figmaReview ? _background : const Color(0xfff8f8f8),
    appBar: AppBar(
      centerTitle: _figmaReview,
      leading: IconButton(
        onPressed: widget.onBack,
        icon: const Icon(Icons.chevron_left),
      ),
      title: Text(
        widget.deliveryReview ? 'Delivery Checkout' : 'Book your Reservation',
        style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
      ),
    ),
    body: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(20),
          child: Image.asset(widget.imageAsset, height: 180, fit: BoxFit.cover),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: Text(
                widget.merchantName,
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
              ),
            ),
            if (_figmaReview)
              Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  for (var i = 0; i < 5; i++)
                    const Icon(
                      Icons.star_rounded,
                      size: 12,
                      color: Color(0xffffc107),
                    ),
                  const SizedBox(width: 5),
                  Text(
                    widget.ilasheReview
                        ? '4.9'
                        : widget.clubReview || widget.deliveryReview
                        ? '4.8'
                        : (widget.parkReview || widget.silverbirdReview)
                        ? '4.5'
                        : (widget.skyReview || widget.landmarkReview)
                        ? '4.7'
                        : widget.shiroReview
                        ? '4.8'
                        : widget.nokReview
                        ? '4.9'
                        : '4.6',
                    style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
                  ),
                ],
              )
            else
              const Text(
                '★★★★★ 4.8',
                style: TextStyle(color: Color(0xffffc107), fontSize: 12),
              ),
          ],
        ),
        if (_figmaReview)
          Row(
            children: [
              Icon(Icons.location_on_outlined, size: 14, color: _muted),
              const SizedBox(width: 4),
              Expanded(
                child: Text(
                  widget.locationLabel,
                  style: TextStyle(color: _muted, fontSize: 12),
                ),
              ),
            ],
          )
        else
          Text(
            '📍 ${widget.locationLabel}',
            style: TextStyle(
              color: _figmaReview ? _muted : Colors.black54,
              fontSize: 12,
            ),
          ),
        if ((widget.ilasheReview ||
                widget.clubReview ||
                widget.cinemaReview && !widget.cinemaPackage ||
                widget.landmarkReview ||
                widget.parkReview) &&
            widget.bookingItemLabel != null) ...[
          const SizedBox(height: 6),
          Text(
            widget.bookingItemLabel!,
            style: const TextStyle(
              color: _red,
              fontSize: 13,
              fontWeight: FontWeight.w700,
            ),
          ),
        ],
        const SizedBox(height: 14),
        _panel(
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                "What's Included",
                style: TextStyle(fontWeight: FontWeight.w800),
              ),
              SizedBox(height: 12),
              if (_figmaReview)
                Row(
                  children: [
                    for (final item
                        in (widget.deliveryReview
                            ? const [
                                (Icons.local_pizza_outlined, 'Fresh Pizza'),
                                (Icons.delivery_dining, 'Fast Delivery'),
                                (Icons.celebration_outlined, 'Party Friendly'),
                              ]
                            : widget.ilasheReview
                            ? const [
                                (Icons.beach_access_outlined, 'Beach Access'),
                                (Icons.restaurant_outlined, 'Buffet Included'),
                                (
                                  Icons.sports_volleyball_outlined,
                                  'All Game Activities',
                                ),
                              ]
                            : widget.clubReview
                            ? const [
                                (Icons.chair_alt_outlined, 'Reserved Table'),
                                (Icons.local_bar_outlined, 'Bottle Service'),
                                (Icons.music_note_outlined, 'Live DJ'),
                              ]
                            : widget.parkReview
                            ? const [
                                (Icons.beach_access_outlined, 'Shaded Spot'),
                                (Icons.chair_alt_outlined, 'Table & Chairs'),
                                (Icons.music_note_outlined, 'Live Music'),
                              ]
                            : widget.hardRockReview
                            ? const [
                                (Icons.music_note_outlined, 'Live Music'),
                                (Icons.lunch_dining_outlined, 'Burger Platter'),
                                (Icons.local_bar_outlined, '2 Cocktails'),
                              ]
                            : widget.silverbirdReview && widget.cinemaPackage
                            ? [
                                (
                                  Icons.movie_creation_outlined,
                                  '$_guests Movie Tickets',
                                ),
                                (Icons.local_movies_outlined, 'Popcorn Combo'),
                                (Icons.local_parking_outlined, 'Parking Pass'),
                              ]
                            : widget.shiroReview
                            ? const [
                                (Icons.restaurant_outlined, 'Dinner for 2'),
                                (Icons.local_bar_outlined, 'Welcome Drinks'),
                                (Icons.music_note_outlined, 'Live Music'),
                              ]
                            : widget.landmarkReview
                            ? const [
                                (Icons.beach_access_outlined, 'Beach Access'),
                                (Icons.directions_boat_outlined, 'Boat Ride'),
                                (Icons.local_bar_outlined, 'Cocktails'),
                              ]
                            : widget.skyReview
                            ? const [
                                (
                                  Icons.location_city_outlined,
                                  '360° Skyline View',
                                ),
                                (Icons.local_bar_outlined, 'Welcome Cocktail'),
                                (Icons.chair_alt_outlined, 'Rooftop Table'),
                              ]
                            : widget.nokReview
                            ? const [
                                (Icons.restaurant_outlined, 'Tasting Menu'),
                                (Icons.local_bar_outlined, 'Welcome Drinks'),
                                (Icons.location_city_outlined, 'Rooftop View'),
                              ]
                            : [
                                (
                                  Icons.movie_creation_outlined,
                                  '$_guests Movie Ticket${_guests == 1 ? '' : 's'}',
                                ),
                                (
                                  Icons.local_movies_outlined,
                                  widget.cinemaPackage
                                      ? 'Large Popcorn'
                                      : 'Snacks optional',
                                ),
                                (
                                  Icons.local_drink_outlined,
                                  widget.cinemaPackage
                                      ? 'Drinks included'
                                      : 'Drinks optional',
                                ),
                              ]))
                      Expanded(
                        child: Container(
                          margin: const EdgeInsets.symmetric(horizontal: 3),
                          padding: const EdgeInsets.symmetric(
                            vertical: 12,
                            horizontal: 5,
                          ),
                          decoration: BoxDecoration(
                            color: _background,
                            borderRadius: BorderRadius.circular(12),
                            border: Border.all(color: _border),
                          ),
                          child: Column(
                            children: [
                              Icon(item.$1, color: _red, size: 25),
                              const SizedBox(height: 6),
                              Text(
                                item.$2,
                                textAlign: TextAlign.center,
                                style: const TextStyle(
                                  fontSize: 11,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                            ],
                          ),
                        ),
                      ),
                  ],
                )
              else
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceAround,
                  children: [
                    Text('🍽️\nDining'),
                    Text('🥂\nExperience'),
                    Text('🎟️\nEntry'),
                  ],
                ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        if (!_figmaReview) ...[_bookingPanel(), const SizedBox(height: 12)],
        if (_demoMenu.isNotEmpty) ...[
          const SizedBox(height: 12),
          _panel(
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  _figmaReview
                      ? 'Add to your order'
                      : 'Add to your reservation',
                  style: TextStyle(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 8),
                for (final item in _demoMenu)
                  ListTile(
                    minVerticalPadding: _figmaReview ? 4 : null,
                    horizontalTitleGap: _figmaReview ? 10 : null,
                    contentPadding: EdgeInsets.zero,
                    leading: _figmaReview
                        ? ClipRRect(
                            borderRadius: BorderRadius.circular(12),
                            child: SizedBox(
                              width: 60,
                              height: 60,
                              child: Stack(
                                fit: StackFit.expand,
                                children: [
                                  if (item.imageAsset?.isNotEmpty == true)
                                    Image.asset(
                                      item.imageAsset!,
                                      fit: BoxFit.cover,
                                    )
                                  else
                                    ColoredBox(
                                      color: _background,
                                      child: Center(
                                        child: Icon(
                                          Icons.fastfood_outlined,
                                          color: _muted,
                                          size: 26,
                                        ),
                                      ),
                                    ),
                                  if ((_menuQuantities[item.name] ?? 0) > 0)
                                    ColoredBox(
                                      color: Colors.black45,
                                      child: Center(
                                        child: Text(
                                          '${_menuQuantities[item.name]}',
                                          style: const TextStyle(
                                            color: Colors.white,
                                            fontWeight: FontWeight.w800,
                                          ),
                                        ),
                                      ),
                                    ),
                                ],
                              ),
                            ),
                          )
                        : CircleAvatar(child: Text(item.emoji)),
                    title: Text(
                      item.name,
                      style: _figmaReview
                          ? const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w700,
                            )
                          : null,
                    ),
                    subtitle: _figmaReview
                        ? Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                item.description,
                                maxLines: 2,
                                overflow: TextOverflow.ellipsis,
                                style: TextStyle(fontSize: 11, color: _muted),
                              ),
                              Text(
                                '₦${_displayAmount(item.priceNaira)}',
                                style: const TextStyle(
                                  fontSize: 13,
                                  color: _red,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                            ],
                          )
                        : Text(
                            item.description.isEmpty
                                ? '₦${_displayAmount(item.priceNaira)} each'
                                : '${item.description}\n₦${_displayAmount(item.priceNaira)} each',
                          ),
                    trailing: Row(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        if ((_menuQuantities[item.name] ?? 0) > 0)
                          IconButton(
                            key: ValueKey('checkout-item-remove-${item.name}'),
                            tooltip: 'Remove ${item.name}',
                            onPressed: () => setState(() {
                              final qty = _menuQuantities[item.name] ?? 0;
                              if (qty <= 1) {
                                _menuQuantities[item.name] = 0;
                              } else {
                                _menuQuantities[item.name] = qty - 1;
                              }
                            }),
                            icon: const Icon(Icons.remove_circle_outline),
                          ),
                        if (!_figmaReview)
                          Text('${_menuQuantities[item.name] ?? 0}'),
                        IconButton(
                          key: ValueKey('checkout-item-add-${item.name}'),
                          tooltip: 'Add ${item.name}',
                          onPressed: () => setState(() {
                            _menuQuantities[item.name] =
                                (_menuQuantities[item.name] ?? 0) + 1;
                          }),
                          icon: const Icon(Icons.add_circle_outline),
                        ),
                      ],
                    ),
                  ),
                const Divider(),
                _line('Add-ons', _menuTotal),
              ],
            ),
          ),
        ],
        const SizedBox(height: 12),
        if (widget.deliveryReview) ...[
          _panel(
            Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Text(
                  "Delivery details",
                  style: TextStyle(fontWeight: FontWeight.w800),
                ),
                const SizedBox(height: 8),
                Text(widget.deliveryAddress ?? "Demo delivery address"),
                const Text("ASAP · 30–45 min"),
                const Divider(),
                for (final entry in widget.deliveryLines.entries)
                  Text("${entry.value} × ${entry.key}"),
              ],
            ),
          ),
          const SizedBox(height: 12),
        ] else if (_figmaReview) ...[
          _bookingPanel(),
          const SizedBox(height: 12),
        ] else ...[
          _ridePanel(),
          const SizedBox(height: 12),
        ],
        _panel(
          Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Price Breakdown',
                style: TextStyle(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 10),
              _line(
                widget.deliveryReview
                    ? 'Food subtotal'
                    : widget.bookingItemLabel ?? 'Package / Reservation',
                _reservationTotal -
                    (widget.deliveryReview ? widget.deliveryFeeNaira : 0),
              ),
              if (widget.deliveryReview)
                _line('Delivery fee', widget.deliveryFeeNaira),
              if (_menuTotal > 0) _line('Optional add-ons', _menuTotal),
              if (widget.nokReview) ...[
                CheckboxListTile(
                  contentPadding: EdgeInsets.zero,
                  key: const ValueKey('nok-apply-offer'),
                  value: _nokOffer,
                  activeColor: _red,
                  onChanged: (v) => setState(() => _nokOffer = v ?? false),
                  title: const Text(
                    'FAJIFY50 · 50% off',
                    style: TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
                  ),
                  subtitle: const Text(
                    'Illustrative discount on reservation only; not redeemable.',
                    style: TextStyle(fontSize: 11),
                  ),
                ),
                if (_discount > 0) _line('Demo discount', -_discount),
              ],
              if (widget.previewBaseDiscountNaira > 0)
                _line('Discount preview', -widget.previewBaseDiscountNaira),
              if (_rideTotal > 0) _line('Transportation ($_car)', _rideTotal),
              const Divider(),
              _line('Total', _total, strong: true),
            ],
          ),
        ),
        const SizedBox(height: 12),
        if (_figmaReview && !widget.deliveryReview) ...[
          _ridePanel(),
          const SizedBox(height: 12),
        ],
        if (_figmaReview)
          _cinemaPayment()
        else
          _panel(
            RadioGroup<String>(
              groupValue: _payment,
              onChanged: (value) =>
                  setState(() => _payment = value ?? _payment),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'Payment Method',
                    style: TextStyle(fontWeight: FontWeight.w800),
                  ),
                  for (final option in const [
                    ('card', 'Credit / Debit Card', 'Visa · Mastercard'),
                    ('transfer', 'Bank Transfer', 'Secure bank transfer'),
                    ('wallet', 'Fajify Wallet', 'Balance payment'),
                  ])
                    RadioListTile<String>(
                      contentPadding: EdgeInsets.zero,
                      activeColor: _red,
                      value: option.$1,
                      title: Text(option.$2),
                      subtitle: Text(
                        option.$3,
                        style: const TextStyle(fontSize: 12),
                      ),
                    ),
                ],
              ),
            ),
          ),
        const SizedBox(height: 8),
        if (!_figmaReview)
          OutlinedButton.icon(
            key: const ValueKey('checkout-new-card'),
            onPressed: widget.demoPreviewEnabled ? _showNewCardNotice : null,
            icon: const Icon(Icons.add_card),
            label: const Text('Add a new card'),
          ),
        const SizedBox(height: 10),
        Container(
          padding: const EdgeInsets.all(12),
          decoration: BoxDecoration(
            color:
                _figmaReview && Theme.of(context).brightness == Brightness.dark
                ? const Color(0xff2a1010)
                : const Color(0xfffff5f5),
            borderRadius: BorderRadius.circular(14),
            border: Border.all(color: const Color(0xffffd6d4)),
          ),
          child: const Text(
            'Demonstration checkout. Payment is disabled and no real order, reservation or charge will be created.',
            style: TextStyle(fontSize: 12),
          ),
        ),
        SizedBox(height: _figmaReview ? 20 : 160),
      ],
    ),
    bottomNavigationBar: SafeArea(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_figmaReview && _payment.isEmpty)
              const Padding(
                padding: EdgeInsets.only(bottom: 6),
                child: Text(
                  'Select a demo payment method above to continue',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 11),
                ),
              ),
            FilledButton(
              onPressed:
                  widget.demoPreviewEnabled &&
                      (!_figmaReview || _payment.isNotEmpty)
                  ? () => widget.onPreviewConfirmation(
                      CheckoutPreviewSelection(
                        date: _bookingDate,
                        time: _bookingTime,
                        guests: _guests,
                        totalNaira: _total,
                        menuQuantities: Map.unmodifiable(_menuQuantities),
                        rideSummary: _rideTotal == 0
                            ? null
                            : '$_provider · $_car',
                      ),
                    )
                  : null,
              style: FilledButton.styleFrom(
                backgroundColor: _red,
                padding: const EdgeInsets.all(16),
              ),
              child: Text(
                '${widget.deliveryReview ? 'Preview order' : 'Preview confirmation'} · ₦${_displayAmount(_total)}',
              ),
            ),
          ],
        ),
      ),
    ),
  );
  Widget _cinemaPayment() => _panel(
    Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Payment Method',
          style: TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 6),
        const Text(
          'Preview only · no payment will be taken',
          style: TextStyle(fontSize: 11),
        ),
        for (final (id, digits, label, colors) in [
          (
            'visa',
            '4242',
            'VISA',
            [const Color(0xff1a1a2e), const Color(0xff16213e)],
          ),
          (
            'mastercard',
            '1984',
            'MASTERCARD',
            [const Color(0xff2d1b69), const Color(0xff11998e)],
          ),
        ])
          Padding(
            padding: const EdgeInsets.only(top: 10),
            child: Semantics(
              button: true,
              selected: _payment == id,
              label: 'Select demo $label card ending $digits',
              child: InkWell(
                key: ValueKey('cinema-pay-$id'),
                borderRadius: BorderRadius.circular(16),
                onTap: () => setState(() => _payment = id),
                child: Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    gradient: LinearGradient(colors: colors),
                    borderRadius: BorderRadius.circular(16),
                    border: Border.all(
                      color: _payment == id ? _red : Colors.transparent,
                      width: 2,
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        children: [
                          Expanded(
                            child: Text(
                              label,
                              style: const TextStyle(
                                color: Colors.white,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                          Icon(
                            _payment == id
                                ? Icons.check_circle
                                : Icons.radio_button_unchecked,
                            color: Colors.white,
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      Text(
                        '••••   ••••   ••••   $digits',
                        style: const TextStyle(
                          color: Colors.white,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      const SizedBox(height: 7),
                      const Text(
                        'DEMO CARD · NOT A REAL PAYMENT METHOD',
                        style: TextStyle(color: Colors.white70, fontSize: 10),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ),
        ListTile(
          key: const ValueKey('checkout-new-card'),
          contentPadding: EdgeInsets.zero,
          leading: const Icon(Icons.add_card),
          title: const Text('Add a new card'),
          subtitle: const Text('Visa, Mastercard, Verve'),
          trailing: const Icon(Icons.chevron_right),
          onTap: _showNewCardNotice,
        ),
        const Divider(),
        const Center(
          child: Text('or pay with', style: TextStyle(fontSize: 12)),
        ),
        for (final (id, label, icon) in [
          ('transfer', 'Bank Transfer', Icons.account_balance_outlined),
          ('ussd', 'USSD', Icons.phone_android),
        ])
          ListTile(
            key: ValueKey('cinema-pay-$id'),
            contentPadding: EdgeInsets.zero,
            leading: Icon(icon, color: _red),
            title: Text(label),
            subtitle: const Text('Demo selection only'),
            trailing: Icon(
              _payment == id
                  ? Icons.check_circle
                  : Icons.radio_button_unchecked,
              color: _payment == id ? _red : null,
            ),
            onTap: () => setState(() => _payment = id),
          ),
      ],
    ),
  );

  Widget _bookingPanel() => _panel(
    Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text('Booking Details', style: TextStyle(fontWeight: FontWeight.w800)),
        SizedBox(height: 12),
        if (_figmaReview)
          Row(
            children: [
              Expanded(
                child: _detailCell(
                  Icons.calendar_today_outlined,
                  'Date',
                  _formattedDate(_bookingDate),
                ),
              ),
              Expanded(
                child: _detailCell(Icons.schedule, 'Time', _bookingTime),
              ),
            ],
          )
        else ...[
          Text('Date                         ${_formattedDate(_bookingDate)}'),
          Text('Time                         $_bookingTime'),
        ],
        const SizedBox(height: 8),
        Row(
          children: [
            const Expanded(child: Text('Guests')),
            IconButton(
              key: const ValueKey('checkout-guest-decrement'),
              tooltip: 'Decrease guests',
              onPressed: _guests <= 1 ? null : () => setState(() => _guests--),
              icon: const Icon(Icons.remove_circle_outline),
            ),
            Text('$_guests', key: const ValueKey('checkout-guests')),
            IconButton(
              key: const ValueKey('checkout-guest-increment'),
              tooltip: 'Increase guests',
              onPressed: _guests >= 20 ? null : () => setState(() => _guests++),
              icon: const Icon(Icons.add_circle_outline),
            ),
          ],
        ),
        Align(
          alignment: Alignment.centerRight,
          child: TextButton.icon(
            key: const ValueKey('checkout-edit-date-time'),
            onPressed: widget.demoPreviewEnabled ? _editDateTime : null,
            icon: const Icon(Icons.edit_calendar_outlined, size: 16),
            label: const Text('Edit date & time'),
          ),
        ),
      ],
    ),
  );

  Widget _detailCell(IconData icon, String label, String value) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Row(
        children: [
          Icon(icon, color: _red, size: 14),
          const SizedBox(width: 6),
          Text(label, style: TextStyle(fontSize: 11, color: _muted)),
        ],
      ),
      const SizedBox(height: 4),
      Text(
        value,
        style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
      ),
    ],
  );

  Color get _background => Theme.of(context).brightness == Brightness.dark
      ? const Color(0xff0f0f0f)
      : const Color(0xfff8f8f8);
  Color get _surface => Theme.of(context).brightness == Brightness.dark
      ? const Color(0xff1c1c1c)
      : Colors.white;
  Color get _muted => Theme.of(context).brightness == Brightness.dark
      ? Colors.white70
      : Colors.black54;
  Color get _border => Theme.of(context).brightness == Brightness.dark
      ? const Color(0xff2a2a2a)
      : const Color(0xffeeeeee);
  Widget _panel(Widget child) => Container(
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      color: _figmaReview ? _surface : Colors.white,
      border: Border.all(
        color: _figmaReview ? _border : const Color(0x000ffeee),
      ),
      borderRadius: BorderRadius.circular(18),
    ),
    child: Material(
      color: _figmaReview ? _surface : Colors.white,
      borderRadius: BorderRadius.circular(18),
      child: child,
    ),
  );
  Widget _line(String label, int amount, {bool strong = false}) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 5),
    child: Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Expanded(
          child: Text(
            label,
            style: TextStyle(fontWeight: strong ? FontWeight.w800 : null),
          ),
        ),
        Text(
          '₦${_displayAmount(amount)}',
          textAlign: TextAlign.right,
          style: TextStyle(
            color: strong ? _red : null,
            fontWeight: strong ? FontWeight.w800 : null,
          ),
        ),
      ],
    ),
  );

  static String _formattedDate(DateTime? date) {
    if (date == null) return 'Sep 9, 2025';
    const months = [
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
    return '${months[date.month - 1]} ${date.day}, ${date.year}';
  }
}

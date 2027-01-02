import 'dart:async';

import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';
import '../../../auth/presentation/customer_auth_navigation.dart';
import '../../../customer_app_services.dart';
import '../../../commerce/data/customer_demo_commerce_state.dart';
import '../../../bookings/data/models/customer_reservation.dart';
import '../../../bookings/presentation/screens/customer_reservation_confirmation_screen.dart';
import '../../../cart/application/cart_controller.dart';
import '../../../bookings/data/repositories/customer_reservation_repository.dart';
import '../../data/models/discovery_presentations.dart';
import '../../data/development_discovery_placeholders.dart';

/// Native local journey for prototype selections. It is deliberately isolated
/// from booking, ordering, ticketing, and payment repositories.
class CustomerSelectionHandoffScreen extends StatefulWidget {
  const CustomerSelectionHandoffScreen({
    required this.handoff,
    this.demoConfiguration = DiscoveryDemoConfiguration.development,
    super.key,
  });

  final CustomerSelectionHandoff handoff;
  final DiscoveryDemoConfiguration demoConfiguration;

  @override
  State<CustomerSelectionHandoffScreen> createState() =>
      _CustomerSelectionHandoffScreenState();
}

class _CustomerSelectionHandoffScreenState
    extends State<CustomerSelectionHandoffScreen> {
  int _quantity = 1;
  int _guests = 2;
  DateTime _date = DateTime.now().add(const Duration(days: 1));
  String? _time = '6:00 PM';
  ReservationRequest? _pendingReservation;
  String? _owner;
  bool _busy = false;
  int get _quantityLimit => !handoff.isPlaceholder &&
      handoff.action == CustomerSelectionAction.eventTicket
      ? (handoff.remainingCapacity ?? 1).clamp(1, 50) : 100;
  int get _guestLimit => (handoff.remainingCapacity ?? 1).clamp(1, 10000);
  bool get _sameOwner => _owner != null &&
      CustomerServicesScope.maybeOf(context)?.subject == _owner;

  CustomerSelectionHandoff get handoff => widget.handoff;
  bool get _demoEnabled =>
      handoff.isPlaceholder && widget.demoConfiguration.isEnabled;
  bool get _reservation =>
      handoff.action == CustomerSelectionAction.venueReservation ||
      handoff.action == CustomerSelectionAction.serviceReservation;

  bool get _liveFreeServiceReservation =>
      !handoff.isPlaceholder &&
      handoff.action == CustomerSelectionAction.serviceReservation &&
      handoff.slotId != null &&
      handoff.priceMinor == '0' &&
      DateTime.tryParse(handoff.startsAtRaw ?? handoff.eventStartsAtRaw ?? '') != null &&
      DateTime.tryParse(handoff.endsAtRaw ?? '') != null &&
      _sameOwner;

  bool get _liveProductOrder =>
      !handoff.isPlaceholder &&
      handoff.action == CustomerSelectionAction.productOrder &&
      handoff.offeringId != null &&
      _sameOwner;

  @override
  void initState() {
    super.initState();
    if (!handoff.isPlaceholder && _reservation) {
      _guests = _guests.clamp(1, _guestLimit);
    }
    final start = DateTime.tryParse(handoff.startsAtRaw ?? handoff.eventStartsAtRaw ?? '');
    if (start != null) {
      final local = start.toLocal();
      _date = DateTime(local.year, local.month, local.day);
      _time = _formatTime(local);
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _owner ??= CustomerServicesScope.maybeOf(context)?.subject;
  }

  String get _title => switch (handoff.action) {
    CustomerSelectionAction.venueReservation => 'Book your reservation',
    CustomerSelectionAction.productOrder => 'Add to your order',
    CustomerSelectionAction.serviceReservation => 'Book this service',
    CustomerSelectionAction.eventTicket => 'Get your tickets',
    CustomerSelectionAction.packagePlanning => 'Choose your package',
  };

  String get _action => switch (handoff.action) {
    CustomerSelectionAction.venueReservation => 'Continue to checkout',
    CustomerSelectionAction.productOrder => 'Add to cart',
    CustomerSelectionAction.serviceReservation =>
      _liveFreeServiceReservation ? 'Confirm free reservation' : 'Continue to checkout',
    CustomerSelectionAction.eventTicket => _demoEnabled ? 'Continue to tickets' : 'Ticket checkout unavailable',
    CustomerSelectionAction.packagePlanning => 'Continue with package',
  };

  @override
  Widget build(BuildContext context) {
    if (handoff.isPlaceholder && !_demoEnabled) {
      return const _UnavailableSelectionScreen();
    }
    final parsedPrice = handoff.priceMinor == null
        ? null
        : MoneyPresentation.tryParse(handoff.priceMinor!, handoff.currency!);
    final total = handoff.priceMinor == null
        ? null
        : (BigInt.tryParse(handoff.priceMinor!) ?? BigInt.zero) *
              BigInt.from(_quantity);
    return Scaffold(
      backgroundColor: const Color(0xfff8f8f8),
      body: SafeArea(
        child: Column(
          children: [
            Padding(
              padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
              child: Row(
                children: [
                  _RoundIconButton(
                    icon: Icons.arrow_back_rounded,
                    onPressed: () => Navigator.of(context).maybePop(),
                  ),
                  const SizedBox(width: 14),
                  Expanded(
                    child: Text(
                      _title,
                      style: const TextStyle(
                        fontFamily: FajiTypography.headingFamily,
                        color: Color(0xff202022),
                        fontSize: 20,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Expanded(
              child: ListView(
                padding: const EdgeInsets.fromLTRB(20, 8, 20, 24),
                children: [
                  _SelectionCard(
                    handoff: handoff,
                    price: parsedPrice?.formatted,
                    quantity: _quantity,
                    showQuantity: !_liveFreeServiceReservation,
                    onDecrease: _busy ? null : () => setState(
                      () => _quantity = (_quantity - 1).clamp(1, 100),
                    ),
                    onIncrease: _busy || _quantity >= _quantityLimit
                        ? null : () => setState(() => _quantity++),
                  ),
                  if (_reservation && _demoEnabled) ...[
                    const SizedBox(height: 18),
                    _GuestsCard(
                      guests: _guests,
                      onChange: (value) => setState(() => _guests = value),
                    ),
                    const SizedBox(height: 18),
                    _DateCard(date: _date, onChoose: _chooseDate),
                    const SizedBox(height: 18),
                    _TimeCard(
                      selected: _time,
                      onChoose: (value) => setState(() => _time = value),
                    ),
                  ] else if (_liveFreeServiceReservation) ...[
                    const SizedBox(height: 18),
                    _GuestsCard(
                      guests: _guests,
                      maxGuests: _guestLimit,
                      onChange: _busy || _pendingReservation != null
                          ? null : (value) => setState(() => _guests = value),
                    ),
                    const SizedBox(height: 14),
                    const _InformationCard(
                      title: 'Selected availability',
                      message: 'This time was selected from the venue’s live availability. The server rechecks it when you confirm. No payment is required.',
                    ),
                  ] else if (_reservation) ...[
                    const _InformationCard(
                      title: 'Availability',
                      message: 'Select a published free service and its available time. Paid reservation checkout is not available yet.',
                    ),
                  ] else if (handoff.action ==
                      CustomerSelectionAction.eventTicket) ...[
                    const SizedBox(height: 18),
                    _InformationCard(
                      title: 'Ticket selection',
                      message: _demoEnabled
                        ? 'Choose the number of tickets above. Your selection will stay on this device for this preview.'
                        : '${handoff.remainingCapacity ?? 0} places were available at the most recent server check. The selected quantity and price are for review; ticket payment and issuance are not enabled in this app build.',
                    ),
                  ],
                  const SizedBox(height: 18),
                  _InformationCard(
                    title: 'Your selection',
                    message: _reservation
                        ? '${_date.day}/${_date.month}/${_date.year} · ${_time ?? 'Choose a time'} · $_guests guests'
                        : '$_quantity ${_quantity == 1 ? 'item' : 'items'} · ${handoff.venueName}',
                  ),
                  const SizedBox(height: 100),
                ],
              ),
            ),
            _BottomAction(
              label: _busy ? 'Please wait…' : _action,
              enabled:
                  !_busy &&
                  (_demoEnabled ||
                      _liveFreeServiceReservation ||
                      _liveProductOrder) &&
                  (!_reservation || _time != null),
              onPressed: () => _continue(
                MoneyPresentation.tryParse(
                  total?.toString(),
                  handoff.currency,
                )?.formatted,
              ),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _chooseDate() async {
    final picked = await showDatePicker(
      context: context,
      initialDate: _date,
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 365)),
      builder: (context, child) => Theme(
        data: Theme.of(context).copyWith(
          colorScheme: Theme.of(context).colorScheme
              .copyWith(primary: FajiColors.primary),
        ),
        child: child!,
      ),
    );
    if (picked != null && mounted) setState(() => _date = picked);
  }

  void _continue(String? price) {
    if (_liveProductOrder) {
      unawaited(_runLiveAction(_addLiveProductToCart));
      return;
    }
    if (_liveFreeServiceReservation) {
      unawaited(_runLiveAction(_createLiveFreeReservation));
      return;
    }
    if (handoff.action == CustomerSelectionAction.productOrder) {
      Navigator.of(context).push(
        MaterialPageRoute<void>(
          builder: (_) =>
              _LocalCartScreen(handoff: handoff, initialQuantity: _quantity),
        ),
      );
      return;
    }
    Navigator.of(context).push(
      MaterialPageRoute<void>(
        builder: (_) => _LocalCheckoutScreen(
          handoff: handoff,
          quantity: _quantity,
          guests: _guests,
          selectedDate: _date,
          selectedTime: _time,
          unitPrice: price,
        ),
      ),
    );
  }

  Future<void> _runLiveAction(Future<void> Function() action) async {
    if (_busy || !_sameOwner) return;
    setState(() => _busy = true);
    try {
      await action();
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _addLiveProductToCart() async {
    final services = CustomerServicesScope.maybeOf(context);
    final subject = services?.subject;
    if (services == null || subject == null || subject != _owner) return;
    try {
      if (services.cart.cart == null) {
        await services.cart.load(subject);
      }
      if (!mounted || services.subject != subject ||
          services.cart.subject != subject) {
        return;
      }
      if (services.cart.cart == null ||
          services.cart.state == CartLoadState.saving) {
        _showTransactionError(
          services.cart.errorMessage ?? 'Cart is still loading. Retry shortly.',
        );
        return;
      }
      await services.cart.add(handoff.offeringId!, quantity: _quantity);
      if (!mounted || services.subject != subject) return;
      if (services.cart.errorMessage != null) {
        _showTransactionError(services.cart.errorMessage!);
        return;
      }
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Added to your cart. Server pricing was refreshed.'),
        ),
      );
      Navigator.of(context).pushNamed<void>(CustomerDestination.cart);
    } catch (error) {
      if (mounted) _showTransactionError('$error');
    }
  }

  Future<void> _createLiveFreeReservation() async {
    final services = CustomerServicesScope.maybeOf(context);
    final availabilityId = handoff.slotId;
    if (services == null || availabilityId == null ||
        services.subject == null || services.subject != _owner) {
      return;
    }
    final pending = _pendingReservation;
    if (pending != null) {
      await _submitLiveFreeReservation(services, pending);
      return;
    }
    final name = TextEditingController();
    final accepted = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: const Text('Guest details'),
        content: TextField(
          controller: name,
          autofocus: true,
          maxLength: 120,
          decoration: const InputDecoration(labelText: 'Guest name'),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Confirm reservation'),
          ),
        ],
      ),
    );
    if (accepted != true || !mounted || services.subject != _owner) {
      name.dispose();
      return;
    }
    final guestName = name.text.trim();
    name.dispose();
    if (guestName.isEmpty) {
      _showTransactionError('Enter the guest name to continue.');
      return;
    }
    try {
      final request = ReservationRequest(
        requestKey: 'reservation_${DateTime.now().microsecondsSinceEpoch}',
        availabilityId: availabilityId,
        guests: _guests,
        guestName: guestName,
      );
      _pendingReservation = request;
      await _submitLiveFreeReservation(services, request);
    } catch (error) {
      if (mounted) _showTransactionError('$error');
    }
  }

  Future<void> _submitLiveFreeReservation(
    CustomerAppServices services,
    ReservationRequest request,
  ) async {
    try {
      final record = await services.reservation.create(request);
      if (!mounted || services.subject != _owner) return;
      if (!record.isConfirmed) {
        _showTransactionError('The server did not confirm this reservation.');
        return;
      }
      _pendingReservation = null;
      final owner = _owner;
      unawaited(services.reservation.refreshHistory());
      Navigator.of(context).pushReplacement<void, void>(
        MaterialPageRoute(builder: (_) => AnimatedBuilder(
          animation: services.reservation,
          builder: (confirmationContext, _) {
            if (services.subject != owner) {
              return const Scaffold(body: Center(child: Text('Sign in to view your booking.')));
            }
            return CustomerReservationConfirmationScreen(
              record: record,
              venueName: handoff.venueName,
              selectedTime: '${_date.day}/${_date.month}/${_date.year} · ${_time ?? ""}',
              onBookings: () => Navigator.of(confirmationContext)
                  .pushNamedAndRemoveUntil(CustomerDestination.bookings, (route) => false),
              onRide: () => Navigator.of(confirmationContext)
                  .pushNamed<void>(CustomerDestination.transportation),
              onHome: () => Navigator.of(confirmationContext)
                  .pushNamedAndRemoveUntil(CustomerDestination.home, (route) => false),
            );
          },
        )),
      );
    } catch (error) {
      if (error is ReservationFailure && !error.ambiguous) {
        _pendingReservation = null;
      }
      if (mounted) {
        _showTransactionError(
          error is ReservationFailure && error.ambiguous
              ? 'The result is not known yet. Retry this same reservation to reconcile it.'
              : '$error',
        );
      }
    }
  }

  void _showTransactionError(String message) {
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }
}

class _LocalCartScreen extends StatefulWidget {
  const _LocalCartScreen({
    required this.handoff,
    required this.initialQuantity,
  });
  final CustomerSelectionHandoff handoff;
  final int initialQuantity;

  @override
  State<_LocalCartScreen> createState() => _LocalCartScreenState();
}

class _LocalCartScreenState extends State<_LocalCartScreen> {
  late int _quantity = widget.initialQuantity;
  bool _removed = false;

  @override
  Widget build(BuildContext context) {
    final unit =
        BigInt.tryParse(widget.handoff.priceMinor ?? '') ?? BigInt.zero;
    final total = unit * BigInt.from(_quantity);
    final amount = MoneyPresentation.tryParse(
      total.toString(),
      widget.handoff.currency,
    )?.formatted;
    return Scaffold(
      backgroundColor: const Color(0xfff8f8f8),
      appBar: AppBar(
        backgroundColor: Colors.white,
        foregroundColor: const Color(0xff202022),
        elevation: 0,
        title: const Text('Your Cart'),
      ),
      body: _removed
          ? Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(
                    Icons.shopping_bag_outlined,
                    size: 52,
                    color: Color(0xff999999),
                  ),
                  const SizedBox(height: 12),
                  const Text(
                    'Your cart is empty',
                    style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
                  ),
                  TextButton(
                    onPressed: () => Navigator.of(context).pop(),
                    child: const Text('Continue browsing'),
                  ),
                ],
              ),
            )
          : ListView(
              padding: const EdgeInsets.all(20),
              children: [
                const _PreviewNotice(),
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                  ),
                  child: Row(
                    children: [
                      const CircleAvatar(
                        backgroundColor: Color(0xffffeded),
                        child: Icon(
                          Icons.restaurant,
                          color: FajiColors.primary,
                        ),
                      ),
                      const SizedBox(width: 12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              widget.handoff.offeringName ??
                                  widget.handoff.venueName,
                              style: const TextStyle(
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                            Text(
                              widget.handoff.venueName,
                              style: const TextStyle(
                                color: Color(0xff777777),
                                fontSize: 12,
                              ),
                            ),
                            if (amount != null)
                              Text(
                                amount,
                                style: const TextStyle(
                                  color: FajiColors.primary,
                                  fontWeight: FontWeight.w800,
                                ),
                              ),
                          ],
                        ),
                      ),
                      _QuantityButton(
                        icon: Icons.remove,
                        onPressed: () => setState(
                          () => _quantity = (_quantity - 1).clamp(1, 99),
                        ),
                      ),
                      SizedBox(
                        width: 32,
                        child: Text('$_quantity', textAlign: TextAlign.center),
                      ),
                      _QuantityButton(
                        icon: Icons.add,
                        onPressed: () => setState(() => _quantity++),
                      ),
                      IconButton(
                        tooltip: 'Remove item',
                        onPressed: () => setState(() => _removed = true),
                        icon: const Icon(
                          Icons.delete_outline,
                          color: FajiColors.primary,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 18),
                _InformationCard(
                  title: 'Order summary',
                  message:
                      '$_quantity ${_quantity == 1 ? 'item' : 'items'} · ${widget.handoff.venueName}',
                ),
              ],
            ),
      bottomNavigationBar: _removed
          ? null
          : _BottomAction(
              label: 'Continue to checkout',
              enabled: true,
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => _LocalCheckoutScreen(
                    handoff: widget.handoff,
                    quantity: _quantity,
                    guests: 1,
                    selectedDate: DateTime.now(),
                    selectedTime: null,
                    unitPrice: amount,
                  ),
                ),
              ),
            ),
    );
  }
}

class _LocalCheckoutScreen extends StatelessWidget {
  const _LocalCheckoutScreen({
    required this.handoff,
    required this.quantity,
    required this.guests,
    required this.selectedDate,
    required this.selectedTime,
    required this.unitPrice,
  });

  final CustomerSelectionHandoff handoff;
  final int quantity;
  final int guests;
  final DateTime selectedDate;
  final String? selectedTime;
  final String? unitPrice;

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: const Color(0xfff8f8f8),
    appBar: AppBar(
      backgroundColor: Colors.white,
      foregroundColor: const Color(0xff202022),
      elevation: 0,
      title: const Text('Checkout'),
    ),
    body: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        const _PreviewNotice(),
        const SizedBox(height: 16),
        _InformationCard(
          title: handoff.offeringName ?? handoff.venueName,
          message: handoff.venueName,
        ),
        const SizedBox(height: 14),
        _InformationCard(
          title: 'Booking summary',
          message:
              handoff.action == CustomerSelectionAction.venueReservation ||
                  handoff.action == CustomerSelectionAction.serviceReservation
              ? '$guests guests · ${selectedDate.day}/${selectedDate.month}/${selectedDate.year} · ${selectedTime ?? 'Time not selected'}'
              : '$quantity ${quantity == 1 ? 'item' : 'items'}',
        ),
        const SizedBox(height: 14),
        _InformationCard(
          title: 'Payment',
          message: 'No payment method is collected in presentation mode.',
        ),
        if (unitPrice != null) ...[
          const SizedBox(height: 14),
          _InformationCard(title: 'Listed price', message: unitPrice!),
        ],
        const SizedBox(height: 24),
        SizedBox(
          height: 54,
          child: FilledButton(
            style: FilledButton.styleFrom(
              backgroundColor: FajiColors.primary,
              shape: const StadiumBorder(),
            ),
            onPressed: () {
              if (handoff.action == CustomerSelectionAction.venueReservation ||
                  handoff.action ==
                      CustomerSelectionAction.serviceReservation) {
                CustomerDemoCommerceState.instance.recordReservation(
                  title: handoff.offeringName ?? handoff.venueName,
                  date: selectedDate,
                  time: selectedTime ?? 'Time not selected',
                  guests: guests,
                  location: handoff.venueName,
                );
              }
              Navigator.of(context).pushReplacement(
                MaterialPageRoute<void>(
                  builder: (_) => _LocalConfirmationScreen(handoff: handoff),
                ),
              );
            },
            child: const Text('Preview confirmation'),
          ),
        ),
        const SizedBox(height: 16),
        Text(
          handoff.action == CustomerSelectionAction.venueReservation ||
                  handoff.action == CustomerSelectionAction.serviceReservation
              ? 'This preview may be saved as a local demonstration reservation under your account. It does not create a real booking, payment, or inventory hold.'
              : 'This preview does not create a real booking, order, ticket, payment, or inventory hold.',
          textAlign: TextAlign.center,
          style: TextStyle(color: FajiColors.textSecondary, fontSize: 12),
        ),
      ],
    ),
  );
}

class _LocalConfirmationScreen extends StatelessWidget {
  const _LocalConfirmationScreen({required this.handoff});
  final CustomerSelectionHandoff handoff;

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: const Color(0xfff8f8f8),
    body: SafeArea(
      child: Center(
        child: Padding(
          padding: const EdgeInsets.all(24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Container(
                width: 78,
                height: 78,
                decoration: const BoxDecoration(
                  color: Color(0xffe9f8ef),
                  shape: BoxShape.circle,
                ),
                child: const Icon(
                  Icons.check,
                  color: Color(0xff1f9b58),
                  size: 42,
                ),
              ),
              const SizedBox(height: 22),
              Text(
                _confirmationTitle(handoff.action),
                textAlign: TextAlign.center,
                style: const TextStyle(
                  fontFamily: FajiTypography.headingFamily,
                  fontSize: 23,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const SizedBox(height: 8),
              Text(
                handoff.offeringName ?? handoff.venueName,
                textAlign: TextAlign.center,
                style: const TextStyle(color: FajiColors.textSecondary),
              ),
              const SizedBox(height: 18),
              const _PreviewNotice(),
              const SizedBox(height: 24),
              SizedBox(
                width: double.infinity,
                height: 52,
                child: FilledButton(
                  style: FilledButton.styleFrom(
                    backgroundColor: FajiColors.primary,
                    shape: const StadiumBorder(),
                  ),
                  onPressed: () =>
                      Navigator.of(context).popUntil((r) => r.isFirst),
                  child: const Text('Back to Fajify'),
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

String _confirmationTitle(CustomerSelectionAction action) => switch (action) {
  CustomerSelectionAction.venueReservation => 'Reservation preview complete',
  CustomerSelectionAction.productOrder => 'Order preview complete',
  CustomerSelectionAction.serviceReservation => 'Booking preview complete',
  CustomerSelectionAction.eventTicket => 'Ticket preview complete',
  CustomerSelectionAction.packagePlanning => 'Package preview complete',
};

class _SelectionCard extends StatelessWidget {
  const _SelectionCard({
    required this.handoff,
    required this.price,
    required this.quantity,
    required this.onDecrease,
    required this.onIncrease,
    this.showQuantity = true,
  });
  final CustomerSelectionHandoff handoff;
  final String? price;
  final int quantity;
  final VoidCallback? onDecrease;
  final VoidCallback? onIncrease;
  final bool showQuantity;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(18),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(18),
      border: Border.all(color: const Color(0xffeeeeee)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          handoff.offeringName ?? handoff.venueName,
          style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 5),
        Text(
          handoff.venueName,
          style: const TextStyle(color: Color(0xff777777)),
        ),
        if (price != null) ...[
          const SizedBox(height: 14),
          Row(
            children: [
              Expanded(
                child: Text(
                  price!,
                  style: const TextStyle(
                    color: FajiColors.primary,
                    fontSize: 18,
                    fontWeight: FontWeight.w800,
                  ),
                ),
              ),
              if (showQuantity) ...[
                _QuantityButton(icon: Icons.remove, onPressed: onDecrease),
                SizedBox(
                  width: 42,
                  child: Text('$quantity', textAlign: TextAlign.center),
                ),
                _QuantityButton(icon: Icons.add, onPressed: onIncrease),
              ],
            ],
          ),
        ],
      ],
    ),
  );
}

class _GuestsCard extends StatelessWidget {
  const _GuestsCard({
    required this.guests, required this.onChange, this.maxGuests = 12,
  });
  final int guests, maxGuests;
  final ValueChanged<int>? onChange;
  @override
  Widget build(BuildContext context) => _WhiteCard(
    title: 'Number of guests',
    child: Row(
      children: [
        const Expanded(child: Text('Guests')),
        _QuantityButton(
          icon: Icons.remove,
          onPressed: onChange == null || guests <= 1
              ? null : () => onChange!((guests - 1).clamp(1, maxGuests)),
        ),
        SizedBox(
          width: 42,
          child: Text('$guests', textAlign: TextAlign.center),
        ),
        _QuantityButton(
          icon: Icons.add,
          onPressed: onChange == null || guests >= maxGuests
              ? null : () => onChange!((guests + 1).clamp(1, maxGuests)),
        ),
      ],
    ),
  );
}

class _DateCard extends StatelessWidget {
  const _DateCard({required this.date, required this.onChoose});
  final DateTime date;
  final VoidCallback onChoose;
  @override
  Widget build(BuildContext context) => _WhiteCard(
    title: 'Date',
    child: InkWell(
      onTap: onChoose,
      child: Row(
        children: [
          const Icon(Icons.calendar_month_outlined, color: FajiColors.primary),
          const SizedBox(width: 12),
          Expanded(child: Text('${date.day}/${date.month}/${date.year}')),
          const Icon(Icons.chevron_right),
        ],
      ),
    ),
  );
}

class _TimeCard extends StatelessWidget {
  const _TimeCard({required this.selected, required this.onChoose});
  final String? selected;
  final ValueChanged<String> onChoose;
  @override
  Widget build(BuildContext context) => _WhiteCard(
    title: 'Available time',
    child: Wrap(
      spacing: 8,
      runSpacing: 8,
      children: [
        for (final time in const [
          '11:00 AM',
          '11:30 AM',
          '12:00 PM',
          '12:30 PM',
          '01:00 PM',
          '01:30 PM',
          '02:00 PM',
          '02:30 PM',
          '03:00 PM',
          '03:30 PM',
          '04:00 PM',
          '04:30 PM',
          '05:00 PM',
          '05:30 PM',
          '06:00 PM',
          '06:30 PM',
          '07:00 PM',
          '07:30 PM',
          '08:00 PM',
          '08:30 PM',
          '09:00 PM',
          '09:30 PM',
          '10:00 PM',
        ])
          ChoiceChip(
            label: Text(time),
            selected: time == selected,
            selectedColor: FajiColors.primary,
            labelStyle: TextStyle(
              color: time == selected ? Colors.white : const Color(0xff333333),
            ),
            onSelected:
                const {
                  '05:00 PM',
                  '07:00 PM',
                  '08:00 PM',
                  '09:00 PM',
                }.contains(time)
                ? null
                : (_) => onChoose(time),
          ),
      ],
    ),
  );
}

class _WhiteCard extends StatelessWidget {
  const _WhiteCard({required this.title, required this.child});
  final String title;
  final Widget child;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(18),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: const TextStyle(fontSize: 15, fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 14),
        child,
      ],
    ),
  );
}

class _InformationCard extends StatelessWidget {
  const _InformationCard({required this.title, required this.message});
  final String title;
  final String message;
  @override
  Widget build(BuildContext context) => _WhiteCard(
    title: title,
    child: Text(
      message,
      style: const TextStyle(color: Color(0xff777777), height: 1.45),
    ),
  );
}

class _PreviewNotice extends StatelessWidget {
  const _PreviewNotice();
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(bottom: 16),
    padding: const EdgeInsets.all(13),
    decoration: BoxDecoration(
      color: const Color(0xfffff4eb),
      borderRadius: BorderRadius.circular(14),
    ),
    child: const Text(
      'Demonstration only. A reservation preview may be saved locally under this account; no real booking, order, ticket, or payment is created.',
      style: TextStyle(color: Color(0xff8a4b1c), fontSize: 12, height: 1.4),
    ),
  );
}

class _UnavailableSelectionScreen extends StatelessWidget {
  const _UnavailableSelectionScreen();

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: const Color(0xfff8f8f8),
    appBar: AppBar(
      backgroundColor: Colors.white,
      foregroundColor: const Color(0xff202022),
      title: const Text('Selection'),
    ),
    body: const Center(
      child: Padding(
        padding: EdgeInsets.all(24),
        child: Text(
          'This selection is not available in the current application flow.',
          textAlign: TextAlign.center,
          style: TextStyle(color: FajiColors.textSecondary, height: 1.5),
        ),
      ),
    ),
  );
}

class _BottomAction extends StatelessWidget {
  const _BottomAction({
    required this.label,
    required this.enabled,
    required this.onPressed,
  });
  final String label;
  final bool enabled;
  final VoidCallback onPressed;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.fromLTRB(20, 12, 20, 16),
    decoration: const BoxDecoration(
      color: Colors.white,
      border: Border(top: BorderSide(color: Color(0xffeeeeee))),
    ),
    child: SizedBox(
      height: 52,
      child: FilledButton(
        style: FilledButton.styleFrom(
          backgroundColor: FajiColors.primary,
          shape: const StadiumBorder(),
        ),
        onPressed: enabled ? onPressed : null,
        child: Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(fontWeight: FontWeight.w800),
        ),
      ),
    ),
  );
}

class _QuantityButton extends StatelessWidget {
  const _QuantityButton({required this.icon, required this.onPressed});
  final IconData icon;
  final VoidCallback? onPressed;
  @override
  Widget build(BuildContext context) => SizedBox(
    width: 34,
    height: 34,
    child: IconButton.filledTonal(
      onPressed: onPressed,
      padding: EdgeInsets.zero,
      iconSize: 18,
      icon: Icon(icon),
    ),
  );
}

class _RoundIconButton extends StatelessWidget {
  const _RoundIconButton({required this.icon, required this.onPressed});
  final IconData icon;
  final VoidCallback onPressed;
  @override
  Widget build(BuildContext context) => Material(
    color: Colors.white,
    shape: const CircleBorder(),
    child: IconButton(onPressed: onPressed, icon: Icon(icon), tooltip: 'Back'),
  );
}

String _formatTime(DateTime value) {
  final hour = value.hour % 12 == 0 ? 12 : value.hour % 12;
  final minute = value.minute.toString().padLeft(2, '0');
  return '$hour:$minute ${value.hour < 12 ? 'AM' : 'PM'}';
}

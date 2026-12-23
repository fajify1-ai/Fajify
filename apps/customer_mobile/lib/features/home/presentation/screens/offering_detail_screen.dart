import 'dart:async';

import 'package:faji_flutter_api_client/faji_flutter_api_client.dart';
import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';
import '../../../auth/presentation/auth_scope.dart';
import '../../../auth/presentation/customer_auth_navigation.dart';
import '../../../wishlist/data/models/wishlist_item.dart';
import '../../../wishlist/data/repositories/wishlist_repository.dart';
import '../../data/development_discovery_placeholders.dart';
import '../../data/models/discovery_presentations.dart';
import '../../data/repositories/home_business_repository.dart';
import '../widgets/discovery_media_image.dart';

/// Native shared read-only presentation for products, services, events and
/// packages. Transaction controls are intentionally outside this milestone.
class OfferingDetailScreen extends StatefulWidget {
  const OfferingDetailScreen({
    required this.destination,
    this.repository,
    this.demoConfiguration = DiscoveryDemoConfiguration.development,
    super.key,
  });

  final CustomerOfferingDestination destination;
  final CustomerDiscoveryRepository? repository;
  final DiscoveryDemoConfiguration demoConfiguration;

  @override
  State<OfferingDetailScreen> createState() => _OfferingDetailScreenState();
}

class _OfferingDetailScreenState extends State<OfferingDetailScreen> {
  late CustomerDiscoveryRepository _repository;
  OfferingDetail? _offering;
  DiscoveryDemoOffering? _demo;
  List<OfferingAvailability> _slots = const [];
  int? _nextOffset;
  bool _loading = true;
  bool _loadingAvailability = false;
  bool _loadingMore = false;
  bool _validatingSelection = false;
  String? _detailError;
  String? _availabilityError;
  String? _selectedSlotId;
  int _generation = 0;
  final Set<String> _slotIds = {};
  final Map<String, int> _slotPageOffsets = {};
  final Set<int> _requestedOffsets = {};

  bool get _isEvent => widget.destination.type == DiscoverySelectionType.event;

  @override
  void initState() {
    super.initState();
    _repository = widget.repository ?? HomeBusinessRepository();
    unawaited(_load());
  }

  @override
  void didUpdateWidget(covariant OfferingDetailScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository) {
      _repository = widget.repository ?? HomeBusinessRepository();
    }
    if (oldWidget.destination.offeringId != widget.destination.offeringId ||
        oldWidget.destination.branchId != widget.destination.branchId ||
        oldWidget.destination.businessId != widget.destination.businessId ||
        oldWidget.destination.type != widget.destination.type ||
        oldWidget.destination.isPlaceholder !=
            widget.destination.isPlaceholder ||
        oldWidget.destination.eventId != widget.destination.eventId ||
        oldWidget.repository != widget.repository ||
        oldWidget.demoConfiguration.isEnabled !=
            widget.demoConfiguration.isEnabled) {
      _generation++;
      _offering = null;
      _demo = null;
      _slots = const [];
      _selectedSlotId = null;
      _slotIds.clear();
      _slotPageOffsets.clear();
      _requestedOffsets.clear();
      _nextOffset = null;
      _loading = true;
      _detailError = null;
      _availabilityError = null;
      unawaited(_load());
    }
  }

  @override
  void dispose() {
    _generation++;
    super.dispose();
  }

  Future<void> _load() async {
    final generation = ++_generation;
    setState(() {
      _loading = true;
      _detailError = null;
      _availabilityError = null;
    });
    if (!widget.destination.isValid) {
      setState(() {
        _loading = false;
        _detailError = 'This offering link is not valid.';
      });
      return;
    }
    if (widget.destination.isPlaceholder) {
      if (!widget.demoConfiguration.isEnabled) {
        setState(() {
          _loading = false;
          _detailError = 'Demonstration offerings are disabled in this build.';
        });
        return;
      }
      final demo = DiscoveryDemoPlaceholders.offeringById(
        widget.destination.offeringId,
      );
      if (demo == null ||
          demo.summary.businessId != widget.destination.businessId ||
          demo.summary.branchId != widget.destination.branchId ||
          _selectionType(demo.summary.kind) != widget.destination.type) {
        setState(() {
          _loading = false;
          _detailError = 'This demonstration offering is not available.';
        });
        return;
      }
      if (!mounted || generation != _generation) return;
      setState(() {
        _demo = demo;
        _offering = demo.detail;
        _slots = demo.availability;
        _loading = false;
      });
      return;
    }
    try {
      final detail = await _repository.loadOffering(
        widget.destination.offeringId,
      );
      if (!mounted || generation != _generation) return;
      if (detail.id != widget.destination.offeringId ||
          detail.businessId != widget.destination.businessId ||
          detail.branchId != widget.destination.branchId ||
          _selectionType(detail.kind) != widget.destination.type) {
        setState(() {
          _loading = false;
          _detailError = 'Offering information could not be verified.';
        });
        return;
      }
      setState(() {
        _offering = detail;
        _loading = false;
      });
      unawaited(_loadAvailability(reset: true));
    } catch (error) {
      if (!mounted || generation != _generation) return;
      setState(() {
        _loading = false;
        _detailError = _friendlyError(error);
      });
    }
  }

  Future<void> _loadAvailability({bool reset = false}) async {
    final offering = _offering;
    if (offering == null || widget.destination.isPlaceholder || _isEvent) {
      return;
    }
    final offset = reset ? 0 : _nextOffset;
    if (offset == null || !_requestedOffsets.add(offset)) return;
    final generation = _generation;
    setState(() {
      if (reset) {
        _slots = const [];
        _selectedSlotId = null;
        _slotIds.clear();
        _slotPageOffsets.clear();
        _nextOffset = null;
        _availabilityError = null;
        _loadingAvailability = true;
      } else {
        _loadingMore = true;
        _availabilityError = null;
      }
    });
    try {
      final page = await _repository.loadOfferingAvailability(
        offering.id,
        offset: offset,
        limit: 20,
      );
      if (!mounted || generation != _generation) return;
      final additions = page.items
          .where((slot) => slot.catalogueId == offering.id)
          .where((slot) => _slotIds.add(slot.id));
      final additionList = additions.toList(growable: false);
      for (final slot in additionList) {
        _slotPageOffsets[slot.id] = offset;
      }
      setState(() {
        _slots = [..._slots, ...additionList];
        _nextOffset = page.nextOffset != null && page.nextOffset! > offset
            ? page.nextOffset
            : null;
        _loadingAvailability = false;
        _loadingMore = false;
      });
    } catch (error) {
      if (!mounted || generation != _generation) return;
      setState(() {
        _loadingAvailability = false;
        _loadingMore = false;
        _requestedOffsets.remove(offset);
        _availabilityError = _friendlyError(error);
      });
    }
  }

  Future<EventAvailability?> _loadEventAvailability() async {
    if (!_isEvent) return null;
    if (widget.destination.isPlaceholder) return _demo?.eventAvailability;
    final offering = _offering;
    if (offering == null || offering.kind != OfferingKind.event ||
        offering.event == null) {
      return null;
    }
    // WebDiscovery eventAvailability joins ticket_inventory.catalogue_id
    // against customer_catalogue.id; this is the verified offering ID,
    // not an invented or separately guessed event resource ID.
    return _repository.loadEventAvailability(offering.id);
  }

  OfferingAvailability? get _selectedSlot {
    final id = _selectedSlotId;
    if (id == null) return null;
    for (final slot in _slots) {
      if (slot.id == id) return slot;
    }
    return null;
  }

  bool _isEligible(OfferingAvailability slot) =>
      slot.remaining > 0 &&
      slot.endsAt.isAfter(slot.startsAt) &&
      slot.startsAt.isAfter(DateTime.now());

  Future<void> _chooseAvailabilitySlot() async {
    final choices = _slots.where(_isEligible).toList(growable: false);
    if (choices.isEmpty) return;
    final selected = await showModalBottomSheet<OfferingAvailability>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      barrierColor: Colors.black.withValues(alpha: .5),
      builder: (_) => _AvailabilityCalendarSheet(
        slots: choices,
        initialSlotId: _selectedSlotId,
      ),
    );
    if (!mounted || selected == null) return;
    if (!_isEligible(selected)) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('That time is no longer available. Choose another.'),
        ),
      );
      return;
    }
    setState(() => _selectedSlotId = selected.id);
  }

  Future<void> _handleSelectionAction() async {
    if (_offering?.kind == OfferingKind.service && _selectedSlot == null) {
      await _chooseAvailabilitySlot();
      return;
    }
    await _prepareSelection();
  }

  Future<void> _prepareSelection() async {
    final offering = _offering;
    if (offering == null) return;
    final demo = _demo != null;
    final action = switch (offering.kind) {
      OfferingKind.product when offering.customerOrderEnabled || demo =>
        CustomerSelectionAction.productOrder,
      OfferingKind.service when offering.customerReservationEnabled || demo =>
        CustomerSelectionAction.serviceReservation,
      OfferingKind.package when offering.customerReservationEnabled || demo =>
        CustomerSelectionAction.packagePlanning,
      OfferingKind.event => CustomerSelectionAction.eventTicket,
      _ => null,
    };
    if (action == null) return;
    EventAvailability? inventory;
    if (action == CustomerSelectionAction.eventTicket && !demo) {
      if (_validatingSelection) return;
      setState(() => _validatingSelection = true);
      final generation = _generation;
      try {
        inventory = await _loadEventAvailability();
        if (!mounted || generation != _generation) return;
        if (inventory == null || inventory.remaining < 1 ||
            !inventory.endsAt.isAfter(DateTime.now())) {
          ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('No current ticket availability.')));
          return;
        }
      } catch (_) {
        if (mounted && generation == _generation) {
          ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Ticket inventory could not be verified.')));
        }
        return;
      } finally {
        if (mounted && generation == _generation) setState(() => _validatingSelection = false);
      }
    }
    var slot = _selectedSlot;
    if (slot != null && !_isEligible(slot)) {
      setState(() => _selectedSlotId = null);
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Availability changed. Select a current time again.'),
        ),
      );
      return;
    }
    if (action == CustomerSelectionAction.serviceReservation && slot == null) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Select an available service time first.'),
        ),
      );
      return;
    }
    if (slot != null && !demo) {
      final offset = _slotPageOffsets[slot.id];
      if (offset == null) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text('Availability must be refreshed before continuing.'),
          ),
        );
        return;
      }
      setState(() => _validatingSelection = true);
      try {
        final latestPage = await _repository.loadOfferingAvailability(
          offering.id,
          offset: offset,
          limit: 20,
        );
        if (!mounted) return;
        OfferingAvailability? latest;
        for (final candidate in latestPage.items) {
          if (candidate.id == slot.id && candidate.catalogueId == offering.id) {
            latest = candidate;
            break;
          }
        }
        if (latest == null || !_isEligible(latest)) {
          setState(() {
            _validatingSelection = false;
            _selectedSlotId = null;
          });
          ScaffoldMessenger.of(context).showSnackBar(
            const SnackBar(
              content: Text(
                'That time is no longer available. Choose another time.',
              ),
            ),
          );
          unawaited(_loadAvailability(reset: true));
          return;
        }
        slot = latest;
        setState(() {
          _validatingSelection = false;
          _slots = [
            for (final current in _slots)
              if (current.id != latest!.id) current,
            latest!,
          ];
        });
      } catch (_) {
        if (!mounted) return;
        setState(() => _validatingSelection = false);
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Availability could not be refreshed. No selection was continued.',
            ),
          ),
        );
        return;
      }
    }
    final handoff = CustomerSelectionHandoff(
      action: action,
      businessId: offering.businessId,
      branchId: offering.branchId,
      venueName: offering.branchName,
      offeringId: offering.id,
      offeringName: offering.name,
      offeringType: switch (offering.kind) {
        OfferingKind.product => DiscoverySelectionType.product,
        OfferingKind.service => DiscoverySelectionType.service,
        OfferingKind.event => DiscoverySelectionType.event,
        OfferingKind.package => DiscoverySelectionType.package,
      },
      eventId: offering.kind == OfferingKind.event
          ? demo ? widget.destination.eventId : offering.id
          : null,
      eventStartsAtRaw: inventory?.startsAtRaw ?? offering.event?.startsAtRaw,
      eventEndsAtRaw: inventory?.endsAtRaw ?? offering.event?.endsAtRaw,
      slotId: slot?.id,
      remainingCapacity: inventory?.remaining ?? slot?.remaining,
      startsAtRaw: slot?.startsAtRaw ?? slot?.startsAt.toIso8601String(),
      endsAtRaw: slot?.endsAtRaw ?? slot?.endsAt.toIso8601String(),
      priceMinor: offering.priceMinor,
      currency: offering.currency,
      isPlaceholder: demo,
    );
    final auth = AuthScope.maybeOf(context);
    if (auth != null) {
      openCustomerSelectionHandoff(context, auth, handoff);
    } else if (handoff.isValid) {
      Navigator.of(context)
          .pushNamed(CustomerDestination.selectionHandoff, arguments: handoff);
    }
  }

  bool get _selectionEnabled {
    final offering = _offering;
    if (offering == null) return false;
    final demo = _demo != null;
    return switch (offering.kind) {
      OfferingKind.product => offering.customerOrderEnabled || demo,
      OfferingKind.service =>
        (offering.customerReservationEnabled || demo) &&
            _slots.any(_isEligible),
      OfferingKind.package => offering.customerReservationEnabled || demo,
      OfferingKind.event => true,
    };
  }

  String get _selectionLabel {
    final offering = _offering;
    if (offering == null) return 'Selection unavailable';
    if (_demo != null) {
      return offering.kind == OfferingKind.service && _selectedSlot == null
          ? 'Select date and time'
          : 'Prepare demonstration selection';
    }
    return switch (offering.kind) {
      OfferingKind.product =>
        offering.customerOrderEnabled
            ? 'Prepare product selection'
            : 'Ordering is not enabled for this offering',
      OfferingKind.service =>
        !offering.customerReservationEnabled
            ? 'Reservations are not enabled for this service'
            : _selectedSlot == null
            ? 'Select date and time'
            : 'Prepare service selection',
      OfferingKind.package =>
        offering.customerReservationEnabled
            ? 'Prepare package selection'
            : 'Package booking is not enabled',
      OfferingKind.event => 'Prepare event selection',
    };
  }

  void _openAssociatedVenue(OfferingDetail offering) {
    final destination = CustomerVenueDestination(
      venueId: offering.branchId,
      businessId: offering.businessId,
      isPlaceholder: _demo != null,
    );
    if (!destination.isValid) return;
    final auth = AuthScope.maybeOf(context);
    if (auth != null) {
      openCustomerVenueDestination(context, auth, destination);
    } else {
      Navigator.of(context)
          .pushNamed(CustomerDestination.venueDetail, arguments: destination);
    }
  }

  String _friendlyError(Object error) {
    if (error is ApiFailure) {
      return switch (error.kind) {
        ApiFailureKind.timeout =>
          'The request timed out. Check your connection and retry.',
        ApiFailureKind.network =>
          'You appear to be offline. Check your connection and retry.',
        ApiFailureKind.redirect ||
        ApiFailureKind.tls => 'A secure connection could not be established.',
        ApiFailureKind.invalidResponse =>
          'Offering information could not be read. Please retry.',
        ApiFailureKind.configuration =>
          'Discovery is not configured on this build.',
        ApiFailureKind.rateLimited =>
          'Too many requests. Please wait a moment and retry.',
        ApiFailureKind.unavailable =>
          'This information is temporarily unavailable.',
        ApiFailureKind.http when error.statusCode == 404 =>
          'This offering is no longer available.',
        ApiFailureKind.http =>
          'This information could not be loaded. Please retry.',
      };
    }
    return 'This information is temporarily unavailable. Please retry.';
  }

  @override
  Widget build(BuildContext context) {
    final offering = _offering;
    return Scaffold(
      backgroundColor: FajiColors.background,
      bottomNavigationBar: offering?.kind == OfferingKind.event
          ? _EventBottomAction(
              offering: offering!,
              onPressed: _validatingSelection ? null : _prepareSelection,
            )
          : null,
      body: SafeArea(
        top: false,
        child: _loading && offering == null
            ? const _MessageState(message: 'Loading offering…')
            : offering == null
            ? _MessageState(
                message: _detailError ?? 'Offering information is unavailable.',
                onRetry: widget.destination.isPlaceholder ? null : _load,
              )
            : CustomScrollView(
                slivers: [
                  SliverToBoxAdapter(
                    child: _OfferingHero(
                      offering: offering,
                      canSave: _demo == null,
                    ),
                  ),
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: EdgeInsets.fromLTRB(
                        18,
                        20,
                        18,
                        offering.kind == OfferingKind.event ? 120 : 36,
                      ),
                      child: _OfferingContent(
                        offering: offering,
                        demo: _demo,
                        loadingAvailability: _loadingAvailability,
                        availabilityError: _availabilityError,
                        slots: _slots,
                        selectedSlot: _selectedSlot,
                        selectionEnabled: _selectionEnabled,
                        selectionLabel: _selectionLabel,
                        validatingSelection: _validatingSelection,
                        onPrepareSelection: _handleSelectionAction,
                        onChangeSlot: _chooseAvailabilitySlot,
                        canLoadMore: _nextOffset != null,
                        loadingMore: _loadingMore,
                        retryAvailability: _isEvent
                            ? null
                            : () => _loadAvailability(reset: _slots.isEmpty),
                        loadMore: _isEvent ? null : () => _loadAvailability(),
                        loadEventAvailability: _loadEventAvailability,
                        hasEventResourceId:
                            (!widget.destination.isPlaceholder && offering.event != null) ||
                            _demo?.eventAvailability != null,
                        onViewVenue: _openAssociatedVenue,
                        onBack: () => Navigator.of(context).maybePop(),
                      ),
                    ),
                  ),
                ],
              ),
      ),
    );
  }
}

class _OfferingHero extends StatelessWidget {
  const _OfferingHero({required this.offering, required this.canSave});
  final OfferingDetail offering;
  final bool canSave;

  @override
  Widget build(BuildContext context) {
    final media = [...offering.media]
      ..sort((a, b) => a.position.compareTo(b.position));
    final isEvent = offering.kind == OfferingKind.event;
    final safeTop = MediaQuery.viewPaddingOf(context).top;
    return SizedBox(
      key: isEvent ? const ValueKey('event-detail-hero') : null,
      height: isEvent ? 280 : 300 + safeTop,
      child: Stack(
        fit: StackFit.expand,
        children: [
          if (media.isEmpty)
            DiscoveryMediaImage(
              media: null,
              semanticLabel: '${offering.name} image unavailable',
            )
          else
            DiscoveryMediaImage(
              media: media.first,
              semanticLabel: media.first.alt.isEmpty
                  ? '${offering.name} image'
                  : media.first.alt,
            ),
          DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  isEvent ? const Color(0x4D000000) : const Color(0x55000000),
                  Colors.transparent,
                  isEvent ? const Color(0xD91C1410) : const Color(0x99000000),
                ],
              ),
            ),
          ),
          Positioned(
            top: isEvent ? 52 : safeTop + 10,
            left: 16,
            child: SizedBox(
              width: isEvent ? 38 : 48,
              height: isEvent ? 38 : 48,
              child: Semantics(
                button: true,
                label: 'Go back',
                child: IconButton(
                  padding: EdgeInsets.zero,
                  tooltip: 'Go back',
                  onPressed: () => Navigator.of(context).maybePop(),
                  style: IconButton.styleFrom(
                    backgroundColor: Colors.white.withValues(alpha: .9),
                    foregroundColor: FajiColors.textPrimary,
                    shape: const CircleBorder(),
                  ),
                  icon: Icon(Icons.arrow_back, size: isEvent ? 18 : 24),
                ),
              ),
            ),
          ),
          if (isEvent)
            Positioned(
              top: 52,
              right: 16,
              child: Row(
                mainAxisSize: MainAxisSize.min,
                children: [
                  _EventPriceChip(offering: offering),
                  if (canSave) ...[
                    const SizedBox(width: 8),
                    _SaveOfferingButton(offering: offering),
                  ],
                ],
              ),
            ),
          if (!isEvent && canSave)
            Positioned(
              top: safeTop + 10,
              right: 16,
              child: _SaveOfferingButton(offering: offering),
            ),
          Positioned(
            left: isEvent ? 18 : 20,
            right: isEvent ? 18 : 20,
            bottom: isEvent ? 18 : 24,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (!isEvent)
                  Text(
                    _kindLabel(offering.kind).toUpperCase(),
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 12,
                      letterSpacing: 1.1,
                      fontWeight: FontWeight.w800,
                    ),
                  ),
                if (!isEvent) const SizedBox(height: 5),
                Text(
                  offering.name,
                  maxLines: isEvent ? 2 : 3,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    fontFamily: FajiTypography.headingFamily,
                    color: Colors.white,
                    fontSize: isEvent ? 24 : 25,
                    height: isEvent ? 1.2 : 1.13,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                if (isEvent) ...[
                  const SizedBox(height: 6),
                  Text(
                    '${offering.event == null ? '' : _dateRange(offering.event!)} · ${offering.branchName}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(color: Colors.white70, fontSize: 13),
                  ),
                ],
              ],
            ),
          ),
        ],
      ),
    );
  }
}

class _OfferingContent extends StatelessWidget {
  const _OfferingContent({
    required this.offering,
    required this.demo,
    required this.loadingAvailability,
    required this.availabilityError,
    required this.slots,
    required this.selectedSlot,
    required this.selectionEnabled,
    required this.selectionLabel,
    required this.validatingSelection,
    required this.onPrepareSelection,
    required this.onChangeSlot,
    required this.canLoadMore,
    required this.loadingMore,
    required this.retryAvailability,
    required this.loadMore,
    required this.loadEventAvailability,
    required this.hasEventResourceId,
    required this.onViewVenue,
    required this.onBack,
  });

  final OfferingDetail offering;
  final DiscoveryDemoOffering? demo;
  final bool loadingAvailability;
  final String? availabilityError;
  final List<OfferingAvailability> slots;
  final OfferingAvailability? selectedSlot;
  final bool selectionEnabled;
  final String selectionLabel;
  final bool validatingSelection;
  final VoidCallback onPrepareSelection;
  final VoidCallback onChangeSlot;
  final bool canLoadMore;
  final bool loadingMore;
  final VoidCallback? retryAvailability;
  final VoidCallback? loadMore;
  final Future<EventAvailability?> Function() loadEventAvailability;
  final bool hasEventResourceId;
  final ValueChanged<OfferingDetail> onViewVenue;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final price = offering.price;
    if (offering.kind == OfferingKind.event) {
      return _EventOfferingContent(
        offering: offering,
        loadEventAvailability: loadEventAvailability,
        hasEventResourceId: hasEventResourceId,
        onViewVenue: onViewVenue,
      );
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(
              child: Text(
                offering.name,
                style: const TextStyle(
                  fontFamily: FajiTypography.headingFamily,
                  color: FajiColors.textPrimary,
                  fontSize: 23,
                  fontWeight: FontWeight.w800,
                ),
              ),
            ),
            if (price != null)
              Text(
                price.formatted,
                key: const ValueKey('offering-detail-price'),
                style: const TextStyle(
                  color: FajiColors.primary,
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                ),
              )
            else
              const Text('Price unavailable'),
          ],
        ),
        const SizedBox(height: 8),
        Text(
          '${offering.businessName} · ${offering.branchName}',
          style: const TextStyle(color: FajiColors.textSecondary, fontSize: 14),
        ),
        if (offering.address?.trim().isNotEmpty == true) ...[
          const SizedBox(height: 5),
          Text(
            offering.address!,
            style: const TextStyle(color: FajiColors.textSecondary),
          ),
        ],
        if (offering.description?.trim().isNotEmpty == true) ...[
          const SizedBox(height: 18),
          _Section(
            title: 'About',
            child: Text(
              offering.description!,
              style: const TextStyle(
                color: FajiColors.textPrimary,
                height: 1.55,
              ),
            ),
          ),
        ],
        if (offering.kind == OfferingKind.event && offering.event != null) ...[
          const SizedBox(height: 18),
          _Section(
            title: 'Event details',
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                _InfoLine(
                  icon: Icons.event_outlined,
                  text: _dateRange(offering.event!),
                ),
                const SizedBox(height: 8),
                _InfoLine(
                  icon: Icons.groups_outlined,
                  text: 'Capacity: ${offering.event!.maxGuests}',
                ),
              ],
            ),
          ),
        ],
        if (offering.kind == OfferingKind.package &&
            offering.package != null) ...[
          const SizedBox(height: 18),
          _PackageSection(details: offering.package!),
        ],
        const SizedBox(height: 18),
        _AvailabilitySection(
          loading: loadingAvailability,
          error: availabilityError,
          slots: slots,
          canLoadMore: canLoadMore,
          loadingMore: loadingMore,
          retry: retryAvailability,
          loadMore: loadMore,
          isDemo: demo != null,
          selectedSlot: selectedSlot,
          onChangeSlot: onChangeSlot,
        ),
        const SizedBox(height: 20),
        SizedBox(
          width: double.infinity,
          height: 50,
          child: OutlinedButton(
            key: const ValueKey('offering-selection-prepare'),
            onPressed: selectionEnabled && !validatingSelection
                ? onPrepareSelection
                : null,
            child: Text(
              validatingSelection ? 'Checking availability…' : selectionLabel,
            ),
          ),
        ),
        const SizedBox(height: 8),
        const Center(
          child: Text(
            'Browsing only. Booking, ordering, payment and ticket actions are not available here.',
            textAlign: TextAlign.center,
            style: TextStyle(
              color: FajiColors.textSecondary,
              fontSize: 12,
              height: 1.4,
            ),
          ),
        ),
      ],
    );
  }
}

class _EventPriceChip extends StatelessWidget {
  const _EventPriceChip({required this.offering});
  final OfferingDetail offering;

  @override
  Widget build(BuildContext context) {
    final price = offering.price;
    final isFree = price != null && price.minorUnits == '0';
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 6),
      decoration: BoxDecoration(
        color: isFree ? const Color(0xFF22C55E) : FajiColors.primary,
        borderRadius: BorderRadius.circular(999),
      ),
      child: Text(
        price == null
            ? 'Price unavailable'
            : isFree
            ? 'Free'
            : price.formatted,
        style: const TextStyle(
          color: Colors.white,
          fontSize: 13,
          fontWeight: FontWeight.w700,
        ),
      ),
    );
  }
}

class _SaveOfferingButton extends StatelessWidget {
  const _SaveOfferingButton({required this.offering});

  final OfferingDetail offering;

  @override
  Widget build(BuildContext context) {
    final repository = WishlistRepository.instance;
    return AnimatedBuilder(
      animation: repository,
      builder: (context, _) {
        final saved = repository.isSaved(offering.id);
        return IconButton(
          tooltip: saved ? 'Remove from wishlist' : 'Save to wishlist',
          onPressed: repository.isSaving
              ? null
              : () async {
                  final item = WishlistItem(
                    id: offering.id,
                    sourceId: offering.id,
                    sourceType: WishlistSourceType.business,
                    businessId: offering.businessId,
                    title: offering.name,
                    imageUrl: offering.media.isEmpty
                        ? ''
                        : offering.media.first.url,
                    category: offering.kind.name,
                    location: offering.branchName,
                    price: int.tryParse(offering.priceMinor),
                    rating: null,
                    isPlaceholder: false,
                    createdAt: DateTime.now(),
                    catalogueId: offering.id,
                  );
                  try {
                    await repository.toggle(item);
                  } catch (_) {
                    if (context.mounted) {
                      ScaffoldMessenger.of(context).showSnackBar(
                        SnackBar(content: Text(repository.actionError)),
                      );
                    }
                  }
                },
          icon: Icon(saved ? Icons.favorite : Icons.favorite_border),
        );
      },
    );
  }
}

class _EventOfferingContent extends StatelessWidget {
  const _EventOfferingContent({
    required this.offering,
    required this.loadEventAvailability,
    required this.hasEventResourceId,
    required this.onViewVenue,
  });

  final OfferingDetail offering;
  final Future<EventAvailability?> Function() loadEventAvailability;
  final bool hasEventResourceId;
  final ValueChanged<OfferingDetail> onViewVenue;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      if (offering.description?.trim().isNotEmpty == true)
        _Section(
          title: 'About this event',
          child: Text(
            offering.description!,
            style: const TextStyle(
              color: FajiColors.textPrimary,
              fontSize: 14,
              height: 1.65,
            ),
          ),
        ),
      const SizedBox(height: 18),
      _EventCapacityCard(
        load: loadEventAvailability,
        hasEventResourceId: hasEventResourceId,
      ),
      const SizedBox(height: 18),
      Container(
        width: double.infinity,
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: FajiColors.surface,
          borderRadius: BorderRadius.circular(14),
          border: Border.all(color: FajiColors.border),
        ),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            const Text(
              'VENUE',
              style: TextStyle(
                color: FajiColors.textSecondary,
                fontSize: 12,
                letterSpacing: 0.8,
                fontWeight: FontWeight.w700,
              ),
            ),
            const SizedBox(height: 10),
            Text(
              offering.branchName,
              style: const TextStyle(
                color: FajiColors.textPrimary,
                fontSize: 15,
                fontWeight: FontWeight.w700,
              ),
            ),
            if (offering.address?.trim().isNotEmpty == true) ...[
              const SizedBox(height: 4),
              Text(
                offering.address!,
                style: const TextStyle(
                  color: FajiColors.textSecondary,
                  fontSize: 13,
                ),
              ),
            ],
            Align(
              alignment: Alignment.centerLeft,
              child: OutlinedButton.icon(
                key: const ValueKey('event-view-venue'),
                onPressed: () => onViewVenue(offering),
                icon: const Icon(Icons.arrow_forward, size: 16),
                label: const Text('View venue'),
                style: OutlinedButton.styleFrom(
                  foregroundColor: FajiColors.primary,
                  side: const BorderSide(color: FajiColors.primary, width: 1.5),
                  padding: const EdgeInsets.symmetric(
                    horizontal: 16,
                    vertical: 8,
                  ),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(8),
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
      const SizedBox(height: 18),
      const Center(
        child: Text(
          'Browsing only. Ticketing and payment are not available here.',
          textAlign: TextAlign.center,
          style: TextStyle(
            color: FajiColors.textSecondary,
            fontSize: 12,
            height: 1.4,
          ),
        ),
      ),
    ],
  );
}

class _EventCapacityCard extends StatefulWidget {
  const _EventCapacityCard({
    required this.load,
    required this.hasEventResourceId,
  });
  final Future<EventAvailability?> Function() load;
  final bool hasEventResourceId;

  @override
  State<_EventCapacityCard> createState() => _EventCapacityCardState();
}

class _EventCapacityCardState extends State<_EventCapacityCard> {
  late Future<EventAvailability?> _future;

  @override
  void initState() {
    super.initState();
    _future = widget.load();
  }

  @override
  Widget build(BuildContext context) => _Section(
    title: 'Availability',
    child: !widget.hasEventResourceId
        ? const Text(
            'Ticket availability cannot be queried because no event schedule is published.',
          )
        : FutureBuilder<EventAvailability?>(
            future: _future,
            builder: (context, snapshot) {
              if (snapshot.connectionState == ConnectionState.waiting) {
                return const Center(
                  child: Padding(
                    padding: EdgeInsets.all(12),
                    child: CircularProgressIndicator(),
                  ),
                );
              }
              if (snapshot.hasError) {
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Text('Event availability could not be loaded.'),
                    TextButton(
                      onPressed: () => setState(() => _future = widget.load()),
                      child: const Text('Retry'),
                    ),
                  ],
                );
              }
              final value = snapshot.data;
              if (value == null) {
                return const Text('Event availability has not been published.');
              }
              final capacity = value.capacity;
              final occupied = (value.issued + value.held).clamp(0, capacity);
              final fill = capacity > 0 ? occupied / capacity : 0.0;
              return Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: Text(
                          '$occupied issued or held',
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(fontWeight: FontWeight.w700),
                        ),
                      ),
                      const SizedBox(width: 8),
                      Flexible(
                        child: Text(
                          value.remaining <= 0
                              ? 'Full'
                              : '${value.remaining} remaining',
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          textAlign: TextAlign.end,
                          style: const TextStyle(
                            color: FajiColors.textSecondary,
                            fontSize: 12,
                          ),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: 12),
                  ClipRRect(
                    borderRadius: BorderRadius.circular(999),
                    child: LinearProgressIndicator(
                      value: fill,
                      minHeight: 6,
                      backgroundColor: const Color(0xFFEFEFEF),
                      color: fill >= 0.9
                          ? const Color(0xFFEF4444)
                          : FajiColors.primary,
                    ),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    _availabilityRange(value),
                    style: const TextStyle(
                      color: FajiColors.textSecondary,
                      fontSize: 12,
                    ),
                  ),
                ],
              );
            },
          ),
  );
}

class _EventBottomAction extends StatelessWidget {
  const _EventBottomAction({required this.offering, required this.onPressed});
  final OfferingDetail offering;
  final VoidCallback? onPressed;

  @override
  Widget build(BuildContext context) => Container(
    decoration: const BoxDecoration(
      color: FajiColors.surface,
      border: Border(top: BorderSide(color: Color(0xFFE8E8E8), width: 1.5)),
    ),
    padding: EdgeInsets.fromLTRB(
      18,
      16,
      18,
      16 + MediaQuery.viewPaddingOf(context).bottom,
    ),
    child: SizedBox(
      width: double.infinity,
      height: 50,
      child: FilledButton(
        key: const ValueKey('event-selection-prepare'),
        onPressed: onPressed,
        style: FilledButton.styleFrom(
          backgroundColor: FajiColors.primary,
          disabledBackgroundColor: FajiColors.primary.withValues(alpha: .55),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
        ),
        child: Text(
          offering.price?.minorUnits == '0'
              ? 'Prepare event selection'
              : 'Prepare ticket selection',
          textAlign: TextAlign.center,
          style: const TextStyle(fontSize: 14, fontWeight: FontWeight.w700),
        ),
      ),
    ),
  );
}

class _PackageSection extends StatelessWidget {
  const _PackageSection({required this.details});
  final PackageOfferingDetails details;

  @override
  Widget build(BuildContext context) => _Section(
    title: 'Package details',
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          details.pricingModel == PackagePricingModel.perGuest
              ? 'Price per guest'
              : 'Price per group',
        ),
        const SizedBox(height: 5),
        Text(
          details.minGuests == details.maxGuests
              ? 'Guest requirement: ${details.minGuests}'
              : 'Guest requirement: ${details.minGuests}–${details.maxGuests}',
        ),
        if (details.components.isNotEmpty) ...[
          const SizedBox(height: 12),
          const Text('Included', style: TextStyle(fontWeight: FontWeight.w700)),
          for (final component in details.components)
            Padding(
              padding: const EdgeInsets.only(top: 5),
              child: Text('${component.quantity} × ${component.name}'),
            ),
        ],
        if (details.addOns.isNotEmpty) ...[
          const SizedBox(height: 12),
          const Text(
            'Available add-ons',
            style: TextStyle(fontWeight: FontWeight.w700),
          ),
          for (final addon in details.addOns)
            Padding(
              padding: const EdgeInsets.only(top: 5),
              child: Text(
                '${addon.name} · ${addon.price?.formatted ?? 'Price unavailable'}',
              ),
            ),
        ],
      ],
    ),
  );
}

/// Native CalendarSheet port. Only backend-returned, eligible slots appear.
class _AvailabilityCalendarSheet extends StatefulWidget {
  const _AvailabilityCalendarSheet({required this.slots, this.initialSlotId});
  final List<OfferingAvailability> slots;
  final String? initialSlotId;

  @override
  State<_AvailabilityCalendarSheet> createState() =>
      _AvailabilityCalendarSheetState();
}

class _AvailabilityCalendarSheetState
    extends State<_AvailabilityCalendarSheet> {
  late final List<DateTime> _months = _buildMonths();
  late int _monthIndex = _initialMonthIndex();
  late DateTime? _date = _initialSlot?.startsAt.toLocal();
  OfferingAvailability? _slot;
  bool _timeStep = false;

  OfferingAvailability? get _initialSlot {
    for (final value in widget.slots) {
      if (value.id == widget.initialSlotId) return value;
    }
    return null;
  }

  List<DateTime> _buildMonths() {
    final unique = <(int, int)>{};
    for (final slot in widget.slots.where(_slotEligible)) {
      final local = slot.startsAt.toLocal();
      unique.add((local.year, local.month));
    }
    final sorted = unique.toList()
      ..sort(
        (a, b) => a.$1 != b.$1 ? a.$1.compareTo(b.$1) : a.$2.compareTo(b.$2),
      );
    return [for (final value in sorted) DateTime(value.$1, value.$2)];
  }

  int _initialMonthIndex() {
    final date = _initialSlot?.startsAt.toLocal();
    if (date == null) return 0;
    final index = _months.indexWhere(
      (value) => value.year == date.year && value.month == date.month,
    );
    return index < 0 ? 0 : index;
  }

  List<OfferingAvailability> _forDay(DateTime date) => widget.slots
      .where(_slotEligible)
      .where((slot) {
        final local = slot.startsAt.toLocal();
        return local.year == date.year &&
            local.month == date.month &&
            local.day == date.day;
      })
      .toList(growable: false);

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final surface = dark ? const Color(0xFF1C1C1C) : Colors.white;
    final background = dark ? const Color(0xFF0F0F0F) : const Color(0xFFF8F8F8);
    final ink = dark ? const Color(0xFFF0F0F0) : const Color(0xFF1A1A1A);
    final muted = const Color(0xFF888888);
    final border = dark ? const Color(0xFF2A2A2A) : const Color(0xFFEEEEEE);
    final red = const Color(0xFFFA3F38);
    final month = _months[_monthIndex];

    return SafeArea(
      top: false,
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(context).height * .92,
        ),
        child: Material(
          color: surface,
          clipBehavior: Clip.antiAlias,
          shape: const RoundedRectangleBorder(
            borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
          ),
          child: SingleChildScrollView(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Padding(
                  padding: const EdgeInsets.only(top: 12, bottom: 8),
                  child: Center(
                    child: Container(
                      width: 40,
                      height: 4,
                      decoration: BoxDecoration(
                        color: border,
                        borderRadius: BorderRadius.circular(999),
                      ),
                    ),
                  ),
                ),
                Padding(
                  padding: const EdgeInsets.fromLTRB(20, 0, 12, 16),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              _timeStep ? 'Pick a Time' : 'Pick a Date',
                              style: TextStyle(
                                color: ink,
                                fontSize: 18,
                                fontWeight: FontWeight.w900,
                              ),
                            ),
                            if (_timeStep && _date != null)
                              Text(
                                _friendlyDate(_date!),
                                style: TextStyle(color: muted, fontSize: 12),
                              ),
                          ],
                        ),
                      ),
                      IconButton(
                        key: const ValueKey('availability-calendar-close'),
                        tooltip: 'Close',
                        onPressed: () => Navigator.of(context).pop(),
                        style: IconButton.styleFrom(
                          backgroundColor: background,
                          foregroundColor: muted,
                        ),
                        icon: const Icon(Icons.close, size: 18),
                      ),
                    ],
                  ),
                ),
                if (!_timeStep) ...[
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        _AvailabilityMonthArrow(
                          enabled: _monthIndex > 0,
                          icon: Icons.chevron_left,
                          background: background,
                          color: ink,
                          onPressed: () => setState(() {
                            _monthIndex--;
                            _date = null;
                            _slot = null;
                          }),
                        ),
                        Expanded(
                          child: Text(
                            '${_monthName(month.month)} ${month.year}',
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            textAlign: TextAlign.center,
                            style: TextStyle(
                              color: ink,
                              fontSize: 16,
                              fontWeight: FontWeight.w900,
                            ),
                          ),
                        ),
                        _AvailabilityMonthArrow(
                          enabled: _monthIndex < _months.length - 1,
                          icon: Icons.chevron_right,
                          background: background,
                          color: ink,
                          onPressed: () => setState(() {
                            _monthIndex++;
                            _date = null;
                            _slot = null;
                          }),
                        ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 16),
                    child: Row(
                      children: [
                        for (final day in const [
                          'Su',
                          'Mo',
                          'Tu',
                          'We',
                          'Th',
                          'Fr',
                          'Sa',
                        ])
                          Expanded(
                            child: Padding(
                              padding: const EdgeInsets.symmetric(vertical: 4),
                              child: Text(
                                day,
                                textAlign: TextAlign.center,
                                style: TextStyle(
                                  color: muted,
                                  fontSize: 12,
                                  fontWeight: FontWeight.w700,
                                ),
                              ),
                            ),
                          ),
                      ],
                    ),
                  ),
                  _AvailabilityDateGrid(
                    key: ValueKey(
                      'availability-calendar-${month.year}-${month.month}',
                    ),
                    month: month,
                    border: border,
                    ink: ink,
                    red: red,
                    selectedDate: _date,
                    isAvailable: (date) => _forDay(date).isNotEmpty,
                    onSelect: (date) => setState(() {
                      _date = date;
                      _slot = null;
                    }),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 0, 20, 32),
                    child: SizedBox(
                      height: 52,
                      child: FilledButton(
                        key: const ValueKey(
                          'availability-calendar-continue-time',
                        ),
                        onPressed: _date == null
                            ? null
                            : () => setState(() => _timeStep = true),
                        style: FilledButton.styleFrom(
                          backgroundColor: red,
                          foregroundColor: Colors.white,
                          disabledBackgroundColor: red.withValues(alpha: .3),
                          shape: const StadiumBorder(),
                        ),
                        child: Text(
                          _date == null
                              ? 'Select a date to continue'
                              : 'Continue — ${_friendlyDate(_date!)}',
                          maxLines: 1,
                          softWrap: false,
                          overflow: TextOverflow.ellipsis,
                          textAlign: TextAlign.center,
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                      ),
                    ),
                  ),
                ] else ...[
                  TextButton.icon(
                    key: const ValueKey('availability-calendar-back-date'),
                    onPressed: () => setState(() => _timeStep = false),
                    style: TextButton.styleFrom(
                      alignment: Alignment.centerLeft,
                      padding: const EdgeInsets.symmetric(horizontal: 20),
                      foregroundColor: muted,
                    ),
                    icon: const Icon(Icons.chevron_left, size: 16),
                    label: Text(_friendlyDate(_date!)),
                  ),
                  Container(
                    margin: const EdgeInsets.fromLTRB(20, 0, 20, 16),
                    padding: const EdgeInsets.symmetric(
                      horizontal: 14,
                      vertical: 8,
                    ),
                    decoration: BoxDecoration(
                      color: red.withValues(alpha: .08),
                      border: Border.all(color: red, width: 1.5),
                      borderRadius: BorderRadius.circular(999),
                    ),
                    child: Text(
                      _friendlyDate(_date!),
                      style: TextStyle(
                        color: red,
                        fontSize: 13,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 0, 20, 12),
                    child: Text(
                      'Choose a time',
                      style: TextStyle(
                        color: ink,
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
                    child: Column(
                      children: [
                        for (final slot in _forDay(_date!))
                          Padding(
                            padding: const EdgeInsets.only(bottom: 8),
                            child: _AvailabilityTimeOption(
                              slot: slot,
                              selected: _slot?.id == slot.id,
                              background: background,
                              border: border,
                              ink: ink,
                              muted: muted,
                              red: red,
                              onPressed: () => setState(() => _slot = slot),
                            ),
                          ),
                      ],
                    ),
                  ),
                  Padding(
                    padding: const EdgeInsets.fromLTRB(20, 0, 20, 36),
                    child: SizedBox(
                      height: 52,
                      child: FilledButton(
                        key: const ValueKey('availability-calendar-confirm'),
                        onPressed: _slot == null
                            ? null
                            : () => Navigator.of(context).pop(_slot),
                        style: FilledButton.styleFrom(
                          backgroundColor: red,
                          foregroundColor: Colors.white,
                          disabledBackgroundColor: red.withValues(alpha: .3),
                          shape: const StadiumBorder(),
                        ),
                        child: Text(
                          _slot == null
                              ? 'Select a time to confirm'
                              : 'Confirm — ${_timeLabel(_slot!.startsAt)}',
                          maxLines: 1,
                          softWrap: false,
                          overflow: TextOverflow.ellipsis,
                          style: const TextStyle(
                            fontSize: 15,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ],
            ),
          ),
        ),
      ),
    );
  }
}

class _AvailabilityMonthArrow extends StatelessWidget {
  const _AvailabilityMonthArrow({
    required this.enabled,
    required this.icon,
    required this.background,
    required this.color,
    required this.onPressed,
  });
  final bool enabled;
  final IconData icon;
  final Color background;
  final Color color;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => SizedBox(
    width: 36,
    height: 36,
    child: IconButton(
      padding: EdgeInsets.zero,
      onPressed: enabled ? onPressed : null,
      style: IconButton.styleFrom(
        backgroundColor: enabled ? background : Colors.transparent,
        foregroundColor: color,
        disabledForegroundColor: color.withValues(alpha: .3),
        shape: const CircleBorder(),
      ),
      icon: Icon(icon, size: 20),
    ),
  );
}

class _AvailabilityDateGrid extends StatelessWidget {
  const _AvailabilityDateGrid({
    super.key,
    required this.month,
    required this.border,
    required this.ink,
    required this.red,
    required this.selectedDate,
    required this.isAvailable,
    required this.onSelect,
  });
  final DateTime month;
  final Color border;
  final Color ink;
  final Color red;
  final DateTime? selectedDate;
  final bool Function(DateTime) isAvailable;
  final ValueChanged<DateTime> onSelect;

  @override
  Widget build(BuildContext context) {
    final firstDay = DateTime(month.year, month.month, 1).weekday % 7;
    final count = DateUtils.getDaysInMonth(month.year, month.month);
    final cellCount = ((firstDay + count + 6) ~/ 7) * 7;
    final today = DateTime.now();
    return Padding(
      padding: const EdgeInsets.fromLTRB(16, 0, 16, 20),
      child: GridView.builder(
        key: const ValueKey('availability-calendar-days'),
        shrinkWrap: true,
        physics: const NeverScrollableScrollPhysics(),
        itemCount: cellCount,
        gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
          crossAxisCount: 7,
          mainAxisExtent: 39,
          mainAxisSpacing: 1,
        ),
        itemBuilder: (context, index) {
          final day = index - firstDay + 1;
          if (day < 1 || day > count) return const SizedBox.shrink();
          final date = DateTime(month.year, month.month, day);
          final available = isAvailable(date);
          final selected =
              selectedDate?.year == date.year &&
              selectedDate?.month == date.month &&
              selectedDate?.day == date.day;
          final isToday =
              date.year == today.year &&
              date.month == today.month &&
              date.day == today.day;
          return Center(
            child: SizedBox(
              width: 38,
              height: 38,
              child: TextButton(
                key: ValueKey(
                  'availability-date-${date.year}-${date.month}-$day',
                ),
                onPressed: available ? () => onSelect(date) : null,
                style: TextButton.styleFrom(
                  padding: EdgeInsets.zero,
                  backgroundColor: selected
                      ? red
                      : isToday
                      ? red.withValues(alpha: .1)
                      : Colors.transparent,
                  foregroundColor: selected
                      ? Colors.white
                      : available
                      ? (isToday ? red : ink)
                      : border,
                  shape: const CircleBorder(),
                ),
                child: Text(
                  '$day',
                  style: TextStyle(
                    fontSize: 14,
                    fontWeight: selected || isToday
                        ? FontWeight.w800
                        : FontWeight.w600,
                  ),
                ),
              ),
            ),
          );
        },
      ),
    );
  }
}

class _AvailabilityTimeOption extends StatelessWidget {
  const _AvailabilityTimeOption({
    required this.slot,
    required this.selected,
    required this.background,
    required this.border,
    required this.ink,
    required this.muted,
    required this.red,
    required this.onPressed,
  });
  final OfferingAvailability slot;
  final bool selected;
  final Color background;
  final Color border;
  final Color ink;
  final Color muted;
  final Color red;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => Material(
    color: selected ? red.withValues(alpha: .08) : background,
    borderRadius: BorderRadius.circular(16),
    child: InkWell(
      key: ValueKey('availability-time-slot-${slot.id}'),
      onTap: onPressed,
      borderRadius: BorderRadius.circular(16),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 14),
        decoration: BoxDecoration(
          border: Border.all(color: selected ? red : border, width: 2),
          borderRadius: BorderRadius.circular(16),
        ),
        child: Row(
          children: [
            Container(
              width: 20,
              height: 20,
              decoration: BoxDecoration(
                border: Border.all(color: selected ? red : muted, width: 2),
                shape: BoxShape.circle,
              ),
              child: selected
                  ? Center(
                      child: Container(
                        width: 10,
                        height: 10,
                        decoration: BoxDecoration(
                          color: red,
                          shape: BoxShape.circle,
                        ),
                      ),
                    )
                  : null,
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Text(
                _timeLabel(slot.startsAt),
                style: TextStyle(
                  color: ink,
                  fontSize: 14,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ),
            Text(
              '${slot.remaining} remaining',
              style: TextStyle(color: muted, fontSize: 12),
            ),
          ],
        ),
      ),
    ),
  );
}

String _monthName(int month) => const [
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
][month - 1];

String _friendlyDate(DateTime value) {
  const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  final day = days[DateTime(value.year, value.month, value.day).weekday % 7];
  return '$day, ${value.day} ${_monthName(value.month).substring(0, 3)} ${value.year}';
}

String _timeLabel(DateTime value) {
  final local = value.toLocal();
  final hour = local.hour % 12 == 0 ? 12 : local.hour % 12;
  final minute = local.minute.toString().padLeft(2, '0');
  return '$hour:$minute ${local.hour < 12 ? 'AM' : 'PM'}';
}

class _AvailabilitySection extends StatelessWidget {
  const _AvailabilitySection({
    required this.loading,
    required this.error,
    required this.slots,
    required this.canLoadMore,
    required this.loadingMore,
    required this.retry,
    required this.loadMore,
    required this.isDemo,
    required this.selectedSlot,
    required this.onChangeSlot,
  });
  final bool loading;
  final String? error;
  final List<OfferingAvailability> slots;
  final bool canLoadMore;
  final bool loadingMore;
  final VoidCallback? retry;
  final VoidCallback? loadMore;
  final bool isDemo;
  final OfferingAvailability? selectedSlot;
  final VoidCallback onChangeSlot;

  @override
  Widget build(BuildContext context) {
    if (isDemo) {
      final record = slots;
      // Availability for demo records is read from the centralized fixture.
      return _Section(
        title: 'Availability',
        child: record.isEmpty
            ? const Text(
                'Availability information is not provided for this demonstration.',
              )
            : Column(
                children: [
                  for (final slot in record) _SlotLine(slot: slot),
                  if (selectedSlot != null)
                    _SelectedAvailability(
                      slot: selectedSlot!,
                      onChange: onChangeSlot,
                    ),
                ],
              ),
      );
    }
    return _Section(
      title: 'Availability',
      child: loading
          ? const Center(
              child: Padding(
                padding: EdgeInsets.all(12),
                child: CircularProgressIndicator(),
              ),
            )
          : error != null
          ? Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  error!,
                  style: const TextStyle(color: FajiColors.textSecondary),
                ),
                const SizedBox(height: 8),
                TextButton(onPressed: retry, child: const Text('Retry')),
              ],
            )
          : slots.isEmpty
          ? const Text('No availability information is currently published.')
          : Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                for (final slot in slots) _SlotLine(slot: slot),
                if (selectedSlot != null)
                  _SelectedAvailability(
                    slot: selectedSlot!,
                    onChange: onChangeSlot,
                  ),
                if (canLoadMore)
                  Center(
                    child: TextButton(
                      onPressed: loadingMore ? null : loadMore,
                      child: Text(loadingMore ? 'Loading…' : 'Load more times'),
                    ),
                  ),
              ],
            ),
    );
  }
}

class _SlotLine extends StatelessWidget {
  const _SlotLine({required this.slot});
  final OfferingAvailability slot;
  @override
  Widget build(BuildContext context) => Padding(
    key: ValueKey('availability-slot-${slot.id}'),
    padding: const EdgeInsets.symmetric(vertical: 5),
    child: _InfoLine(
      icon: Icons.schedule_outlined,
      text:
          '${_dateTime(slot.startsAt)} · ${slot.remaining} remaining${_slotStatus(slot)}',
    ),
  );
}

class _SelectedAvailability extends StatelessWidget {
  const _SelectedAvailability({required this.slot, required this.onChange});
  final OfferingAvailability slot;
  final VoidCallback onChange;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(top: 10),
    child: Row(
      children: [
        Expanded(
          child: Text(
            'Selected: ${_dateTime(slot.startsAt)}',
            style: const TextStyle(
              color: FajiColors.textPrimary,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
        TextButton(onPressed: onChange, child: const Text('Change')),
      ],
    ),
  );
}

String _slotStatus(OfferingAvailability slot) {
  if (slot.remaining <= 0) return ' · Full';
  if (!slot.endsAt.isAfter(slot.startsAt)) return ' · Unavailable';
  if (!slot.startsAt.isAfter(DateTime.now())) return ' · Expired';
  return '';
}

bool _slotEligible(OfferingAvailability slot) =>
    slot.remaining > 0 &&
    slot.endsAt.isAfter(slot.startsAt) &&
    slot.startsAt.isAfter(DateTime.now());

class _Section extends StatelessWidget {
  const _Section({required this.title, required this.child});
  final String title;
  final Widget child;
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      color: FajiColors.surface,
      borderRadius: BorderRadius.circular(14),
      border: Border.all(color: FajiColors.border),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          title,
          style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 15),
        ),
        const SizedBox(height: 10),
        child,
      ],
    ),
  );
}

class _InfoLine extends StatelessWidget {
  const _InfoLine({required this.icon, required this.text});
  final IconData icon;
  final String text;
  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Icon(icon, size: 18, color: FajiColors.primary),
      const SizedBox(width: 8),
      Expanded(child: Text(text, style: const TextStyle(height: 1.4))),
    ],
  );
}

class _MessageState extends StatelessWidget {
  const _MessageState({required this.message, this.onRetry});
  final String message;
  final Future<void> Function()? onRetry;
  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(message, textAlign: TextAlign.center),
          if (onRetry != null) ...[
            const SizedBox(height: 12),
            FilledButton(onPressed: onRetry, child: const Text('Retry')),
          ],
        ],
      ),
    ),
  );
}

DiscoverySelectionType _selectionType(OfferingKind kind) => switch (kind) {
  OfferingKind.product => DiscoverySelectionType.product,
  OfferingKind.service => DiscoverySelectionType.service,
  OfferingKind.event => DiscoverySelectionType.event,
  OfferingKind.package => DiscoverySelectionType.package,
};

String _kindLabel(OfferingKind kind) => switch (kind) {
  OfferingKind.product => 'Product',
  OfferingKind.service => 'Service',
  OfferingKind.event => 'Event',
  OfferingKind.package => 'Package',
};

String _dateTime(DateTime value) {
  final local = value.toLocal();
  final month = const [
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
  ][local.month - 1];
  final hour = local.hour % 12 == 0 ? 12 : local.hour % 12;
  final minute = local.minute.toString().padLeft(2, '0');
  final suffix = local.hour < 12 ? 'AM' : 'PM';
  return '$month ${local.day}, ${local.year} · $hour:$minute $suffix';
}

String _dateRange(EventOfferingDetails event) =>
    '${_dateTime(event.startsAt)} – ${_dateTime(event.endsAt)}';

String _availabilityRange(EventAvailability availability) =>
    '${_dateTime(availability.startsAt)} – ${_dateTime(availability.endsAt)}';

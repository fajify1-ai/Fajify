import 'dart:async';

import 'package:faji_flutter_api_client/faji_flutter_api_client.dart';
import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';
import '../../../auth/presentation/customer_auth_navigation.dart';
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
  String? _detailError;
  String? _availabilityError;
  int _generation = 0;
  final Set<String> _slotIds = {};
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
        oldWidget.destination.eventAvailabilityResourceId !=
            widget.destination.eventAvailabilityResourceId ||
        oldWidget.repository != widget.repository ||
        oldWidget.demoConfiguration.isEnabled !=
            widget.demoConfiguration.isEnabled) {
      _generation++;
      _offering = null;
      _demo = null;
      _slots = const [];
      _slotIds.clear();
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
    if (offering == null || widget.destination.isPlaceholder || _isEvent)
      return;
    final offset = reset ? 0 : _nextOffset;
    if (offset == null || !_requestedOffsets.add(offset)) return;
    final generation = _generation;
    setState(() {
      if (reset) {
        _slots = const [];
        _slotIds.clear();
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
      setState(() {
        _slots = [..._slots, ...additions];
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
    final id = widget.destination.eventAvailabilityResourceId;
    if (id == null) return null;
    return _repository.loadEventAvailability(id);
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
                      isDemo: _demo != null,
                    ),
                  ),
                  if (_demo != null)
                    const SliverToBoxAdapter(child: _DemoNotice()),
                  SliverToBoxAdapter(
                    child: Padding(
                      padding: const EdgeInsets.fromLTRB(20, 22, 20, 36),
                      child: _OfferingContent(
                        offering: offering,
                        demo: _demo,
                        loadingAvailability: _loadingAvailability,
                        availabilityError: _availabilityError,
                        slots: _slots,
                        canLoadMore: _nextOffset != null,
                        loadingMore: _loadingMore,
                        retryAvailability: _isEvent
                            ? null
                            : () => _loadAvailability(reset: _slots.isEmpty),
                        loadMore: _isEvent ? null : () => _loadAvailability(),
                        loadEventAvailability: _loadEventAvailability,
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
  const _OfferingHero({required this.offering, required this.isDemo});
  final OfferingDetail offering;
  final bool isDemo;

  @override
  Widget build(BuildContext context) {
    final media = [...offering.media]
      ..sort((a, b) => a.position.compareTo(b.position));
    return SizedBox(
      height: 300 + MediaQuery.viewPaddingOf(context).top,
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
          const DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  Color(0x55000000),
                  Colors.transparent,
                  Color(0x99000000),
                ],
              ),
            ),
          ),
          Positioned(
            top: MediaQuery.viewPaddingOf(context).top + 10,
            left: 16,
            child: Semantics(
              button: true,
              label: 'Go back',
              child: IconButton.filledTonal(
                onPressed: () => Navigator.of(context).maybePop(),
                style: IconButton.styleFrom(
                  backgroundColor: Colors.white.withValues(alpha: .92),
                  foregroundColor: FajiColors.textPrimary,
                ),
                icon: const Icon(Icons.arrow_back),
              ),
            ),
          ),
          Positioned(
            left: 20,
            right: 20,
            bottom: 24,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  isDemo
                      ? 'DEVELOPMENT DEMONSTRATION · ${_kindLabel(offering.kind).toUpperCase()}'
                      : _kindLabel(offering.kind).toUpperCase(),
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 12,
                    letterSpacing: 1.1,
                    fontWeight: FontWeight.w800,
                  ),
                ),
                const SizedBox(height: 5),
                Text(
                  offering.name,
                  maxLines: 3,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontFamily: FajiTypography.headingFamily,
                    color: Colors.white,
                    fontSize: 25,
                    height: 1.13,
                    fontWeight: FontWeight.w800,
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

class _OfferingContent extends StatelessWidget {
  const _OfferingContent({
    required this.offering,
    required this.demo,
    required this.loadingAvailability,
    required this.availabilityError,
    required this.slots,
    required this.canLoadMore,
    required this.loadingMore,
    required this.retryAvailability,
    required this.loadMore,
    required this.loadEventAvailability,
    required this.onBack,
  });

  final OfferingDetail offering;
  final DiscoveryDemoOffering? demo;
  final bool loadingAvailability;
  final String? availabilityError;
  final List<OfferingAvailability> slots;
  final bool canLoadMore;
  final bool loadingMore;
  final VoidCallback? retryAvailability;
  final VoidCallback? loadMore;
  final Future<EventAvailability?> Function() loadEventAvailability;
  final VoidCallback onBack;

  @override
  Widget build(BuildContext context) {
    final price = offering.price;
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
        if (offering.kind == OfferingKind.event)
          _EventAvailabilitySection(load: loadEventAvailability)
        else
          _AvailabilitySection(
            loading: loadingAvailability,
            error: availabilityError,
            slots: slots,
            canLoadMore: canLoadMore,
            loadingMore: loadingMore,
            retry: retryAvailability,
            loadMore: loadMore,
            isDemo: demo != null,
          ),
        const SizedBox(height: 20),
        SizedBox(
          width: double.infinity,
          height: 50,
          child: OutlinedButton(
            onPressed: null,
            child: Text(_disabledActionLabel(offering)),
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
  });
  final bool loading;
  final String? error;
  final List<OfferingAvailability> slots;
  final bool canLoadMore;
  final bool loadingMore;
  final VoidCallback? retry;
  final VoidCallback? loadMore;
  final bool isDemo;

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
                children: record.map((slot) => _SlotLine(slot: slot)).toList(),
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

class _EventAvailabilitySection extends StatefulWidget {
  const _EventAvailabilitySection({required this.load});
  final Future<EventAvailability?> Function() load;

  @override
  State<_EventAvailabilitySection> createState() =>
      _EventAvailabilitySectionState();
}

class _EventAvailabilitySectionState extends State<_EventAvailabilitySection> {
  late Future<EventAvailability?> _future;
  @override
  void initState() {
    super.initState();
    _future = widget.load();
  }

  @override
  void didUpdateWidget(covariant _EventAvailabilitySection oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.load != widget.load) _future = widget.load();
  }

  @override
  Widget build(BuildContext context) => _Section(
    title: 'Availability',
    child: FutureBuilder<EventAvailability?>(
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
        final availability = snapshot.data;
        if (availability == null)
          return const Text('Event availability has not been published.');
        return Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              availability.remaining <= 0
                  ? 'No remaining availability'
                  : '${availability.remaining} remaining',
            ),
            const SizedBox(height: 5),
            Text(_availabilityRange(availability)),
          ],
        );
      },
    ),
  );
}

class _SlotLine extends StatelessWidget {
  const _SlotLine({required this.slot});
  final OfferingAvailability slot;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 5),
    child: _InfoLine(
      icon: Icons.schedule_outlined,
      text: '${_dateTime(slot.startsAt)} · ${slot.remaining} remaining',
    ),
  );
}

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

class _DemoNotice extends StatelessWidget {
  const _DemoNotice();
  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    color: const Color(0xFFFFF1E6),
    padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 10),
    child: const Text(
      'DEVELOPMENT DEMONSTRATION · Not live inventory',
      textAlign: TextAlign.center,
      style: TextStyle(
        color: Color(0xFF8A3D00),
        fontSize: 12,
        fontWeight: FontWeight.w800,
      ),
    ),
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

String _disabledActionLabel(OfferingDetail offering) => switch (offering.kind) {
  OfferingKind.product when offering.customerOrderEnabled =>
    'Ordering coming in a later milestone',
  OfferingKind.service when offering.customerReservationEnabled =>
    'Reservations coming in a later milestone',
  OfferingKind.event => 'Ticketing coming in a later milestone',
  OfferingKind.package => 'Package booking coming in a later milestone',
  _ => 'Currently view only',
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

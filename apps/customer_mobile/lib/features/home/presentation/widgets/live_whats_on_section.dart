import 'dart:async';

import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../auth/presentation/auth_scope.dart';
import '../../../auth/presentation/customer_auth_navigation.dart';
import '../../../customer_app_services.dart';
import '../../../wishlist/data/models/wishlist_item.dart';
import '../../../wishlist/data/repositories/wishlist_repository.dart';
import '../../data/models/discovery_presentations.dart';
import '../../data/models/whats_on_item.dart';
import '../../data/repositories/home_business_repository.dart';
import 'whats_on_section.dart';

/// Public, published event catalogue; never substitutes demo ticket inventory.
class LiveWhatsOnSection extends StatefulWidget {
  const LiveWhatsOnSection({
    required this.repository,
    this.fullList = false,
    super.key,
  });

  final CustomerDiscoveryRepository repository;
  final bool fullList;

  @override
  State<LiveWhatsOnSection> createState() => _LiveWhatsOnSectionState();
}

class _LiveWhatsOnSectionState extends State<LiveWhatsOnSection> {
  final List<OfferingSummary> _events = [];
  bool _loading = true;
  bool _failed = false;
  int? _nextOffset;
  int _generation = 0;

  @override
  void initState() {
    super.initState();
    unawaited(_load());
  }

  @override
  void didUpdateWidget(covariant LiveWhatsOnSection oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository) unawaited(_load());
  }

  Future<void> _load({bool more = false}) async {
    final generation = ++_generation;
    final offset = more ? _nextOffset : 0;
    if (offset == null) return;
    setState(() {
      _loading = true;
      _failed = false;
      if (!more) {
        _events.clear();
        _nextOffset = null;
      }
    });
    try {
      final page = await widget.repository.loadOfferings(
        category: OfferingKind.event,
        offset: offset,
        limit: widget.fullList ? 20 : 8,
      );
      if (!mounted || generation != _generation) return;
      setState(() {
        final ids = _events.map((event) => event.id).toSet();
        _events.addAll(
          page.items.where(
            (event) =>
                event.kind == OfferingKind.event &&
                _destination(event).isValid &&
                ids.add(event.id),
          ),
        );
        _nextOffset = page.nextOffset;
        _loading = false;
      });
    } on UnsupportedError {
      if (!mounted || generation != _generation) return;
      setState(() => _loading = false);
    } catch (_) {
      if (!mounted || generation != _generation) return;
      setState(() {
        _loading = false;
        _failed = true;
      });
    }
  }

  CustomerOfferingDestination _destination(OfferingSummary event) =>
      CustomerOfferingDestination(
        offeringId: event.id,
        businessId: event.businessId,
        branchId: event.branchId,
        type: DiscoverySelectionType.event,
      );

  void _open(BuildContext context, OfferingSummary event) {
    final destination = _destination(event);
    if (!destination.isValid) return;
    final auth = AuthScope.maybeOf(context);
    if (auth != null) {
      openCustomerOfferingDestination(context, auth, destination);
    } else {
      Navigator.of(
        context,
      ).pushNamed(CustomerDestination.offeringDetail, arguments: destination);
    }
  }

  WhatsOnItem _card(OfferingSummary event) => WhatsOnItem(
    id: event.id,
    title: event.name,
    category: 'Event',
    subtitle: event.branchName,
    ctaText: 'View details',
    image: 'assets/home_images/photo-1470225620780-dba8ba36b745.jpg',
    promoText: 'Illustrative photo',
    // Catalogue summaries carry no event-resource ID, image or date.
    // The detail flow revalidates the selected offering before any action.
  );

  Future<void> _save(OfferingSummary event) async {
    final repository = WishlistRepository.instance;
    await repository.toggle(
      WishlistItem(
        id: 'offering_${event.id}',
        sourceId: event.id,
        sourceType: WishlistSourceType.business,
        businessId: event.businessId,
        branchId: event.branchId,
        catalogueId: event.id,
        title: event.name,
        imageUrl: '',
        category: 'event',
        location: event.address ?? event.branchName,
        price: int.tryParse(event.priceMinor),
        rating: null,
        isPlaceholder: false,
        createdAt: DateTime.now(),
      ),
    );
    if (mounted && repository.actionError.isNotEmpty) {
      ScaffoldMessenger.of(context)
          .showSnackBar(SnackBar(content: Text(repository.actionError)));
    }
  }

  @override
  Widget build(BuildContext context) {
    final services = CustomerServicesScope.maybeOf(context);
    final canSave = services?.subject != null;
    return AnimatedBuilder(
      animation: WishlistRepository.instance,
      builder: (context, _) {
        if (_loading && _events.isEmpty) {
          return const SizedBox(
            key: ValueKey('home-whats-on-loading'),
            height: 173,
            child: Center(child: CircularProgressIndicator()),
          );
        }
        if (_events.isEmpty) {
          return Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              if (!widget.fullList)
                Text(
                  "What's On",
                  style: Theme.of(context).textTheme.titleLarge,
                ),
              const SizedBox(height: 10),
              ClipRRect(
                key: const ValueKey('home-whats-on-unavailable'),
                borderRadius: BorderRadius.circular(20),
                child: SizedBox(
                  width: double.infinity,
                  height: 130,
                  child: Stack(
                    fit: StackFit.expand,
                    children: [
                      Image.asset(
                        'assets/home_images/photo-1470225620780-dba8ba36b745.jpg',
                        fit: BoxFit.cover,
                        excludeFromSemantics: true,
                      ),
                      const DecoratedBox(
                        decoration: BoxDecoration(
                          gradient: LinearGradient(
                            begin: Alignment.topCenter,
                            end: Alignment.bottomCenter,
                            colors: [Color(0x33000000), Color(0xe6000000)],
                          ),
                        ),
                      ),
                      Padding(
                        padding: const EdgeInsets.all(16),
                        child: Align(
                          alignment: Alignment.bottomLeft,
                          child: Text(
                            _failed ? 'Unable to load featured events.' : 'Featured events and offers are not available yet.',
                            style: const TextStyle(
                              color: Colors.white,
                              fontSize: 14,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              if (_failed)
                TextButton(
                  onPressed: () => _load(),
                  child: const Text('Retry events'),
                ),
            ],
          );
        }
        if (!widget.fullList) {
          return WhatsOnSection(
            items: _events.map(_card).toList(growable: false),
            savedIds: WishlistRepository.instance.savedIds,
            onSaved: canSave
                ? (item) => _save(_events.firstWhere((e) => e.id == item.id))
                : null,
            onCtaPressed: (item) =>
                _open(context, _events.firstWhere((e) => e.id == item.id)),
            onSeeAll: () => Navigator.of(context).push<void>(
              MaterialPageRoute<void>(
                builder: (_) => Scaffold(
                  backgroundColor: FajiColors.background,
                  appBar: AppBar(title: const Text("What's On")),
                  body: Padding(
                    padding: const EdgeInsets.all(18),
                    child: LiveWhatsOnSection(
                      repository: widget.repository,
                      fullList: true,
                    ),
                  ),
                ),
              ),
            ),
          );
        }
        return ListView(
          children: [
            for (final event in _events)
              Card(
                key: ValueKey('live-event-${event.id}'),
                child: ListTile(
                  leading: const Icon(Icons.event_outlined),
                  title: Text(event.name),
                  subtitle: Text(event.branchName),
                  onTap: () => _open(context, event),
                  trailing: canSave
                      ? IconButton(
                          tooltip: 'Save event',
                          onPressed: () => _save(event),
                          icon: Icon(
                            WishlistRepository.instance.isSaved(event.id)
                                ? Icons.favorite
                                : Icons.favorite_border,
                          ),
                        )
                      : const Icon(Icons.chevron_right),
                ),
              ),
            if (_failed)
              TextButton(
                onPressed: () => _load(more: true),
                child: const Text('Retry events'),
              )
            else if (_nextOffset != null)
              TextButton(
                onPressed: _loading ? null : () => _load(more: true),
                child: Text(_loading ? 'Loading…' : 'Load more'),
              ),
          ],
        );
      },
    );
  }
}

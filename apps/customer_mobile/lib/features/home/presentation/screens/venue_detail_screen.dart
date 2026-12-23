import 'dart:async';

import 'package:faji_flutter_api_client/faji_flutter_api_client.dart';
import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';
import '../../../auth/presentation/auth_scope.dart';
import '../../../auth/presentation/customer_auth_navigation.dart';
import '../../../bookings/presentation/screens/reservation_screen.dart';
import '../../../bookings/presentation/screens/my_tickets_screen.dart';
import '../../../commerce/presentation/screens/checkout_screen.dart';
import '../../../commerce/presentation/screens/confirmation_screen.dart';
import '../../../commerce/data/customer_demo_commerce_state.dart';
import '../../data/development_discovery_placeholders.dart';
import '../../data/models/discovery_presentations.dart';
import '../../data/models/home_discovery_query.dart';
import '../../data/repositories/home_business_repository.dart';
import '../widgets/discovery_media_image.dart';
import '../widgets/offering_cards.dart';
import '../../../wishlist/data/repositories/wishlist_repository.dart';
import '../../../wishlist/data/models/wishlist_item.dart';

/// Protected venue details screen backed by the public discovery API.
class VenueDetailScreen extends StatefulWidget {
  const VenueDetailScreen({
    required this.destination,
    this.repository,
    this.demoConfiguration = DiscoveryDemoConfiguration.development,
    super.key,
  });

  final CustomerVenueDestination destination;
  final CustomerDiscoveryRepository? repository;
  final DiscoveryDemoConfiguration demoConfiguration;

  @override
  State<VenueDetailScreen> createState() => _VenueDetailScreenState();
}

class _VenueDetailScreenState extends State<VenueDetailScreen> {
  late CustomerDiscoveryRepository _repository;
  VenueDetail? _venue;
  List<VenueReview> _reviews = const [];
  int? _nextReviewOffset;
  bool _loading = true;
  bool _loadingReviews = true;
  bool _loadingMoreReviews = false;
  String? _detailError;
  String? _reviewError;
  int _detailGeneration = 0;
  int _reviewGeneration = 0;
  final Set<String> _reviewIds = {};
  final Set<int> _requestedReviewOffsets = {};
  List<OfferingSummary> _offerings = const [];
  int? _nextOfferingOffset;
  OfferingKind? _selectedOfferingKind;
  String? _selectedDemoCategory;
  String? _offeringQuery;
  final _catalogueKey = GlobalKey();
  final _menuSearch = TextEditingController();
  bool _loadingOfferings = false;
  bool _loadingMoreOfferings = false;
  String? _offeringError;
  int _offeringGeneration = 0;
  final Set<String> _offeringIds = {};
  final Set<int> _requestedOfferingOffsets = {};

  @override
  void initState() {
    super.initState();
    _repository = widget.repository ?? HomeBusinessRepository();
    if (!widget.destination.isValid) {
      _loading = false;
      _detailError = 'This venue link is not valid.';
    } else if (widget.destination.isPlaceholder) {
      _loadDemoVenue();
    } else {
      unawaited(_loadDetail());
    }
  }

  @override
  void didUpdateWidget(covariant VenueDetailScreen oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.repository != widget.repository) {
      _repository = widget.repository ?? HomeBusinessRepository();
    }
    if (oldWidget.destination.venueId != widget.destination.venueId ||
        oldWidget.destination.businessId != widget.destination.businessId ||
        oldWidget.destination.isPlaceholder !=
            widget.destination.isPlaceholder ||
        oldWidget.repository != widget.repository ||
        oldWidget.demoConfiguration.isEnabled !=
            widget.demoConfiguration.isEnabled) {
      _detailGeneration++;
      _reviewGeneration++;
      _venue = null;
      _reviews = const [];
      _reviewIds.clear();
      _requestedReviewOffsets.clear();
      _offeringGeneration++;
      _offerings = const [];
      _offeringIds.clear();
      _requestedOfferingOffsets.clear();
      _nextOfferingOffset = null;
      _selectedOfferingKind = null;
      _selectedDemoCategory = null;
      _offeringQuery = null;
      _menuSearch.clear();
      _offeringError = null;
      _loadingOfferings = false;
      _nextReviewOffset = null;
      _loading = true;
      _loadingReviews = true;
      _detailError = null;
      _reviewError = null;
      if (!widget.destination.isValid) {
        _loading = false;
        _detailError = 'This venue link is not valid.';
      } else if (widget.destination.isPlaceholder) {
        _loadDemoVenue();
      } else {
        unawaited(_loadDetail());
      }
    }
  }

  void _loadDemoVenue() {
    if (!widget.demoConfiguration.isEnabled) {
      _loading = false;
      _detailError = 'Demonstration venues are disabled in this build.';
      return;
    }
    final record = DiscoveryDemoPlaceholders.venueById(
      widget.destination.venueId,
    );
    if (record == null ||
        record.summary.businessId != widget.destination.businessId) {
      _loading = false;
      _detailError = 'This demonstration venue is not available.';
      return;
    }
    _venue = record.detail;
    _reviews = record.reviews;
    _nextReviewOffset = null;
    _loading = false;
    _loadingReviews = false;
    _detailError = null;
    _reviewError = null;
    _offerings = _demoOfferings
        .map((item) => item.summary)
        .toList(growable: false);
    _nextOfferingOffset = null;
    _loadingOfferings = false;
    _offeringError = null;
  }

  @override
  void dispose() {
    _menuSearch.dispose();
    _detailGeneration++;
    _reviewGeneration++;
    super.dispose();
  }

  Future<void> _loadDetail() async {
    final generation = ++_detailGeneration;
    setState(() {
      _loading = true;
      _detailError = null;
    });
    try {
      final result = await _repository.loadVenue(widget.destination.venueId);
      if (!mounted || generation != _detailGeneration) return;
      if (result.id != widget.destination.venueId ||
          result.businessId != widget.destination.businessId) {
        setState(() {
          _loading = false;
          _detailError = 'Venue information could not be verified.';
        });
        return;
      }
      setState(() {
        _venue = result;
        _loading = false;
        _detailError = null;
      });
      unawaited(_loadOfferings(reset: true));
      unawaited(_loadReviews(reset: true));
    } catch (error) {
      if (!mounted || generation != _detailGeneration) return;
      setState(() {
        _loading = false;
        _detailError = _friendlyError(error);
      });
    }
  }

  bool get _isDemoVenue => widget.destination.isPlaceholder;

  List<DiscoveryDemoOffering> get _demoOfferings => DiscoveryDemoPlaceholders
      .offerings
      .where((offering) => offering.summary.branchId == _venue?.id)
      .toList(growable: false);

  DiscoveryDemoVenuePresentation? get _demoPresentation => _isDemoVenue
      ? DiscoveryDemoPlaceholders.venueById(widget.destination.venueId)
            ?.presentation
      : null;

  Future<void> _loadOfferings({bool reset = false}) async {
    final venue = _venue;
    if (venue == null) return;
    if (_isDemoVenue) {
      final rows = _demoOfferings
          .where((item) {
            final kindMatches =
                _selectedOfferingKind == null ||
                item.summary.kind == _selectedOfferingKind;
            final categoryMatches =
                _selectedDemoCategory == null ||
                item.menuCategory == _selectedDemoCategory;
            return kindMatches && categoryMatches;
          })
          .map((item) => item.summary)
          .toList(growable: false);
      setState(() {
        _offerings = rows;
        _nextOfferingOffset = null;
        _loadingOfferings = false;
        _loadingMoreOfferings = false;
        _offeringError = null;
      });
      return;
    }
    final offset = reset ? 0 : _nextOfferingOffset;
    if (offset == null) return;
    if (reset) {
      _offeringGeneration++;
      _offeringIds.clear();
      _requestedOfferingOffsets.clear();
    }
    if (!_requestedOfferingOffsets.add(offset)) return;
    final generation = _offeringGeneration;
    setState(() {
      if (reset) {
        _offerings = const [];
        _nextOfferingOffset = null;
        _loadingOfferings = true;
      } else {
        _loadingMoreOfferings = true;
      }
      _offeringError = null;
    });
    try {
      final page = await _repository.loadOfferings(
        query: HomeDiscoveryQuery(q: _offeringQuery),
        branchId: venue.id,
        category: _selectedOfferingKind,
        offset: offset,
        limit: 20,
      );
      if (!mounted || generation != _offeringGeneration) return;
      final scoped = page.items.where(
        (item) =>
            item.branchId == venue.id && item.businessId == venue.businessId,
      );
      final additions = scoped.where((item) => _offeringIds.add(item.id));
      setState(() {
        _offerings = [..._offerings, ...additions];
        _nextOfferingOffset =
            page.nextOffset != null &&
                page.nextOffset! > offset &&
                page.nextOffset! <= 10000
            ? page.nextOffset
            : null;
        _loadingOfferings = false;
        _loadingMoreOfferings = false;
      });
    } catch (error) {
      if (!mounted || generation != _offeringGeneration) return;
      setState(() {
        _loadingOfferings = false;
        _loadingMoreOfferings = false;
        _requestedOfferingOffsets.remove(offset);
        _offeringError = _friendlyError(error);
      });
    }
  }

  void _selectOfferingKind(OfferingKind? kind) {
    if (_selectedOfferingKind == kind && _selectedDemoCategory == null) return;
    setState(() {
      _selectedOfferingKind = kind;
      _selectedDemoCategory = null;
    });
    unawaited(_loadOfferings(reset: true));
  }

  void _selectDemoCategory(String? category) {
    if (_selectedDemoCategory == category && _selectedOfferingKind == null) {
      return;
    }
    setState(() {
      _selectedDemoCategory = category;
      _selectedOfferingKind = null;
    });
    unawaited(_loadOfferings(reset: true));
  }

  Future<void> _loadReviews({bool reset = false}) async {
    final venue = _venue;
    if (venue == null) return;
    final offset = reset ? 0 : _nextReviewOffset;
    if (offset == null) return;
    if (reset) {
      _requestedReviewOffsets.clear();
    }
    if (!_requestedReviewOffsets.add(offset)) return;
    final generation = reset ? ++_reviewGeneration : _reviewGeneration;
    if (reset) {
      _reviewIds.clear();
      setState(() {
        _reviews = const [];
        _nextReviewOffset = null;
        _reviewError = null;
        _loadingReviews = true;
      });
    } else {
      setState(() {
        _loadingMoreReviews = true;
        _reviewError = null;
      });
    }
    try {
      final page = await _repository.loadVenueReviews(
        venue.id,
        offset: offset,
        limit: 20,
      );
      if (!mounted || generation != _reviewGeneration) return;
      final unique = page.items.where((review) => _reviewIds.add(review.id));
      setState(() {
        _reviews = [..._reviews, ...unique];
        _nextReviewOffset =
            page.nextOffset != null &&
                page.nextOffset! > offset &&
                page.nextOffset! <= 10000
            ? page.nextOffset
            : null;
        _loadingReviews = false;
        _loadingMoreReviews = false;
        _reviewError = null;
      });
    } catch (error) {
      if (!mounted || generation != _reviewGeneration) return;
      setState(() {
        _loadingReviews = false;
        _loadingMoreReviews = false;
        _requestedReviewOffsets.remove(offset);
        _reviewError = _friendlyError(error);
      });
    }
  }

  String _friendlyError(Object error) {
    if (error is ApiFailure) {
      return switch (error.kind) {
        ApiFailureKind.timeout =>
          'The request timed out. Check your connection and retry.',
        ApiFailureKind.network =>
          'You appear to be offline. Check your connection and retry.',
        ApiFailureKind.redirect =>
          'A secure connection could not be established.',
        ApiFailureKind.tls => 'A secure connection could not be established.',
        ApiFailureKind.invalidResponse =>
          'Venue information could not be read. Please retry.',
        ApiFailureKind.configuration =>
          'Venue discovery is not configured on this build.',
        ApiFailureKind.rateLimited =>
          'Too many requests. Please wait a moment and retry.',
        ApiFailureKind.unavailable =>
          'Venue information is temporarily unavailable.',
        ApiFailureKind.http when error.statusCode == 404 =>
          'This venue is no longer available.',
        ApiFailureKind.http =>
          'Venue information could not be loaded. Please retry.',
      };
    }
    return 'Venue information is temporarily unavailable. Please retry.';
  }

  @override
  Widget build(BuildContext context) {
    final venue = _venue;
    return AnimatedBuilder(
      animation: WishlistRepository.instance,
      builder: (context, _) => Scaffold(
        backgroundColor: FajiColors.background,
        body: SafeArea(
          top: false,
          child: _loading && venue == null
              ? _InitialState(message: 'Loading venue…')
              : _detailError != null && venue == null
              ? _InitialState(
                  message: _detailError!,
                  onRetry: widget.destination.isPlaceholder
                      ? null
                      : _loadDetail,
                )
              : venue == null
              ? const _InitialState(
                  message: 'Venue information is unavailable.',
                )
              : CustomScrollView(
                  key: const ValueKey('venue-detail-scroll'),
                  slivers: [
                    SliverToBoxAdapter(
                      child: AnimatedBuilder(
                        animation: WishlistRepository.instance,
                        builder: (context, _) => _VenueGallery(
                          venue: venue,
                          saved:
                              widget.destination.isPlaceholder &&
                              WishlistRepository.instance.isSaved(venue.id),
                          onSave: widget.destination.isPlaceholder
                              ? () => WishlistRepository.instance.toggle(
                                  WishlistItem.fromVenue(
                                    venue,
                                    isPlaceholder: true,
                                  ),
                                )
                              : null,
                        ),
                      ),
                    ),
                    SliverToBoxAdapter(
                      child: Transform.translate(
                        offset: const Offset(0, -24),
                        child: Container(
                          decoration: const BoxDecoration(
                            color: FajiColors.surface,
                            borderRadius: BorderRadius.vertical(
                              top: Radius.circular(28),
                            ),
                          ),
                          padding: const EdgeInsets.fromLTRB(20, 22, 20, 24),
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              _Identity(venue: venue),
                              const SizedBox(height: 14),
                              _VenueStatusRow(
                                venue: venue,
                                demoPresentation: _demoPresentation,
                              ),
                              const SizedBox(height: 16),
                              _VenueStatistics(
                                venue: venue,
                                demoPresentation: _demoPresentation,
                              ),
                              const SizedBox(height: 16),
                              _VenueReservationAction(
                                label: _demoPresentation?.actionLabel ?? (_isDemoVenue ? null : 'Choose a published service'),
                                onPressed: () =>
                                    _prepareVenueReservation(venue),
                              ),
                              if (_demoPresentation?.promotionTitle != null &&
                                  _demoPresentation?.promotionDescription !=
                                      null) ...[
                                const SizedBox(height: 16),
                                _VenueDemoPromotion(
                                  presentation: _demoPresentation!,
                                  onPressed: () =>
                                      _prepareVenueReservation(venue),
                                ),
                              ],
                            ],
                          ),
                        ),
                      ),
                    ),
                    SliverToBoxAdapter(
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
                        child: _VenueCatalogue(
                          key: _catalogueKey,
                          searchController: _menuSearch,
                          onSearch: (value) {
                            final query = HomeDiscoveryQuery.normalize(value);
                            if (query == _offeringQuery) return;
                            setState(() => _offeringQuery = query);
                            unawaited(_loadOfferings(reset: true));
                          },
                          offerings: _offerings,
                          demoOfferings: _demoOfferings,
                          selectedKind: _selectedOfferingKind,
                          selectedDemoCategory: _selectedDemoCategory,
                          isDemo: widget.destination.isPlaceholder,
                          loading: _loadingOfferings,
                          loadingMore: _loadingMoreOfferings,
                          error: _offeringError,
                          canLoadMore: _nextOfferingOffset != null,
                          onKindSelected: _selectOfferingKind,
                          onDemoCategorySelected: _selectDemoCategory,
                          onRetry: () => _loadOfferings(reset: true),
                          onLoadMore: () => _loadOfferings(),
                          onSelected: _openOffering,
                          onToggleSaved: _toggleOfferingSaved,
                          onPrepareOffering: (offering) {
                            if (widget.destination.isPlaceholder &&
                                _venue != null) {
                              _prepareVenueReservation(_venue!);
                            } else {
                              _openOffering(offering);
                            }
                          },
                        ),
                      ),
                    ),
                    SliverToBoxAdapter(
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            if (venue.summary.trim().isNotEmpty) ...[
                              const _SectionHeading('About'),
                              const SizedBox(height: 8),
                              Text(
                                venue.summary.trim(),
                                style: const TextStyle(
                                  fontSize: 14,
                                  height: 1.55,
                                  color: FajiColors.textSecondary,
                                ),
                              ),
                              const SizedBox(height: 24),
                            ],
                            _ContactSection(venue: venue),
                            const SizedBox(height: 24),
                            _HoursSection(venue: venue),
                          ],
                        ),
                      ),
                    ),
                    SliverToBoxAdapter(
                      child: Padding(
                        padding: const EdgeInsets.fromLTRB(20, 0, 20, 40),
                        child: _ReviewsSection(
                          reviews: _reviews,
                          loading: _loadingReviews,
                          loadingMore: _loadingMoreReviews,
                          error: _reviewError,
                          hasMore: _nextReviewOffset != null,
                          onRetry: () => _loadReviews(reset: _reviews.isEmpty),
                          onLoadMore: () => _loadReviews(),
                          totalCount: venue.reviewCount,
                        ),
                      ),
                    ),
                  ],
                ),
        ),
      ),
    );
  }

  void _openOffering(OfferingSummary offering) {
    final selection = DiscoverySelection(
      type: switch (offering.kind) {
        OfferingKind.product => DiscoverySelectionType.product,
        OfferingKind.service => DiscoverySelectionType.service,
        OfferingKind.event => DiscoverySelectionType.event,
        OfferingKind.package => DiscoverySelectionType.package,
      },
      id: offering.id,
      businessId: offering.businessId,
      branchId: offering.branchId,
    );
    final destination = CustomerOfferingDestination.fromSelection(
      selection,
      isPlaceholder: widget.destination.isPlaceholder,
    );
    final auth = AuthScope.maybeOf(context);
    if (auth != null) {
      openCustomerOfferingDestination(context, auth, destination);
    } else if (destination.isValid) {
      Navigator.of(
        context,
      ).pushNamed(CustomerDestination.offeringDetail, arguments: destination);
    }
  }

  void _toggleOfferingSaved(OfferingSummary offering) {
    final placeholder = widget.destination.isPlaceholder;
    final demo = placeholder
        ? DiscoveryDemoPlaceholders.offeringById(offering.id)
        : null;
    final media = demo?.detail.media;
    final item = WishlistItem(
      id: 'offering_${offering.id}',
      sourceId: offering.id,
      sourceType: WishlistSourceType.business,
      businessId: offering.businessId,
      branchId: offering.branchId,
      catalogueId: placeholder ? null : offering.id,
      title: offering.name,
      imageUrl: media?.firstOrNull?.assetPath ?? '',
      category: offeringKindApiValue(offering.kind),
      location: offering.address?.trim().isNotEmpty == true
          ? offering.address!.trim()
          : offering.branchName,
      price: int.tryParse(offering.priceMinor),
      rating: null,
      isPlaceholder: placeholder,
      createdAt: DateTime.now(),
    );
    unawaited(WishlistRepository.instance.toggle(item));
  }

  void _prepareVenueReservation(VenueDetail venue) {
    if (widget.destination.isPlaceholder &&
        widget.demoConfiguration.isEnabled) {
      Navigator.of(context).push<void>(
        MaterialPageRoute(
          builder: (_) => ReservationScreen(
            onBack: () => Navigator.of(context).maybePop(),
            onContinue: (selection) {
              var recorded = false;
              Navigator.of(context).push<void>(
                MaterialPageRoute(
                  builder: (_) => CheckoutScreen(
                    totalNaira: 40000,
                    bookingDate: selection.date,
                    bookingTime: selection.time,
                    guests: selection.guests,
                    demoPreviewEnabled: widget.demoConfiguration.isEnabled,
                    merchantName: venue.name,
                    locationLabel: [venue.address, venue.city]
                        .whereType<String>()
                        .where((part) => part.trim().isNotEmpty)
                        .join(', '),
                    imageAsset:
                        DiscoveryDemoPlaceholders.venueById(
                          widget.destination.venueId,
                        )?.presentation.imageAsset ??
                        'assets/home_images/photo-1559339352-11d035aa65de.jpg',
                    onBack: () => Navigator.of(context).maybePop(),
                    onPreviewConfirmation: (preview) {
                      if (!recorded) {
                        recorded = true;
                        CustomerDemoCommerceState.instance.recordReservation(
                          title: venue.name,
                          date: preview.date,
                          time: preview.time,
                          guests: preview.guests,
                          location: venue.address ?? venue.city,
                        );
                      }
                      Navigator.of(context).push<void>(
                        MaterialPageRoute(
                          builder: (_) => ConfirmationScreen(
                            demoTicketPreviewEnabled:
                                widget.demoConfiguration.isEnabled,
                            reservationName: venue.name,
                            reservationDate: preview.date,
                            reservationTime: preview.time,
                            guests: preview.guests,
                            onBack: () => Navigator.of(context).maybePop(),
                            onHome: () =>
                                Navigator.of(context)
                                    .popUntil((route) => route.isFirst),
                            onTickets: () => Navigator.of(context).push<void>(
                              MaterialPageRoute(
                                builder: (_) => MyTicketsScreen(
                                  onBack: () =>
                                      Navigator.of(context).maybePop(),
                                  onTrack: () =>
                                      Navigator.of(context).maybePop(),
                                ),
                              ),
                            ),
                          ),
                        ),
                      );
                    },
                  ),
                ),
              );
            },
          ),
        ),
      );
      return;
    }
    if (!widget.destination.isPlaceholder) {
      // A live reservation needs a published service/availability ID rather
      // than a venue ID. Lead the customer to the real service catalogue.
      _menuSearch.clear();
      setState(() { _offeringQuery = null; _selectedOfferingKind = OfferingKind.service; });
      unawaited(_loadOfferings(reset: true));
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final target = _catalogueKey.currentContext;
        if (mounted && target != null) {
          unawaited(Scrollable.ensureVisible(target, duration: const Duration(milliseconds: 300), alignment: 0));
        }
      });
    }
  }
}

class _VenueCatalogue extends StatelessWidget {
  const _VenueCatalogue({
    super.key,
    required this.searchController,
    required this.onSearch,
    required this.offerings,
    required this.demoOfferings,
    required this.selectedKind,
    required this.selectedDemoCategory,
    required this.isDemo,
    required this.loading,
    required this.loadingMore,
    required this.error,
    required this.canLoadMore,
    required this.onKindSelected,
    required this.onDemoCategorySelected,
    required this.onRetry,
    required this.onLoadMore,
    required this.onSelected,
    required this.onToggleSaved,
    required this.onPrepareOffering,
  });

  final TextEditingController searchController;
  final ValueChanged<String> onSearch;
  final List<OfferingSummary> offerings;
  final List<DiscoveryDemoOffering> demoOfferings;
  final OfferingKind? selectedKind;
  final String? selectedDemoCategory;
  final bool isDemo;
  final bool loading;
  final bool loadingMore;
  final String? error;
  final bool canLoadMore;
  final ValueChanged<OfferingKind?> onKindSelected;
  final ValueChanged<String?> onDemoCategorySelected;
  final VoidCallback onRetry;
  final VoidCallback onLoadMore;
  final ValueChanged<OfferingSummary> onSelected;
  final ValueChanged<OfferingSummary> onToggleSaved;
  final ValueChanged<OfferingSummary> onPrepareOffering;

  @override
  Widget build(BuildContext context) {
    final categories = isDemo
        ? demoOfferings
              .map((item) => item.menuCategory)
              .whereType<String>()
              .toSet()
              .toList(growable: false)
        : const <String>[];
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        if (!isDemo) ...[
          const Text('Menu & experiences', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
          const SizedBox(height: 10),
          TextField(
            controller: searchController, textInputAction: TextInputAction.search,
            onSubmitted: onSearch,
            decoration: InputDecoration(
              hintText: 'Search this menu',
              prefixIcon: const Icon(Icons.search),
              suffixIcon: IconButton(tooltip: 'Search venue menu', icon: const Icon(Icons.arrow_forward),
                onPressed: () => onSearch(searchController.text)),
              filled: true, fillColor: FajiColors.surface,
              border: OutlineInputBorder(borderRadius: BorderRadius.circular(15)),
            ),
          ),
          const SizedBox(height: 12),
        ],
        SizedBox(
          height: 42,
          child: ListView(
            scrollDirection: Axis.horizontal,
            children: [
              _CatalogueChip(
                label: 'All',
                selected: selectedKind == null && selectedDemoCategory == null,
                onTap: () => isDemo
                    ? onDemoCategorySelected(null)
                    : onKindSelected(null),
              ),
              if (isDemo)
                for (final category in categories)
                  _CatalogueChip(
                    label: category,
                    selected: selectedDemoCategory == category,
                    onTap: () => onDemoCategorySelected(category),
                  )
              else
                for (final kind in OfferingKind.values)
                  _CatalogueChip(
                    label: offeringKindLabel(kind),
                    selected: selectedKind == kind,
                    onTap: () => onKindSelected(kind),
                  ),
            ],
          ),
        ),
        const SizedBox(height: 8),
        if (loading)
          const Padding(
            padding: EdgeInsets.symmetric(vertical: 28),
            child: Center(child: CircularProgressIndicator()),
          )
        else if (error != null)
          _CatalogueMessage(
            message: error!,
            actionLabel: 'Retry',
            onPressed: onRetry,
            actionKey: const ValueKey('venue-catalogue-retry'),
          )
        else if (offerings.isEmpty)
          const _CatalogueMessage(
            message: 'No offerings are published for this selection yet.',
          )
        else ...[
          for (final offering in offerings)
            _CatalogueOfferingTile(
              offering: offering,
              isDemo: isDemo,
              isSaved: WishlistRepository.instance.isSaved(offering.id),
              onToggleSaved: () => onToggleSaved(offering),
              onPrepareOffering: () => onPrepareOffering(offering),
              onTap: () => onSelected(offering),
            ),
          if (canLoadMore)
            Center(
              child: TextButton(
                onPressed: loadingMore ? null : onLoadMore,
                child: Text(loadingMore ? 'Loading…' : 'Load more'),
              ),
            ),
        ],
      ],
    );
  }
}

class _CatalogueChip extends StatelessWidget {
  const _CatalogueChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(right: 8),
    child: Semantics(
      button: true,
      selected: selected,
      label: '$label catalogue filter',
      child: ChoiceChip(
        label: Text(label),
        selected: selected,
        onSelected: (_) => onTap(),
        selectedColor: FajiColors.primary,
        labelStyle: TextStyle(
          color: selected ? Colors.white : FajiColors.textPrimary,
          fontWeight: FontWeight.w700,
        ),
        side: BorderSide(
          color: selected ? FajiColors.primary : FajiColors.border,
        ),
        shape: const StadiumBorder(),
        showCheckmark: false,
      ),
    ),
  );
}

class _CatalogueOfferingTile extends StatelessWidget {
  const _CatalogueOfferingTile({
    required this.offering,
    required this.isDemo,
    required this.isSaved,
    required this.onToggleSaved,
    required this.onPrepareOffering,
    required this.onTap,
  });
  final OfferingSummary offering;
  final bool isDemo;
  final bool isSaved;
  final VoidCallback onToggleSaved;
  final VoidCallback onPrepareOffering;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final demo = isDemo
        ? DiscoveryDemoPlaceholders.offeringById(offering.id)
        : null;
    final media =
        demo?.detail.media.where((item) => item.isSafeHttpsUrl).toList()
          ?..sort((a, b) => a.position.compareTo(b.position));
    final price = offering.price;
    return Semantics(
      button: true,
      label:
          '${offeringKindLabel(offering.kind)}, ${offering.name}, '
          '${price?.semanticLabel ?? 'price unavailable'}, view details',
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Container(
          constraints: const BoxConstraints(minHeight: 112),
          padding: const EdgeInsets.symmetric(vertical: 16),
          decoration: const BoxDecoration(
            border: Border(bottom: BorderSide(color: FajiColors.border)),
          ),
          child: Row(
            children: [
              SizedBox(
                width: 100,
                height: 80,
                child: ClipRRect(
                  borderRadius: BorderRadius.circular(14),
                  child: DiscoveryMediaImage(
                    media: media?.isNotEmpty == true ? media!.first : null,
                    semanticLabel: '${offering.name} image',
                  ),
                ),
              ),
              const SizedBox(width: 16),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: Text(
                            offering.name,
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                            style: const TextStyle(
                              color: FajiColors.textPrimary,
                              fontSize: 14,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                        ),
                        IconButton(
                          key: ValueKey('offering-save-${offering.id}'),
                          tooltip: isSaved
                              ? 'Remove from wishlist'
                              : 'Save offering',
                          visualDensity: VisualDensity.compact,
                          constraints: const BoxConstraints.tightFor(
                            width: 36,
                            height: 36,
                          ),
                          padding: EdgeInsets.zero,
                          onPressed: onToggleSaved,
                          icon: Icon(
                            isSaved ? Icons.favorite : Icons.favorite_border,
                            color: isSaved
                                ? FajiColors.primary
                                : FajiColors.textSecondary,
                            size: 20,
                          ),
                        ),
                      ],
                    ),
                    if (offering.description?.trim().isNotEmpty == true) ...[
                      const SizedBox(height: 4),
                      Text(
                        offering.description!,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          color: FajiColors.textSecondary,
                          fontSize: 12,
                          height: 1.35,
                        ),
                      ),
                    ],
                    const SizedBox(height: 4),
                    Text(
                      offeringKindLabel(offering.kind),
                      style: const TextStyle(
                        color: FajiColors.textSecondary,
                        fontSize: 11,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                    const SizedBox(height: 6),
                    Text(
                      price?.formatted ?? 'Price unavailable',
                      style: const TextStyle(
                        color: FajiColors.textPrimary,
                        fontSize: 14,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              if (offering.kind == OfferingKind.service ||
                  offering.kind == OfferingKind.event ||
                  offering.kind == OfferingKind.package)
                IconButton(
                  key: ValueKey('offering-calendar-${offering.id}'),
                  tooltip: 'Choose a date and time',
                  onPressed: onPrepareOffering,
                  icon: const Icon(
                    Icons.calendar_month_outlined,
                    color: FajiColors.primary,
                  ),
                )
              else
                const Icon(
                  Icons.chevron_right,
                  color: FajiColors.textSecondary,
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _CatalogueMessage extends StatelessWidget {
  const _CatalogueMessage({
    required this.message,
    this.actionLabel,
    this.onPressed,
    this.actionKey,
  });
  final String message;
  final String? actionLabel;
  final VoidCallback? onPressed;
  final Key? actionKey;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 22),
    child: Center(
      child: Column(
        children: [
          Text(message, textAlign: TextAlign.center),
          if (actionLabel != null && onPressed != null)
            TextButton(
              key: actionKey,
              onPressed: onPressed,
              child: Text(actionLabel!),
            ),
        ],
      ),
    ),
  );
}

class _VenueGallery extends StatefulWidget {
  const _VenueGallery({required this.venue, this.saved = false, this.onSave});
  final VenueDetail venue;
  final bool saved;
  final VoidCallback? onSave;

  @override
  State<_VenueGallery> createState() => _VenueGalleryState();
}

class _VenueGalleryState extends State<_VenueGallery>
    with WidgetsBindingObserver {
  Timer? _timer;
  int _index = 0;
  bool _active = true;

  List<DiscoveryMedia> get _media => [
    ...widget.venue.media,
    if (widget.venue.media.isEmpty && widget.venue.cover != null)
      widget.venue.cover!,
  ]..sort((a, b) => a.position.compareTo(b.position));

  bool _autoplayAllowed() {
    final query = MediaQuery.maybeOf(context);
    return _active &&
        !(query?.disableAnimations ?? false) &&
        !(query?.accessibleNavigation ?? false) &&
        _media.length > 1;
  }

  void _syncTimer() {
    _timer?.cancel();
    if (!_autoplayAllowed()) return;
    _timer = Timer.periodic(const Duration(milliseconds: 3500), (_) {
      if (!mounted || !_autoplayAllowed()) return;
      setState(() => _index = (_index + 1) % _media.length);
    });
  }

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    WidgetsBinding.instance.addPostFrameCallback((_) => _syncTimer());
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _syncTimer();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    _active = state == AppLifecycleState.resumed;
    _syncTimer();
  }

  @override
  void didUpdateWidget(covariant _VenueGallery oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.venue.id != widget.venue.id) {
      _index = 0;
    }
    _syncTimer();
  }

  @override
  void dispose() {
    _timer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final media = _media;
    return SizedBox(
      key: const ValueKey('venue-detail-gallery'),
      height: 260 + MediaQuery.viewPaddingOf(context).top,
      child: Stack(
        fit: StackFit.expand,
        children: [
          GestureDetector(
            onHorizontalDragEnd: media.length < 2
                ? null
                : (details) {
                    final velocity = details.primaryVelocity ?? 0;
                    if (velocity.abs() < 100) return;
                    setState(() {
                      _index =
                          (velocity < 0 ? _index + 1 : _index - 1) %
                          media.length;
                    });
                  },
            child: SizedBox.expand(
              child: media.isEmpty
                  ? const DiscoveryMediaImage(
                      media: null,
                      semanticLabel: 'Venue image unavailable',
                    )
                  : AnimatedSwitcher(
                      duration: const Duration(milliseconds: 700),
                      switchInCurve: Curves.easeInOut,
                      switchOutCurve: Curves.easeInOut,
                      child: DiscoveryMediaImage(
                        key: ValueKey(media[_index].id),
                        media: media[_index],
                        semanticLabel: media[_index].alt.trim().isNotEmpty
                            ? media[_index].alt
                            : '${widget.venue.name} photo ${_index + 1}',
                      ),
                    ),
            ),
          ),
          const DecoratedBox(
            decoration: BoxDecoration(
              gradient: LinearGradient(
                begin: Alignment.topCenter,
                end: Alignment.bottomCenter,
                colors: [
                  Color(0x52000000),
                  Colors.transparent,
                  Color(0x6F000000),
                ],
                stops: [0, .35, 1],
              ),
            ),
          ),
          Positioned(
            left: 16,
            top: MediaQuery.viewPaddingOf(context).top + 12,
            child: _HeroAction(
              tooltip: 'Back',
              icon: Icons.arrow_back_rounded,
              onPressed: () => Navigator.maybePop(context),
              size: 40,
            ),
          ),
          Positioned(
            right: 20,
            top: MediaQuery.viewPaddingOf(context).top + 12,
            child: Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                _HeroAction(
                  tooltip: widget.saved ? 'Remove from wishlist' : 'Save venue',
                  icon: widget.saved
                      ? Icons.favorite_rounded
                      : Icons.favorite_border_rounded,
                  size: 40,
                  onPressed:
                      widget.onSave ??
                      () => _showUnavailableAction(
                        context,
                        'Save an available catalogue offering instead.',
                      ),
                ),
                const SizedBox(width: 8),
                _HeroShareAction(
                  onPressed: () => _showUnavailableAction(
                    context,
                    'Sharing is not available in this release.',
                  ),
                ),
              ],
            ),
          ),
          if (media.length > 1)
            Positioned(
              bottom: 14,
              left: 20,
              right: 20,
              child: Semantics(
                label: 'Photo ${_index + 1} of ${media.length}',
                child: Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    for (var i = 0; i < media.length; i++)
                      Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 3),
                        child: Semantics(
                          button: true,
                          label: 'Show photo ${i + 1}',
                          child: InkWell(
                            onTap: () => setState(() => _index = i),
                            customBorder: const StadiumBorder(),
                            child: SizedBox(
                              width: 26,
                              height: 30,
                              child: Center(
                                child: AnimatedContainer(
                                  duration: const Duration(milliseconds: 700),
                                  width: _index == i ? 20 : 6,
                                  height: 6,
                                  decoration: BoxDecoration(
                                    color: _index == i
                                        ? Colors.white
                                        : Colors.white54,
                                    borderRadius: BorderRadius.circular(99),
                                  ),
                                ),
                              ),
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
    );
  }
}

class _HeroAction extends StatelessWidget {
  const _HeroAction({
    required this.tooltip,
    required this.icon,
    required this.onPressed,
    this.size = 48,
  });
  final String tooltip;
  final IconData icon;
  final VoidCallback onPressed;
  final double size;

  @override
  Widget build(BuildContext context) => Material(
    color: Colors.white.withValues(alpha: .24),
    shape: const CircleBorder(),
    child: IconButton(
      tooltip: tooltip,
      onPressed: onPressed,
      color: Colors.white,
      icon: Icon(icon),
      constraints: BoxConstraints.tightFor(width: size, height: size),
    ),
  );
}

class _HeroShareAction extends StatelessWidget {
  const _HeroShareAction({required this.onPressed});
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => Material(
    color: Colors.white.withValues(alpha: .24),
    borderRadius: BorderRadius.circular(999),
    child: InkWell(
      onTap: onPressed,
      borderRadius: BorderRadius.circular(999),
      child: const SizedBox(
        height: 40,
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: 12),
          child: Row(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(Icons.share_outlined, color: Colors.white, size: 15),
              SizedBox(width: 6),
              Text(
                'Share',
                style: TextStyle(
                  color: Colors.white,
                  fontSize: 13,
                  fontWeight: FontWeight.w600,
                ),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

void _showUnavailableAction(BuildContext context, String message) {
  ScaffoldMessenger.of(context)
    ..hideCurrentSnackBar()
    ..showSnackBar(SnackBar(content: Text(message)));
}

class _Identity extends StatelessWidget {
  const _Identity({required this.venue});
  final VenueDetail venue;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Container(
        width: 56,
        height: 56,
        decoration: BoxDecoration(
          color: FajiColors.secondary,
          border: Border.all(color: FajiColors.border),
          borderRadius: BorderRadius.circular(16),
        ),
        child: venue.media.isEmpty
            ? const Icon(Icons.storefront_outlined, color: FajiColors.primary)
            : ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: DiscoveryMediaImage(
                  media: ([
                    ...venue.media,
                  ]..sort((a, b) => a.position.compareTo(b.position))).first,
                  semanticLabel: '${venue.businessName} image',
                ),
              ),
      ),
      const SizedBox(width: 12),
      Expanded(
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              venue.name,
              style: const TextStyle(
                fontFamily: FajiTypography.headingFamily,
                fontSize: 20,
                fontWeight: FontWeight.w800,
              ),
              maxLines: 2,
              overflow: TextOverflow.ellipsis,
            ),
            if (venue.businessName.trim().isNotEmpty &&
                venue.businessName.trim() != venue.name.trim())
              Text(
                venue.businessName,
                style: const TextStyle(
                  fontSize: 12,
                  color: FajiColors.textSecondary,
                ),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
              ),
          ],
        ),
      ),
    ],
  );
}

class _VenueStatusRow extends StatelessWidget {
  const _VenueStatusRow({required this.venue, required this.demoPresentation});

  final VenueDetail venue;
  final DiscoveryDemoVenuePresentation? demoPresentation;

  @override
  Widget build(BuildContext context) {
    final status =
        demoPresentation?.statusLabel ??
        (venue.hours.isEmpty ? null : 'Operating hours published');
    if (status == null) return const SizedBox.shrink();
    return Row(
      children: [
        Icon(
          demoPresentation == null ? Icons.schedule_outlined : Icons.circle,
          color: demoPresentation == null
              ? FajiColors.textSecondary
              : FajiColors.primary,
          size: demoPresentation == null ? 15 : 9,
        ),
        const SizedBox(width: 7),
        Expanded(
          child: Text(
            status,
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(
              color: demoPresentation == null
                  ? FajiColors.textSecondary
                  : FajiColors.primary,
              fontSize: 13,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
        if (venue.hours.isNotEmpty) ...[
          const SizedBox(width: 8),
          Flexible(
            child: Text(
              '${venue.hours.length} operating hour${venue.hours.length == 1 ? '' : 's'} listed',
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              textAlign: TextAlign.end,
              style: const TextStyle(
                color: FajiColors.textSecondary,
                fontSize: 12,
              ),
            ),
          ),
        ],
      ],
    );
  }
}

class _VenueStatistics extends StatelessWidget {
  const _VenueStatistics({required this.venue, required this.demoPresentation});

  final VenueDetail venue;
  final DiscoveryDemoVenuePresentation? demoPresentation;

  @override
  Widget build(BuildContext context) {
    final rating = venue.verifiedAverageRating;
    final priceGuide =
        demoPresentation?.priceLabel.replaceFirst('Demo · ', '') ??
        'Not published';
    return Container(
      width: double.infinity,
      key: const ValueKey('venue-detail-statistics'),
      padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
      decoration: BoxDecoration(
        border: Border.all(color: FajiColors.border),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Row(
        children: [
          Expanded(
            child: Column(
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.center,
                  children: [
                    const Icon(
                      Icons.star_rounded,
                      color: Color(0xFFFFC107),
                      size: 13,
                    ),
                    const SizedBox(width: 4),
                    Flexible(
                      child: Text(
                        rating?.toStringAsFixed(1) ?? '—',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 2),
                Text(
                  '(${venue.reviewCount} reviews)',
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 10,
                    color: FajiColors.textSecondary,
                  ),
                ),
              ],
            ),
          ),
          Container(width: 1, height: 32, color: FajiColors.border),
          Expanded(
            child: _VenueStat(
              value: demoPresentation?.reservationTimeValue ?? 'Not published',
              label: demoPresentation?.reservationTimeLabel ?? 'Reserve time',
            ),
          ),
          Container(width: 1, height: 32, color: FajiColors.border),
          Expanded(
            child: _VenueStat(value: priceGuide, label: 'Min. spend'),
          ),
        ],
      ),
    );
  }
}

class _VenueStat extends StatelessWidget {
  const _VenueStat({required this.value, required this.label});
  final String value;
  final String label;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(horizontal: 4),
    child: Column(
      children: [
        Text(
          value,
          textAlign: TextAlign.center,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w700),
        ),
        const SizedBox(height: 2),
        Text(
          label,
          textAlign: TextAlign.center,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: const TextStyle(fontSize: 10, color: FajiColors.textSecondary),
        ),
      ],
    ),
  );
}

class _VenueReservationAction extends StatelessWidget {
  const _VenueReservationAction({required this.label, required this.onPressed});
  final String? label;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => Semantics(
    button: true,
    enabled: true,
    label: 'Prepare venue reservation selection',
    child: Material(
      color: FajiColors.primary,
      borderRadius: BorderRadius.circular(16),
      child: InkWell(
        key: const ValueKey('venue-reservation-selection'),
        onTap: onPressed,
        borderRadius: BorderRadius.circular(16),
        child: Container(
          width: double.infinity,
          padding: const EdgeInsets.all(16),
          decoration: const BoxDecoration(
            borderRadius: BorderRadius.all(Radius.circular(16)),
          ),
          child: Row(
            children: [
              Container(
                width: 40,
                height: 40,
                decoration: BoxDecoration(
                  color: Colors.white.withValues(alpha: .25),
                  borderRadius: BorderRadius.circular(10),
                ),
                child: const Icon(
                  Icons.calendar_month_outlined,
                  color: Colors.white,
                  size: 20,
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      label ?? 'Select reservation options',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Colors.white,
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    const SizedBox(height: 2),
                    const Text(
                      'Continue to prepare a selection. No reservation is submitted.',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(color: Colors.white70, fontSize: 11),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              const Icon(Icons.chevron_right, color: Colors.white, size: 20),
            ],
          ),
        ),
      ),
    ),
  );
}

class _VenueDemoPromotion extends StatelessWidget {
  const _VenueDemoPromotion({
    required this.presentation,
    required this.onPressed,
  });
  final DiscoveryDemoVenuePresentation presentation;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => Container(
    key: const ValueKey('venue-demo-promotion'),
    padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
    decoration: BoxDecoration(
      color: const Color(0xFFFFF5F5),
      border: Border.all(color: const Color(0xFFFFD6D4)),
      borderRadius: BorderRadius.circular(14),
    ),
    child: Row(
      children: [
        Container(
          width: 36,
          height: 36,
          decoration: BoxDecoration(
            color: const Color(0xFFFFEBE8),
            borderRadius: BorderRadius.circular(10),
          ),
          child: const Icon(
            Icons.redeem_outlined,
            color: FajiColors.primary,
            size: 18,
          ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                presentation.promotionTitle!,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 13,
                  fontWeight: FontWeight.w700,
                ),
              ),
              Text(
                presentation.promotionDescription!,
                maxLines: 2,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontSize: 11,
                  color: FajiColors.textSecondary,
                ),
              ),
            ],
          ),
        ),
        const SizedBox(width: 8),
        TextButton(
          key: const ValueKey('venue-demo-promotion-book'),
          onPressed: onPressed,
          style: TextButton.styleFrom(
            backgroundColor: FajiColors.primary,
            foregroundColor: Colors.white,
            minimumSize: const Size(0, 34),
            padding: const EdgeInsets.symmetric(horizontal: 12),
            shape: const StadiumBorder(),
          ),
          child: const Text(
            'Book Now',
            style: TextStyle(fontSize: 11, fontWeight: FontWeight.w800),
          ),
        ),
      ],
    ),
  );
}

class _SectionHeading extends StatelessWidget {
  const _SectionHeading(this.title);
  final String title;

  @override
  Widget build(BuildContext context) => Text(
    title,
    style: const TextStyle(
      fontFamily: FajiTypography.headingFamily,
      fontSize: 18,
      fontWeight: FontWeight.w800,
      color: FajiColors.textPrimary,
    ),
  );
}

class _ContactSection extends StatelessWidget {
  const _ContactSection({required this.venue});
  final VenueDetail venue;

  @override
  Widget build(BuildContext context) {
    final address = venue.address?.trim();
    final phone = venue.publicPhone?.trim();
    final hasAddress =
        address != null && address.isNotEmpty || venue.city.trim().isNotEmpty;
    if (!hasAddress && (phone == null || phone.isEmpty)) {
      return const SizedBox.shrink();
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const _SectionHeading('Location & contact'),
        const SizedBox(height: 10),
        if (hasAddress)
          _InformationRow(
            icon: Icons.location_on_outlined,
            text: [
              if (address != null && address.isNotEmpty) address,
              if (venue.city.trim().isNotEmpty && venue.city.trim() != address)
                venue.city,
            ].join(', '),
          ),
        if (phone != null && phone.isNotEmpty) ...[
          if (hasAddress) const SizedBox(height: 8),
          _InformationRow(icon: Icons.phone_outlined, text: phone),
        ],
      ],
    );
  }
}

class _InformationRow extends StatelessWidget {
  const _InformationRow({required this.icon, required this.text});
  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) => Row(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Icon(icon, color: FajiColors.primary, size: 19),
      const SizedBox(width: 9),
      Expanded(
        child: Text(
          text,
          style: const TextStyle(
            fontSize: 13,
            height: 1.4,
            color: FajiColors.textSecondary,
          ),
        ),
      ),
    ],
  );
}

class _HoursSection extends StatelessWidget {
  const _HoursSection({required this.venue});
  final VenueDetail venue;

  @override
  Widget build(BuildContext context) {
    final intervals = <int, List<String>>{};
    final sortedHours = [...venue.hours]
      ..sort((a, b) {
        final dayOrder = a.weekday.compareTo(b.weekday);
        return dayOrder != 0
            ? dayOrder
            : a.opensMinute.compareTo(b.opensMinute);
      });
    for (final hours in sortedHours) {
      if (hours.weekday < 0 ||
          hours.weekday > 6 ||
          hours.opensMinute < 0 ||
          hours.opensMinute > 1439 ||
          hours.closesMinute < 1 ||
          hours.closesMinute > 1440 ||
          hours.opensMinute >= hours.closesMinute) {
        continue;
      }
      (intervals[hours.weekday] ??= []).add(
        '${_formatTime(hours.opensMinute)} – ${_formatTime(hours.closesMinute)}',
      );
    }
    final hasInvalid =
        venue.hours.length >
        intervals.values.fold<int>(0, (n, rows) => n + rows.length);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const _SectionHeading('Opening hours'),
        const SizedBox(height: 10),
        if (intervals.isEmpty)
          Text(
            hasInvalid
                ? 'Hours could not be displayed.'
                : 'Operating hours are not available.',
            style: const TextStyle(
              color: FajiColors.textSecondary,
              fontSize: 13,
            ),
          )
        else
          Container(
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            decoration: BoxDecoration(
              color: FajiColors.background,
              borderRadius: BorderRadius.circular(16),
            ),
            child: Column(
              children: [
                for (final day in intervals.keys.toList()..sort())
                  Padding(
                    padding: const EdgeInsets.symmetric(vertical: 8),
                    child: Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        SizedBox(
                          width: 100,
                          child: Text(
                            'Day $day',
                            style: const TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                        ),
                        Expanded(
                          child: Text(
                            intervals[day]!.join('\n'),
                            textAlign: TextAlign.end,
                            style: const TextStyle(
                              fontSize: 13,
                              color: FajiColors.textSecondary,
                              height: 1.45,
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
              ],
            ),
          ),
        if (venue.timezone.trim().isNotEmpty) ...[
          const SizedBox(height: 8),
          Text(
            'Times shown in ${venue.timezone}.',
            style: const TextStyle(
              color: FajiColors.textSecondary,
              fontSize: 11,
            ),
          ),
        ],
      ],
    );
  }

  static String _formatTime(int minutes) {
    final hour = minutes ~/ 60;
    final minute = minutes % 60;
    final normalized = hour % 12 == 0 ? 12 : hour % 12;
    return '$normalized:${minute.toString().padLeft(2, '0')} ${hour >= 12 && hour < 24 ? 'PM' : 'AM'}';
  }
}

class _ReviewsSection extends StatelessWidget {
  const _ReviewsSection({
    required this.reviews,
    required this.loading,
    required this.loadingMore,
    required this.error,
    required this.hasMore,
    required this.onRetry,
    required this.onLoadMore,
    required this.totalCount,
  });
  final List<VenueReview> reviews;
  final bool loading;
  final bool loadingMore;
  final String? error;
  final bool hasMore;
  final VoidCallback onRetry;
  final VoidCallback onLoadMore;
  final int totalCount;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      _SectionHeading('Reviews${totalCount > 0 ? ' ($totalCount)' : ''}'),
      const SizedBox(height: 10),
      if (loading)
        const Center(
          child: Padding(
            padding: EdgeInsets.all(20),
            child: CircularProgressIndicator(strokeWidth: 2),
          ),
        )
      else if (error != null && reviews.isEmpty)
        _InlineError(
          message: error!,
          onRetry: onRetry,
          retryKey: const ValueKey('venue-reviews-retry'),
        )
      else if (reviews.isEmpty)
        const Text(
          'No public reviews yet.',
          style: TextStyle(color: FajiColors.textSecondary, fontSize: 13),
        )
      else ...[
        for (final review in reviews) _ReviewCard(review: review),
        if (error != null)
          _InlineError(
            message: error!,
            onRetry: onRetry,
            retryKey: const ValueKey('venue-reviews-retry'),
          ),
        if (hasMore)
          Center(
            child: TextButton.icon(
              onPressed: loadingMore ? null : onLoadMore,
              icon: loadingMore
                  ? const SizedBox(
                      width: 16,
                      height: 16,
                      child: CircularProgressIndicator(strokeWidth: 2),
                    )
                  : const Icon(Icons.expand_more),
              label: Text(loadingMore ? 'Loading…' : 'Load more reviews'),
            ),
          ),
      ],
    ],
  );
}

class _ReviewCard extends StatelessWidget {
  const _ReviewCard({required this.review});
  final VenueReview review;

  @override
  Widget build(BuildContext context) {
    final date = DateTime.tryParse(review.createdAt)?.toLocal();
    final dateLabel = date == null
        ? ''
        : '${date.day}/${date.month}/${date.year}';
    return Container(
      width: double.infinity,
      margin: const EdgeInsets.only(bottom: 10),
      padding: const EdgeInsets.all(14),
      decoration: BoxDecoration(
        color: FajiColors.surface,
        borderRadius: BorderRadius.circular(16),
        border: Border.all(color: FajiColors.border),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  review.author.trim().isEmpty ? 'Customer' : review.author,
                  style: const TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              const Icon(
                Icons.star_rounded,
                size: 16,
                color: Color(0xFFFFC107),
              ),
              const SizedBox(width: 3),
              Text(
                '${review.rating}',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
          if (dateLabel.isNotEmpty) ...[
            const SizedBox(height: 3),
            Text(
              dateLabel,
              style: const TextStyle(
                fontSize: 11,
                color: FajiColors.textSecondary,
              ),
            ),
          ],
          if (review.body.trim().isNotEmpty) ...[
            const SizedBox(height: 8),
            Text(
              review.body.trim(),
              style: const TextStyle(
                fontSize: 13,
                height: 1.45,
                color: FajiColors.textSecondary,
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _InlineError extends StatelessWidget {
  const _InlineError({
    required this.message,
    required this.onRetry,
    required this.retryKey,
  });
  final String message;
  final VoidCallback onRetry;
  final Key retryKey;

  @override
  Widget build(BuildContext context) => Container(
    width: double.infinity,
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      color: FajiColors.secondary,
      borderRadius: BorderRadius.circular(14),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          message,
          style: const TextStyle(color: FajiColors.textSecondary, fontSize: 13),
        ),
        Align(
          alignment: Alignment.centerRight,
          child: TextButton(
            key: retryKey,
            onPressed: onRetry,
            child: const Text('Retry'),
          ),
        ),
      ],
    ),
  );
}

class _InitialState extends StatelessWidget {
  const _InitialState({required this.message, this.onRetry});
  final String message;
  final Future<void> Function()? onRetry;

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(
      leading: IconButton(
        tooltip: 'Back',
        onPressed: () => Navigator.maybePop(context),
        icon: const Icon(Icons.arrow_back),
      ),
    ),
    body: Center(
      child: Padding(
        padding: const EdgeInsets.all(28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (onRetry == null && message == 'Loading venue…')
              const CircularProgressIndicator()
            else
              Icon(
                onRetry == null
                    ? Icons.storefront_outlined
                    : Icons.wifi_off_rounded,
                color: FajiColors.textSecondary,
                size: 32,
              ),
            const SizedBox(height: 14),
            Text(
              message,
              textAlign: TextAlign.center,
              style: const TextStyle(color: FajiColors.textSecondary),
            ),
            if (onRetry != null) ...[
              const SizedBox(height: 8),
              FilledButton(onPressed: onRetry, child: const Text('Retry')),
            ],
          ],
        ),
      ),
    ),
  );
}

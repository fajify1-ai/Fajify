import 'dart:async';

import 'package:faji_flutter_api_client/faji_flutter_api_client.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';
import '../../../auth/presentation/auth_scope.dart';
import '../../../auth/presentation/customer_auth_navigation.dart';
import '../../../bookings/presentation/screens/reservation_screen.dart';
import '../../../bookings/presentation/screens/my_tickets_screen.dart';
import '../../../commerce/presentation/screens/checkout_screen.dart';
import '../../../commerce/presentation/screens/nok_review_cart_screen.dart';
import '../../../commerce/presentation/screens/confirmation_screen.dart';
import '../../../commerce/presentation/screens/cinema_ticket_review_screen.dart';
import '../../../commerce/data/customer_demo_commerce_state.dart';
import '../../data/development_discovery_placeholders.dart';
import '../../data/models/discovery_presentations.dart';
import '../../data/models/home_discovery_query.dart';
import '../../data/repositories/home_business_repository.dart';
import '../widgets/discovery_media_image.dart';
import '../widgets/cinema_booking_sheet.dart';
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
  bool _loading = true;
  String? _detailError;
  int _detailGeneration = 0;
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
      _venue = null;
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
      _loading = true;
      _detailError = null;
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
    _loading = false;
    _detailError = null;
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
    } catch (error) {
      if (!mounted || generation != _detailGeneration) return;
      setState(() {
        _loading = false;
        _detailError = _friendlyError(error);
      });
    }
  }

  bool get _isDemoVenue => widget.destination.isPlaceholder;
  bool get _figmaFilmhouse =>
      _isDemoVenue &&
      widget.demoConfiguration.isFigmaHomeReview &&
      widget.destination.venueId == 'demo-venue-filmhouse-lekki';

  bool get _figmaNok =>
      _isDemoVenue &&
      widget.demoConfiguration.isFigmaHomeReview &&
      widget.destination.venueId == 'demo-venue-nok-by-alara';
  bool get _figmaSky =>
      _isDemoVenue &&
      widget.demoConfiguration.isFigmaHomeReview &&
      widget.destination.venueId == 'demo-venue-sky-bar';
  bool get _figmaShiro =>
      _isDemoVenue &&
      widget.demoConfiguration.isFigmaHomeReview &&
      widget.destination.venueId == 'demo-venue-shiro-lagos';
  bool get _figmaLandmark =>
      _isDemoVenue &&
      widget.demoConfiguration.isFigmaHomeReview &&
      widget.destination.venueId == 'demo-venue-landmark-beach';
  bool get _figmaPark =>
      _isDemoVenue &&
      widget.demoConfiguration.isFigmaHomeReview &&
      widget.destination.venueId == 'demo-venue-muri-okunola-park';
  bool get _figmaHardRock =>
      _isDemoVenue &&
      widget.demoConfiguration.isFigmaHomeReview &&
      widget.destination.venueId == 'demo-venue-hard-rock-cafe';
  bool get _figmaSilver =>
      _isDemoVenue &&
      widget.demoConfiguration.isFigmaHomeReview &&
      widget.destination.venueId == 'demo-venue-silverbird';
  bool get _figmaIlashe =>
      _isDemoVenue &&
      widget.demoConfiguration.isFigmaHomeReview &&
      widget.destination.venueId == 'demo-venue-ilashe-resort';
  bool get _figmaClub =>
      _isDemoVenue &&
      widget.demoConfiguration.isFigmaHomeReview &&
      widget.destination.venueId == 'demo-venue-island-club';
  bool get _figmaSpecial => _figmaIlashe || _figmaClub;
  bool get _figmaCinema => _figmaFilmhouse || _figmaSilver;
  String? get _extraReview => _figmaPark
      ? 'park'
      : _figmaHardRock
      ? 'hardrock'
      : _figmaSilver
      ? 'silver'
      : _figmaIlashe
      ? 'ilashe'
      : _figmaClub
      ? 'club'
      : null;
  bool get _figmaDining =>
      _figmaNok || _figmaSky || _figmaShiro || _figmaHardRock;
  bool get _figmaVenue =>
      _figmaCinema ||
      _figmaDining ||
      _figmaLandmark ||
      _figmaPark ||
      _figmaSpecial;

  List<CustomerDemoCartLine> get _diningLines => _commerce.diningLines(
    sky: _figmaSky,
    shiro: _figmaShiro,
    hardRock: _figmaHardRock,
  );
  CustomerDemoCommerceState get _commerce => CustomerDemoCommerceState.instance;

  List<DiscoveryDemoOffering> get _demoOfferings => DiscoveryDemoPlaceholders
      .offerings
      .where((offering) {
        if (offering.summary.branchId != _venue?.id) return false;
        final id = offering.summary.id;
        if (_figmaShiro) return id.startsWith('demo-offering-shiro-');
        if (_figmaLandmark) return id.startsWith('demo-offering-landmark-');
        if (_extraReview != null) {
          return id.startsWith('demo-offering-$_extraReview-');
        }
        return !id.startsWith('demo-offering-ilashe-') &&
            !id.startsWith('demo-offering-club-') &&
            !id.startsWith('demo-offering-park-') &&
            !id.startsWith('demo-offering-hardrock-') &&
            !id.startsWith('demo-offering-silver-') &&
            !id.startsWith('demo-offering-shiro-') &&
            !id.startsWith('demo-offering-landmark-');
      })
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
      animation: Listenable.merge([
        WishlistRepository.instance,
        if (_figmaDining) _commerce,
      ]),
      builder: (context, _) => Scaffold(
        backgroundColor: FajiColors.background,
        bottomNavigationBar: _figmaDining && _diningLines.isNotEmpty
            ? SafeArea(
                child: Padding(
                  padding: const EdgeInsets.fromLTRB(20, 8, 20, 12),
                  child: FilledButton(
                    key: ValueKey(
                      _figmaSky
                          ? 'sky-view-cart'
                          : _figmaShiro
                          ? 'shiro-view-cart'
                          : _figmaHardRock
                          ? 'hardrock-view-cart'
                          : 'nok-view-cart',
                    ),
                    style: FilledButton.styleFrom(
                      backgroundColor: FajiColors.primary,
                      foregroundColor: Colors.white,
                      padding: const EdgeInsets.all(15),
                    ),
                    onPressed: () => Navigator.of(context).push(
                      MaterialPageRoute<void>(
                        builder: (ctx) => NokReviewCartScreen(
                          sky: _figmaSky,
                          shiro: _figmaShiro,
                          hardRock: _figmaHardRock,
                          onAddMore: () => Navigator.of(ctx).pop(),
                        ),
                      ),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: Text(
                            '${_diningLines.fold<int>(0, (sum, line) => sum + line.quantity)} · View Cart',
                            style: const TextStyle(fontWeight: FontWeight.w800),
                          ),
                        ),
                        Text(
                          nokMoney(
                            _diningLines.fold<int>(
                              0,
                              (sum, line) => sum + line.totalNaira,
                            ),
                          ),
                          style: const TextStyle(fontWeight: FontWeight.w800),
                        ),
                      ],
                    ),
                  ),
                ),
              )
            : null,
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
                      child: Stack(
                        fit: StackFit.passthrough,
                        children: [
                          AnimatedBuilder(
                            animation: WishlistRepository.instance,
                            builder: (context, _) => _VenueGallery(
                              venue: venue,
                              reviewMedia: _figmaShiro
                                  ? DiscoveryDemoPlaceholders.shiroReviewGallery
                                  : _figmaLandmark
                                  ? DiscoveryDemoPlaceholders
                                        .landmarkReviewGallery
                                  : _figmaIlashe
                                  ? const [
                                      DiscoveryMedia(
                                        id: 'demo-media-ilashe-review',
                                        url: '',
                                        alt: 'Ilashe Beach Resort',
                                        position: 0,
                                        assetPath: landmarkVenueImage,
                                      ),
                                    ]
                                  : _figmaSilver
                                  ? const [
                                      DiscoveryMedia(
                                        id: 'demo-media-silver-hero',
                                        url: '',
                                        alt: 'Silverbird cinema design image',
                                        position: 0,
                                        assetPath: silverbirdVenueImage,
                                      ),
                                    ]
                                  : null,
                              onShare: _figmaVenue
                                  ? () => _shareCinema(venue)
                                  : null,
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
                          Padding(
                            padding: EdgeInsets.only(
                              top: 236 + MediaQuery.viewPaddingOf(context).top,
                            ),
                            child: ClipRRect(
                              borderRadius: const BorderRadius.vertical(
                                top: Radius.circular(28),
                              ),
                              child: Container(
                                key: const ValueKey('venue-rounded-details'),
                                decoration: const BoxDecoration(
                                  color: FajiColors.surface,
                                  borderRadius: BorderRadius.vertical(
                                    top: Radius.circular(28),
                                  ),
                                ),
                                padding: const EdgeInsets.fromLTRB(
                                  20,
                                  22,
                                  20,
                                  24,
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    _Identity(
                                      venue: venue,
                                      subtitle: _figmaFilmhouse
                                          ? 'Filmhouse Cinemas (Lekki Phase 1)'
                                          : _figmaNok
                                          ? 'Nok by Alara (Ikoyi)'
                                          : _figmaSky
                                          ? 'Sky Bar Lagos (Victoria Island)'
                                          : _figmaShiro
                                          ? 'Shiro Restaurant (Victoria Island)'
                                          : _figmaLandmark
                                          ? 'Landmark Beach (Lekki)'
                                          : _figmaPark
                                          ? 'Muri Okunola Park (V/I)'
                                          : _figmaHardRock
                                          ? 'Hard Rock Cafe (Oniru)'
                                          : _figmaSilver
                                          ? 'Silverbird Cinemas (Ikeja)'
                                          : _figmaIlashe
                                          ? 'Ilashe Beach Resort (Lagos Island)'
                                          : _figmaClub
                                          ? 'The Island Club (Ikoyi)'
                                          : null,
                                      avatarAsset: _figmaShiro
                                          ? 'assets/home_images/photo-1742134516273-03ec7c4eb0c7.jpg'
                                          : null,
                                    ),
                                    const SizedBox(height: 14),
                                    _VenueStatusRow(
                                      venue: venue,
                                      demoPresentation: _demoPresentation,
                                      figmaFilmhouse: _figmaFilmhouse,
                                      figmaNok: _figmaNok,
                                      figmaSky: _figmaSky,
                                      figmaShiro: _figmaShiro,
                                      figmaLandmark: _figmaLandmark,
                                      extraReview: _extraReview,
                                    ),
                                    if (!_isDemoVenue) ...[
                                      const SizedBox(height: 4),
                                      Align(
                                        alignment: Alignment.centerLeft,
                                        child: TextButton.icon(
                                          key: const ValueKey('live-venue-information'),
                                          onPressed: () => _showVenueInformation(context, venue),
                                          icon: const Icon(Icons.info_outline, size: 18),
                                          label: const Text('Venue information'),
                                        ),
                                      ),
                                    ],
                                    const SizedBox(height: 16),
                                    _VenueStatistics(
                                      venue: venue,
                                      demoPresentation: _demoPresentation,
                                      figmaFilmhouse: _figmaFilmhouse,
                                      figmaNok: _figmaNok,
                                      figmaSky: _figmaSky,
                                      figmaShiro: _figmaShiro,
                                      figmaLandmark: _figmaLandmark,
                                      extraReview: _extraReview,
                                    ),
                                    const SizedBox(height: 16),
                                    _VenueReservationAction(
                                      detail: _figmaVenue
                                          ? 'Reserve your spot for this experience'
                                          : null,
                                      label:
                                          _demoPresentation?.actionLabel ??
                                          (_isDemoVenue
                                              ? null
                                              : 'Choose a published service'),
                                      onPressed: () =>
                                          _prepareVenueReservation(venue),
                                    ),
                                    if (_figmaNok) ...[
                                      const SizedBox(height: 12),
                                      const Text(
                                        'FAJIFY50 · 50% OFF TODAY · design preview only',
                                        style: TextStyle(
                                          color: FajiColors.primary,
                                          fontSize: 12,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                    ],
                                    if (_demoPresentation?.promotionTitle !=
                                            null &&
                                        _demoPresentation
                                                ?.promotionDescription !=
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
                        ],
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
                          figmaFilmhouse: _figmaFilmhouse,
                          figmaNok: _figmaNok,
                          figmaSky: _figmaSky,
                          figmaShiro: _figmaShiro,
                          figmaLandmark: _figmaLandmark,
                          extraReview: _extraReview,
                          loading: _loadingOfferings,
                          loadingMore: _loadingMoreOfferings,
                          error: _offeringError,
                          canLoadMore: _nextOfferingOffset != null,
                          onKindSelected: _selectOfferingKind,
                          onDemoCategorySelected: _selectDemoCategory,
                          onRetry: () => _loadOfferings(reset: true),
                          onLoadMore: () => _loadOfferings(),
                          onSelected: (offering) {
                            if (_figmaDining) {
                              _commerce.increment(offering.id);
                            } else if (_figmaSpecial) {
                              _prepareSpecialBooking(venue, offering: offering);
                            } else if (_figmaLandmark || _figmaPark) {
                              _prepareDiningBooking(venue, offering: offering);
                            } else if (_figmaCinema) {
                              _prepareCinemaBooking(venue, offering: offering);
                            } else {
                              _openOffering(offering);
                            }
                          },
                          onToggleSaved: _toggleOfferingSaved,
                          onNokDecrement: (offering) =>
                              _commerce.decrement(offering.id),
                          onPrepareOffering: (offering) {
                            if (widget.destination.isPlaceholder &&
                                _venue != null) {
                              if (_figmaDining) {
                                _commerce.increment(offering.id);
                              } else if (_figmaSpecial) {
                                _prepareSpecialBooking(
                                  _venue!,
                                  offering: offering,
                                );
                              } else if (_figmaLandmark || _figmaPark) {
                                _prepareDiningBooking(
                                  _venue!,
                                  offering: offering,
                                );
                              } else if (_figmaCinema) {
                                _prepareCinemaBooking(
                                  _venue!,
                                  offering: offering,
                                );
                              } else {
                                _prepareVenueReservation(_venue!);
                              }
                            } else {
                              _openOffering(offering);
                            }
                          },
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

  Future<void> _shareCinema(VenueDetail venue) async {
    await showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (sheetContext) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Share ${venue.name}',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w700),
              ),
              const SizedBox(height: 8),
              const Text(
                'Copy the venue name and location to share with a friend. This is a design preview, not a live ticket link.',
              ),
              const SizedBox(height: 16),
              FilledButton.icon(
                key: const ValueKey('cinema-copy-details'),
                onPressed: () async {
                  await Clipboard.setData(
                    ClipboardData(
                      text:
                          '${venue.name} · ${(_figmaSky || _figmaShiro)
                              ? 'Victoria Island, Lagos'
                              : _figmaNok
                              ? 'Ikoyi, Lagos'
                              : _figmaLandmark
                              ? 'Lekki Waterfront, Lagos'
                              : _figmaSilver
                              ? 'Ikeja City Mall, Lagos'
                              : _figmaPark
                              ? 'Victoria Island, Lagos'
                              : _figmaHardRock
                              ? 'Oniru Estate, Lagos'
                              : _figmaIlashe
                              ? 'Snake Island, Amuwo Odofin Lagos.'
                              : _figmaClub
                              ? 'Ikoyi, Lagos'
                              : 'Lekki Phase 1, Lagos'} (Fajify preview)',
                    ),
                  );
                  if (!sheetContext.mounted) return;
                  Navigator.pop(sheetContext);
                  if (mounted) {
                    ScaffoldMessenger.of(context).showSnackBar(
                      const SnackBar(content: Text('Venue details copied.')),
                    );
                  }
                },
                icon: const Icon(Icons.copy),
                label: const Text('Copy venue details'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Future<void> _prepareCinemaBooking(
    VenueDetail venue, {
    OfferingSummary? offering,
  }) async {
    if (!_figmaCinema) return;
    final silver = _figmaSilver;
    final location = silver ? 'Ikeja City Mall, Lagos' : 'Lekki Phase 1, Lagos';
    final title = offering?.name ?? 'Cinema package';
    final unitPrice = offering == null
        ? (silver ? 6000 : 7500)
        : (int.tryParse(offering.priceMinor) ?? 350000) ~/ 100;
    final selection = await showModalBottomSheet<CinemaBookingSelection>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => CinemaBookingSheet(title: title),
    );
    if (!mounted || selection == null) return;
    final navigator = Navigator.of(context);
    final demoStore = CustomerDemoCommerceState.instance;
    final owner = demoStore.accountSubject;
    var recorded = false;
    navigator.push<void>(
      MaterialPageRoute(
        builder: (checkoutContext) => CheckoutScreen(
          cinemaReview: true,
          cinemaPackage: offering == null,
          silverbirdReview: silver,
          totalNaira: unitPrice,
          perGuestNaira: unitPrice,
          bookingItemLabel: title,
          bookingDate: selection.date,
          bookingTime: selection.time,
          guests: offering == null ? 2 : 1,
          demoPreviewEnabled: true,
          merchantName: venue.name,
          locationLabel: location,
          imageAsset: silver
              ? silverbirdVenueImage
              : 'assets/home_images/photo-1489599849927-2ee91cede3ba.jpg',
          onBack: () => navigator.maybePop(),
          onPreviewConfirmation: (preview) {
            if (recorded ||
                owner == null ||
                owner != demoStore.accountSubject ||
                AuthScope.maybeOf(checkoutContext)?.state.session?.subject !=
                    owner) {
              return;
            }
            final saved = demoStore.recordReservation(
              title: '$title · ${venue.name}',
              date: preview.date,
              time: preview.time,
              guests: preview.guests,
              location: location,
              totalNaira: preview.totalNaira,
              rideSummary: preview.rideSummary,
            );
            if (!saved) return;
            recorded = true;
            final booking = demoStore.reservations.first;
            navigator.pushReplacement<void, void>(
              MaterialPageRoute(
                builder: (_) => CinemaReviewConfirmation(
                  booking: booking,
                  onHome: () => navigator.popUntil(
                    (route) =>
                        route.settings.name == CustomerDestination.home ||
                        route.isFirst,
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  Future<void> _prepareDiningBooking(
    VenueDetail venue, {
    OfferingSummary? offering,
  }) async {
    if (!_figmaDining && !_figmaLandmark && !_figmaPark) return;
    final sky = _figmaSky;
    final shiro = _figmaShiro;
    final beach = _figmaLandmark;
    final park = _figmaPark;
    final hardRock = _figmaHardRock;
    final location = beach
        ? 'Lekki Waterfront, Lagos'
        : hardRock
        ? 'Oniru Estate, Lagos'
        : sky || shiro || park
        ? 'Victoria Island, Lagos'
        : 'Ikoyi, Lagos';
    final isBeachPackage =
        beach &&
        (offering == null || offering.id == 'demo-offering-landmark-couples');
    final price = park
        ? (offering == null ? 8000 : int.parse(offering.priceMinor) ~/ 100)
        : hardRock
        ? 30000
        : beach
        ? (offering == null ? 45000 : int.parse(offering.priceMinor) ~/ 100)
        : sky
        ? 32000
        : shiro
        ? 44500
        : 65000;
    final count = park
        ? (offering == null || offering.id == 'demo-offering-park-1' ? 4 : 1)
        : beach && !isBeachPackage
        ? 1
        : 2;
    final image = park
        ? parkVenueImage
        : hardRock
        ? hardRockVenueImage
        : beach
        ? landmarkVenueImage
        : sky
        ? skyVenueImage
        : shiro
        ? shiroVenueImage
        : nokVenueImage;

    final owner = _commerce.accountSubject;
    if (owner == null) return;
    final selection = await showModalBottomSheet<CinemaBookingSelection>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => CinemaBookingSheet(
        title: venue.name,
        restaurant: !sky && !beach && !park && !hardRock,
        bar: sky || hardRock,
        beach: beach,
        park: park,
      ),
    );
    if (!mounted || selection == null || _commerce.accountSubject != owner) {
      return;
    }
    final selected = beach || park
        ? const <CustomerDemoCartLine>[]
        : _commerce.diningLines(sky: sky, shiro: shiro, hardRock: hardRock);
    final checkoutExtras = park
        ? const <CheckoutDemoItem>[]
        : hardRock
        ? const [
            CheckoutDemoItem(
              name: 'Classic Cheeseburger',
              description: 'Angus beef, cheddar, special sauce',
              priceNaira: 9500,
              imageAsset:
                  'assets/home_images/photo-1568901346375-23c9450c58cd.jpg',
            ),
            CheckoutDemoItem(
              name: 'Signature Cocktail',
              description: 'Rock & Roll mojito or Old Fashioned',
              priceNaira: 8000,
              imageAsset:
                  'assets/home_images/photo-1514362545857-3bc16c4c7d1b.jpg',
            ),
            CheckoutDemoItem(
              name: 'Loaded Nachos',
              description: 'Jalapeño, cheese sauce, guacamole',
              priceNaira: 7000,
              imageAsset:
                  'assets/home_images/photo-1513456852971-30c0b8199d4d.jpg',
            ),
          ]
        : beach
        ? const [
            CheckoutDemoItem(
              name: 'Chilled Coconut',
              description: 'Fresh coconut served chilled at the beach',
              priceNaira: 3500,
              imageAsset:
                  'assets/home_images/photo-1541014741259-de529411b96a.jpg',
            ),
            CheckoutDemoItem(
              name: 'Beach BBQ Platter',
              description: 'Grilled meats, pepper sauce, plantain',
              priceNaira: 18000,
              imageAsset:
                  'assets/home_images/photo-1529193591184-b1d58069ecdd.jpg',
            ),
            CheckoutDemoItem(
              name: 'Tropical Cocktail',
              description: 'Mango, passionfruit, coconut rum',
              priceNaira: 7500,
              imageAsset:
                  'assets/home_images/photo-1514362545857-3bc16c4c7d1b.jpg',
            ),
          ]
        : shiro
        ? const [
            CheckoutDemoItem(
              name: 'Wagyu Beef Tenderloin',
              description: 'Premium cut, seared to perfection',
              priceNaira: 35000,
              imageAsset:
                  'assets/home_images/photo-1558030006-450675393462.jpg',
            ),
            CheckoutDemoItem(
              name: 'Grilled Lobster',
              description: 'Fresh Atlantic lobster, garlic butter',
              priceNaira: 45000,
              imageAsset:
                  'assets/home_images/photo-1559737558-2f5a35f4523b.jpg',
            ),
            CheckoutDemoItem(
              name: 'Truffle Pasta',
              description: 'House-made tagliatelle, black truffle',
              priceNaira: 28000,
              imageAsset:
                  'assets/home_images/photo-1473093295043-cdd812d0e601.jpg',
            ),
            CheckoutDemoItem(
              name: 'Tuna Tartare',
              description: 'Sashimi-grade tuna, avocado',
              priceNaira: 18000,
            ),
            CheckoutDemoItem(
              name: 'Chocolate Fondant',
              description: 'Warm dark chocolate, vanilla ice cream',
              priceNaira: 12000,
              imageAsset:
                  'assets/home_images/photo-1606313564200-e75d5e30476c.jpg',
            ),
          ]
        : sky
        ? const [
            CheckoutDemoItem(
              name: 'Welcome Cocktail',
              description: 'House signature, passionfruit & gin',
              priceNaira: 8500,
              imageAsset:
                  'assets/home_images/photo-1514362545857-3bc16c4c7d1b.jpg',
            ),
            CheckoutDemoItem(
              name: 'Grilled Prawns',
              description: 'Tiger prawns, lemon butter, herbs',
              priceNaira: 22000,
              imageAsset:
                  'assets/home_images/photo-1565680018434-b513d5e5fd47.jpg',
            ),
            CheckoutDemoItem(
              name: 'Charcuterie Board',
              description: 'Cured meats, cheese, fruit, crackers',
              priceNaira: 16000,
              imageAsset:
                  'assets/home_images/photo-1565299507177-b0ac66763828.jpg',
            ),
          ]
        : const [
            CheckoutDemoItem(
              name: 'Jollof Rice (Premium)',
              description: 'Party jollof, assorted proteins',
              priceNaira: 12000,
              imageAsset:
                  'assets/home_images/photo-1567620905732-2d1ec7ab7445.jpg',
            ),
            CheckoutDemoItem(
              name: 'Oxtail Pepper Soup',
              description: 'Rich palm oil broth, uziza leaves',
              priceNaira: 15000,
              imageAsset:
                  'assets/home_images/photo-1547592180-85f173990554.jpg',
            ),
            CheckoutDemoItem(
              name: 'Signature Cocktail',
              description: 'House specialty — ask your server',
              priceNaira: 9000,
              imageAsset:
                  'assets/home_images/photo-1514362545857-3bc16c4c7d1b.jpg',
            ),
          ];
    final menu = [
      ...checkoutExtras,
      for (final line in selected)
        if (!checkoutExtras.any(
          (item) => item.name.toLowerCase() == line.item.name.toLowerCase(),
        ))
          CheckoutDemoItem(
            name: line.item.name,
            description: line.item.description,
            priceNaira: line.item.priceNaira,
            imageAsset: line.item.imageAsset,
          ),
    ];
    final navigator = Navigator.of(context);
    var recorded = false;
    navigator.push<void>(
      MaterialPageRoute(
        builder: (ctx) => CheckoutScreen(
          nokReview: !sky && !shiro && !beach && !park && !hardRock,
          parkReview: park,
          hardRockReview: hardRock,
          skyReview: sky,
          shiroReview: shiro,
          landmarkReview: beach,
          totalNaira: price,
          perGuestNaira: price ~/ count,
          previewBaseDiscountNaira: isBeachPackage ? 5000 : 0,
          bookingItemLabel: offering?.name ?? 'Package / Reservation',
          bookingDate: selection.date,
          bookingTime: selection.time,
          guests: count,
          merchantName: venue.name,
          locationLabel: location,
          imageAsset: image,
          demoMenu: menu,
          initialMenuQuantities: {
            for (final line in selected)
              menu
                  .firstWhere(
                    (item) =>
                        item.name.toLowerCase() == line.item.name.toLowerCase(),
                  )
                  .name: line
                  .quantity,
          },
          onBack: () => navigator.maybePop(),
          onPreviewConfirmation: (preview) {
            if (recorded ||
                owner != _commerce.accountSubject ||
                AuthScope.maybeOf(ctx)?.state.session?.subject != owner) {
              return;
            }
            final saved = _commerce.recordReservation(
              title: offering != null && (beach || park)
                  ? '${offering.name} · ${venue.name}'
                  : venue.name,
              date: preview.date,
              time: preview.time,
              guests: preview.guests,
              location: location,
              totalNaira: preview.totalNaira,
              rideSummary: preview.rideSummary,
              menuQuantities: {
                for (final entry in preview.menuQuantities.entries)
                  if (entry.value > 0) entry.key: entry.value,
              },
            );
            if (!saved) return;
            recorded = true;
            if (!beach && !park) {
              _commerce.clearDiningCart(
                sky: sky,
                shiro: shiro,
                hardRock: hardRock,
              );
            }
            final booking = _commerce.reservations.first;
            navigator.pushReplacement<void, void>(
              MaterialPageRoute(
                builder: (_) => CinemaReviewConfirmation(
                  booking: booking,
                  onHome: () => navigator.popUntil(
                    (route) =>
                        route.settings.name == CustomerDestination.home ||
                        route.isFirst,
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  Future<void> _prepareSpecialBooking(
    VenueDetail venue, {
    OfferingSummary? offering,
  }) async {
    if (!_figmaSpecial) return;
    final beach = _figmaIlashe;
    final owner = _commerce.accountSubject;
    if (owner == null) return;
    final location = beach
        ? 'Snake Island, Amuwo Odofin Lagos.'
        : 'Ikoyi, Lagos';
    final image = beach
        ? landmarkVenueImage
        : 'assets/home_images/photo-1566417713940-fe7c737a9ef2.jpg';
    final price = offering == null
        ? (beach ? 100000 : 80000)
        : int.parse(offering.priceMinor) ~/ 100;
    final guests = offering == null
        ? (beach ? 2 : 4)
        : beach
        ? (offering.id == 'demo-offering-ilashe-2' ||
                  offering.id == 'demo-offering-ilashe-4'
              ? 2
              : 1)
        : (offering.id == 'demo-offering-club-3' ? 10 : 4);
    final discount =
        beach && (offering == null || offering.id == 'demo-offering-ilashe-4')
        ? 5000
        : 0;
    final selected = await showModalBottomSheet<CinemaBookingSelection>(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.transparent,
      builder: (_) => CinemaBookingSheet(
        title: offering?.name ?? venue.name,
        beach: beach,
        club: !beach,
      ),
    );
    if (!mounted || selected == null || _commerce.accountSubject != owner) {
      return;
    }
    final nav = Navigator.of(context);
    var recorded = false;
    nav.push<void>(
      MaterialPageRoute(
        builder: (ctx) => CheckoutScreen(
          ilasheReview: beach,
          clubReview: !beach,
          totalNaira: price,
          perGuestNaira: price ~/ guests,
          previewBaseDiscountNaira: discount,
          bookingItemLabel: offering?.name ?? 'Package / Reservation',
          bookingDate: selected.date,
          bookingTime: selected.time,
          guests: guests,
          merchantName: venue.name,
          locationLabel: location,
          imageAsset: image,
          demoMenu: beach
              ? const []
              : const [
                  CheckoutDemoItem(
                    name: 'Bottle of Hennessy',
                    description: 'VS Cognac 700ml, mixers included',
                    priceNaira: 55000,
                  ),
                  CheckoutDemoItem(
                    name: 'Champagne (Moët)',
                    description: 'Moët Impérial 750ml',
                    priceNaira: 75000,
                    imageAsset: 'assets/home_images/photo-1533777324565-a040eb52facd.jpg',
                  ),
                  CheckoutDemoItem(
                    name: 'VIP Snack Platter',
                    description: 'Finger foods, wings, spring rolls',
                    priceNaira: 18000,
                    imageAsset:
                        'assets/home_images/photo-1559056199-641a0ac8b55e.jpg',
                  ),
                ],
          onBack: () => nav.maybePop(),
          onPreviewConfirmation: (preview) {
            if (recorded ||
                owner != _commerce.accountSubject ||
                AuthScope.maybeOf(ctx)?.state.session?.subject != owner) {
              return;
            }
            final saved = _commerce.recordReservation(
              title: offering == null
                  ? venue.name
                  : '${offering.name} · ${venue.name}',
              date: preview.date,
              time: preview.time,
              guests: preview.guests,
              location: location,
              totalNaira: preview.totalNaira,
              rideSummary: preview.rideSummary,
              menuQuantities: {
                for (final e in preview.menuQuantities.entries)
                  if (e.value > 0) e.key: e.value,
              },
            );
            if (!saved) return;
            recorded = true;
            final booking = _commerce.reservations.first;
            nav.pushReplacement<void, void>(
              MaterialPageRoute(
                builder: (_) => CinemaReviewConfirmation(
                  booking: booking,
                  onHome: () => nav.popUntil(
                    (r) =>
                        r.settings.name == CustomerDestination.home ||
                        r.isFirst,
                  ),
                ),
              ),
            );
          },
        ),
      ),
    );
  }

  void _prepareVenueReservation(VenueDetail venue) {
    if (_figmaSpecial) {
      unawaited(_prepareSpecialBooking(venue));
      return;
    }
    if (_figmaDining || _figmaLandmark || _figmaPark) {
      unawaited(_prepareDiningBooking(venue));
      return;
    }
    if (_figmaCinema) {
      unawaited(_prepareCinemaBooking(venue));
      return;
    }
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
      setState(() {
        _offeringQuery = null;
        _selectedOfferingKind = OfferingKind.service;
      });
      unawaited(_loadOfferings(reset: true));
      WidgetsBinding.instance.addPostFrameCallback((_) {
        final target = _catalogueKey.currentContext;
        if (mounted && target != null) {
          unawaited(
            Scrollable.ensureVisible(
              target,
              duration: const Duration(milliseconds: 300),
              alignment: 0,
            ),
          );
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
    this.figmaFilmhouse = false,
    this.figmaNok = false,
    this.figmaSky = false,
    this.figmaShiro = false,
    this.figmaLandmark = false,
    this.extraReview,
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
    required this.onNokDecrement,
  });

  final TextEditingController searchController;
  final ValueChanged<String> onSearch;
  final List<OfferingSummary> offerings;
  final List<DiscoveryDemoOffering> demoOfferings;
  final OfferingKind? selectedKind;
  final String? selectedDemoCategory;
  final bool isDemo;
  final bool figmaFilmhouse;
  final bool figmaNok;
  final bool figmaSky;
  final bool figmaShiro;
  final bool figmaLandmark;
  final String? extraReview;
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
  final ValueChanged<OfferingSummary> onNokDecrement;

  @override
  Widget build(BuildContext context) {
    final categories = extraReview == 'ilashe'
        ? const ['Access', 'Accommodation', 'Activities', 'Food', 'Packages']
        : extraReview == 'club'
        ? const ['Tables', 'Bottles', 'Food', 'Events', 'VIP']
        : extraReview == 'park'
        ? const ['Picnic', 'Events', 'Food', 'Kids Zone', 'Sports']
        : extraReview == 'hardrock'
        ? const ['Burgers', 'Wings', 'Cocktails', 'Sharers', 'Desserts']
        : extraReview == 'silver'
        ? const ['Now Showing', 'Coming Soon', 'VIP', 'Snacks', 'Drinks']
        : figmaFilmhouse
        ? const ['Now Showing', 'Coming Soon', 'IMAX', 'Snacks', 'Drinks']
        : figmaNok
        ? const ['Nigerian', 'Continental', 'Grills', 'Cocktails', 'Desserts']
        : figmaSky
        ? const ['Cocktails', 'Bottles', 'Bites', 'Tables', 'Events']
        : figmaShiro
        ? const ['Starters', 'Mains', 'Grills', 'Desserts', 'Drinks']
        : figmaLandmark
        ? const ['Access', 'Activities', 'Food', 'Drinks', 'Packages']
        : isDemo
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
          const Text(
            'Menu & experiences',
            style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
          ),
          const SizedBox(height: 10),
          TextField(
            controller: searchController,
            textInputAction: TextInputAction.search,
            onSubmitted: onSearch,
            decoration: InputDecoration(
              hintText: 'Search this menu',
              prefixIcon: const Icon(Icons.search),
              suffixIcon: IconButton(
                tooltip: 'Search venue menu',
                icon: const Icon(Icons.arrow_forward),
                onPressed: () => onSearch(searchController.text),
              ),
              filled: true,
              fillColor: FajiColors.surface,
              border: OutlineInputBorder(
                borderRadius: BorderRadius.circular(15),
              ),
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
          _CatalogueMessage(
            message:
                (figmaFilmhouse || extraReview == 'silver') &&
                    selectedDemoCategory == 'Coming Soon'
                ? 'No upcoming movies are listed yet.'
                : 'No offerings are published for this selection yet.',
            actionLabel:
                (figmaFilmhouse ||
                    figmaNok ||
                    figmaSky ||
                    figmaShiro ||
                    figmaLandmark ||
                    extraReview != null)
                ? 'Show all'
                : null,
            onPressed:
                (figmaFilmhouse ||
                    figmaNok ||
                    figmaSky ||
                    figmaShiro ||
                    figmaLandmark ||
                    extraReview != null)
                ? () => onDemoCategorySelected(null)
                : null,
          )
        else ...[
          for (final offering in offerings)
            _CatalogueOfferingTile(
              offering: offering,
              isDemo: isDemo,
              cinemaReview:
                  figmaFilmhouse ||
                  figmaLandmark ||
                  extraReview == 'park' ||
                  extraReview == 'silver' ||
                  extraReview == 'ilashe' ||
                  extraReview == 'club',
              nokReview:
                  figmaNok ||
                  figmaSky ||
                  figmaShiro ||
                  extraReview == 'hardrock',
              nokQuantity:
                  (figmaNok ||
                      figmaSky ||
                      figmaShiro ||
                      extraReview == 'hardrock')
                  ? CustomerDemoCommerceState.instance.quantityFor(offering.id)
                  : 0,
              onNokDecrement: () => onNokDecrement(offering),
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
    this.cinemaReview = false,
    this.nokReview = false,
    this.nokQuantity = 0,
    this.onNokDecrement,
    required this.isSaved,
    required this.onToggleSaved,
    required this.onPrepareOffering,
    required this.onTap,
  });
  final OfferingSummary offering;
  final bool isDemo;
  final bool cinemaReview;
  final bool nokReview;
  final int nokQuantity;
  final VoidCallback? onNokDecrement;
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
        demo?.detail.media
            .where(
              (item) =>
                  item.isSafeHttpsUrl || (item.assetPath?.isNotEmpty ?? false),
            )
            .toList()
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
                    if (cinemaReview || nokReview)
                      Row(
                        children: [
                          Icon(
                            Icons.celebration_outlined,
                            size: 13,
                            color: Color(demo?.demoTagColor ?? 0xfffa3f38),
                          ),
                          const SizedBox(width: 4),
                          Flexible(
                            child: Text(
                              (demo?.demoTag ??
                                      offeringKindLabel(offering.kind))
                                  .replaceAll(' 🔥', ''),
                              style: TextStyle(
                                color: Color(demo?.demoTagColor ?? 0xfffa3f38),
                                fontSize: 11,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                        ],
                      )
                    else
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
                      ((cinemaReview || nokReview)
                              ? price?.formatted.replaceFirst(
                                  RegExp(r'\.00$'),
                                  '',
                                )
                              : price?.formatted) ??
                          'Price unavailable',
                      style: const TextStyle(
                        color: FajiColors.textPrimary,
                        fontSize: 14,
                        fontWeight: FontWeight.w800,
                      ),
                    ),
                    if ((cinemaReview || nokReview) && demo?.demoRating != null)
                      Row(
                        children: [
                          const Icon(
                            Icons.star_rounded,
                            color: Color(0xffffc107),
                            size: 12,
                          ),
                          const SizedBox(width: 3),
                          Flexible(
                            child: Text(
                              '${demo!.demoRating} (${demo.demoReviewCount} Reviews)',
                              style: const TextStyle(
                                color: FajiColors.textSecondary,
                                fontSize: 11,
                              ),
                            ),
                          ),
                        ],
                      ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              if (nokReview)
                Column(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    IconButton(
                      key: ValueKey('nok-add-${offering.id}'),
                      tooltip: 'Add ${offering.name}',
                      onPressed: onPrepareOffering,
                      icon: const Icon(
                        Icons.add_circle_outline,
                        color: FajiColors.primary,
                      ),
                    ),
                    if (nokQuantity > 0) ...[
                      Text(
                        '$nokQuantity',
                        style: const TextStyle(fontWeight: FontWeight.w800),
                      ),
                      IconButton(
                        key: ValueKey('nok-remove-${offering.id}'),
                        tooltip: 'Remove one ${offering.name}',
                        onPressed: onNokDecrement,
                        icon: const Icon(
                          Icons.remove_circle_outline,
                          color: FajiColors.primary,
                        ),
                      ),
                    ],
                  ],
                )
              else if (cinemaReview ||
                  offering.kind == OfferingKind.service ||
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
  const _VenueGallery({
    required this.venue,
    this.saved = false,
    this.onSave,
    this.onShare,
    this.reviewMedia,
  });
  final VenueDetail venue;
  final List<DiscoveryMedia>? reviewMedia;
  final bool saved;
  final VoidCallback? onSave;
  final VoidCallback? onShare;

  @override
  State<_VenueGallery> createState() => _VenueGalleryState();
}

class _VenueGalleryState extends State<_VenueGallery>
    with WidgetsBindingObserver {
  Timer? _timer;
  int _index = 0;
  bool _active = true;

  List<DiscoveryMedia> get _media => [
    ...?widget.reviewMedia,
    if (widget.reviewMedia == null) ...[
      ...widget.venue.media,
      if (widget.venue.media.isEmpty && widget.venue.cover != null)
        widget.venue.cover!,
    ],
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
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _syncTimer();
    });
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
                      child: SizedBox.expand(
                        key: ValueKey(media[_index].id),
                        child: DiscoveryMediaImage(
                          media: media[_index],
                          semanticLabel: media[_index].alt.trim().isNotEmpty
                              ? media[_index].alt
                              : '${widget.venue.name} photo ${_index + 1}',
                        ),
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
                  onPressed:
                      widget.onShare ??
                      () => _showUnavailableAction(
                        context,
                        'Sharing is not available in this release.',
                      ),
                ),
              ],
            ),
          ),
          if (media.length > 1)
            Positioned(
              bottom: 34,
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
  const _Identity({required this.venue, this.subtitle, this.avatarAsset});
  final String? avatarAsset;
  final VenueDetail venue;
  final String? subtitle;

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
        child: avatarAsset != null
            ? ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: Image.asset(avatarAsset!, fit: BoxFit.cover),
              )
            : venue.media.isEmpty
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
            if (subtitle != null ||
                (venue.businessName.trim().isNotEmpty &&
                    venue.businessName.trim() != venue.name.trim()))
              Text(
                subtitle ?? venue.businessName,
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
  const _VenueStatusRow({
    required this.venue,
    required this.demoPresentation,
    this.figmaFilmhouse = false,
    this.figmaNok = false,
    this.figmaSky = false,
    this.figmaShiro = false,
    this.figmaLandmark = false,
    this.extraReview,
  });

  final VenueDetail venue;
  final DiscoveryDemoVenuePresentation? demoPresentation;
  final bool figmaFilmhouse;
  final bool figmaNok;
  final bool figmaSky;
  final bool figmaShiro;
  final bool figmaLandmark;
  final String? extraReview;

  @override
  Widget build(BuildContext context) {
    if (figmaFilmhouse ||
        figmaNok ||
        figmaSky ||
        figmaShiro ||
        figmaLandmark ||
        extraReview != null) {
      return Row(
        children: [
          Icon(
            Icons.verified_user_rounded,
            color: FajiColors.primary,
            size: 14,
          ),
          SizedBox(width: 5),
          Text(
            'Verified',
            style: TextStyle(
              color: FajiColors.primary,
              fontWeight: FontWeight.w600,
              fontSize: 13,
            ),
          ),
          SizedBox(width: 7),
          Text('|', style: TextStyle(color: FajiColors.textSecondary)),
          SizedBox(width: 7),
          Expanded(
            child: Text(
              extraReview == 'ilashe'
                  ? 'Open till 09:00 pm'
                  : extraReview == 'club'
                  ? 'Opens at 09:00 pm'
                  : extraReview == 'park'
                  ? 'Open till 07:00 pm'
                  : extraReview == 'hardrock'
                  ? 'Opens at 05:00 pm'
                  : figmaShiro
                  ? 'Open till 09:00 pm'
                  : figmaLandmark
                  ? 'Open till 08:00 pm'
                  : figmaSky
                  ? 'Open till 02:00 am'
                  : figmaNok
                  ? 'Open till 10:00 pm'
                  : 'Open till 11:00 pm',
              style: TextStyle(color: FajiColors.textSecondary, fontSize: 13),
            ),
          ),
        ],
      );
    }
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
  const _VenueStatistics({
    required this.venue,
    required this.demoPresentation,
    this.figmaFilmhouse = false,
    this.figmaNok = false,
    this.figmaSky = false,
    this.figmaShiro = false,
    this.figmaLandmark = false,
    this.extraReview,
  });

  final VenueDetail venue;
  final DiscoveryDemoVenuePresentation? demoPresentation;
  final bool figmaFilmhouse;
  final bool figmaNok;
  final bool figmaSky;
  final bool figmaShiro;
  final bool figmaLandmark;
  final String? extraReview;

  @override
  Widget build(BuildContext context) {
    final rating = venue.verifiedAverageRating;
    final priceGuide =
        demoPresentation?.priceLabel.replaceFirst('Demo · ', '') ?? 'Not set';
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
                        extraReview == 'ilashe'
                            ? '4.9'
                            : extraReview == 'club'
                            ? '4.8'
                            : extraReview == 'park' || extraReview == 'silver'
                            ? '4.5'
                            : extraReview == 'hardrock'
                            ? '4.6'
                            : figmaFilmhouse
                            ? '4.6'
                            : figmaNok
                            ? '4.9'
                            : figmaShiro
                            ? '4.8'
                            : (figmaSky || figmaLandmark)
                            ? '4.7'
                            : rating?.toStringAsFixed(1) ?? '—',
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
                  extraReview == 'ilashe'
                      ? '(1.4k Reviews)'
                      : extraReview == 'club'
                      ? '(1.2k Reviews)'
                      : extraReview == 'park'
                      ? '(890 Reviews)'
                      : extraReview == 'hardrock'
                      ? '(2.8k Reviews)'
                      : extraReview == 'silver'
                      ? '(7.2k Reviews)'
                      : figmaFilmhouse
                      ? '(5.1k Reviews)'
                      : figmaNok
                      ? '(3.1k Reviews)'
                      : figmaShiro
                      ? '(2.4k Reviews)'
                      : figmaLandmark
                      ? '(1.8k Reviews)'
                      : figmaSky
                      ? '(2.1k Reviews)'
                      : '(${venue.reviewCount} reviews)',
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
              value: figmaShiro
                  ? '30-45min'
                  : demoPresentation?.reservationTimeValue ?? 'Not set',
              label: demoPresentation?.reservationTimeLabel ?? 'Reserve time',
            ),
          ),
          Container(width: 1, height: 32, color: FajiColors.border),
          Expanded(
            child: _VenueStat(
              value: extraReview == 'ilashe'
                  ? '₦45k'
                  : extraReview == 'club'
                  ? 'Smart casual'
                  : extraReview == 'park'
                  ? '500+'
                  : extraReview == 'silver'
                  ? '₦3,000'
                  : extraReview == 'hardrock'
                  ? '₦15k'
                  : figmaFilmhouse
                  ? '₦3,500'
                  : figmaNok
                  ? '₦30k'
                  : figmaShiro
                  ? '₦25k'
                  : figmaLandmark
                  ? '12+'
                  : figmaSky
                  ? '360° skyline'
                  : priceGuide,
              label: extraReview == 'ilashe'
                  ? 'Package from'
                  : extraReview == 'club'
                  ? 'Dress code'
                  : extraReview == 'park'
                  ? 'Capacity'
                  : extraReview == 'silver' || figmaFilmhouse
                  ? 'Ticket from'
                  : figmaLandmark
                  ? 'Activities'
                  : figmaSky
                  ? 'Views'
                  : 'Min. spend',
            ),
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
          maxLines: 2,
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

// The merchant's published information stays available without recreating
// the long bottom sections removed from the approved prototype.
Future<void> _showVenueInformation(BuildContext context, VenueDetail venue) =>
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      showDragHandle: true,
      useSafeArea: true,
      builder: (sheetContext) {
        final hours = venue.hours.where((slot) =>
            slot.weekday >= 1 && slot.weekday <= 7 &&
            slot.opensMinute >= 0 && slot.opensMinute < 1440 &&
            slot.closesMinute >= 0 && slot.closesMinute <= 1440 &&
            slot.opensMinute != slot.closesMinute).toList()
          ..sort((a, b) => a.weekday != b.weekday
              ? a.weekday.compareTo(b.weekday)
              : a.opensMinute.compareTo(b.opensMinute));
        String time(int minute) => minute == 1440 ? '24:00' :
            '${(minute ~/ 60).toString().padLeft(2, '0')}:${(minute % 60).toString().padLeft(2, '0')}';
        const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
        return SafeArea(
          child: ConstrainedBox(
            constraints: BoxConstraints(maxHeight: MediaQuery.sizeOf(sheetContext).height * .75),
            child: ListView(
              shrinkWrap: true,
              key: const ValueKey('live-venue-information-sheet'),
              padding: const EdgeInsets.fromLTRB(24, 4, 24, 24),
              children: [
                Row(children: [
                  Expanded(child: Text('Venue information', style: Theme.of(sheetContext).textTheme.titleLarge)),
                  IconButton(tooltip: 'Close venue information', onPressed: () => Navigator.pop(sheetContext), icon: const Icon(Icons.close)),
                ]),
                Text(venue.name, style: Theme.of(sheetContext).textTheme.titleMedium),
                if (venue.summary.trim().isNotEmpty) ...[
                  const SizedBox(height: 14),
                  Text(venue.summary),
                ],
                if (venue.address?.trim().isNotEmpty == true || venue.city.trim().isNotEmpty) ...[
                  const SizedBox(height: 14),
                  const Text('Address', style: TextStyle(fontWeight: FontWeight.w700)),
                  SelectableText([venue.address, venue.city]
                    .whereType<String>().where((part) => part.trim().isNotEmpty).join(', ')),
                ],
                if (venue.publicPhone?.trim().isNotEmpty == true) ...[
                  const SizedBox(height: 14),
                  const Text('Merchant contact', style: TextStyle(fontWeight: FontWeight.w700)),
                  SelectableText(venue.publicPhone!),
                ],
                if (hours.isNotEmpty) ...[
                  const SizedBox(height: 14),
                  const Text('Opening hours', style: TextStyle(fontWeight: FontWeight.w700)),
                  if (venue.timezone.trim().isNotEmpty) Text('Local time: ${venue.timezone}'),
                  for (final slot in hours)
                    Padding(
                      padding: const EdgeInsets.only(top: 6),
                      child: Text('${days[slot.weekday - 1]} · ${time(slot.opensMinute)} – ${time(slot.closesMinute)}${slot.closesMinute < slot.opensMinute ? ' (next day)' : ''}'),
                    ),
                ] else
                  const Padding(padding: EdgeInsets.only(top: 14), child: Text('Opening hours have not been published.')),
                const SizedBox(height: 12),
                const Text('Information provided by the merchant. Confirm details directly when needed.', style: TextStyle(fontSize: 12)),
              ],
            ),
          ),
        );
      },
    );

class _VenueReservationAction extends StatelessWidget {
  const _VenueReservationAction({
    required this.label,
    required this.onPressed,
    this.detail,
  });
  final String? label;
  final String? detail;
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
                    Text(
                      detail ?? 'Continue to prepare a selection. No reservation is submitted.',
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        color: Colors.white70,
                        fontSize: 11,
                      ),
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
                maxLines: 2,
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

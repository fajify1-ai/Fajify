import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:faji_flutter_api_client/faji_flutter_api_client.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_tokens.dart';
import '../../../../core/theme/faji_typography.dart';
import '../auth_scope.dart';
import '../../application/auth_controller.dart';
import '../customer_auth_navigation.dart';
import '../../../customer_activity_screens.dart';
import '../../../customer_app_services.dart';
import '../../../offers/application/customer_promotions_controller.dart';
import '../../../home/data/models/discovery_presentations.dart';
import '../../../home/data/models/home_discovery_query.dart';
import '../../../home/data/models/home_promo.dart';
import '../../../home/data/development_discovery_placeholders.dart';
import '../../../home/data/models/whats_on_item.dart';
import '../../../home/data/repositories/customer_profile_repository.dart';
import '../../../home/data/repositories/home_business_repository.dart';
import '../../../home/presentation/widgets/home_filter_sheet.dart';
import '../../../home/presentation/widgets/home_category_filter.dart';
import '../../../home/presentation/widgets/home_header.dart';
import '../../../home/presentation/widgets/home_search_bar.dart';
import '../../../home/presentation/widgets/venue_card.dart';
import '../../../home/presentation/widgets/promo_banner_carousel.dart';
import '../../../home/presentation/widgets/whats_on_section.dart';
import '../../../home/presentation/screens/temporary_home_destinations.dart';
import '../../../home/presentation/screens/plan_for_me_step_one_screen.dart';
import '../../../home/presentation/screens/customer_prototype_screens.dart';
import '../../../home/presentation/widgets/floating_home_nav.dart';
import '../../../wishlist/data/repositories/wishlist_repository.dart';
import '../../../wishlist/data/models/wishlist_item.dart';

class UserHomeScreen extends StatefulWidget {
  const UserHomeScreen({
    super.key,
    this.repository,
    this.profileRepository,
    this.promotionsController,
    this.demoConfiguration = DiscoveryDemoConfiguration.development,
  });
  final CustomerDiscoveryRepository? repository;
  final CustomerProfileRepository? profileRepository;
  final CustomerPromotionsController? promotionsController;
  final DiscoveryDemoConfiguration demoConfiguration;

  @override
  State<UserHomeScreen> createState() => _UserHomeScreenState();
}

class _UserHomeScreenState extends State<UserHomeScreen> {
  static bool _presentationDisclosureShown = false;
  late final CustomerDiscoveryRepository _repository =
      widget.repository ?? HomeBusinessRepository();
  final _searchController = TextEditingController();
  final _scrollController = ScrollController();

  List<VenueSummary> _businesses = const [];
  Set<String> _demoVenueIds = const {};
  String _selectedCategory = 'All';
  String? _healthInfoVenueId;
  HomeDemoFilters? _demoFilters;
  String _searchText = '';
  HomeDiscoveryQuery _query = const HomeDiscoveryQuery();
  String? _location;
  Timer? _searchDebounce;
  int _requestGeneration = 0;
  int _latestDefaultFeedRequest = 0;
  bool _defaultFeedResolved = false;
  bool _demoHomeContentEligible = false;
  AuthController? _observedAuth;
  String? _lastAccountSubject;
  bool _loading = true;
  bool _unavailable = false;
  bool _loadingMore = false;
  int? _nextOffset;
  String? _loadError;
  String? _pageError;
  final Set<int> _requestedOffsets = {};

  List<VenueSummary> get _visibleBusinesses {
    if (_demoVenueIds.isEmpty) {
      return _businesses;
    }
    return _businesses
        .where((venue) {
          final presentation = DiscoveryDemoPlaceholders.venueById(venue.id)
              ?.presentation;
          if (presentation == null) return false;
          if (_selectedCategory != 'All' &&
              presentation.categoryLabel != _selectedCategory) {
            return false;
          }
          final budget = _demoFilters?.budget;
          if (budget != null &&
              !_demoPriceMatches(presentation.priceNaira, budget)) {
            return false;
          }
          final minRating = _demoFilters?.minimumRating;
          if (minRating != null &&
              (presentation.ratingValue == null ||
                  presentation.ratingValue! < minRating)) {
            return false;
          }
          return true;
        })
        .toList(growable: false);
  }

  bool _demoPriceMatches(int? price, String range) {
    if (price == null) return false;
    return switch (range) {
      'Under ₦10k' => price < 10000,
      '₦10k–₦30k' => price >= 10000 && price < 30000,
      '₦30k–₦60k' => price >= 30000 && price < 60000,
      '₦60k–₦100k' => price >= 60000 && price < 100000,
      '₦100k+' => price >= 100000,
      _ => true,
    };
  }

  Set<String> get _enabledCategories {
    final canOfferDemoCategories =
        _demoVenueIds.isNotEmpty ||
        (_demoHomeContentEligible && _businesses.isEmpty);
    if (canOfferDemoCategories) {
      return {
        'All',
        ...DiscoveryDemoPlaceholders.venues
            .map((venue) => venue.presentation.categoryLabel)
            .whereType<String>(),
      };
    }
    return {'All'};
  }

  @override
  void initState() {
    super.initState();
    _scrollController.addListener(_maybeLoadMore);
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) WishlistRepository.instance.loadForCurrentUser();
    });
    _loadBusinesses(const HomeDiscoveryQuery());
    if (widget.demoConfiguration.isEnabled && !_presentationDisclosureShown) {
      _presentationDisclosureShown = true;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (!mounted) return;
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(
            content: Text(
              'Presentation preview · sample interactions stay on this device.',
            ),
            duration: Duration(seconds: 4),
            behavior: SnackBarBehavior.floating,
          ),
        );
      });
    }
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final auth = context.getInheritedWidgetOfExactType<AuthScope>()?.notifier;
    if (identical(auth, _observedAuth)) return;
    _observedAuth?.removeListener(_handleAuthChange);
    _observedAuth = auth;
    _lastAccountSubject = auth?.state.session?.subject;
    WishlistRepository.instance.bindDemoAccount(
      _lastAccountSubject,
      enabled: widget.demoConfiguration.isEnabled,
    );
    auth?.addListener(_handleAuthChange);
  }

  @override
  void dispose() {
    _observedAuth?.removeListener(_handleAuthChange);
    _searchDebounce?.cancel();
    _requestGeneration++;
    _searchController.dispose();
    _scrollController
      ..removeListener(_maybeLoadMore)
      ..dispose();
    super.dispose();
  }

  void _handleAuthChange() {
    final subject = _observedAuth?.state.session?.subject;
    if (subject == _lastAccountSubject) return;
    _lastAccountSubject = subject;
    WishlistRepository.instance.bindDemoAccount(
      subject,
      enabled: widget.demoConfiguration.isEnabled,
    );
    _searchDebounce?.cancel();
    _searchController.clear();
    setState(() {
      _searchText = '';
      _query = const HomeDiscoveryQuery();
      _location = null;
      _selectedCategory = 'All';
      _demoFilters = null;
      _latestDefaultFeedRequest = 0;
      _defaultFeedResolved = false;
      _demoHomeContentEligible = false;
    });
    _loadBusinesses(const HomeDiscoveryQuery());
  }

  Future<void> _loadBusinesses(HomeDiscoveryQuery query) async {
    final request = ++_requestGeneration;
    final isDefaultFeed = query.toQueryParameters().isEmpty;
    if (isDefaultFeed) _latestDefaultFeedRequest = request;
    _requestedOffsets.clear();
    if (mounted) {
      setState(() {
        _businesses = const [];
        _demoVenueIds = const {};
        _query = query;
        _loading = true;
        _unavailable = false;
        _loadingMore = false;
        _nextOffset = null;
        _loadError = null;
        _pageError = null;
      });
    }
    DiscoveryPage<VenueSummary> page;
    try {
      page = await _repository.loadHomeVenuePage(query: query);
    } catch (error) {
      final resolvesLatestDefaultFeed =
          isDefaultFeed && request == _latestDefaultFeedRequest;
      if (resolvesLatestDefaultFeed) _defaultFeedResolved = true;
      if (mounted && request == _requestGeneration) {
        setState(() {
          _loading = false;
          _demoVenueIds = const {};
          _unavailable = _businesses.isEmpty;
          _loadError = _discoveryMessage(error);
        });
      } else if (mounted && resolvesLatestDefaultFeed) {
        // The initial unfiltered response also resolves whether development
        // promotion and event content may be shown, even if a newer venue
        // search has already superseded its results.
        setState(() {});
      }
      return;
    }
    if (!mounted) return;
    final realVenues = _uniqueVenues(page.items);
    final resolvesLatestDefaultFeed =
        isDefaultFeed && request == _latestDefaultFeedRequest;
    if (resolvesLatestDefaultFeed) {
      _defaultFeedResolved = true;
      _demoHomeContentEligible =
          widget.demoConfiguration.isEnabled &&
          realVenues.isEmpty &&
          page.nextOffset == null;
    }
    if (request != _requestGeneration) {
      if (resolvesLatestDefaultFeed) setState(() {});
      return;
    }
    final useDemoVenues =
        widget.demoConfiguration.isEnabled &&
        isDefaultFeed &&
        realVenues.isEmpty &&
        page.nextOffset == null;
    final displayedVenues = useDemoVenues
        ? DiscoveryDemoPlaceholders.venues
              .map((record) => record.summary)
              .toList(growable: false)
        : realVenues;
    setState(() {
      _businesses = displayedVenues;
      _demoVenueIds = useDemoVenues
          ? displayedVenues.map((venue) => venue.id).toSet()
          : const {};
      _loading = false;
      _nextOffset = page.nextOffset;
      _query = query;
    });
    _scheduleFillViewport();
  }

  Future<void> _loadMoreBusinesses() async {
    final offset = _nextOffset;
    if (offset == null ||
        _loading ||
        _loadingMore ||
        _requestedOffsets.contains(offset)) {
      return;
    }
    final request = _requestGeneration;
    _requestedOffsets.add(offset);
    setState(() {
      _loadingMore = true;
      _pageError = null;
    });
    try {
      final page = await _repository.loadHomeVenuePage(
        query: _query,
        offset: offset,
      );
      if ((page.nextOffset != null &&
              (page.nextOffset! <= offset || page.nextOffset! > 10000)) ||
          (page.items.isEmpty && page.nextOffset != null)) {
        throw const ApiFailure(
          ApiFailureKind.invalidResponse,
          message: 'The discovery response contained invalid pagination.',
          code: 'INVALID_NEXT_OFFSET',
        );
      }
      if (!mounted || request != _requestGeneration) return;
      final existing = _businesses.map((venue) => venue.id).toSet();
      final additions = page.items
          .where((venue) => existing.add(venue.id))
          .toList(growable: false);
      setState(() {
        _businesses = [..._businesses, ...additions];
        _loadingMore = false;
        _nextOffset = page.nextOffset;
      });
      _scheduleFillViewport();
    } catch (error) {
      if (!mounted || request != _requestGeneration) return;
      _requestedOffsets.remove(offset);
      setState(() {
        _loadingMore = false;
        _pageError = _discoveryMessage(error);
      });
    }
  }

  List<VenueSummary> _uniqueVenues(List<VenueSummary> venues) {
    final byId = <String, VenueSummary>{};
    for (final venue in venues) {
      byId.putIfAbsent(venue.id, () => venue);
    }
    return byId.values.toList(growable: false);
  }

  void _maybeLoadMore() {
    if (_scrollController.hasClients &&
        _scrollController.position.extentAfter < 320) {
      _loadMoreBusinesses();
    }
  }

  void _scheduleFillViewport() {
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _maybeLoadMore();
    });
  }

  String _discoveryMessage(Object error) {
    if (error is ApiFailure) {
      return switch (error.kind) {
        ApiFailureKind.configuration => 'Discovery is not configured yet.',
        ApiFailureKind.timeout =>
          'Discovery took too long to respond. Try again.',
        ApiFailureKind.network =>
          'Check your connection and try discovery again.',
        ApiFailureKind.tls =>
          'A secure connection could not be verified. Try again later.',
        ApiFailureKind.rateLimited =>
          'Too many discovery requests. Try again shortly.',
        ApiFailureKind.unavailable =>
          'Discovery is temporarily unavailable. Try again later.',
        ApiFailureKind.invalidResponse =>
          'Discovery returned data we could not read. Try again later.',
        ApiFailureKind.redirect => 'Discovery could not be reached securely.',
        ApiFailureKind.http => switch (error.statusCode) {
          400 => 'This discovery request was not accepted.',
          404 => 'That discovery item is no longer available.',
          _ => 'Discovery could not complete the request. Try again later.',
        },
      };
    }
    return 'Discovery is temporarily unavailable. Try again later.';
  }

  bool get _filtersActive =>
      _location != null ||
      _demoFilters != null ||
      _selectedCategory != 'All' ||
      _query.q != null ||
      _searchText.trim().isNotEmpty;

  void _onSearchChanged(String value) {
    _searchDebounce?.cancel();
    setState(() => _searchText = value);
    _searchDebounce = Timer(const Duration(milliseconds: 300), () {
      if (!mounted) return;
      _submitSearch(value);
    });
  }

  void _submitSearch(String value) {
    _searchDebounce?.cancel();
    final q = HomeDiscoveryQuery.normalize(value);
    final query = HomeDiscoveryQuery(q: q, location: _location);
    if (query.q == _query.q && query.location == _query.location) {
      return;
    }
    _loadBusinesses(query);
  }

  void _clearFilters() {
    _searchDebounce?.cancel();
    final shouldReload = _query.toQueryParameters().isNotEmpty;
    _searchController.clear();
    setState(() {
      _searchText = '';
      _location = null;
      _demoFilters = null;
      _selectedCategory = 'All';
    });
    if (shouldReload) _loadBusinesses(const HomeDiscoveryQuery());
  }

  void _navigateCustomer(
    BuildContext context,
    String destination,
    Widget fallback, {
    bool replace = false,
  }) {
    final auth = context.getInheritedWidgetOfExactType<AuthScope>()?.notifier;
    if (auth != null) {
      openCustomerDestination(context, auth, destination, replace: replace);
      return;
    }
    final navigator = Navigator.of(context);
    final route = MaterialPageRoute<void>(builder: (_) => fallback);
    if (replace) {
      navigator.pushReplacement(route);
    } else {
      navigator.push(route);
    }
  }

  void _openFilters() {
    HapticFeedback.lightImpact();
    showModalBottomSheet<void>(
      context: context,
      isScrollControlled: true,
      backgroundColor: FajiColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(25)),
      ),
      builder: (_) => HomeFilterSheet(
        location: _location,
        demoMode: _demoVenueIds.isNotEmpty,
        demoFilters: _demoFilters,
        onDemoFiltersApply: (filters) => setState(() => _demoFilters = filters),
        onApply: (location) {
          final nextQuery = HomeDiscoveryQuery(
            q: HomeDiscoveryQuery.normalize(_searchController.text),
            location: location,
          );
          final queryChanged =
              nextQuery.q != _query.q || nextQuery.location != _query.location;
          setState(() => _location = location);
          Navigator.of(context).pop();
          if (queryChanged) _loadBusinesses(nextQuery);
        },
      ),
    );
  }

  Widget _homePromotions(CustomerPromotionsController? controller) {
    if (controller == null) {
      if (!_defaultFeedResolved) return const _PromoLoadingState();
      return _demoHomeContentEligible
          ? PromoBannerCarousel(
              items: DiscoveryDemoPlaceholders.promotions,
              onCtaPressed: _openDemoPromotion,
            )
          : const _UnavailableHomeBanner();
    }
    return AnimatedBuilder(
      animation: controller,
      builder: (context, _) {
        if (controller.subject == null) return const _UnavailableHomeBanner();
        final offers = controller.promotions
            .where((offer) => !offer.isExpired)
            .take(4)
            .toList(growable: false);
        if (offers.isEmpty) {
          if (controller.loading) return const _PromoLoadingState();
          if (controller.error != null) {
            return Column(
              key: const ValueKey('home-promotions-error'),
              children: [
                Text(controller.error!, textAlign: TextAlign.center),
                TextButton(
                  onPressed: () => controller.load(),
                  child: const Text('Retry offers'),
                ),
              ],
            );
          }
          return const _UnavailableHomeBanner();
        }
        // The promotion contract has no image or redemption action. Use a
        // neutral fallback and link to the real read-only Offers screen.
        return PromoBannerCarousel(
          key: ValueKey((controller.subject, offers.map((o) => o.id).join(','))),
          items: [
            for (final offer in offers)
              HomePromo(
                id: offer.id,
                imagePath: '',
                eyebrow: 'Current offer',
                title: offer.title,
                ctaText: 'View offers',
              ),
          ],
          onCtaPressed: (_) => _navigateCustomer(
            context,
            CustomerDestination.offers,
            CustomerPromotionsScreen(controller: controller),
          ),
        );
      },
    );
  }

  @override
  Widget build(BuildContext context) {
    final promotions = widget.promotionsController ??
        CustomerServicesScope.maybeOf(context)?.promotions;
    return AnimatedBuilder(
      animation: WishlistRepository.instance,
      builder: (context, _) {
        final results = _visibleBusinesses;
        return Scaffold(
          backgroundColor: FajiColors.background,
          body: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 430),
              child: SizedBox.expand(
                child: Stack(
                  children: [
                    CustomScrollView(
                      key: const ValueKey('customer-home-scroll'),
                      controller: _scrollController,
                      keyboardDismissBehavior:
                          ScrollViewKeyboardDismissBehavior.onDrag,
                      slivers: [
                        SliverAppBar(
                          pinned: true,
                          primary: true,
                          // The Figma header is 56px top padding + 48px avatar
                          // + 16px bottom padding. The primary sliver includes
                          // the Android status inset; keep its content aligned
                          // to that same 120px design block.
                          toolbarHeight: 96,
                          backgroundColor: FajiColors.background,
                          surfaceTintColor: Colors.transparent,
                          scrolledUnderElevation: 0,
                          automaticallyImplyLeading: false,
                          titleSpacing: 0,
                          title: Padding(
                            padding: const EdgeInsets.fromLTRB(20, 16, 20, 0),
                            child: HomeHeader(
                              repository: widget.profileRepository,
                            ),
                          ),
                        ),
                        SliverPadding(
                          padding: const EdgeInsets.fromLTRB(20, 0, 20, 16),
                          sliver: SliverToBoxAdapter(
                            child: HomeSearchBar(
                              controller: _searchController,
                              onChanged: _onSearchChanged,
                              onSubmitted: _submitSearch,
                              onFilter: _openFilters,
                              filterActive: _filtersActive,
                            ),
                          ),
                        ),
                        SliverPadding(
                          padding: const EdgeInsets.fromLTRB(20, 0, 20, 24),
                          sliver: SliverToBoxAdapter(
                            child: _homePromotions(promotions),
                          ),
                        ),
                        SliverPadding(
                          padding: const EdgeInsets.fromLTRB(20, 0, 20, 32),
                          sliver: SliverToBoxAdapter(
                            child: !_defaultFeedResolved
                                ? const _WhatsOnLoadingState()
                                : _demoHomeContentEligible
                                ? WhatsOnSection(
                                    items: DiscoveryDemoPlaceholders.whatsOn,
                                    savedIds:
                                        WishlistRepository.instance.savedIds,
                                    onSaved: _toggleDemoEvent,
                                    onCtaPressed: _openWhatsOnItem,
                                    onSeeAll: _openDemoEvents,
                                  )
                                : const _UnavailableFeaturedSection(),
                          ),
                        ),
                        SliverPadding(
                          padding: EdgeInsets.zero,
                          sliver: SliverToBoxAdapter(
                            child: HomeCategoryFilter(
                              selectedCategory: _selectedCategory,
                              enabledCategories: _enabledCategories,
                              onSelected: (category) =>
                                  setState(() => _selectedCategory = category),
                            ),
                          ),
                        ),
                        SliverPadding(
                          padding: const EdgeInsets.fromLTRB(20, 20, 20, 144),
                          sliver: SliverList.list(
                            children: [
                              if (_loading)
                                const _DiscoveryLoadingState()
                              else if (_unavailable)
                                _DiscoveryErrorState(
                                  message:
                                      _loadError ?? 'Discovery is unavailable.',
                                  onRetry: () => _loadBusinesses(_query),
                                )
                              else if (results.isEmpty)
                                _loadError != null
                                    ? _DiscoveryErrorState(
                                        message: _loadError!,
                                        onRetry: () => _loadBusinesses(_query),
                                      )
                                    : _EmptySearchState(
                                        query: _searchText,
                                        category: _selectedCategory,
                                        filtersActive: _filtersActive,
                                        onClear: _clearFilters,
                                      )
                              else ...[
                                if (_loadError != null)
                                  _DiscoveryInlineError(
                                    message: _loadError!,
                                    onRetry: () => _loadBusinesses(_query),
                                  ),
                                for (
                                  var index = 0;
                                  index < results.length;
                                  index++
                                ) ...[
                                  Builder(
                                    builder: (context) {
                                      final venue = results[index];
                                      final demo = _demoVenueIds.contains(
                                        venue.id,
                                      );
                                      final presentation = demo
                                          ? DiscoveryDemoPlaceholders.venueById(
                                              venue.id,
                                            )?.presentation
                                          : null;
                                      return VenueCard(
                                        venue: venue,
                                        isPlaceholder: demo,
                                        demoCategoryLabel:
                                            presentation?.categoryLabel,
                                        demoImageAsset:
                                            presentation?.imageAsset,
                                        demoCategoryIcon:
                                            presentation?.categoryIcon,
                                        demoTagLabel: presentation?.tagLabel,
                                        demoPriceLabel:
                                            presentation?.priceLabel,
                                        demoStatusLabel:
                                            presentation?.statusLabel,
                                        demoRatingLabel:
                                            presentation?.ratingLabel,
                                        demoHealthScores:
                                            presentation?.healthScores,
                                        demoHealthInfoExpanded:
                                            _healthInfoVenueId == venue.id,
                                        onDemoHealthInfoChanged: (expanded) {
                                          setState(
                                            () => _healthInfoVenueId = expanded
                                                ? venue.id
                                                : null,
                                          );
                                        },
                                        saved:
                                            demo &&
                                            WishlistRepository.instance.isSaved(
                                              venue.id,
                                            ),
                                        onSaved: demo
                                            ? (_) => _toggleDemoVenue(venue)
                                            : null,
                                        saveUnavailableMessage: demo ? null : 'Save a specific published offering from its details. Venue-only saves are not supported.',
                                        onSelected: (selection) {
                                          final auth = context
                                              .getInheritedWidgetOfExactType<
                                                AuthScope
                                              >()
                                              ?.notifier;
                                          if (auth == null ||
                                              !openCustomerVenueDestination(
                                                context,
                                                auth,
                                                CustomerVenueDestination.fromSelection(
                                                  selection,
                                                  isPlaceholder: demo,
                                                ),
                                              )) {
                                            _showMessage(
                                              'Venue details are unavailable right now.',
                                            );
                                          }
                                        },
                                      );
                                    },
                                  ),
                                  if (index < results.length - 1)
                                    const SizedBox(height: 16),
                                ],
                                if (_nextOffset != null)
                                  _PaginationFooter(
                                    loading: _loadingMore,
                                    error: _pageError,
                                    onRetry: _loadMoreBusinesses,
                                  ),
                              ],
                            ],
                          ),
                        ),
                      ],
                    ),
                    Positioned.fill(
                      child: FloatingHomeNav(
                        currentItem: HomeNavItem.home,
                        onNavigation: (item) {
                          switch (item) {
                            case HomeNavItem.home:
                              break;
                            case HomeNavItem.wishlist:
                              _navigateCustomer(
                                context,
                                CustomerDestination.wishlist,
                                const WishlistScreen(),
                                replace: true,
                              );
                            case HomeNavItem.bookings:
                              _navigateCustomer(
                                context,
                                CustomerDestination.bookings,
                                const BookingsScreen(),
                                replace: true,
                              );
                            case HomeNavItem.profile:
                              _navigateCustomer(
                                context,
                                CustomerDestination.profile,
                                const ProfileScreen(),
                                replace: true,
                              );
                          }
                        },
                        onPlanForMe: () => _navigateCustomer(
                          context,
                          CustomerDestination.planForMe,
                          const PlanForMeStepOneScreen(),
                        ),
                        onBrowsePlans: () => _navigateCustomer(
                          context,
                          CustomerDestination.browsePlans,
                          const BrowsePlansScreen(),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
        );
      },
    );
  }

  void _showMessage(String message) {
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(message),
        behavior: SnackBarBehavior.floating,
        backgroundColor: FajiColors.surface,
      ),
    );
  }

  void _openWhatsOnItem(WhatsOnItem item) {
    if (!widget.demoConfiguration.isEnabled || !item.isDevelopmentDemo) {
      _showMessage('This preview is unavailable.');
      return;
    }
    if (item.category.toLowerCase() == 'event') {
      Navigator.of(context).push<void>(
        MaterialPageRoute<void>(
          builder: (_) => CustomerDemoEventDetailScreen(
            item: item,
            demoConfiguration: widget.demoConfiguration,
          ),
        ),
      );
      return;
    }
    final venueId = switch (item.id) {
      'demo-whats-on-cinema-premiere' ||
      'demo-whats-on-filmhouse' => 'demo-venue-filmhouse-lekki',
      'demo-whats-on-dinner' => 'demo-venue-nok-by-alara',
      'demo-whats-on-sky-bar' => 'demo-venue-sky-bar',
      _ => null,
    };
    final venue = venueId == null
        ? null
        : DiscoveryDemoPlaceholders.venueById(venueId);
    if (venue == null) {
      _showMessage('Details for this preview are unavailable.');
      return;
    }
    Navigator.of(context).pushNamed<void>(
      CustomerDestination.venueDetail,
      arguments: CustomerVenueDestination(
        venueId: venue.summary.id,
        businessId: venue.summary.businessId,
        isPlaceholder: true,
      ),
    );
  }

  void _openDemoEvents() {
    if (!widget.demoConfiguration.isEnabled) {
      _showMessage('Featured events are unavailable.');
      return;
    }
    Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (_) => CustomerDemoEventsScreen(
          items: DiscoveryDemoPlaceholders.whatsOn
              .where((item) => item.category.toLowerCase() == 'event')
              .toList(growable: false),
        ),
      ),
    );
  }

  void _openDemoPromotion(HomePromo promo) {
    if (!widget.demoConfiguration.isEnabled) {
      _showMessage('This promotion preview is unavailable.');
      return;
    }
    switch (promo.id) {
      case 'demo-promo-offer':
        _navigateCustomer(
          context,
          CustomerDestination.offers,
          const OffersPrototypeScreen(),
        );
      case 'demo-promo-rooftop':
        _openDemoVenuePromotion('demo-venue-shiro-lagos');
      case 'demo-promo-beach':
        _openDemoVenuePromotion('demo-venue-landmark-beach');
      case 'demo-promo-city':
        _navigateCustomer(
          context,
          CustomerDestination.planForMe,
          const PlanForMeStepOneScreen(),
        );
      default:
        _showMessage('This promotion preview is unavailable.');
    }
  }

  void _openDemoVenuePromotion(String venueId) {
    final venue = DiscoveryDemoPlaceholders.venueById(venueId);
    final auth = context.getInheritedWidgetOfExactType<AuthScope>()?.notifier;
    if (venue == null ||
        auth == null ||
        !openCustomerVenueDestination(
          context,
          auth,
          CustomerVenueDestination(
            venueId: venue.summary.id,
            businessId: venue.summary.businessId,
            isPlaceholder: true,
          ),
        )) {
      _showMessage('Sign in to open this venue preview.');
    }
  }

  void _toggleDemoEvent(WhatsOnItem item) {
    WishlistRepository.instance.toggle(WishlistItem.fromWhatsOn(item));
  }

  void _toggleDemoVenue(VenueSummary venue) {
    WishlistRepository.instance.toggle(
      WishlistItem.fromVenue(venue, isPlaceholder: true),
    );
  }
}

class _UnavailableHomeBanner extends StatelessWidget {
  const _UnavailableHomeBanner();

  @override
  Widget build(BuildContext context) => Container(
    key: const ValueKey('home-promotions-unavailable'),
    height: 130,
    alignment: Alignment.center,
    decoration: BoxDecoration(
      color: FajiColors.secondary,
      borderRadius: BorderRadius.circular(22),
      border: Border.all(color: FajiColors.border),
    ),
    child: const Padding(
      padding: EdgeInsets.all(18),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(Icons.local_offer_outlined, color: FajiColors.primary, size: 28),
          SizedBox(width: 12),
          Flexible(
            child: Text(
              'Promotions will appear here when they are available.',
              textAlign: TextAlign.center,
              style: TextStyle(
                color: FajiColors.textPrimary,
                fontSize: 14,
                fontWeight: FontWeight.w600,
              ),
            ),
          ),
        ],
      ),
    ),
  );
}

/// Keeps the Home layout stable while discovery is loading, so the temporary
/// unavailable copy is never painted and then replaced by demo content.
class _PromoLoadingState extends StatelessWidget {
  const _PromoLoadingState();

  @override
  Widget build(BuildContext context) => const SizedBox(
    key: ValueKey('home-promo-loading'),
    height: 130,
    child: DecoratedBox(
      decoration: BoxDecoration(
        color: FajiColors.mutedSurface,
        borderRadius: BorderRadius.all(Radius.circular(22)),
      ),
    ),
  );
}

class _WhatsOnLoadingState extends StatelessWidget {
  const _WhatsOnLoadingState();

  @override
  Widget build(BuildContext context) => Column(
    key: const ValueKey('home-whats-on-loading'),
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(
        "What's On 🔥",
        style: const TextStyle(
          fontFamily: FajiTypography.bodyFamily,
          color: FajiColors.textPrimary,
          fontSize: 19,
          height: 1.5,
          fontWeight: FontWeight.w700,
          letterSpacing: -0.57,
        ),
      ),
      const SizedBox(height: 12),
      SizedBox(
        height: 173,
        child: ListView.separated(
          scrollDirection: Axis.horizontal,
          physics: const NeverScrollableScrollPhysics(),
          itemCount: 2,
          separatorBuilder: (_, _) => const SizedBox(width: 12),
          itemBuilder: (context, index) => Container(
            width: 220,
            decoration: BoxDecoration(
              color: FajiColors.mutedSurface,
              borderRadius: BorderRadius.circular(16),
            ),
          ),
        ),
      ),
    ],
  );
}

class _UnavailableFeaturedSection extends StatelessWidget {
  const _UnavailableFeaturedSection();

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(
        "What's On",
        style: Theme.of(context).textTheme.titleLarge
            ?.copyWith(fontWeight: FontWeight.w700),
      ),
      const SizedBox(height: 10),
      Container(
        key: const ValueKey('home-whats-on-unavailable'),
        width: double.infinity,
        padding: const EdgeInsets.all(16),
        decoration: BoxDecoration(
          color: FajiColors.surface,
          borderRadius: BorderRadius.circular(FajiRadii.card),
          border: Border.all(color: FajiColors.border),
        ),
        child: const Row(
          children: [
            Icon(Icons.event_busy_outlined, color: FajiColors.textSecondary),
            SizedBox(width: 12),
            Expanded(
              child: Text(
                'Featured events and offers are not available yet.',
                style: TextStyle(color: FajiColors.textSecondary, fontSize: 13),
              ),
            ),
          ],
        ),
      ),
    ],
  );
}

class _DiscoveryLoadingState extends StatelessWidget {
  const _DiscoveryLoadingState();

  @override
  Widget build(BuildContext context) => Column(
    key: const ValueKey('home-discovery-loading'),
    children: [
      for (var index = 0; index < 2; index++) ...[
        Container(
          height: 243,
          decoration: BoxDecoration(
            color: FajiColors.surface,
            borderRadius: BorderRadius.circular(20),
            border: Border.all(color: FajiColors.border),
          ),
          child: Column(
            children: [
              Container(
                height: 130,
                decoration: const BoxDecoration(
                  color: FajiColors.mutedSurface,
                  borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
                ),
              ),
              Padding(
                padding: const EdgeInsets.fromLTRB(16, 16, 16, 20),
                child: Column(
                  children: [
                    Container(
                      height: 18,
                      decoration: BoxDecoration(
                        color: FajiColors.mutedSurface,
                        borderRadius: BorderRadius.circular(8),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Align(
                      alignment: Alignment.centerLeft,
                      child: Container(
                        width: 110,
                        height: 13,
                        decoration: BoxDecoration(
                          color: FajiColors.mutedSurface,
                          borderRadius: BorderRadius.circular(8),
                        ),
                      ),
                    ),
                    const SizedBox(height: 12),
                    Row(
                      children: List.generate(
                        4,
                        (index) => Container(
                          width: 28,
                          height: 28,
                          margin: EdgeInsets.only(right: index == 3 ? 0 : 8),
                          decoration: const BoxDecoration(
                            color: FajiColors.mutedSurface,
                            shape: BoxShape.circle,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        if (index == 0) const SizedBox(height: 16),
      ],
    ],
  );
}

class _DiscoveryErrorState extends StatelessWidget {
  const _DiscoveryErrorState({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.all(24),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(Icons.wifi_off_rounded, color: FajiColors.textSecondary),
          const SizedBox(height: 8),
          Text(message, textAlign: TextAlign.center),
          const SizedBox(height: 8),
          TextButton.icon(
            onPressed: onRetry,
            icon: const Icon(Icons.refresh_rounded),
            label: const Text('Retry'),
          ),
        ],
      ),
    ),
  );
}

class _DiscoveryInlineError extends StatelessWidget {
  const _DiscoveryInlineError({required this.message, required this.onRetry});

  final String message;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Material(
      color: FajiColors.surface,
      borderRadius: BorderRadius.circular(12),
      child: ListTile(
        leading: const Icon(Icons.cloud_off_outlined),
        title: Text(message, maxLines: 3, overflow: TextOverflow.ellipsis),
        trailing: IconButton(
          tooltip: 'Retry discovery',
          onPressed: onRetry,
          icon: const Icon(Icons.refresh_rounded),
        ),
      ),
    ),
  );
}

class _PaginationFooter extends StatelessWidget {
  const _PaginationFooter({
    required this.loading,
    required this.error,
    required this.onRetry,
  });

  final bool loading;
  final String? error;
  final VoidCallback onRetry;

  @override
  Widget build(BuildContext context) {
    if (loading) {
      return const Padding(
        padding: EdgeInsets.all(20),
        child: Center(child: CircularProgressIndicator()),
      );
    }
    if (error != null) {
      return Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          children: [
            Text(error!, textAlign: TextAlign.center),
            TextButton.icon(
              onPressed: onRetry,
              icon: const Icon(Icons.refresh_rounded),
              label: const Text('Retry loading venues'),
            ),
          ],
        ),
      );
    }
    return const SizedBox(height: 16);
  }
}

class _EmptySearchState extends StatelessWidget {
  const _EmptySearchState({
    required this.query,
    required this.category,
    required this.filtersActive,
    required this.onClear,
  });

  final String query;
  final String category;
  final bool filtersActive;
  final VoidCallback onClear;

  @override
  Widget build(BuildContext context) {
    return Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Icon(
            Icons.search_off_rounded,
            size: 42,
            color: FajiColors.textSecondary,
          ),
          const SizedBox(height: 12),
          Text(
            category != 'All' && query.trim().isEmpty
                ? 'No places available in this category yet.'
                : query.trim().isEmpty
                ? 'No places match your search and filters.'
                : 'No places found for “${query.trim()}”',
            textAlign: TextAlign.center,
            style: const TextStyle(
              color: FajiColors.textPrimary,
              fontSize: 16,
              fontWeight: FontWeight.w600,
            ),
          ),
          if (filtersActive) ...[
            const SizedBox(height: 14),
            TextButton(
              onPressed: onClear,
              child: const Text(
                'Clear filters',
                style: TextStyle(color: FajiColors.primary, fontSize: 15),
              ),
            ),
          ],
        ],
      ),
    );
  }
}

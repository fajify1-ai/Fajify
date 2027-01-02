import 'package:faji_flutter_api_client/faji_flutter_api_client.dart';

import '../models/discovery_presentations.dart';
import '../models/discovery_response_decoders.dart';
import '../models/home_discovery_query.dart';
import '../development_discovery_placeholders.dart';

/// Customer discovery operations use public GET endpoints only.
abstract class CustomerDiscoveryRepository {
  Future<List<VenueSummary>> loadBusinesses() => loadHomeBusinesses();

  Future<List<VenueSummary>> loadHomeBusinesses({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
  }) async => (await loadHomeVenuePage(query: query)).items;

  Future<DiscoveryPage<VenueSummary>> loadHomeVenuePage({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
    int offset = 0,
    int limit = 20,
  }) async => DiscoveryPage(
    items: offset == 0 ? await loadHomeBusinesses(query: query) : const [],
    nextOffset: null,
  );

  Future<List<DiscoveryCategory>> loadCategories() =>
      throw UnsupportedError('Categories are not provided by this repository.');
  Future<VenueDetail> loadVenue(String id) => throw UnsupportedError(
    'Venue details are not provided by this repository.',
  );
  Future<DiscoveryPage<VenueReview>> loadVenueReviews(
    String id, {
    int offset = 0,
    int limit = 20,
  }) => throw UnsupportedError(
    'Venue reviews are not provided by this repository.',
  );
  Future<DiscoveryPage<OfferingSummary>> loadOfferings({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
    OfferingKind? category,
    String? branchId,
    int offset = 0,
    int limit = 20,
  }) =>
      throw UnsupportedError('Offerings are not provided by this repository.');
  Future<OfferingDetail> loadOffering(String id) => throw UnsupportedError(
    'Offering details are not provided by this repository.',
  );
  Future<DiscoveryPage<OfferingAvailability>> loadOfferingAvailability(
    String id, {
    int offset = 0,
    int limit = 20,
  }) => throw UnsupportedError(
    'Availability is not provided by this repository.',
  );
  Future<EventAvailability> loadEventAvailability(String id) =>
      throw UnsupportedError(
        'Event availability is not provided by this repository.',
      );
}

/// Production implementation backed by the reviewed public discovery API.
class HomeBusinessRepository extends CustomerDiscoveryRepository {
  HomeBusinessRepository({PublicApiClient? client, String? baseUrl})
    : _client = client ?? _configuredClient(baseUrl);

  final PublicApiClient? _client;

  static PublicApiClient? _configuredClient(String? baseUrl) {
    final value = baseUrl ?? const String.fromEnvironment('API_BASE_URL');
    if (value.isEmpty) return null;
    return PublicApiClient(baseUrl: value);
  }

  PublicApiClient get _api {
    final client = _client;
    if (client == null) {
      throw const ApiFailure(
        ApiFailureKind.configuration,
        message: 'Configure API_BASE_URL to load discovery.',
      );
    }
    return client;
  }

  @override
  Future<List<VenueSummary>> loadBusinesses() => loadHomeBusinesses();

  @override
  Future<List<VenueSummary>> loadHomeBusinesses({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
  }) async => (await loadHomeVenuePage(query: query)).items;

  @override
  Future<DiscoveryPage<VenueSummary>> loadHomeVenuePage({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
    int offset = 0,
    int limit = 20,
  }) async {
    final parameters = <String, String>{
      ...query.toQueryParameters(),
      'limit': _limit(limit),
      'offset': _offset(offset),
    };
    final page = await _getPage(
      ['discovery', 'venues'],
      parameters,
      (json) => decodeVenueSummary(
        json,
        resolveVenueCover: _resolveVenueCover,
      ),
      requestedOffset: offset,
    );
    return _deduplicatePage(page, (venue) => venue.id);
  }

  @override
  Future<List<DiscoveryCategory>> loadCategories() async => _decode(
    () async =>
        decodeCategories(await _api.getJson(['discovery', 'categories'])),
  );

  @override
  Future<VenueDetail> loadVenue(String id) async {
    _ensureLiveIdentifier(id);
    return _decode(
      () async =>
          decodeVenueDetail(
            await _api.getJson(['discovery', 'venues', id]),
            resolveVenueCover: _resolveVenueCover,
          ),
    );
  }

  Uri _resolveVenueCover(String venueId) =>
      _api.uri(['discovery', 'venues', venueId, 'cover']);

  @override
  Future<DiscoveryPage<VenueReview>> loadVenueReviews(
    String id, {
    int offset = 0,
    int limit = 20,
  }) async {
    _ensureLiveIdentifier(id);
    return _getPage(
      ['discovery', 'venues', id, 'reviews'],
      {'limit': _limit(limit), 'offset': _offset(offset)},
      decodeVenueReview,
      requestedOffset: offset,
    );
  }

  @override
  Future<DiscoveryPage<OfferingSummary>> loadOfferings({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
    OfferingKind? category,
    String? branchId,
    int offset = 0,
    int limit = 20,
  }) async {
    if (branchId != null) _ensureLiveIdentifier(branchId);
    final parameters = <String, String>{
      ...query.toQueryParameters(),
      if (category != null) 'category': offeringKindApiValue(category),
      if (branchId != null && branchId.isNotEmpty) 'branchId': branchId,
      'limit': _limit(limit),
      'offset': _offset(offset),
    };
    final page = await _getPage(
      ['discovery', 'offerings'],
      parameters,
      decodeOfferingSummary,
      requestedOffset: offset,
    );
    return _deduplicatePage(page, (offering) => offering.id);
  }

  @override
  Future<OfferingDetail> loadOffering(String id) async {
    _ensureLiveIdentifier(id);
    return _decode(
      () async => decodeOfferingDetail(
        await _api.getJson(['discovery', 'offerings', id]),
      ),
    );
  }

  @override
  Future<DiscoveryPage<OfferingAvailability>> loadOfferingAvailability(
    String id, {
    int offset = 0,
    int limit = 20,
  }) async {
    _ensureLiveIdentifier(id);
    return _getPage(
      ['discovery', 'offerings', id, 'availability'],
      {'limit': _limit(limit), 'offset': _offset(offset)},
      decodeOfferingAvailability,
      requestedOffset: offset,
    );
  }

  @override
  Future<EventAvailability> loadEventAvailability(String id) async {
    _ensureLiveIdentifier(id);
    return _decode(
      () async => decodeEventAvailability(
        await _api.getJson(['discovery', 'events', id, 'availability']),
      ),
    );
  }

  void _ensureLiveIdentifier(String id) {
    if (DiscoveryDemoPlaceholders.isPlaceholderId(id)) {
      throw const ApiFailure(
        ApiFailureKind.configuration,
        message:
            'Demonstration discovery records cannot be sent to the live API.',
        code: 'DEMO_ID_NOT_ALLOWED',
      );
    }
  }

  Future<DiscoveryPage<T>> _getPage<T>(
    List<String> path,
    Map<String, String> query,
    T Function(Map<String, Object?>) decodeItem, {
    required int requestedOffset,
  }) async {
    final raw = await _api.getJson(path, queryParameters: query);
    final page = await _decode(
      () async => decodeDiscoveryPage(raw, decodeItem),
    );
    final nextOffset = page.nextOffset;
    if (nextOffset != null &&
        (nextOffset <= requestedOffset || nextOffset > 10000)) {
      throw const ApiFailure(
        ApiFailureKind.invalidResponse,
        message: 'The API returned invalid pagination metadata.',
        code: 'INVALID_NEXT_OFFSET',
      );
    }
    if (page.items.isEmpty && nextOffset != null) {
      throw const ApiFailure(
        ApiFailureKind.invalidResponse,
        message: 'The API returned invalid pagination metadata.',
        code: 'EMPTY_PAGE_WITH_NEXT_OFFSET',
      );
    }
    return page;
  }

  Future<T> _decode<T>(Future<T> Function() operation) async {
    try {
      return await operation();
    } on DiscoveryResponseFormatException catch (error) {
      throw ApiFailure(
        ApiFailureKind.invalidResponse,
        message: 'The discovery response did not match the expected format.',
        code: error.path,
      );
    }
  }

  DiscoveryPage<T> _deduplicatePage<T>(
    DiscoveryPage<T> page,
    String Function(T) idOf,
  ) {
    final unique = <String, T>{};
    for (final item in page.items) {
      unique.putIfAbsent(idOf(item), () => item);
    }
    return DiscoveryPage(
      items: unique.values.toList(growable: false),
      nextOffset: page.nextOffset,
    );
  }

  String _limit(int value) {
    if (value < 1 || value > 50) throw ArgumentError.value(value, 'limit');
    return '$value';
  }

  String _offset(int value) {
    if (value < 0 || value > 10000) throw ArgumentError.value(value, 'offset');
    return '$value';
  }
}

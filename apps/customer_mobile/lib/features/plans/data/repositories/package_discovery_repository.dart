import 'dart:async';
import 'dart:convert';
import 'dart:io';

import 'package:faji_flutter_api_client/faji_flutter_api_client.dart';

import '../../../../core/customer_api/src/customer_api_models.dart';
import '../models/package_models.dart';

abstract interface class PackageDiscoveryRepository {
  Future<PackagePage> search(PlanSearchFilters filters);
  Future<PackageDetails> details(String packageId);
  Future<PackageQuote> quote(
    String packageId,
    PackageQuoteRequest request, {
    required PlanPackage package,
    required List<PackageAddon> availableAddons,
  });
}

/// Public package reads use the shared read-only client. Quotes use a narrowly
/// scoped anonymous POST because the backend explicitly exposes that route publicly.
class HttpPackageDiscoveryRepository implements PackageDiscoveryRepository {
  HttpPackageDiscoveryRepository({
    required this.baseUrl,
    PublicApiClient? publicClient,
    HttpClient Function()? httpClientFactory,
    this.timeout = const Duration(seconds: 15),
    bool debugMode = false,
  }) : _reads =
           publicClient ??
           PublicApiClient(baseUrl: baseUrl, debugMode: debugMode),
       _httpClientFactory = httpClientFactory ?? HttpClient.new {
    final origin = Uri.tryParse(baseUrl);
    if (origin == null ||
        origin.host.isEmpty ||
        origin.userInfo.isNotEmpty ||
        origin.hasQuery ||
        origin.hasFragment ||
        origin.path.isNotEmpty &&
            origin.path != '/api/v1' &&
            (origin.path != '/') ||
        origin.scheme != 'https' &&
            !(debugMode &&
                origin.scheme == 'http' &&
                const {
                  'localhost',
                  '127.0.0.1',
                  '10.0.2.2',
                }.contains(origin.host))) {
      throw ArgumentError.value(
        baseUrl,
        'baseUrl',
        'A valid HTTPS API origin is required.',
      );
    }
    _origin = Uri(
      scheme: origin.scheme,
      host: origin.host,
      port: origin.hasPort ? origin.port : null,
    );
    if (timeout <= Duration.zero || timeout > const Duration(seconds: 15)) {
      throw ArgumentError.value(timeout, 'timeout');
    }
  }
  final String baseUrl;
  final PublicApiClient _reads;
  final HttpClient Function() _httpClientFactory;
  final Duration timeout;
  late final Uri _origin;
  @override
  Future<PackagePage> search(PlanSearchFilters filters) async {
    final params = filters.toQueryParameters();
    final raw = await _reads.getJson([
      'discovery',
      'plans',
    ], queryParameters: params);
    try {
      final page = decodeCustomerPage(
        _unwrap(raw),
        PlanPackage.fromJson,
        requestedOffset: filters.offset,
        idOf: (p) => p.id,
      );
      if (page.items.isEmpty && page.nextOffset != null ||
          page.nextOffset != null &&
              (page.nextOffset! <= filters.offset ||
                  page.nextOffset! > 10000)) {
        throw const FormatException('Invalid page cursor.');
      }
      return PackagePage(page.items, page.nextOffset);
    } on FormatException {
      throw const ApiFailure(
        ApiFailureKind.invalidResponse,
        message: 'The plans response did not match the expected format.',
      );
    }
  }

  @override
  Future<PackageDetails> details(String packageId) async {
    requireLiveId(packageId);
    if (!isUuid(packageId)) throw ArgumentError.value(packageId, 'packageId');
    final raw = await _reads.getJson(['discovery', 'offerings', packageId]);
    try {
      final m = _asMap(_unwrap(raw));
      final config = _asMap(m['package']);
      final components = config['components'];
      if (m['category'] != 'package' || components is! List) {
        throw const FormatException('Not a configured package.');
      }
      final pricing = switch (config['pricingModel']) {
        'per_group' => PackagePricingModel.perGroup,
        'per_guest' => PackagePricingModel.perGuest,
        _ => throw const FormatException('Unknown package pricing model.'),
      };
      final price = _readAmount(m, 'priceMinor');
      final min = _readInt(config, 'minGuests'),
          max = _readInt(config, 'maxGuests');
      final pack = PlanPackage(
        id: _readText(m, 'id'),
        businessId: _readText(m, 'businessId'),
        branchId: _readText(m, 'branchId'),
        businessName: _readText(m, 'businessName'),
        branchName: _readText(m, 'branchName'),
        address: m['address'] as String?,
        name: _readText(m, 'name'),
        description: m['description'] as String?,
        priceMinor: price,
        currency: requireCurrencyCode(m['currency']),
        pricingModel: pricing,
        minGuests: min,
        maxGuests: max,
        groupTotalMinor:
            price *
            (pricing == PackagePricingModel.perGuest
                ? BigInt.from(min)
                : BigInt.one),
      );
      final addons = config['addOns'];
      if (addons is! List) {
        throw const FormatException('Invalid package add-ons.');
      }
      final parsedComponents = components.map((v) {
        final c = _asMap(v);
        return PackageComponent(
          catalogueId: _readText(c, 'catalogueId'),
          name: _readText(c, 'name'),
          category: _readText(c, 'category'),
          quantity: _readInt(c, 'quantity'),
        );
      });
      return PackageDetails(
        package: pack,
        components: List.unmodifiable(parsedComponents),
        addOns: List.unmodifiable(addons.map(PackageAddon.fromJson)),
      );
    } on FormatException {
      throw const ApiFailure(
        ApiFailureKind.invalidResponse,
        message: 'Package details did not match the expected format.',
      );
    }
  }

  @override
  Future<PackageQuote> quote(
    String packageId,
    PackageQuoteRequest request, {
    required PlanPackage package,
    required List<PackageAddon> availableAddons,
  }) async {
    requireLiveId(packageId);
    if (!isUuid(packageId)) {
      throw ArgumentError.value(
        packageId,
        'packageId',
        'A live UUID is required.',
      );
    }
    if (packageId != package.id) {
      throw ArgumentError('Package and quote selection do not match.');
    }
    request.validate(package, availableAddons);
    for (final id in request.addOns.keys) {
      requireLiveId(id);
      if (!isUuid(id)) {
        throw ArgumentError.value(
          id,
          'catalogueId',
          'A live UUID is required.',
        );
      }
    }
    final uri = _origin.replace(
      pathSegments: ['api', 'v1', 'discovery', 'plans', packageId, 'quote'],
    );
    final client = _httpClientFactory()
      ..connectionTimeout = timeout
      ..idleTimeout = timeout;
    try {
      final result = await (() async {
        final req = await client.postUrl(uri).timeout(timeout);
        req.followRedirects = false;
        req.headers.contentType = ContentType.json;
        req.headers.add(HttpHeaders.acceptHeader, 'application/json');
        req.write(jsonEncode(request.toJson()));
        final response = await req.close().timeout(timeout);
        final bytes = await response
            .fold<List<int>>([], (a, b) => a..addAll(b))
            .timeout(timeout);
        if (response.statusCode >= 300 && response.statusCode < 400) {
          throw const ApiFailure(
            ApiFailureKind.redirect,
            message: 'The quote API returned a redirect; it was not followed.',
          );
        }
        if (response.statusCode < 200 || response.statusCode >= 300) {
          throw ApiFailure(
            response.statusCode == 429
                ? ApiFailureKind.rateLimited
                : response.statusCode >= 500
                ? ApiFailureKind.unavailable
                : ApiFailureKind.http,
            message: 'Package quote request failed.',
            statusCode: response.statusCode,
          );
        }
        final type = response.headers.contentType?.mimeType.toLowerCase() ?? '';
        if (type != 'application/json' && !type.endsWith('+json')) {
          throw const ApiFailure(
            ApiFailureKind.invalidResponse,
            message: 'The quote API returned an unsupported format.',
          );
        }
        try {
          return jsonDecode(utf8.decode(bytes));
        } on FormatException {
          throw const ApiFailure(
            ApiFailureKind.invalidResponse,
            message: 'The quote API returned malformed JSON.',
          );
        }
      })().timeout(timeout);
      final quote = PackageQuote.fromJson(_unwrap(result));
      if (quote.catalogueId.toLowerCase() != packageId.toLowerCase() ||
          quote.guests != request.guests ||
          quote.currency != package.currency) {
        throw const FormatException('Quote does not match request.');
      }
      return quote;
    } on TimeoutException {
      throw const ApiFailure(
        ApiFailureKind.timeout,
        message: 'The package quote request timed out.',
      );
    } on SocketException {
      throw const ApiFailure(
        ApiFailureKind.network,
        message: 'Package quote could not connect to the network.',
      );
    } on HttpException {
      throw const ApiFailure(
        ApiFailureKind.network,
        message: 'Package quote could not connect to the network.',
      );
    } on HandshakeException {
      throw const ApiFailure(
        ApiFailureKind.tls,
        message: 'A secure connection for package quote could not be verified.',
      );
    } on FormatException {
      throw const ApiFailure(
        ApiFailureKind.invalidResponse,
        message: 'The quote response did not match the expected format.',
      );
    } finally {
      client.close(force: true);
    }
  }
}

Map<String, dynamic> _asMap(Object? v) {
  if (v is Map<String, dynamic>) return v;
  if (v is Map) return v.map((k, v) => MapEntry('$k', v));
  throw const FormatException('Expected object.');
}

Object? _unwrap(Object? value) {
  if (value is Map && value.containsKey('data')) {
    final keys = value.keys.map((key) => '$key').toSet();
    if (keys.difference({'data', 'meta', 'requestId'}).isNotEmpty) {
      throw const FormatException('Invalid API envelope.');
    }
    return value['data'];
  }
  return value;
}

String _readText(Map<String, dynamic> m, String k) {
  final v = m[k];
  if (v is! String || v.isEmpty) throw FormatException('Invalid $k');
  return v;
}

int _readInt(Map<String, dynamic> m, String k) {
  final v = m[k];
  if (v is! int || v < 1) throw FormatException('Invalid $k');
  return v;
}

BigInt _readAmount(Map<String, dynamic> m, String k) {
  final v = m[k];
  if (v is! String || !RegExp(r'^(0|[1-9][0-9]{0,18})$').hasMatch(v)) {
    throw FormatException('Invalid $k');
  }
  return BigInt.parse(v);
}

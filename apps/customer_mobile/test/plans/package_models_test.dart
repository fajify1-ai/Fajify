import 'dart:async';
import 'dart:convert';

import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:faji_app/features/plans/presentation/screens/customer_package_quote_screen.dart';
import 'package:faji_flutter_api_client/faji_flutter_api_client.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';
import 'package:faji_app/features/plans/application/plans_controller.dart';
import 'package:faji_app/features/plans/data/models/package_models.dart';
import 'package:faji_app/features/plans/data/repositories/package_discovery_repository.dart';

const id = '123e4567-e89b-42d3-a456-426614174000';
PlanPackage package() => PlanPackage(
  id: id,
  businessId: id,
  branchId: id,
  businessName: 'Merchant',
  branchName: 'Branch',
  address: 'Lagos',
  name: 'Dinner',
  description: null,
  priceMinor: BigInt.from(10000),
  currency: 'NGN',
  pricingModel: PackagePricingModel.perGroup,
  minGuests: 2,
  maxGuests: 8,
  groupTotalMinor: BigInt.from(10000),
);

class FakePackages implements PackageDiscoveryRepository {
  final results = <Future<PackagePage> Function()>[];
  final quotes = <Future<PackageQuote> Function()>[];
  @override
  Future<PackagePage> search(PlanSearchFilters filters) =>
      results.removeAt(0)();
  @override
  Future<PackageDetails> details(String packageId) =>
      throw UnimplementedError();
  @override
  Future<PackageQuote> quote(
    String packageId,
    PackageQuoteRequest request, {
    required PlanPackage package,
    required List<PackageAddon> availableAddons,
  }) => quotes.isEmpty
      ? Future.value(
          PackageQuote.fromJson({
            'catalogueId': id,
            'guests': request.guests,
            'baseMinor': '10000',
            'totalMinor': '10000',
            'currency': 'NGN',
            'addOns': [],
            'capacityHeld': false,
            'checkoutEnabled': false,
          }),
        )
      : quotes.removeAt(0)();
}

void main() {
  testWidgets('package details let users change real guests and add-ons, then refresh quote', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final repo = _UiPackageRepository();
    final details = repo.fixture;
    final selection = PackageSelectionController(repo)
      ..selectPackage(details.package, addons: details.addOns);
    addTearDown(selection.dispose);
    await tester.pumpWidget(MaterialApp(home: CustomerPackageQuoteScreen(
      details: details, selection: selection,
    )));
    await tester.pumpAndSettle();
    expect(repo.requests.single.guests, 2);
    await tester.tap(find.byTooltip('Add guest'));
    await tester.pumpAndSettle();
    expect(selection.guests, 3);
    expect(selection.quote, isNull);
    await tester.ensureVisible(find.byTooltip('Add Dessert'));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Add Dessert'));
    await tester.pumpAndSettle();
    expect(selection.selectedAddons.values.single, 1);
    expect(selection.quote, isNull);
    await tester.scrollUntilVisible(find.text('Update estimate'), 300,
      scrollable: find.byType(Scrollable).first);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Update estimate'));
    await tester.pumpAndSettle();
    expect(repo.requests.last.guests, 3);
    expect(repo.requests.last.addOns.values.single, 1);
    expect(selection.quote!.isNonBinding, isTrue);
    expect(find.text('NGN 120.00'), findsOneWidget);
    selection.clearForAccountSwitch();
    await tester.pumpAndSettle();
    expect(find.text('Plan selection is no longer available.'), findsOneWidget);
    expect(find.text('NGN 120.00'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  test('search emits only backend-supported filters, including package category and pagination', () {
    final f = PlanSearchFilters(
      query: ' dinner ',
      location: 'Lagos',
      minimumBudgetMinor: BigInt.from(100),
      maximumBudgetMinor: BigInt.from(500),
      currency: 'NGN',
      guests: 4,
      startsAt: DateTime.utc(2027, 1, 1),
      offset: 20,
      limit: 10,
    );
    expect(f.toQueryParameters(), {
      'q': 'dinner',
      'location': 'Lagos',
      'minBudgetMinor': '100',
      'maxBudgetMinor': '500',
      'currency': 'NGN',
      'guests': '4',
      'startsAt': '2027-01-01T00:00:00.000Z',
      'category': 'package',
      'limit': '10',
      'offset': '20',
    });
  });
  test('invalid budgets, guests and dates are rejected locally', () {
    expect(
      () => PlanSearchFilters(
        minimumBudgetMinor: BigInt.from(20),
        maximumBudgetMinor: BigInt.from(10),
      ).toQueryParameters(),
      throwsArgumentError,
    );
    expect(
      () => PlanSearchFilters(guests: 0).toQueryParameters(),
      throwsArgumentError,
    );
    expect(
      () => PlanSearchFilters(startsAt: DateTime(2027)).toQueryParameters(),
      throwsArgumentError,
    );
  });
  test('planning preferences validate supported selections and map only package filters', () {
    final from = DateTime.now().toUtc().add(const Duration(days: 2));
    final prefs = PlanningPreferences(
      occasion: 'birthday',
      budgetMinor: BigInt.from(50000),
      currency: 'NGN',
      guests: 4,
      startsAfter: from,
      startsBefore: from.add(const Duration(days: 3)),
      location: 'Lagos',
      categories: const ['package'],
      activityPreferences: const ['private dining'],
    );
    final query = prefs.toPackageSearch();
    expect(query.maximumBudgetMinor, BigInt.from(50000));
    expect(query.guests, 4);
    expect(query.startsAt, from);
    expect(query.toQueryParameters()['category'], 'package');
    expect(
      () => PlanningPreferences(
        occasion: 'birthday',
        budgetMinor: BigInt.zero,
        currency: 'NGN',
        guests: 51,
        startsAfter: from,
        startsBefore: from.add(const Duration(days: 3)),
      ).validate(),
      throwsArgumentError,
    );
  });
  test('quote request validates package guest and add-on bounds', () {
    final addon = PackageAddon(
      catalogueId: id,
      name: 'Flowers',
      category: 'product',
      maxQuantity: 2,
      priceMinor: BigInt.from(125),
      currency: 'NGN',
    );
    final valid = PackageQuoteRequest(guests: 2, addOns: {id: 2});
    valid.validate(package(), [addon]);
    expect(
      () => PackageQuoteRequest(guests: 9).validate(package(), [addon]),
      throwsArgumentError,
    );
    expect(
      () => PackageQuoteRequest(
        guests: 2,
        addOns: {id: 3},
      ).validate(package(), [addon]),
      throwsArgumentError,
    );
    expect(
      () => PackageQuoteRequest(
        guests: 2,
        addOns: {'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa': 1},
      ).validate(package(), [addon]),
      throwsArgumentError,
    );
  });
  test('quote decoding preserves exact minor units and rejects binding capabilities or malformed totals', () {
    final quote = PackageQuote.fromJson({
      'catalogueId': id,
      'guests': 2,
      'baseMinor': '9007199254740993',
      'totalMinor': '9007199254740995',
      'currency': 'NGN',
      'addOns': [
        {
          'catalogueId': id,
          'quantity': 2,
          'unitPriceMinor': '1',
          'totalMinor': '2',
        },
      ],
      'capacityHeld': false,
      'checkoutEnabled': false,
    });
    expect(quote.totalMinor, BigInt.parse('9007199254740995'));
    expect(quote.isNonBinding, isTrue);
    expect(
      () => PackageQuote.fromJson({
        'catalogueId': id,
        'guests': 2,
        'baseMinor': '10',
        'totalMinor': '11',
        'currency': 'NGN',
        'addOns': [],
        'capacityHeld': false,
        'checkoutEnabled': false,
      }),
      throwsFormatException,
    );
    expect(
      () => PackageQuote.fromJson({
        'catalogueId': id,
        'guests': 2,
        'baseMinor': '10',
        'totalMinor': '11',
        'currency': 'NGN',
        'addOns': [
          {
            'catalogueId': id,
            'quantity': 2,
            'unitPriceMinor': '1',
            'totalMinor': '2',
          },
        ],
        'capacityHeld': false,
        'checkoutEnabled': false,
      }),
      throwsFormatException,
    );
    expect(
      () => PackageQuote.fromJson({
        'catalogueId': id,
        'guests': 2,
        'baseMinor': '10',
        'totalMinor': '10',
        'currency': 'NGN',
        'addOns': [],
        'capacityHeld': true,
        'checkoutEnabled': false,
      }),
      throwsFormatException,
    );
    expect(
      () => PackageQuote.fromJson({
        'catalogueId': id,
        'guests': 2,
        'baseMinor': 10,
        'totalMinor': '10',
        'currency': 'NGN',
        'addOns': [],
        'capacityHeld': false,
        'checkoutEnabled': false,
      }),
      throwsFormatException,
    );
  });
  test('browse state handles empty and network errors', () async {
    final repo = FakePackages();
    final c = BrowsePlansController(repo);
    repo.results.add(() => Future.value(const PackagePage([], null)));
    await c.search(const PlanSearchFilters());
    expect(c.state, PlansLoadState.empty);
    repo.results.add(() => Future.error(StateError('offline')));
    await c.search(const PlanSearchFilters());
    expect(c.state, PlansLoadState.error);
  });
  test(
    'package repository sends supported filters and decodes pagination',
    () async {
      Uri? requested;
      final mock = MockClient((request) async {
        requested = request.url;
        return http.Response(
          jsonEncode({
            'data': {
              'items': [
                {
                  'id': id,
                  'businessId': id,
                  'branchId': id,
                  'businessName': 'Merchant',
                  'branchName': 'Branch',
                  'address': 'Lagos',
                  'name': 'Dinner',
                  'description': null,
                  'priceMinor': '10000',
                  'currency': 'NGN',
                  'pricingModel': 'per_group',
                  'minGuests': 2,
                  'maxGuests': 8,
                  'groupTotalMinor': '10000',
                },
              ],
              'nextOffset': 20,
            },
          }),
          200,
          headers: {'content-type': 'application/json'},
        );
      });
      final client = PublicApiClient(
        baseUrl: 'https://api.fajify.com',
        client: mock,
      );
      final repository = HttpPackageDiscoveryRepository(
        baseUrl: 'https://api.fajify.com',
        publicClient: client,
      );
      final page = await repository.search(
        const PlanSearchFilters(query: 'Dinner', location: 'Lagos', guests: 2),
      );
      expect(page.items.single.id, id);
      expect(page.nextOffset, 20);
      expect(requested!.path, '/api/v1/discovery/plans');
      expect(requested!.queryParameters['category'], 'package');
      expect(requested!.queryParameters['guests'], '2');
      expect(requested!.queryParameters.containsKey('occasion'), isFalse);
      client.close();
    },
  );
  test('package repository rejects malformed pagination metadata', () async {
    final mock = MockClient(
      (_) async => http.Response(
        jsonEncode({
          'data': {'items': [], 'nextOffset': 0},
        }),
        200,
        headers: {'content-type': 'application/json'},
      ),
    );
    final client = PublicApiClient(
      baseUrl: 'https://api.fajify.com',
      client: mock,
    );
    final repository = HttpPackageDiscoveryRepository(
      baseUrl: 'https://api.fajify.com',
      publicClient: client,
    );
    await expectLater(
      repository.search(const PlanSearchFilters()),
      throwsA(isA<ApiFailure>()),
    );
    client.close();
  });
  test('older browse response cannot replace latest filters and account switch clears state', () async {
    final repo = FakePackages(), c = BrowsePlansController(repo);
    final completer = Completer<PackagePage>();
    repo.results.add(() => completer.future);
    repo.results.add(() => Future.value(PackagePage([package()], null)));
    final old = c.search(const PlanSearchFilters(query: 'old'));
    final current = c.search(const PlanSearchFilters(query: 'new'));
    await current;
    completer.complete(const PackagePage([], null));
    await old;
    expect(c.packages.single.id, id);
    c.clearForAccountSwitch();
    expect(c.packages, isEmpty);
    expect(c.state, PlansLoadState.idle);
  });
  test('changed package selection makes a late quote response stale', () async {
    final repo = FakePackages(), selection = PackageSelectionController(repo);
    selection.selectPackage(package());
    final old = Completer<PackageQuote>();
    repo.quotes.add(() => old.future);
    final pending = selection.refreshQuote();
    selection.selectPackage(package());
    old.complete(
      PackageQuote.fromJson({
        'catalogueId': id,
        'guests': 2,
        'baseMinor': '10000',
        'totalMinor': '10000',
        'currency': 'NGN',
        'addOns': [],
        'capacityHeld': false,
        'checkoutEnabled': false,
      }),
    );
    await pending;
    expect(selection.quote, isNull);
    expect(selection.state, QuoteLoadState.idle);
  });
  test('quote response with unsupported holds is rejected', () async {
    expect(
      () => PackageQuote.fromJson({
        'catalogueId': id,
        'guests': 2,
        'baseMinor': '1',
        'totalMinor': '1',
        'currency': 'NGN',
        'addOns': [],
        'capacityHeld': false,
        'checkoutEnabled': true,
      }),
      throwsFormatException,
    );
  });
}

class _UiPackageRepository implements PackageDiscoveryRepository {
  final requests = <PackageQuoteRequest>[];
  final fixture = PackageDetails(
    package: package(),
    components: const [PackageComponent(
      catalogueId: id, name: 'Dinner', category: 'product', quantity: 1,
    )],
    addOns: [PackageAddon(
      catalogueId: '22222222-2222-4222-8222-222222222222',
      name: 'Dessert', category: 'product', maxQuantity: 2,
      priceMinor: BigInt.from(2000), currency: 'NGN',
    )],
  );

  @override
  Future<PackagePage> search(PlanSearchFilters filters) async =>
      PackagePage([fixture.package], null);
  @override
  Future<PackageDetails> details(String packageId) async => fixture;
  @override
  Future<PackageQuote> quote(String packageId, PackageQuoteRequest request, {
    required PlanPackage package, required List<PackageAddon> availableAddons,
  }) async {
    requests.add(request);
    final quantity = request.addOns.values.firstOrNull ?? 0;
    return PackageQuote(
      catalogueId: id, guests: request.guests,
      baseMinor: BigInt.from(10000), totalMinor: BigInt.from(10000+2000*quantity),
      currency: 'NGN', addOns: [
        if (quantity > 0)
          PackageQuoteLine(catalogueId: availableAddons.single.catalogueId,
            quantity: quantity, unitPriceMinor: BigInt.from(2000),
            totalMinor: BigInt.from(2000*quantity)),
      ],
      capacityHeld: false, checkoutEnabled: false,
    );
  }
}

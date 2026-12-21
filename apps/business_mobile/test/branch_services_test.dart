import 'dart:convert';

import 'package:faji_business/core/branch_services.dart';
import 'package:faji_business/core/business_api.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/core/models.dart';
import 'package:faji_business/core/services.dart';
import 'package:faji_business/features/services_page.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

Map<String, Object?> _settings({
  String name = 'East branch',
  bool merchantDelivery = false,
  List<String> paused = const [],
  List<String> requested = const [],
}) => {
  'name': name,
  'merchant_delivery': merchantDelivery,
  'paused': paused,
  'requested': requested,
  'bookings': 12,
  'orders': 4,
  'tickets': 9,
  'packages': 1,
  'extras': 3,
  'listings': {'service': '5', 'product': 2},
};

class _Backend {
  final writes = <Map<String, Object?>>[];
  final reads = <String>[];
  final paused = <String>{};
  final requests = <String>{};
  bool delivery = false;
  bool rejectChange = false;

  Future<http.Response> handle(http.Request request) async {
    final branch = request.url.pathSegments[5];
    expect(request.url.path, '/api/v1/businesses/biz/branches/$branch/services');
    expect(request.headers['Authorization'], 'Bearer synthetic-token');
    if (request.method == 'PATCH') {
      final body = (jsonDecode(request.body) as Map).cast<String, Object?>();
      writes.add(body);
      if (rejectChange) {
        return http.Response('{"message":"Branch settings update failed."}', 409);
      }
      final key = body['key'] as String;
      final enabled = body['enabled'] as bool;
      if (key == 'merchant_delivery') {
        delivery = enabled;
      } else if (key == 'delivery' || key == 'loyalty') {
        enabled ? requests.add(key) : requests.remove(key);
      } else {
        enabled ? paused.remove(key) : paused.add(key);
      }
    } else {
      expect(request.method, 'GET');
      reads.add(branch);
    }
    return http.Response(jsonEncode(_settings(
      name: branch == 'east' ? 'East branch' : 'West branch',
      paused: branch == 'east' ? paused.toList() : ['product'],
      requested: requests.toList(),
      merchantDelivery: delivery,
    )), 200);
  }
}

BusinessController _controller(_Backend backend, {String role = 'owner', String status = 'approved'}) {
  final repository = BusinessApiRepository(BusinessApiClient(
    const BusinessConfig(apiBaseUrl: 'https://business-fixture.invalid', useMocks: false),
    accessToken: () async => 'synthetic-token',
    client: MockClient(backend.handle),
  ))..selectBranch('east');
  return BusinessController(repository: repository)
    ..session = SessionStatus.merchant
    ..account = BusinessIdentity(
      subject: 'synthetic-user',
      roles: {},
      businessMemberships: {'biz'},
      membershipRoles: {'biz': role},
      membershipStatuses: {'biz': status},
    )
    ..businessId = 'biz'
    ..selectedBranchId = 'east'
    ..state = LoadState.data
    ..branches = const [
      MerchantBranch(id: 'east', businessId: 'biz', name: 'East branch', active: true, timezone: 'Africa/Lagos'),
      MerchantBranch(id: 'west', businessId: 'biz', name: 'West branch', active: true, timezone: 'Africa/Lagos'),
    ];
}

Widget _entry(BusinessController controller) => MaterialApp(
  home: Scaffold(
    body: AnimatedBuilder(
      animation: controller,
      builder: (_, child) => ServicesPage(controller: controller),
    ),
  ),
);

void main() {
  test('server settings drive enabled count, published items, and requests separately', () {
    final settings = BranchServicesSettings.fromResponse(
      _settings(paused: ['product'], requested: ['delivery', 'loyalty']),
    );
    expect(settings.enabledCount, 4);
    expect(settings.isActive(BranchService.platformCourier), isTrue);
    expect(settings.isActive(BranchService.merchantDelivery), isFalse);
    expect(settings.metric(BranchService.reservations), 12);
    expect(settings.listings(BranchService.reservations), 5);
    expect(
      () => BranchServicesSettings.fromResponse({'name': 'incomplete'}),
      throwsFormatException,
    );
  });

  testWidgets('Services entry uses branch capability metrics and saves each action to the scoped API', (tester) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(320, 820);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    final backend = _Backend();
    final controller = _controller(backend);
    addTearDown(controller.dispose);

    await tester.pumpWidget(_entry(controller));
    await tester.pumpAndSettle();
    expect(backend.reads, ['east']);
    expect(find.text('East branch'), findsOneWidget);
    expect(find.text('5 of 8 enabled'), findsOneWidget);
    expect(find.text('Bookings · 30 days'), findsOneWidget);
    expect(find.text('Manage Reservations'), findsOneWidget);
    expect(find.text('Manage Orders'), findsWidgets);
    expect(find.text('Redeem ticket'), findsOneWidget);
    expect(find.text('Configure Event Tickets'), findsOneWidget);
    expect(find.text('Configure Package Add-ons'), findsOneWidget);

    Future<void> tap(Finder control) async {
      await tester.ensureVisible(control);
      await tester.pumpAndSettle();
      await tester.tap(control);
      await tester.pumpAndSettle();
    }
    final bookings = find.byKey(const ValueKey('branch-service-toggle-service'));
    await tap(bookings);
    expect(backend.writes.single, {'key': 'service', 'enabled': false});
    expect(find.text('4 of 8 enabled'), findsOneWidget);
    expect(find.text('Table & Seat Reservations paused.'), findsOneWidget);

    final ownTeam = find.byKey(const ValueKey('branch-service-toggle-merchant_delivery'));
    await tap(ownTeam);
    expect(backend.writes.last, {'key': 'merchant_delivery', 'enabled': true});
    expect(find.text('All orders this week'), findsOneWidget);
    expect(find.text('5 of 8 enabled'), findsOneWidget);

    final courier = find.byKey(const ValueKey('branch-service-delivery'));
    await tap(find.descendant(of: courier, matching: find.text('Request access')));
    expect(backend.writes.last, {'key': 'delivery', 'enabled': true});
    expect(find.descendant(of: courier, matching: find.text('Requested')), findsOneWidget);
    expect(find.text('5 of 8 enabled'), findsOneWidget);
    await tap(find.descendant(of: courier, matching: find.text('Withdraw request')));
    expect(backend.writes.last, {'key': 'delivery', 'enabled': false});

    backend.rejectChange = true;
    await tap(bookings);
    expect(backend.writes.last, {'key': 'service', 'enabled': true});
    expect(tester.widget<Switch>(bookings).value, isFalse);
    expect(find.text('5 of 8 enabled'), findsOneWidget);
    expect(tester.takeException(), isNull);

    (controller.repository as BusinessApiRepository).selectBranch('west');
    controller.selectedBranchId = 'west';
    await tester.pumpWidget(_entry(controller));
    await tester.pumpAndSettle();
    expect(backend.reads, ['east', 'west']);
    expect(find.text('West branch'), findsOneWidget);
  });

  testWidgets('Staff can see settings and manage existing reservations but cannot write tools', (tester) async {
    final backend = _Backend();
    final controller = _controller(backend, role: 'staff');
    addTearDown(controller.dispose);
    await tester.pumpWidget(_entry(controller));
    await tester.pumpAndSettle();
    expect(find.text('Manage Reservations'), findsOneWidget);
    expect(find.text('Request access'), findsNothing);
    expect(find.text('Configure Event Tickets'), findsNothing);
    final bookings = find.byKey(const ValueKey('branch-service-toggle-service'));
    expect(tester.widget<Switch>(bookings).onChanged, isNull);
    expect(await controller.saveBranchService(BranchService.reservations, false), isNull);
    expect(backend.writes, isEmpty);
  });

  testWidgets('Pending owner gets a per-kind draft shortcut, not enable switches', (tester) async {
    final backend = _Backend();
    final controller = _controller(backend, status: 'pending');
    addTearDown(controller.dispose);
    final router = GoRouter(
      initialLocation: '/services',
      routes: [
        GoRoute(path: '/services', builder: (_, _) => Scaffold(body: ServicesPage(controller: controller))),
        GoRoute(path: '/menu/new', builder: (_, state) =>
          Scaffold(body: Text('draft: ${state.uri.queryParameters['kind']}'))),
      ],
    );
    addTearDown(router.dispose);
    await tester.pumpWidget(MaterialApp.router(routerConfig: router));
    await tester.pumpAndSettle();
    expect(find.text('Prepare services'), findsOneWidget);
    expect(find.byType(Switch), findsNothing);
    expect(find.text('Redeem ticket'), findsNothing);
    final booking = find.byKey(const ValueKey('branch-service-service'));
    final create = find.descendant(of: booking, matching: find.text('Create draft'));
    await tester.ensureVisible(create);
    await tester.pumpAndSettle();
    await tester.tap(create);
    await tester.pumpAndSettle();
    expect(find.text('draft: service'), findsOneWidget);
    expect(backend.writes, isEmpty);
  });
}

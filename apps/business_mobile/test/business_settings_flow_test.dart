import 'dart:convert';

import 'package:faji_business/core/business_api.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/core/models.dart';
import 'package:faji_business/core/services.dart';
import 'package:faji_business/features/account_workspace.dart';
import 'package:faji_business/features/operations.dart';
import 'package:faji_business/shared/business_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

const _options = [
  '/profile?section=venue-profile',
  '/profile?section=verification',
  '/profile?section=venue-contact',
  '/operations?section=hours',
  '/staff?from=business-settings',
  '/profile?section=venue-gallery',
  '/earnings?from=business-settings',
  '/operations?section=branches',
];

Finder _option(String route) => find.byKey(ValueKey('business-setting-$route'));

Finder _page(String title) =>
    find.byWidgetPredicate((widget) => widget is PageBody && widget.title == title);

Finder _textIn(Finder parent, String text) =>
    find.descendant(of: parent, matching: find.text(text));

String _route(WidgetTester tester, String title) =>
    GoRouterState.of(tester.element(_page(title))).uri.toString();


BusinessController _controller(
  List<String> requests, {String role = 'owner', String status = 'approved'}
) {
  final repository = BusinessApiRepository(BusinessApiClient(
    const BusinessConfig(apiBaseUrl: 'https://settings-fixture.invalid', useMocks: false),
    accessToken: () async => 'synthetic',
    client: MockClient((request) async {
      expect(request.method, 'GET');
      requests.add(request.url.path);
      if (request.url.path.endsWith('/presentation')) {
        expect(request.url.path, '/api/v1/businesses/merchant/branches/branch-2/presentation');
        return http.Response(jsonEncode({
          'display_name': 'Example business',
          'summary': 'A short description',
          'public_phone': '+2348012345678',
          'address': 'Lagos',
          'verified': true,
        }), 200);
      }
      expect(request.url.path, '/api/v1/businesses/merchant/branches/branch-2/hours');
      return http.Response('[]', 200);
    }),
  ))..selectBranch('branch-2');
  return BusinessController(repository: repository)
    ..session = SessionStatus.merchant
    ..businessId = 'merchant'
    ..selectedBranchId = 'branch-2'
    ..state = LoadState.data
    ..branches = const [
      MerchantBranch(id: 'branch-1', businessId: 'merchant', name: 'Branch 1', active: true,
        timezone: 'Africa/Lagos'),
      MerchantBranch(id: 'branch-2', businessId: 'merchant', name: 'Branch 2', active: true,
        timezone: 'Africa/Lagos'),
    ]
    ..account = BusinessIdentity(
      subject: 'manager',
      roles: {},
      businessMemberships: {'merchant', 'alternate'},
      membershipRoles: {'merchant': role, 'alternate': 'staff'},
      membershipStatuses: {'merchant': status, 'alternate': 'approved'},
    );
}

GoRouter _router(BusinessController controller, {String section = 'management'}) => GoRouter(
  initialLocation: '/profile?section=$section',
  routes: [
    GoRoute(
      path: '/profile',
      builder: (_, state) => Scaffold(
        body: AnimatedBuilder(
          animation: controller,
          builder: (_, child) => AccountWorkspace(
            key: ValueKey((state.uri.query, controller.selectedBranchId)),
            controller: controller,
            section: state.uri.queryParameters['section'],
          ),
        ),
      ),
    ),
    GoRoute(
      path: '/operations',
      builder: (_, state) => OperationsPage(
        controller: controller,
        section: state.uri.queryParameters['section'],
      ),
    ),
  ],
);

Future<void> _tap(WidgetTester tester, Finder target) async {
  await tester.ensureVisible(target);
  await tester.pumpAndSettle();
  await tester.tap(target);
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('320dp portfolio > selected Business Settings > focused pages > Settings > portfolio', (tester) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(320, 850);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    final requests = <String>[];
    final controller = _controller(requests);
    final router = _router(controller);
    addTearDown(controller.dispose);
    addTearDown(router.dispose);
    await tester.pumpWidget(MaterialApp.router(routerConfig: router));
    await tester.pumpAndSettle();
    expect(_route(tester, 'Business Management'), '/profile?section=management');
    await _tap(tester, find.byKey(const ValueKey('business-management-settings-merchant')));
    expect(controller.selectedBranchId, 'branch-2');
    expect(_route(tester, 'Business settings'), '/profile?section=business');
    expect(_textIn(find.byKey(const ValueKey('business-settings-workspace')), 'Branch 2'),
      findsOneWidget);
    expect(find.text('Switch business'), findsOneWidget);
    var lastY = -double.infinity;
    for (final uri in _options) {
      final point = tester.getTopLeft(_option(uri));
      expect(point.dy, greaterThan(lastY), reason: uri);
      lastY = point.dy;
    }

    await _tap(tester, _option(_options[0]));
    expect(_route(tester, 'Business profile'), _options[0]);
    expect(_textIn(_page('Business profile'), 'Business description'), findsOneWidget);
    expect(_textIn(_page('Business profile'), 'Public email'), findsNothing);
    expect(_textIn(_page('Business profile'), 'Branch 2'), findsWidgets);
    await _tap(tester, find.widgetWithText(TextButton, 'Business settings'));
    await _tap(tester, _option(_options[2]));
    expect(_route(tester, 'Location & contact'), _options[2]);
    expect(_textIn(_page('Location & contact'), 'Public email'), findsOneWidget);
    expect(find.text('Business description'), findsNothing);
    expect(find.text('Change branch location'), findsOneWidget);
    await _tap(tester, find.widgetWithText(TextButton, 'Business settings'));
    await _tap(tester, _option(_options[3]));
    expect(find.text('Operating hours'), findsWidgets);
    expect(_route(tester, 'Operating hours'), _options[3]);
    expect(_textIn(_page('Operating hours'), 'Branch 2'), findsWidgets);
    expect(requests.where((path) => path.endsWith('/hours')).single,
      '/api/v1/businesses/merchant/branches/branch-2/hours');
    await _tap(tester, find.widgetWithText(TextButton, 'Back'));
    expect(_route(tester, 'Business settings'), '/profile?section=business');
    await _tap(tester, find.widgetWithText(TextButton, 'Back'));
    expect(_route(tester, 'Business Management'), '/profile?section=management');
    expect(tester.takeException(), isNull);
  });

  testWidgets('Staff sees only branch settings and no branch write controls', (tester) async {
    final controller = _controller([], role: 'staff');
    final router = _router(controller, section: 'business');
    addTearDown(controller.dispose);
    addTearDown(router.dispose);
    await tester.pumpWidget(MaterialApp.router(routerConfig: router));
    await tester.pumpAndSettle();
    for (final hidden in _options.take(7)) {
      expect(_option(hidden), findsNothing);
    }
    expect(find.text('Switch business'), findsOneWidget);
    await _tap(tester, _option(_options.last));
    expect(_route(tester, 'Manage branches'), _options.last);
    expect(_textIn(_page('Manage branches'), 'Branch 2'), findsOneWidget);
    expect(_textIn(_page('Manage branches'), 'Branch 1'), findsOneWidget);
    expect(find.text('Add branch'), findsNothing);
    expect(find.byTooltip('Edit branch settings'), findsNothing);
  });

  testWidgets('Tablet presents options row by row; pending owner cannot enter payouts', (tester) async {
    tester.view.devicePixelRatio = 1;
    tester.view.physicalSize = const Size(900, 1040);
    addTearDown(tester.view.resetDevicePixelRatio);
    addTearDown(tester.view.resetPhysicalSize);
    final controller = _controller([], status: 'pending');
    final router = _router(controller, section: 'business');
    addTearDown(controller.dispose);
    addTearDown(router.dispose);
    await tester.pumpWidget(MaterialApp.router(routerConfig: router));
    await tester.pumpAndSettle();
    final profile = tester.getTopLeft(_option(_options[0]));
    final verification = tester.getTopLeft(_option(_options[1]));
    expect(profile.dy, closeTo(verification.dy, 1));
    expect(profile.dx, lessThan(verification.dx));
    expect(tester.getTopLeft(_option(_options[2])).dy, greaterThan(profile.dy));
    expect(find.descendant(of: _option(_options[6]),
      matching: find.text('Bank and payout')), findsOneWidget);
    final payout = tester.widget<ListTile>(_option(_options[6]));
    expect(payout.enabled, isFalse);
    expect(payout.onTap, isNull);
    expect(find.text('Delete or restore a business'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}

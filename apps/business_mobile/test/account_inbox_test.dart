import 'package:faji_business/features/business_auth_screen.dart';
import 'package:faji_business/features/merchant_forms.dart';
import 'package:faji_business/core/models.dart' show LoadState;
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:faji_business/core/business_push.dart';
import 'package:faji_business/shared/business_language.dart';
import 'dart:convert';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_business/core/business_api.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/core/services.dart';
import 'package:faji_business/features/account_workspace.dart';
import 'package:faji_business/features/business_onboarding.dart';
import 'package:faji_business/features/business_recovery.dart';
import 'package:faji_business/features/catalogue_media.dart';
import 'package:faji_business/features/merchant_reports.dart';
import 'package:faji_business/features/package_public_options.dart';
import 'package:faji_business/features/staff.dart';
import 'package:faji_business/features/merchant_inbox.dart';
import 'package:faji_business/shared/business_ui.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

BusinessController merchant(MockClient client, {String role = 'owner'}) {
  final repo = BusinessApiRepository(BusinessApiClient(
    const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
    accessToken: () async => 'test',
    client: client,
  ))..selectBranch('branch');
  final c = BusinessController(repository: repo)
    ..businessId = 'business'
    ..selectedBranchId = 'branch'
    ..session = SessionStatus.merchant
    ..account = BusinessIdentity(subject: 'user', roles: const {'merchant'},
      businessMemberships: const {'business'}, membershipRoles: {'business': role});
  addTearDown(c.dispose);
  addTearDown(client.close);
  return c;
}

Widget app(Widget child) => MaterialApp(theme: businessTheme(darkMode: true),
  home: Scaffold(body: child));

void main() {
  test('ticket purchase notifications open Services', () {
    expect(noticeRoute('ticket_purchase'), '/services');
  });

  testWidgets('sign-in panel follows the selected business theme', (tester) async {
    for (final dark in [true, false]) {
      await tester.pumpWidget(MaterialApp(
        theme: businessTheme(darkMode: dark),
        home: const BusinessAuthPanel(title: 'Sign in', child: TextField()),
      ));
      await tester.pumpAndSettle();
      final theme = Theme.of(tester.element(find.byType(TextField)));
      expect(theme.brightness, dark ? Brightness.dark : Brightness.light);
      expect(theme.inputDecorationTheme.fillColor,
          (dark ? darkBusinessUiTokens : lightBusinessUiTokens).statTileSurface);
    }
  });


  testWidgets('reservation setup stays usable at narrow widths across themes and languages', (tester) async {
    final c = merchant(MockClient((_) async => fail('Unexpected request')));
    tester.view.physicalSize = const Size(320, 660);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    for (final dark in [true, false]) {
      for (final code in BusinessLanguage.names.keys) {
        await tester.pumpWidget(MaterialApp(
          theme: businessTheme(darkMode: dark),
          home: BusinessLanguage(code: code, choose: (_) {}, child: Scaffold(
            body: SingleChildScrollView(child: CalendarForm(controller: c)),
          )),
        ));
        await tester.pumpAndSettle();
        final tile = find.text(BusinessLanguage.translate(code, 'Reservation setup'));
        expect(tile, findsOneWidget);
        if (find.byType(TextField).evaluate().isEmpty) {
          await tester.tap(tile);
          await tester.pumpAndSettle();
        }
        expect(find.text(BusinessLanguage.translate(code, 'Save changes')), findsOneWidget);
        expect(tester.takeException(), isNull);
      }
    }
  });

  testWidgets('appearance toggle uses brand red on either selected theme', (tester) async {
    final c = merchant(MockClient((_) async => fail('Unexpected request')));
    var dark = true;
    await tester.pumpWidget(StatefulBuilder(
      builder: (_, setState) => MaterialApp(
        theme: businessTheme(darkMode: dark),
        home: Scaffold(body: AccountWorkspace(
          controller: c,
          onThemeChanged: (value) => setState(() => dark = value),
        )),
      ),
    ));
    await tester.pumpAndSettle();
    final darkChip = find.widgetWithText(ChoiceChip, 'Dark mode');
    final lightChip = find.widgetWithText(ChoiceChip, 'Light mode');

    void verify(Finder selected, Finder unselected) {
      final choice = tester.widget<ChoiceChip>(selected);
      expect(choice.selected, isTrue);
      expect(choice.selectedColor, brand);
      expect(choice.labelStyle?.color, isNotNull);
      final fg = choice.labelStyle!.color!.computeLuminance();
      final bg = brand.computeLuminance();
      expect((bg + .05) / (fg + .05), greaterThanOrEqualTo(4.5));
      expect(tester.widget<ChoiceChip>(unselected).selected, isFalse);
    }

    verify(darkChip, lightChip);
    await tester.ensureVisible(lightChip);
    await tester.tap(lightChip);
    await tester.pumpAndSettle();
    verify(lightChip, darkChip);
    await tester.ensureVisible(darkChip);
    await tester.tap(darkChip);
    await tester.pumpAndSettle();
    verify(darkChip, lightChip);
  });

  test('each translated label covers all four alternate languages', () {
    for (final entry in BusinessLanguage.labels.entries) {
      expect(entry.value, hasLength(4), reason: entry.key);
      for (final text in entry.value) {
        expect(text.trim(), isNotEmpty, reason: entry.key);
        final placeholders = RegExp(r'\{\w+\}');
        expect(placeholders.allMatches(text).map((m) => m[0]),
            unorderedEquals(placeholders.allMatches(entry.key).map((m) => m[0])),
            reason: entry.key);
      }
    }
    for (final code in ['pcm', 'yo', 'ig', 'ha']) {
      for (final message in ['Order cancelled', 'Discard changes?', 'Today’s capacity',
           'Select a category', 'No active orders.', 'No upcoming bookings for this branch.']) {
        expect(BusinessLanguage.translate(code, message), isNot(message));
      }
    }
  });

  test('draft guard keeps edits when dismissed and skips clean forms', () async {
    final c = merchant(MockClient((_) async => fail('Unexpected request')));
    var dirty = true;
    c.draftChecks.add(() => dirty);
    var calls = 0;
    Future<bool> cancel() async {
      calls++;
      return false;
    }
    expect(await c.checkDraft(cancel), isFalse);
    expect(c.hasDraft, isTrue);
    dirty = false;
    expect(await c.checkDraft(cancel), isTrue);
    expect(calls, 1);
  });

  testWidgets('draft dialog supports keeping and discarding edits', (tester) async {
    bool? discard;
    await tester.pumpWidget(app(Builder(builder: (context) => TextButton(
      onPressed: () async { discard = await confirmDiscard(context); },
      child: const Text('Leave'),
    ))));
    for (final choice in ['Keep editing', 'Discard']) {
      await tester.tap(find.text('Leave'));
      await tester.pumpAndSettle();
      await tester.tap(find.text(choice));
      await tester.pumpAndSettle();
      expect(discard, choice == 'Discard');
    }
  });

  test('opening hours respect split service, closing boundaries and special dates', () {
    const slots = [BranchHour(0, 540, 720), BranchHour(0, 900, 1440)];
    DateTime at(int hour) => DateTime.utc(2026, 8, 30, hour);
    expect(branchOpenAt(at(9), slots, null), isTrue);
    expect(branchOpenAt(at(12), slots, null), isFalse);
    expect(branchOpenAt(at(23), slots, null), isTrue);
    expect(branchOpenAt(at(10), slots, {'2026-08-30': {'closed': true}}), isFalse);
    expect(branchOpenAt(at(10), slots, {'2026-08-30': {'open': 660, 'close': 720}}), isFalse);
    expect(branchOpenAt(at(9), null, null), isNull);
  });

  test('foreground refresh picks up customer orders without clearing active content', () async {
    var received = false;
    var offline = false;
    final c = merchant(MockClient((request) async {
      expect(request.method, 'GET');
      if (offline) return http.Response('{}', 503);
      if (received && request.url.path.endsWith('/orders')) {
        return http.Response(jsonEncode([{
          'id': 'incoming',
          'customer_subject': 'customer',
          'status': 'placed',
          'currency': 'NGN',
          'total_minor': 150000,
          'created_at': '2026-08-30T17:15:00Z',
        }]), 200);
      }
      return http.Response('[]', 200);
    }), role: 'staff')
      ..account = const BusinessIdentity(
        subject: 'user', roles: {'merchant'}, businessMemberships: {'business'},
        membershipRoles: {'business': 'staff'}, membershipStatuses: {'business': 'approved'},
      );
    await c.reload();
    expect(c.state, LoadState.empty);
    final states = <LoadState>[];
    c.addListener(() => states.add(c.state));
    received = true;
    await c.refreshCommerce();
    expect(c.data.orders.single.id, 'incoming');
    offline = true;
    await c.refreshCommerce();
    expect(c.data.orders.single.id, 'incoming');
    expect(c.refreshFailed, isTrue);
    expect(states, [LoadState.data, LoadState.data]);
    offline = false;
    await c.refreshCommerce();
    expect(c.refreshFailed, isFalse);
  });
  test('business cards and secondary text interpolate between themes', () {
    final dark = businessTheme(darkMode:true);
    final light = businessTheme();
    final middle = ThemeData.lerp(dark,light,.5).extension<BusinessUiTokens>()!;
    expect(middle.surface, Color.lerp(darkBusinessUiTokens.surface,lightBusinessUiTokens.surface,.5));
    expect(middle.statTileSurface, Color.lerp(darkBusinessUiTokens.statTileSurface,lightBusinessUiTokens.statTileSurface,.5));
    expect(middle.mutedText, Color.lerp(darkBusinessUiTokens.mutedText,lightBusinessUiTokens.mutedText,.5));
  });
  test('business names come from authorized workspaces and inactive branches cannot be selected', () async {
    final c = merchant(MockClient((request) async {
      final id = request.url.pathSegments.reversed.elementAt(1);
      expect(request.url.path, endsWith('/business/onboarding/$id/workspace'));
      return http.Response(jsonEncode({'display_name':id == 'business' ? 'Food Joint' : 'Shiro Lagos'}), 200);
    }));
    c.account = const BusinessIdentity(subject: 'user', roles: {'merchant'},
        businessMemberships: {'business','other'});
    c.branches = const [MerchantBranch(id:'inactive', name:'Closed', businessId:'business',
        timezone:'Africa/Lagos',active:false)];
    await c.loadBusinessNames();
    expect(c.businessName, 'Food Joint');
    expect(c.businessLabel('other'), 'Shiro Lagos');
    await c.selectBranch('inactive');
    expect(c.selectedBranchId,'branch');
  });


  testWidgets('business recovery lists archived businesses for a signed-in account', (tester) async {
    final c = merchant(MockClient((request) async {
      expect(request.method, 'GET');
      expect(request.url.path, '/api/v1/business/onboarding/portfolio/recoverable');
      return http.Response(jsonEncode([
        {'id': 'archived', 'name': 'Archived business', 'dueAt': '2026-12-31T12:00:00Z'},
      ]), 200);
    }), role: 'manager');
    await tester.pumpWidget(app(BusinessRecovery(
      controller: c,
      back: const SizedBox.shrink(),
    )));
    await tester.pumpAndSettle();
    expect(find.text('Archived business'), findsOneWidget);
    expect(find.text('Restore'), findsOneWidget);
    expect(find.textContaining('Delete'), findsNothing);
  });

  testWidgets('catalogue media saves the complete public image list', (tester) async {
    final writes = <Map<String,dynamic>>[];
    final c = merchant(MockClient((request) async {
      if (request.method == 'PUT') {
        expect(request.url.path, '/api/v1/businesses/business/branches/branch/public-media');
        writes.add(jsonDecode(request.body) as Map<String,dynamic>);
        return http.Response('{}', 200);
      }
      expect(request.url.path, '/api/v1/businesses/business/branches/branch/catalogue/item/media');
      return http.Response('{"data":{"items":[{"url":"https://example.test/image.png","alt":"Menu photo"}]}}', 200);
    }));
    await tester.pumpWidget(app(CatalogueMedia(controller: c, itemId: 'item')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Save public media'));
    await tester.pumpAndSettle();
    expect(writes, [{'catalogueId':'item','items':[{'url':'https://example.test/image.png','alt':'Menu photo'}]}]);
  });

  testWidgets('a correction loads and saves the rejected application draft', (tester) async {
    final writes = <Map<String,dynamic>>[];
    final c = merchant(MockClient((request) async {
      if (request.url.path.endsWith('/account/kyc')) {
        return http.Response('{"data":{"status":"verified"}}', 200);
      }
      expect(request.url.path, '/api/v1/business/onboarding/business/correction-draft');
      if (request.method == 'PUT') {
        writes.add(jsonDecode(request.body) as Map<String,dynamic>);
        return http.Response('{"data":{"revision":3}}', 200);
      }
      return http.Response('{"data":{"revision":2,"data":{"step":5,"businessName":"Previous"}}}', 200);
    }));
    await tester.pumpWidget(app(BusinessOnboardingPage(controller: c, correctionId:'business')));
    await tester.pumpAndSettle();
    expect(find.text('Correct business application'), findsOneWidget);
    await tester.enterText(find.byKey(const ValueKey('businessName')), 'Corrected');
    await tester.ensureVisible(find.text('Continue'));
    await tester.tap(find.text('Continue'));
    await tester.pumpAndSettle();
    expect(writes.single['businessName'], 'Corrected');
    expect(writes.single['revision'], 2);
    expect(writes.single['step'], 6);
  });

  testWidgets('reports read the shared merchant report', (tester) async {
    final c = merchant(MockClient((request) async {
      expect(request.url.path, '/api/v1/businesses/business/reports');
      return http.Response(jsonEncode({'data': {
        'orders': [{'currency':'NGN','orders':4,'cancelled':1,'fulfilled_minor':'450000'}],
        'reservations': [{'status':'confirmed','count':2}],
        'daily': [{'day':'2026-12-18','currency':'NGN','orders':4,'fulfilled_minor':'450000'}],
        'timezone':'UTC','periodDays':30,
      }}), 200);
    }));
    await tester.pumpWidget(app(MerchantReports(controller: c)));
    await tester.pumpAndSettle();
    expect(find.text('NGN order health'), findsOneWidget);
    expect(find.textContaining('4 orders · 1 cancelled'), findsOneWidget);
    expect(find.text('Last 30 days · UTC'), findsOneWidget);
  });

  testWidgets('a manager can read the staff roster without mutation controls', (tester) async {
    final c = merchant(MockClient((request) async {
      expect(request.method, 'GET');
      expect(request.url.path, '/api/v1/businesses/business/staff');
      return http.Response('[{"identity_subject":"staff-id","email":"staff@example.test",'
        '"resource_type":"branch","resource_id":"branch","role":"staff","active":true}]', 200);
    }), role: 'manager');
    await tester.pumpWidget(app(StaffPage(controller: c)));
    await tester.pumpAndSettle();
    expect(find.text('staff@example.test'), findsOneWidget);
    expect(find.text('Grant access'), findsNothing);
    expect(find.byTooltip('Revoke grant'), findsNothing);
  });

  testWidgets('package public options send the same payload as the web editor', (tester) async {
    final requests = <Map<String,dynamic>>[];
    final c = merchant(MockClient((request) async {
      expect(request.url.path, '/api/v1/businesses/business/branches/branch/packages/package/public-options');
      if (request.method == 'PUT') {
        requests.add(jsonDecode(request.body) as Map<String,dynamic>);
        return http.Response('{}', 200);
      }
      return http.Response('{"data":{"pricingModel":"per_guest","minGuests":2,"maxGuests":5,"addOns":[]}}', 200);
    }));
    await tester.pumpWidget(app(PackagePublicOptions(controller: c, itemId: 'package')));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Save package options'));
    await tester.pumpAndSettle();
    expect(requests, [{'pricingModel':'per_guest','minGuests':2,'maxGuests':5,'addOns':[]}]);
    expect(find.text('Public package options saved.'), findsOneWidget);
  });

  testWidgets('onboarding sign-out succeeds when saving the draft fails', (tester) async {
    var failedSaves = 0;
    final controller = merchant(MockClient((request) async {
      if (request.method == 'PUT') {
        failedSaves++;
        return http.Response('{}', 503);
      }
      if (request.url.path.endsWith('/account/kyc')) {
        return http.Response('{"data":{"status":"verified"}}', 200);
      }
      return http.Response('{"data":{"revision":1,"data":{"step":5,"businessName":"Original"}}}', 200);
    }));
    await tester.pumpWidget(app(BusinessOnboardingPage(controller: controller)));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const ValueKey('businessName')), 'Updated');
    await tester.ensureVisible(find.text('Sign out'));
    await tester.tap(find.text('Sign out'));
    await tester.pumpAndSettle();
    expect(failedSaves, greaterThan(0));
    expect(controller.session, SessionStatus.signedOut);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('push is opt-in, confirmed by the API and cleared locally before logout', (tester) async {
    FlutterSecureStorage.setMockInitialValues({});
    const channel = MethodChannel('fajify/business_push');
    final messenger = tester.binding.defaultBinaryMessenger;
    String? current;
    messenger.setMockMethodCallHandler(channel, (call) async {
      switch (call.method) {
        case 'configure':
          expect(call.arguments['projectId'], 'test-app');
          expect((call.arguments as Map).containsKey('private_key'), isFalse);
          return true;
        case 'available': return true;
        case 'current': return current;
        case 'enable': return {'installation':'device','token':'token'};
        case 'commit': current = 'device'; return true;
        case 'disable':
          final was = current;
          current = null;
          return was;
        default: throw MissingPluginException();
      }
    });
    addTearDown(() => messenger.setMockMethodCallHandler(channel, null));
    final calls = <bool>[];
    final c = merchant(MockClient((req) async {
      expect(req.url.path, endsWith('/account/notifications/device'));
      if (req.method == 'GET') {
        return http.Response(jsonEncode({'data':{'enabled':true,'android':{
          'projectId':'test-app','appId':'app','senderId':'123','apiKey':'key',
        }}}), 200);
      }
      expect(req.method, 'PUT');
      final enabled = jsonDecode(req.body)['enabled'] as bool;
      calls.add(enabled);
      expect(current, isNull);
      return http.Response(jsonEncode({'data':{'enabled':enabled}}),200);
    }));
    final push = BusinessPush((c.repository as BusinessApiRepository).api);
    addTearDown(push.dispose);
    await push.resume('merchant');
    expect(push.available, isTrue);
    expect(calls, isEmpty);
    await push.change(true);
    expect(push.enabled, isTrue);
    expect(current, 'device');
    await push.signOut();
    expect(current, isNull);
    expect(calls, [true,false]);
  });

  testWidgets('changing account language keeps the session and updates labels', (tester) async {
    final c = merchant(MockClient((_) async => fail('Unexpected network request')));
    var code = 'en';
    await tester.pumpWidget(app(StatefulBuilder(builder: (_, update) =>
        BusinessLanguage(code: code, choose: (value) => update(() => code = value),
            child: AccountWorkspace(controller: c)))));
    final selector = find.byType(DropdownButton<String>);
    await tester.ensureVisible(selector);
    await tester.pumpAndSettle();
    await tester.tap(selector);
    await tester.pumpAndSettle();
    await tester.tap(find.text('Hausa').last);
    await tester.pumpAndSettle();
    expect(code, 'ha');
    expect(find.text('Harshe'), findsOneWidget);
    expect(find.text('Fita'), findsOneWidget);
    expect(c.selectedBranchId, 'branch');
  });

  test('staff cannot restore and owners cannot delete the default branch', () async {
    final c = merchant(MockClient((request) async => fail('Unexpected network request')));
    c.branches = const [
      MerchantBranch(id: 'main', businessId: 'business', name: 'Default',
        timezone: 'Africa/Lagos', active: true, isDefault: true),
      MerchantBranch(id: 'other', businessId: 'business', name: 'Other',
        timezone: 'Africa/Lagos', active: true),
    ];
    expect(await c.changeBranchArchive('main', restore: false), isFalse);
    final staff = merchant(MockClient((request) async => fail('Unexpected network request')), role: 'staff');
    expect(await staff.changeBranchArchive('other', restore: true), isFalse);
  });

  testWidgets('owner can review deleted branches and cancel recovery', (tester) async {
    final paths = <String>[];
    final c = merchant(MockClient((request) async {
      paths.add(request.url.path);
      return http.Response('[{"id":"old","name":"Ikeja","restore_until":"2027-01-14T12:00:00Z"}]', 200);
    }));
    await tester.pumpWidget(app(AccountWorkspace(controller: c, section: 'recovery')));
    await tester.pumpAndSettle();
    await tester.tap(find.byTooltip('Restore branch'));
    await tester.pumpAndSettle();
    expect(find.text('Restore Ikeja?'), findsOneWidget);
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(paths, ['/api/v1/businesses/business/deleted-branches']);
  });

  testWidgets('inbox loads once, filters, paginates and confirms read receipts', (tester) async {
    const path = '/api/v1/business/onboarding/account/notifications';
    var reads = 0;
    var all = false;
    var requests = 0;
    final requestedStates = <String>[];
    final c = merchant(MockClient((request) async {
      final uri = request.url;
      if (request.method == 'PUT') {
        if (uri.path == '$path/read-all') {
          all = true;
        } else {
          expect(uri.path, '$path/n1/read');
          reads++;
        }
        return http.Response('{"data":{"read":true}}', 200);
      }
      expect(uri.path, path);
      requests++;
      requestedStates.add(uri.queryParameters['state']!);
      final second = uri.queryParameters['offset'] == '20';
      final unread = uri.queryParameters['state'] == 'unread';
      return http.Response(jsonEncode({'data': {
        'items': [
          if (!unread || !all)
            {'id': second ? 'n2' : 'n1', 'title': second ? 'Second' : 'First',
             'read': all || (!second && reads > 0), 'kind': 'location'},
        ],
        'nextOffset': second || all ? null : 20,
      }}), 200);
    }));
    await tester.pumpWidget(app(MerchantInbox(controller: c)));
    await tester.pumpAndSettle();
    expect(requests, 1);
    ChoiceChip chip(String state) => tester.widget<ChoiceChip>(find.descendant(
      of: find.byKey(ValueKey('notification-filter-$state')),
      matching: find.byType(ChoiceChip),
    ));
    expect(chip('all').selected, isTrue);
    expect(chip('all').selectedColor!.r, greaterThan(chip('all').selectedColor!.g));
    expect(chip('all').showCheckmark, isFalse);
    await tester.tap(find.text('Load more'));
    await tester.pumpAndSettle();
    expect(find.text('Second'), findsOneWidget);
    await tester.tap(find.byTooltip('Mark as read').first);
    await tester.pumpAndSettle();
    expect(reads, 1);
    await tester.tap(find.text('Load more'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Mark all as read'));
    await tester.pumpAndSettle();
    expect(all, isTrue);
    expect(c.inboxRevision.value, 2);
    await tester.tap(find.text('Unread'));
    await tester.pumpAndSettle();
    expect(find.text('No notifications in this view.'), findsOneWidget);
    expect(chip('unread').selected, isTrue);
    await tester.tap(find.text('Read'));
    await tester.pumpAndSettle();
    expect(requestedStates.last, 'read');
    expect(chip('read').selected, isTrue);
    expect(chip('unread').selected, isFalse);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('inbox failures wait for a deliberate retry', (tester) async {
    var calls = 0;
    final c = merchant(MockClient((request) async {
      calls++;
      return http.Response('error', 500);
    }));
    await tester.pumpWidget(app(MerchantInbox(controller: c)));
    await tester.pumpAndSettle();
    await tester.pump(const Duration(minutes: 1));
    expect(calls, 1);
    await tester.tap(find.text('Retry'));
    await tester.pumpAndSettle();
    expect(calls, 2);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('badge refreshes after a receipt and hides zero', (tester) async {
    var value = 101;
    final paths = <String>[];
    final c = merchant(MockClient((request) async {
      paths.add(request.url.path);
      return http.Response(jsonEncode({'data': {'unread': value}}), 200);
    }));
    await tester.pumpWidget(app(MerchantBell(controller: c)));
    await tester.pumpAndSettle();
    expect(find.text('99+'), findsOneWidget);
    value = 0;
    c.inboxRevision.value++;
    await tester.pumpAndSettle();
    expect(paths, List.filled(2, '/api/v1/business/onboarding/account/notifications/unread-count'));
    expect(find.text('99+'), findsNothing);
    expect(find.text('0'), findsNothing);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('staff account fits 320px, centres sign out and hides privileged controls', (tester) async {
    tester.view.physicalSize = const Size(320, 740);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final c = merchant(MockClient((_) async => http.Response('{}', 403)), role: 'staff');
    bool? dark;
    await tester.pumpWidget(app(AccountWorkspace(controller: c, onThemeChanged: (v) => dark = v)));
    await tester.pumpAndSettle();
    expect(find.text('Help & Support'), findsNothing);
    await tester.ensureVisible(find.text('Light mode'));
    await tester.tap(find.text('Light mode'));
    await tester.pumpAndSettle();
    expect(dark, isFalse);
    expect(tester.getCenter(find.text('Sign out')).dx, closeTo(160, 1));
    await tester.pumpWidget(app(AccountWorkspace(controller: c, section: 'business')));
    await tester.pumpAndSettle();
    expect(find.text('Staff & permissions'), findsNothing);
    expect(find.text('Profile, contact & gallery'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('venue settings persist only the selected branch profile', (tester) async {
    var saved = false;
    final c = merchant(MockClient((request) async {
      expect(request.url.path, '/api/v1/businesses/business/branches/branch/presentation');
      if (request.method == 'PATCH') {
        expect(jsonDecode(request.body), {'section': 'profile', 'value': 'Dinner', 'year': 2020});
        saved = true;
      }
      return http.Response('{"summary":"Lunch","established_year":2020}', 200);
    }));
    await tester.pumpWidget(app(AccountWorkspace(controller: c, section: 'venue')));
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, 'Dinner');
    await tester.ensureVisible(find.text('Save profile'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Save profile'));
    await tester.pumpAndSettle();
    expect(saved, isTrue);
  });
}

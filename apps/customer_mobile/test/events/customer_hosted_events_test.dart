import 'dart:async';

import 'package:faji_app/core/customer_api/customer_api.dart';
import 'package:faji_app/features/events/customer_hosted_events.dart';
import 'package:faji_app/features/events/customer_hosted_events_screens.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const eventId = '11111111-1111-4111-8111-111111111111';

CustomerHostedEventDraft draft() => CustomerHostedEventDraft(
  name: 'QA Hangout', description: 'Fixture only', location: 'QA venue',
  startsAt: DateTime.utc(2099, 1, 1, 18),
  endsAt: DateTime.utc(2099, 1, 1, 20), capacity: 4,
);

class _Transport implements AuthenticatedCustomerTransport {
  final List<String> methods = [];
  final List<List<String>> paths = [];
  Map<String, dynamic>? posted;
  bool failCreate = false;
  bool created = false;
  Completer<Object?>? delayed;

  Map<String, Object?> event() => {
    'id': eventId,
    'name': posted?['name'] ?? 'QA Hangout',
    'description': posted?['description'] ?? 'Fixture only',
    'location': posted?['location'] ?? 'QA venue',
    'starts_at': posted?['startsAt'] ?? '2099-01-01T18:00:00Z',
    'ends_at': posted?['endsAt'] ?? '2099-01-01T20:00:00Z',
    'capacity': posted?['capacity'] ?? 4,
    'is_owner': true,
  };

  @override
  Future<T> request<T>(
    String method, List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body, String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    methods.add(method);
    paths.add(pathSegments);
    expect(pathSegments.take(2), ['customer', 'events']);
    if (method == 'POST') {
      expect(pathSegments.length, 2);
      expect(requestKey, isNull);
      posted = body;
      created = true;
      if (failCreate) {
        throw const CustomerApiError(CustomerApiErrorKind.timeout, message: 'Timeout');
      }
      return decode(event());
    }
    expect(method, 'GET');
    if (pathSegments.length == 3) return decode(event());
    expect(queryParameters, {'limit': '20', 'offset': '0'});
    if (delayed != null) return decode(await delayed!.future);
    return decode({'items': created ? [event()] : [], 'nextOffset': null});
  }
}

const fakeInvitationToken = 'aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa';

class _InviteApi implements AuthenticatedCustomerTransport {
  final calls = <String>[];
  @override
  Future<T> request<T>(String method, List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    calls.add('$method ${pathSegments.join('/')}');
    if (pathSegments.last == 'invitations') {
      expect(body, isEmpty);
      return decode({'id': eventId, 'token': fakeInvitationToken,
        'expires_at': '2099-01-01T18:00:00Z', 'delivery': 'share_link',
        'grants': 'event_attendance_only'});
    }
    if (pathSegments.last == 'preview' || pathSegments.last == 'acceptance') {
      expect(body, {'token': fakeInvitationToken});
      if (pathSegments.last == 'acceptance') {
        return decode({'eventId': eventId, 'status': 'accepted', 'bookingCreated': false});
      }
      return decode(_Transport().event());
    }
    return decode({'items': [_Transport().event()], 'nextOffset': null});
  }
}

void main() {
  test('invitation joins use exact private attendance contract and allowlisted links', () async {
    final api = _InviteApi();
    final repo = CustomerHostedEventsRepository(api);
    final invite = await repo.invite(eventId);
    expect(CustomerEventInvitation.parseToken(invite.shareLink!), fakeInvitationToken);
    expect(CustomerEventInvitation.parseToken('https://evil.test/customer#inviteFriends/$fakeInvitationToken'), isNull);
    expect(CustomerEventInvitation.parseToken(fakeInvitationToken), fakeInvitationToken);
    expect((await repo.previewInvitation(fakeInvitationToken)).id, eventId);
    expect(await repo.acceptInvitation(fakeInvitationToken), eventId);
    expect(api.calls, [
      'POST customer/events/$eventId/invitations',
      'POST customer/invitations/preview',
      'POST customer/invitations/acceptance',
    ]);
  });

  testWidgets('join invitation previews first and cannot accept after account switch', (tester) async {
    final api = _InviteApi();
    final controller = CustomerHostedEventsController(CustomerHostedEventsRepository(api))..switchAccount('qa-account');
    addTearDown(controller.dispose);
    await tester.pumpWidget(MaterialApp(home: CustomerJoinEventScreen(controller: controller)));
    await tester.enterText(find.byType(TextField), fakeInvitationToken);
    await tester.tap(find.text('Preview invitation'));
    await tester.pumpAndSettle();
    expect(find.text('QA Hangout'), findsOneWidget);
    expect(api.calls, ['POST customer/invitations/preview']);
    controller.switchAccount('other-account');
    await tester.pumpAndSettle();
    expect(find.text('QA Hangout'), findsNothing);
    expect(find.text('Accept invitation'), findsNothing);
  });

  testWidgets('join invitation confirms attendance only after explicit acceptance', (tester) async {
    final api = _InviteApi();
    final controller = CustomerHostedEventsController(CustomerHostedEventsRepository(api))..switchAccount('qa-account');
    addTearDown(controller.dispose);
    await tester.pumpWidget(MaterialApp(home: CustomerJoinEventScreen(controller: controller)));
    await tester.enterText(find.byType(TextField), fakeInvitationToken);
    await tester.tap(find.text('Preview invitation'));
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Accept invitation'));
    await tester.tap(find.text('Accept invitation'));
    await tester.pumpAndSettle();
    expect(find.text('Attendance confirmed by Fajify.'), findsOneWidget);
    expect(api.calls, ['POST customer/invitations/preview', 'POST customer/invitations/acceptance', 'GET customer/events']);
  });

  test('hosted event uses the exact private-event API contract', () async {
    final api = _Transport();
    final controller = CustomerHostedEventsController(
      CustomerHostedEventsRepository(api),
    )..switchAccount('account-a');
    addTearDown(controller.dispose);
    final event = await controller.create(draft());
    expect(event?.id, eventId);
    expect(api.methods, ['POST', 'GET']);
    expect(api.posted, {
      'name': 'QA Hangout', 'description': 'Fixture only', 'location': 'QA venue',
      'startsAt': '2099-01-01T18:00:00.000Z', 'endsAt': '2099-01-01T20:00:00.000Z',
      'capacity': 4,
    });
    expect(controller.events.single.id, eventId);
    final detail = await controller.repository.detail(eventId);
    expect(detail.isOwner, isTrue);
    expect(api.paths.last, ['customer', 'events', eventId]);
  });

  test('ambiguous event write is never replayed before review', () async {
    final api = _Transport()..failCreate = true;
    final controller = CustomerHostedEventsController(
      CustomerHostedEventsRepository(api),
    )..switchAccount('account-a');
    addTearDown(controller.dispose);
    expect(await controller.create(draft()), isNull);
    expect(controller.uncertain, isTrue);
    expect(controller.events.single.id, eventId);
    expect(await controller.create(draft()), isNull);
    expect(api.methods, ['POST', 'GET']);
    controller.switchAccount('account-b');
    expect(controller.events, isEmpty);
    expect(controller.uncertain, isFalse);
  });

  test('a stale list cannot cross an account switch', () async {
    final api = _Transport()..delayed = Completer<Object?>();
    final controller = CustomerHostedEventsController(
      CustomerHostedEventsRepository(api),
    )..switchAccount('account-a');
    addTearDown(controller.dispose);
    final loading = controller.load();
    controller.switchAccount('account-b');
    api.delayed!.complete({'items': [api.event()], 'nextOffset': null});
    await loading;
    expect(controller.events, isEmpty);
    expect(controller.subject, 'account-b');
  });

  test('invalid dates cannot create any event', () async {
    final api = _Transport();
    final controller = CustomerHostedEventsController(
      CustomerHostedEventsRepository(api),
    )..switchAccount('account-a');
    addTearDown(controller.dispose);
    final invalid = CustomerHostedEventDraft(
      name: 'QA Hangout', description: 'Fixture only', location: 'QA venue',
      startsAt: DateTime.utc(2020), endsAt: DateTime.utc(2021), capacity: 4,
    );
    expect(await controller.create(invalid), isNull);
    expect(api.methods, isEmpty);
  });

  testWidgets('My Space opens an actual hangout form and shows server confirmation', (tester) async {
    final api = _Transport();
    final controller = CustomerHostedEventsController(
      CustomerHostedEventsRepository(api),
    )..switchAccount('account-a');
    addTearDown(controller.dispose);
    await tester.pumpWidget(MaterialApp(home: CustomerHostedEventsScreen(controller: controller)));
    await tester.pumpAndSettle();
    expect(find.text('No events yet. Plan a hangout to get started.'), findsOneWidget);
    await tester.tap(find.text('New'));
    await tester.pumpAndSettle();
    await tester.enterText(find.byKey(const ValueKey('hosted-event-name')), 'QA Hangout');
    await tester.enterText(find.byKey(const ValueKey('hosted-event-description')), 'Fixture only');
    await tester.enterText(find.byKey(const ValueKey('hosted-event-location')), 'QA venue');
    await tester.ensureVisible(find.byKey(const ValueKey('hosted-event-capacity')));
    await tester.enterText(find.byKey(const ValueKey('hosted-event-capacity')), '4');
    FocusManager.instance.primaryFocus?.unfocus();
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(find.text('Create hangout'), 250,
      scrollable: find.byType(Scrollable).first);
    await tester.tap(find.text('Create hangout'));
    await tester.pumpAndSettle();
    expect(find.text('Hangout created'), findsOneWidget);
    expect(api.methods.where((method) => method == 'POST'), hasLength(1));
    await tester.tap(find.text('Done'));
    await tester.pumpAndSettle();
    expect(find.text('QA Hangout'), findsOneWidget);
    await tester.tap(find.text('QA Hangout'));
    await tester.pumpAndSettle();
    expect(find.text('Event details'), findsOneWidget);
    expect(api.paths.last, ['customer', 'events', eventId]);
    expect(tester.takeException(), isNull);
  });
}

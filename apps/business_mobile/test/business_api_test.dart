import 'package:faji_business/shared/business_language.dart';
import 'dart:async';
import 'dart:convert';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_flutter_core/better_auth.dart';
import 'package:faji_business/core/business_api.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/core/models.dart' hide MerchantOrder, MerchantOrderLine;
import 'package:faji_business/core/services.dart';
import 'package:faji_business/features/operations.dart';
import 'package:faji_business/features/orders.dart';
import 'package:faji_business/features/branch_scanner.dart';
import 'package:faji_business/features/reservations.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

void main() {
  test('merchant cancellation sends a scoped refund confirmation and order reason', () async {
    final client = MockClient((request) async {
      expect(request.method, 'PATCH');
      final body = jsonDecode(request.body) as Map;
      if (request.url.path.endsWith('/reservations/booking/status')) {
        expect(request.url.path, '/api/v1/businesses/business/branches/east/reservations/booking/status');
        expect(body, {'status': 'cancelled', 'fullSimulatedRefund': true});
        return http.Response(jsonEncode({
          'id': 'booking', 'availability_id': 'slot', 'customer_subject': 'guest',
          'status': 'cancelled', 'guests': 2, 'created_at': '2026-12-19T08:00:00Z',
        }), 200);
      }
      expect(request.url.path, '/api/v1/businesses/business/branches/west/orders/order/status');
      expect(body, {'status': 'cancelled', 'cancellationReason': 'item_unavailable'});
      return http.Response(jsonEncode({
        'id': 'order', 'status': 'cancelled', 'customer_subject': 'guest',
        'currency': 'NGN', 'total_minor': '1000', 'cancellation_reason': 'item_unavailable',
        'created_at': '2026-12-19T08:00:00Z', 'updated_at': '2026-12-19T10:00:00Z',
      }), 200);
    });
    addTearDown(client.close);
    final repo = BusinessApiRepository(BusinessApiClient(
      const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
      accessToken: () async => 'test', client: client,
    ))..selectBranch('east');
    final booking = await repo.setReservation('business', 'booking', 'cancelled',
      fullSimulatedRefund: true);
    expect(booking.status, 'cancelled');
    repo.selectBranch('west');
    final order = await repo.setOrderStatus('business', 'west', 'order', 'cancelled',
      cancellationReason: 'item_unavailable');
    expect(order.cancellationReason, 'item_unavailable');
    expect(order.cancelledAt, DateTime.utc(2026, 12, 19, 10));
  });

  test('finance balances and history are scoped to the requested business', () async {
    final client = MockClient((request) async {
      final business = request.url.pathSegments[3];
      final amount = business == 'first' ? '500' : '2500';
      if (request.url.path.endsWith('/settlement-summary')) {
        return http.Response(jsonEncode({
          'eligibleMinor': amount, 'environment': 'simulated', 'recipient': false,
        }), 200);
      }
      return http.Response(jsonEncode({
        'payableMinor': '3000', 'recoveryDebtMinor': '100',
        'payments': [{'id': business}], 'batches': [],
      }), 200);
    });
    addTearDown(client.close);
    final repo = BusinessApiRepository(BusinessApiClient(
      const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
      accessToken: () async => 'test', client: client,
    ));
    final results = await Future.wait([repo.funds('first'), repo.funds('second')]);
    expect(results.map((row) => row.eligible), [500, 2500]);
    expect(results.map((row) => row.payments.single['id']), ['first', 'second']);
    expect(results.first.simulated, isTrue);
    expect(results.first.canSimulateWithdrawal, isFalse);
    expect(results.first.payable, 3000);
    expect(results.first.recoveryDebt, 100);
  });

  test('server seating history preserves previous and new slots', () {
    final booking = MerchantReservation.fromJson({
      'id':'r', 'customer_subject':'c', 'availability_id':'b', 'guests':2,
      'created_at':'2026-12-17T10:00:00Z', 'status':'confirmed',
      'seating_moves':[{'previous_start':'2026-12-19T10:00:00Z',
        'next_start':'2026-12-20T10:00:00Z', 'changed_at':'2026-12-18T09:00:00Z'}],
    });
    expect(booking.moves.single.previous.day, 19);
    expect(booking.moves.single.next.day, 20);
  });
  test('payment breakdown is optional and uses the linked intent', () {
    final row = <String,dynamic>{'id':'o','customer_subject':'c','status':'fulfilled',
      'created_at':'2026-12-18T10:00:00Z','currency':'NGN','total_minor':'10000'};
    expect(MerchantOrder.fromJson(row).payment, isNull);
    row['payment_breakdown'] = {'id':'intent','amount_minor':'10000','platform_minor':'1000',
      'business_minor':'9000','refunded_minor':'250'};
    final paid = MerchantOrder.fromJson(row).payment!;
    expect(paid.id, 'intent');
    expect(paid.business, 9000);
    expect(paid.refunded, 250);
  });
  test('device snapshot detects changes across launches and ignores damaged data', () {
    final first = SeatingChanges()..observe({'a':'old', 'b':'same'});
    final second = SeatingChanges()..restore(first.encode());
    expect(second.observe({'a':'new', 'b':'same'}), {'a'});
    final third = SeatingChanges()..restore(second.encode());
    expect(third.observe({'a':'new'}), {'a'});
    third.restore('{invalid');
    expect(third.observe({'a':'another'}), isEmpty);
    third.restore('{"a":[false,1]}');
    expect(third.observe({'a':'new'}), isEmpty);
  });
  testWidgets('business language changes update mounted labels', (tester) async {
    final label = Builder(builder: (context) => Text(context.businessText('Home')));
    for (final entry in const {'en':'Home','pcm':'Home','yo':'Ilé','ig':'Ụlọ','ha':'Gida'}.entries) {
      await tester.pumpWidget(BusinessLanguage(code: entry.key, choose: (_) {},
        child: Directionality(textDirection: TextDirection.ltr, child: label)));
      expect(find.text(entry.value), findsOneWidget);
      expect(BusinessLanguage.translate(entry.key, 'ORD-123'), 'ORD-123');
    }
    for (final translations in BusinessLanguage.labels.values) {
      expect(translations.length, BusinessLanguage.names.length - 1);
      expect(translations, everyElement(isNotEmpty));
    }
  });
  test('seating changes persist across refreshes and reset with branch scope', () {
    final changes = SeatingChanges();
    expect(changes.observe({'a': '1'}), isEmpty);
    expect(changes.observe({'a': '2', 'b': '3'}), {'a'});
    expect(changes.observe({'a': '2'}), {'a'});
    changes.clear();
    expect(changes.observe({'a': '1'}), isEmpty);
    expect(changes.observe({}), isEmpty);
    expect(changes.observe({'a': '2'}), isEmpty);
  });
  test('overview respects Lagos week boundaries and missing data', () {
    final record = {
      'branches': 1, 'catalogue_items': 2, 'reservations': 0, 'orders': 1,
      'fulfilled_order_total_minor': '9000', 'customer_rating': 4.6,
      'review_count': 8, 'health_score': 87, 'collections_available': true,
      'daily_collections': [
        {'date': '2026-12-13', 'amount_minor': '9900'},
        {'date': '2026-12-14', 'amount_minor': '250050'},
        {'date': '2026-12-15', 'amount_minor': '0'},
      ],
    };
    final overview = MerchantOverview.fromJson(record);
    expect(overview.rating, 4.6);
    expect(overview.health, 87);
    final day = lagosClock(DateTime.utc(2026, 12, 14, 23));
    expect(overview.week(day), [250050, 0, null, null, null, null, null]);
    expect(MerchantOverview.fromJson({...record, 'collections_available': false}).revenue(day), isNull);
  });

  test('arrival uses scheduled time, check-in and end of seating', () {
    final start = DateTime.utc(2026, 12, 18, 18);
    final end = start.add(const Duration(hours: 1));
    Reservation booking(DateTime? check) => Reservation('id', 'Ada', lagosClock(start), '7 PM', 2,
        startsAt: start, endsAt: end, checkedInAt: check);
    final moved = Reservation('id', 'Ada', lagosClock(start), '7 PM', 2,
        rescheduled: true, startsAt: start, endsAt: end);
    expect(moved.summary(start), '7 PM · 2 guests\nRescheduled');
    expect(moved.summary(end), contains('Seating ended'));
    expect(booking(null).arrival(start), isNull);
    expect(booking(null).arrival(end), contains('ended'));
    expect(booking(start.add(const Duration(milliseconds: 1))).arrival(end), 'Arrived 1 min late');
    expect(booking(start).arrival(end), 'Arrived on time');
    expect(booking(start.add(const Duration(minutes: 7))).arrival(end), 'Arrived 7 min late');
  });

  test('photo edits keep item identity, description and category', () async {
    final bodies = <Map<String, dynamic>>[];
    final client = MockClient((request) async {
      bodies.add(jsonDecode(request.body) as Map<String, dynamic>);
      return http.Response('{"id":"item","published":true}', 200);
    });
    addTearDown(client.close);
    final repo = BusinessApiRepository(BusinessApiClient(
      const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
      accessToken: () async => 'test-token', client: client,
    ))..selectBranch('c');
    for (final image in [base64Decode('/9j/'), null]) {
      await repo.saveMenu('b', MenuItem('item', 'Rice', 'Mains', 25000,
        description: 'Spicy', imageBytes: image, photoRequest: merchantRequestKey()));
    }
    expect(bodies.first['photo'], 'data:image/jpeg;base64,/9j/');
    expect(bodies.last['photo'], '');
    expect(bodies.last['id'], 'item');
    expect(bodies.last['description'], 'Spicy');
    expect(bodies.last['category'], 'Mains');
  });

  test('finance page requests include filters and look ahead for the next page', () async {
    final requests = <Uri>[];
    final client = MockClient((request) async {
      requests.add(request.url);
      return http.Response(request.url.path.endsWith('/finance')
          ? '{"payments":[],"batches":[],"policy":{"commissionBps":1000}}'
          : '{"eligibleMinor":"0"}', 200);
    });
    addTearDown(client.close);
    final repo = BusinessApiRepository(BusinessApiClient(
      const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
      accessToken: () async => 'test-token', client: client,
    ));
    final funds = await repo.funds('b', offset: 20, filters: {
      'kind': 'payments',
      'search': 'succeeded',
      'from': '2026-12-01T23:00:00.000Z',
      'before': '2026-12-11T23:00:00.000Z',
    });
    expect(funds.policy?['commissionBps'], 1000);
    expect(funds.hasMore, isFalse);
    expect(requests.singleWhere((u) => u.path.endsWith('/finance')).queryParameters,
                {
          'offset': '20',
          'limit': '21',
          'kind': 'payments',
          'search': 'succeeded',
          'from': '2026-12-01T23:00:00.000Z',
          'before': '2026-12-11T23:00:00.000Z',
        });
  });

  test('earnings use eligible funds and require a matching simulated payout', () async {
    final key = merchantRequestKey();
    expect(key, matches(RegExp(r'^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$')));
    final client = MockClient((request) async {
      switch (request.url.pathSegments.last) {
        case 'settlement-summary':
          return http.Response('{"environment":"simulated","recipient":true,"eligibleMinor":"1035"}', 200);
        case 'finance':
          return http.Response('{"payments":[],"batches":[],"payableMinor":"9999"}', 200);
        case 'simulated-payouts':
          expect(request.method, 'POST');
          expect(jsonDecode(request.body)['requestKey'], key);
          return http.Response('{"businessId":"b","id":"receipt","amountMinor":"1035","status":"succeeded"}', 200);
        default:
          throw StateError('Unexpected request');
      }
    });
    addTearDown(client.close);
    final repo = BusinessApiRepository(BusinessApiClient(
      const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
      accessToken: () async => 'test-token', client: client,
    ));
    final funds = await repo.funds('b');
    expect(funds.eligible, 1035);
    expect(funds.simulated, isTrue);
    await repo.simulatedPayout('b', key, 1035);
    await expectLater(repo.simulatedPayout('b', key, 2000), throwsA(isA<BusinessApiFailure>()));
  });

  test('order, reservation and signed event QR formats stay separate', () {
    const id = '091fb725-a600-4f08-8488-ed2537558580';
    const pickup = 'FAJI-ORDER:1:$id:0123456789ABCDEF';
    final ticket = "$id.${'a' * 48}.key.${'b' * 64}";
    expect(guestProof('fajify:reservation:$id'), (id, null));
    expect(guestProof(id), isNull);
    expect(guestProof(id, manual: true), (id, null));
    expect(guestProof(ticket), (id, ticket));
    expect(guestProof('$ticket!'), isNull);
    expect(guestProof(pickup), isNull);
    expect(orderProof(ticket), isNull);
    expect(orderProof(pickup), (id, '0123456789ABCDEF'));
  });

  test('guest verification rejects mismatched receipts', () async {
    var count = 0;
    final client = MockClient((request) async {
      count++;
      final redemption = count == 2;
      expect(request.url.path, '/api/v1/businesses/b/branches/c/tickets/${redemption ? 'redemption' : 'check-in'}');
      expect(jsonDecode(request.body), redemption ? {'token': 'signed'} : {'id': 'guest'});
      return http.Response(redemption ? '{"id":"other","status":"redeemed"}'
          : '{"id":"guest","status":"checked_in"}', 200);
    });
    addTearDown(client.close);
    final repo = BusinessApiRepository(BusinessApiClient(
      const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
      accessToken: () async => 'test-token', client: client,
    ))..selectBranch('c');
    await repo.admitGuest('b', 'guest', null);
    await expectLater(repo.admitGuest('b', 'guest', 'signed'), throwsA(isA<BusinessApiFailure>()));
  });

  test('Missed Order eligibility starts at the actual end of seating', () {
    final end = DateTime.utc(2026, 12, 18, 15);
    final r = Reservation('a', 'Ada', end, '3 PM', 2, endsAt: end);
    expect(r.endedAt(end.subtract(const Duration(seconds: 1))), isFalse);
    expect(r.endedAt(end), isTrue);
    expect(Reservation('b', 'Ada', end, '3 PM', 2).endedAt(end), isFalse);
  });

  test('calendar, retried walk-in and menu photo use branch endpoints', () async {
    final bodies = <Map<String, dynamic>>[];
    final paths = <String>[];
    final client = MockClient((request) async {
      expect(request.method, 'POST');
      paths.add(request.url.path);
      bodies.add(jsonDecode(request.body) as Map<String, dynamic>);
      return http.Response('{"id":"saved","published":true}', 201);
    });
    addTearDown(client.close);
    final repository = BusinessApiRepository(BusinessApiClient(
      const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
      accessToken: () async => 'test-token',
      client: client,
    ))..selectBranch('c');
    final settings = {
      'name': 'Lunch', 'capacity': 40, 'maxParty': 4, 'minParty': 1,
      'opensMinute': 720, 'closesMinute': 1440, 'duration': 90,
      'advanceDays': 30, 'priceMinor': 250050, 'weekendMinor': 300000,
      'specialDates': [{'date': '2026-12-25', 'closed': true}],
    };
    await repository.saveCalendar('b', settings);
    for (var i = 0; i < 2; i++) {
      await repository.addWalkIn('b', 'order-key', ' Ada ', {'rice': 2});
    }
    final saved = await repository.saveMenu('b', MenuItem(
      'menu-local-1', 'Rice', 'product', 50000,
      photoRequest: '091fb725-a600-4f08-8488-ed2537558580',
      imageBytes: base64Decode('/9j/'),
    ));
    const prefix = '/api/v1/businesses/b/branches/c';
    expect(paths, ['$prefix/reservation-calendar', '$prefix/orders', '$prefix/orders', '$prefix/menu']);
    expect(bodies.first, settings);
    expect(bodies[1], {
      'requestKey': 'order-key', 'customerSubject': 'walk-in:order-key',
      'customerName': 'Ada', 'items': [{'catalogueId': 'rice', 'quantity': 2}],
    });
    expect(bodies[2], bodies[1]);
    expect(bodies.last['photo'], 'data:image/jpeg;base64,/9j/');
    expect(saved.id, 'saved');
  });

  test('recipient verification sends proof to the selected branch only', () async {
    var calls = 0;
    final client = MockClient((request) async {
      calls++;
      expect(request.method, 'POST');
      expect(request.url.path, '/api/v1/businesses/b/branches/c/orders/o/pickup');
      expect(jsonDecode(request.body), {'code': '0123456789ABCDEF'});
      return http.Response('{"id":"o","status":"fulfilled"}', 200);
    });
    addTearDown(client.close);
    final repository = BusinessApiRepository(
      BusinessApiClient(
        const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
        accessToken: () async => 'test-token',
        client: client,
      ),
    )..selectBranch('c');
    await expectLater(
      repository.verifyRecipient('b', 'o', 'invalid'),
      throwsA(isA<BusinessApiFailure>()),
    );
    expect(calls, 0);
    await repository.verifyRecipient('b', 'o', ' 0123456789abcdef ');
    expect(calls, 1);
  });

  test('Lagos calendar rolls over at 23:00 UTC and retains booking status', () {
    final date = lagosClock(DateTime.utc(2026, 12, 31, 23, 15));
    expect([date.year, date.month, date.day, date.hour], [2027, 1, 1, 0]);
    final booking = Reservation(
      'id', 'Customer', date, '12:15 AM', 2,
      guestName: ' Ade ', status: 'missed_order', confirmed: false,
    );
    expect(booking.displayName, 'Ade');
    expect(booking.statusLabel, 'Missed Order');
  });

  test('branch order totals are derived only for missing line amounts', () {
    final line = {'name': 'Rice', 'quantity': 2, 'unit_price_minor': '1250'};
    final order = {
      'id': 'sample',
      'customer_subject': 'customer',
      'status': 'placed',
      'total_minor': '2500',
      'currency': 'NGN',
      'created_at': '2026-08-30T17:15:00Z',
      'items': [line],
    };
    expect(MerchantOrder.fromJson(order).lines.single.totalMinor, 2500);
    expect(
      MerchantOrderLine.fromJsonList([
        {...line, 'lineTotalMinor': 0},
      ]).single.totalMinor,
      0,
    );
    for (final invalid in [null, -1, 'bad', '12.5']) {
      expect(MerchantOrderLine.fromJsonList([
        {...line, 'total_minor': invalid},
      ]).single.totalMinor, isNull);
      expect(MerchantOrder.fromJson({...order, 'total_minor': invalid}).totalMinor, isNull);
    }
    expect(MerchantOrder.fromJson({...order}..remove('total_minor')).totalMinor, isNull);
    expect(MerchantOrder.fromJson({...order, 'total_minor': '2500.00'}).totalMinor, 2500);
  });


  test(
    'staff loads a branch with an unavailable order amount without requesting owner overview',
    () async {
      final requests = <String>[];
      final client = MockClient((request) async {
        requests.add(request.url.path);
        if (request.url.path.endsWith('/orders')) {
          return http.Response(jsonEncode([{
            'id': 'order-without-total',
            'customer_subject': 'customer',
            'status': 'placed',
            'currency': 'NGN',
            'created_at': '2026-08-30T17:15:00Z',
          }]), 200);
        }
        return request.url.path.endsWith('/overview')
            ? http.Response('{}', 403)
            : http.Response('[]', 200);
      });
      final repository = BusinessApiRepository(
        BusinessApiClient(
          const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
          accessToken: () async => 'staff-session',
          client: client,
        ),
      )..selectBranch('branch-1');
      final controller = BusinessController(repository: repository)
        ..session = SessionStatus.merchant
        ..businessId = 'business-1'
        ..selectedBranchId = 'branch-1'
        ..account = const BusinessIdentity(
          subject: 'staff',
          roles: {'merchant'},
          businessMemberships: {'business-1'},
          membershipRoles: {'business-1': 'staff'},
          membershipStatuses: {'business-1': 'approved'},
        );
      await controller.reload();
      expect(controller.state, LoadState.data);
      expect(controller.data.orders.single.id, 'order-without-total');
      expect(controller.data.orders.single.amount, isNull);
      for (final path in [
        'catalogue',
        'availability',
        'orders',
        'reservations',
      ]) {
        expect(requests.any((request) => request.endsWith('/$path')), isTrue);
      }
      expect(requests.any((request) => request.endsWith('/overview')), isFalse);
      expect(controller.overview, isNull);
      controller.dispose();
      client.close();
    },
  );

  testWidgets(
    'branch switch reloads hours and a split interval survives saving',
    (tester) async {
      final controller = _HoursController();
      await tester.pumpWidget(
        MaterialApp(home: OperationsPage(controller: controller)),
      );
      final save = find.widgetWithText(FilledButton, 'Save operating hours');
      expect(tester.widget<FilledButton>(save).onPressed, isNull);
      controller.changeBranch();
      await tester.pump();
      controller.first.complete([const BranchHour(1, 420, 480)]);
      await tester.pump();
      expect(controller.requests, ['first', 'second']);
      expect(tester.widget<FilledButton>(save).onPressed, isNull);
      controller.second.complete([
        const BranchHour(1, 540, 720),
        const BranchHour(1, 840, 1080),
      ]);
      await tester.pumpAndSettle();
      expect(find.text('Also open 14:00–18:00'), findsOneWidget);
      await tester.enterText(find.byType(TextField).first, '08:00');
      await tester.pump();
      tester.widget<FilledButton>(save).onPressed!();
      await tester.pump();
      expect(
        controller.saved?.map(
          (hour) => [hour.weekday, hour.opensMinute, hour.closesMinute],
        ),
        [
          [1, 480, 720],
          [1, 840, 1080],
        ],
      );
      await tester.pumpWidget(const SizedBox());
      controller.dispose();
    },
  );

  test(
    'Better Auth API requests keep the business audience and versioned path',
    () async {
      final tokenStorage = _MemorySessionTokenStorage()
        ..values['faji.better_auth.https://api.example.test.session'] =
            'business-session';
      final client = MockClient((request) async {
        expect(request.method, 'GET');
        expect(
          request.url,
          Uri.parse(
            'https://api.example.test/api/v1/businesses/business-1/branches',
          ),
        );
        expect(request.headers['authorization'], 'Bearer business-session');
        expect(request.headers['x-faji-auth-audience'], 'business');
        return http.Response(
          jsonEncode([
            {'id': 'branch-1'},
          ]),
          200,
        );
      });
      final authClient = FajiAuthClient(
        baseUrl: 'https://api.example.test/api/v1',
        accountType: 'business',
        tokenStorage: tokenStorage,
        client: client,
      );
      final api = BusinessApiClient.withBetterAuth(
        const BusinessConfig(apiBaseUrl: 'https://api.example.test/api/v1'),
        authClient: authClient,
      );

      expect(await api.get(['businesses', 'business-1', 'branches']), [
        {'id': 'branch-1'},
      ]);
      client.close();
    },
  );

  test('Better Auth failures preserve business API status handling', () async {
    final tokenStorage = _MemorySessionTokenStorage()
      ..values['faji.better_auth.https://api.example.test.session'] =
          'business-session';
    final client = MockClient(
      (_) async => http.Response('{"message":"Forbidden"}', 403),
    );
    final api = BusinessApiClient.withBetterAuth(
      const BusinessConfig(apiBaseUrl: 'https://api.example.test/api/v1'),
      authClient: FajiAuthClient(
        baseUrl: 'https://api.example.test/api/v1',
        accountType: 'business',
        tokenStorage: tokenStorage,
        client: client,
      ),
    );

    await expectLater(
      api.get(['businesses', 'business-1', 'branches']),
      throwsA(
        isA<BusinessApiFailure>().having(
          (failure) => failure.statusCode,
          'status',
          403,
        ),
      ),
    );
    client.close();
  });

  test(
    'API requests carry the current bearer token and exact versioned path',
    () async {
      late http.Request captured;
      final client = MockClient((request) async {
        captured = request;
        return http.Response('[]', 200);
      });
      final api = BusinessApiClient(
        const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
        accessToken: () async => 'test-access-token',
        client: client,
      );

      await api.get(['businesses', 'business id', 'branches']);

      expect(captured.url.path, '/api/v1/businesses/business%20id/branches');
      expect(captured.headers['Authorization'], 'Bearer test-access-token');
      expect(captured.headers['Accept'], 'application/json');
      client.close();
    },
  );

  test('default API base URL and dart-define override are supported', () async {
    const defaults = BusinessConfig();
    expect(defaults.apiBaseUrl, 'https://api.fajify.com/api/v1');

    final client = MockClient((request) async {
      expect(
        request.url,
        Uri.parse(
          'https://api.fajify.com/api/v1/businesses/business-1/branches',
        ),
      );
      return http.Response('[]', 200);
    });
    final api = BusinessApiClient(
      defaults,
      accessToken: () async => 'test-access-token',
      client: client,
    );

    await api.get(['businesses', 'business-1', 'branches']);
    client.close();
  });

  test('authenticated fallback requests reject redirects and hide server errors', () async {
    var status = 307;
    final client = MockClient((request) async {
      expect(request.followRedirects, isFalse);
      return http.Response('{"message":"internal diagnostic"}', status);
    });
    addTearDown(client.close);
    final api = BusinessApiClient(
      const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
      accessToken: () async => 'test-access-token',
      client: client,
    );
    for (final response in {307: 'unexpected redirect', 500: 'temporarily unavailable'}.entries) {
      status = response.key;
      await expectLater(
        api.get(['businesses', 'business-id', 'branches']),
        throwsA(isA<BusinessApiFailure>()
            .having((failure) => failure.statusCode, 'status', response.key)
            .having((failure) => failure.message, 'message', contains(response.value))),
      );
    }
  });

  test('API failures preserve server status and message', () async {
    final client = MockClient(
      (_) async => http.Response(
        jsonEncode({'message': 'Branch access was revoked.'}),
        403,
        headers: {'content-type': 'application/json'},
      ),
    );
    final api = BusinessApiClient(
      const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
      accessToken: () async => 'test-access-token',
      client: client,
    );

    await expectLater(
      api.get(['businesses', 'business-id', 'branches']),
      throwsA(
        isA<BusinessApiFailure>()
            .having((failure) => failure.statusCode, 'status', 403)
            .having(
              (failure) => failure.message,
              'message',
              'Branch access was revoked.',
            ),
      ),
    );
    client.close();
  });

  test(
    'repository loads typed branch operations from the API contract',
    () async {
      final client = MockClient((request) async {
        final path = request.url.path;
        if (path.endsWith('/branches')) {
          return http.Response(
            jsonEncode([
              {
                'id': 'branch-1',
                'business_id': 'business-1',
                'name': 'Lagos',
                'active': true,
                'timezone': 'Africa/Lagos',
              },
            ]),
            200,
          );
        }

        if (path.endsWith('/catalogue') ||
            path.endsWith('/availability') ||
            path.endsWith('/reservations') ||
            path.endsWith('/orders')) {
          return http.Response('[]', 200);
        }
        if (path.endsWith('/overview')) {
          return http.Response(
            jsonEncode({
              'branches': 1,
              'catalogue_items': 0,
              'reservations': 0,
              'orders': 0,
              'fulfilled_order_total_minor': '0',
            }),
            200,
          );
        }

        return http.Response('Not found', 404);
      });
      final repository = BusinessApiRepository(
        BusinessApiClient(
          const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
          accessToken: () async => 'test-access-token',
          client: client,
        ),
      );

      final branches = await repository.loadBranches('business-1');
      final snapshot = await repository.load('business-1');

      expect(branches.single.name, 'Lagos');
      expect(repository.selectedBranchId, 'branch-1');
      expect(snapshot.orders, isEmpty);
      expect(repository.lastOverview?.branches, 1);
      client.close();
    },
  );

  testWidgets(
    'M4 merchant inbox maps customer reservation details and live capacity',
    (tester) async {
      var includeOrders = true;
      final client = MockClient((request) async {
        final path = request.url.path;
        if (path.endsWith('/catalogue')) return http.Response('[]', 200);
        if (path.endsWith('/availability')) {
          return http.Response(
            jsonEncode([
              {
                'id': 'slot-1',
                'catalogue_id': 'catalogue-1',
                  'starts_at': '2099-08-30T19:00:00+01:00',
                  'ends_at': '2099-08-30T20:00:00+01:00',
                'capacity': 8,
                'reserved': 3,
                'active': true,
              },
            ]),
            200,
          );
        }
        if (path.endsWith('/reservations')) {
          return http.Response(
            jsonEncode([
              {
                'id': 'reservation-1',
                'availability_id': 'slot-1',
                'customer_subject': 'private-subject',
                'guest_name': 'Avery Guest',
                'guests': 3,
                'status': 'confirmed',
                'created_at': '2026-08-29T10:00:00Z',
              },
            ]),
            200,
          );
        }
        if (path.endsWith('/orders')) {
          if (!includeOrders) return http.Response('[]', 200);
          return http.Response(
            jsonEncode([
              {
                'id': 'order-1',
                'customer_subject': 'private-subject',
                'status': 'placed',
                'total_minor': '3250',
                'walk_in_name': 'Ada',
                'delivery': true,
                'delivery_address': 'Example Street',
                'payment_state': 'simulated_paid',
                'currency': 'NGN',
                'created_at': '2026-08-30T17:15:00Z',
                'items': [
                  {
                    'name': 'Jollof Rice',
                    'quantity': 2,
                    'unit_price_minor': '1250',
                  },
                  {
                    'catalogue_id': 'drink-1',
                    'quantity': 1,
                    'unit_price_minor': '750',
                    'total_minor': '750',
                  },
                ],
              },
            ]),
            200,
          );
        }
        if (path.endsWith('/overview')) {
          return http.Response(
            jsonEncode({
              'branches': 1,
              'catalogue_items': 0,
              'reservations': 1,
              'orders': 1,
              'fulfilled_order_total_minor': '0',
            }),
            200,
          );
        }
        return http.Response('Not found', 404);
      });
      final repository = BusinessApiRepository(
        BusinessApiClient(
          const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
          accessToken: () async => 'test-access-token',
          client: client,
        ),
      )..selectBranch('branch-1');
      final controller = BusinessController(repository: repository)
        ..session = SessionStatus.merchant
        ..businessId = 'business-1'
        ..selectedBranchId = 'branch-1'
        ..calendarMonth = DateTime(2099, 8)
        ..selectedDate = DateTime(2099, 8, 30)
        ..account = const BusinessIdentity(
          subject: 'owner',
          roles: {'merchant'},
          businessMemberships: {'business-1'},
          membershipRoles: {'business-1': 'owner'},
          membershipStatuses: {'business-1': 'approved'},
        );

      await controller.reload();

      expect(controller.state, LoadState.data);
      expect(controller.data.reservations.single.guest, 'Customer');
      expect(controller.data.reservations.single.guestName, 'Avery Guest');
      expect(repository.lastAvailability.single.capacity, 8);
      expect(repository.lastAvailability.single.reserved, 3);
      expect(
        controller.data.orders.single.createdAt,
        DateTime.utc(2026, 8, 30, 17, 15),
      );
      expect(controller.data.orders.single.guest, 'Ada');
      expect(controller.data.orders.single.title, 'Jollof Rice + drink-1');
      expect(controller.data.orders.single.lines, hasLength(2));
      expect(controller.data.orders.single.lines.first.name, 'Jollof Rice');
      expect(controller.data.orders.single.lines.first.quantity, 2);
      expect(controller.data.orders.single.lines.first.totalMinor, 2500);
      expect(controller.data.orders.single.lines.last.totalMinor, 750);

      await tester.pumpWidget(
        MaterialApp(
          home: ReservationDetailPage(
            controller: controller,
            id: 'reservation-1',
          ),
        ),
      );
      expect(find.text('Avery Guest'), findsOneWidget);
      expect(find.text('private-subject'), findsNothing);
      final cancelBooking = find.widgetWithText(TextButton, 'Cancel');
      await tester.ensureVisible(cancelBooking);
      await tester.tap(cancelBooking);
      await tester.pumpAndSettle();
      expect(find.text('Cancel the reservation for Avery Guest?'), findsOneWidget);
      await tester.tap(find.descendant(of: find.byType(AlertDialog), matching: find.text('Back')));
      await tester.pumpAndSettle();
      expect(controller.data.reservations.single.status, 'confirmed');

      await tester.pumpWidget(
        MaterialApp(home: ReservationsPage(controller: controller)),
      );
      expect(
        find.bySemanticsLabel('3 of 8 guest spaces reserved'),
        findsOneWidget,
      );
      expect(
        find.bySemanticsLabel('3 of 40 guest spaces reserved'),
        findsNothing,
      );

      await tester.pumpWidget(
        MaterialApp(
          home: OrderDetailPage(controller: controller, id: 'order-1'),
        ),
      );
      expect(find.text('Paid · Simulated'), findsOneWidget);
      expect(find.text('Example Street'), findsOneWidget);
      expect(find.text('2 × Jollof Rice'), findsOneWidget);
      expect(find.text('1 × drink-1'), findsOneWidget);
      expect(find.text('₦25'), findsOneWidget);
      expect(find.text('₦7.50'), findsOneWidget);
      expect(find.text('private-subject'), findsNothing);
      final cancelOrder = find.text('Cancel order');
      await tester.ensureVisible(cancelOrder);
      await tester.tap(cancelOrder);
      await tester.pumpAndSettle();
      expect(find.text('Cancel this order?'), findsOneWidget);
      await tester.ensureVisible(find.text('Keep Order'));
      await tester.tap(find.text('Keep Order'));
      await tester.pumpAndSettle();
      expect(find.text('Cancel this order?'), findsNothing);
      expect(controller.data.orders.single.id, 'order-1');

      includeOrders = false;
      await controller.reload();
      expect(controller.data.orders, isEmpty);
      expect(controller.state, LoadState.data);

      controller.dispose();
      client.close();
    },
  );

  test(
    'identity includes owner setup scopes but excludes other unapproved memberships',
    () {
      final identity = BusinessIdentity.fromAuthResponse({
        'subject': 'existing-subject',
        'accountType': 'business',
        'roles': ['merchant'],
        'memberships': [
          {
            'resourceType': 'business',
            'resourceId': 'approved-business',
            'role': 'manager',
            'status': 'approved',
          },
          {
            'resourceType': 'business',
            'resourceId': 'pending-business',
            'role': 'owner',
            'status': 'pending',
          },
          {
            'resourceType': 'business',
            'resourceId': 'rejected-business',
            'role': 'owner',
            'status': 'rejected',
          },
          {
            'resourceType': 'business',
            'resourceId': 'pending-manager-business',
            'role': 'manager',
            'status': 'pending',
          },
          {
            'resourceType': 'branch',
            'resourceId': 'branch-1',
            'role': 'staff',
            'status': 'approved',
          },
        ],
      });

      expect(identity.businessMemberships, {
        'approved-business',
        'pending-business',
        'rejected-business',
      });
      expect(identity.membershipRoles, {
        'approved-business': 'manager',
        'pending-business': 'owner',
        'rejected-business': 'owner',
      });
    },
  );

  testWidgets(
    'branch edits submit only fields supported by the PATCH contract',
    (tester) async {
      final branchJson = {
        'id': 'branch-1',
        'business_id': 'business-1',
        'name': 'Lagos',
        'active': true,
        'timezone': 'Africa/Lagos',
        'address': 'Main Street',
        'contact_email': 'owner@example.test',
      };
      Map<String, dynamic>? updateBody;
      final client = MockClient((request) async {
        final path = request.url.path;
        if (request.method == 'PATCH' && path.endsWith('/branches/branch-1')) {
          updateBody = jsonDecode(request.body) as Map<String, dynamic>;
          return http.Response(
            jsonEncode({...branchJson, 'name': updateBody!['name']}),
            200,
          );
        }
        if (path.endsWith('/branches')) {
          return http.Response(jsonEncode([branchJson]), 200);
        }
        if (path.endsWith('/hours') ||
            path.endsWith('/catalogue') ||
            path.endsWith('/availability') ||
            path.endsWith('/reservations') ||
            path.endsWith('/orders')) {
          return http.Response('[]', 200);
        }
        if (path.endsWith('/overview')) {
          return http.Response(
            jsonEncode({
              'branches': 1,
              'catalogue_items': 0,
              'reservations': 0,
              'orders': 0,
              'fulfilled_order_total_minor': '0',
            }),
            200,
          );
        }
        return http.Response('Not found', 404);
      });
      final repository = BusinessApiRepository(
        BusinessApiClient(
          const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
          accessToken: () async => 'test-access-token',
          client: client,
        ),
      )..selectBranch('branch-1');
      final controller = BusinessController(repository: repository)
        ..session = SessionStatus.merchant
        ..businessId = 'business-1'
        ..selectedBranchId = 'branch-1'
        ..branches = [
          MerchantBranch(
            id: 'branch-1',
            businessId: 'business-1',
            name: 'Lagos',
            active: true,
            timezone: 'Africa/Lagos',
            address: 'Main Street',
            contactEmail: 'owner@example.test',
          ),
        ]
        ..account = const BusinessIdentity(
          subject: 'owner',
          roles: {'merchant'},
          businessMemberships: {'business-1'},
          membershipRoles: {'business-1': 'owner'},
        );

      await tester.pumpWidget(
        MaterialApp(home: OperationsPage(controller: controller)),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.byTooltip('Edit branch settings'));
      await tester.pumpAndSettle();

      expect(find.text('Timezone'), findsNothing);
      expect(find.text('Address (optional)'), findsNothing);
      await tester.enterText(
        find.widgetWithText(TextFormField, 'Branch name'),
        'Updated Lagos',
      );
      await tester.tap(find.text('Save'));
      await tester.pumpAndSettle();

      expect(updateBody, {
        'name': 'Updated Lagos',
        'contactEmail': 'owner@example.test',
        'active': true,
      });
      controller.dispose();
      client.close();
    },
  );
}

class _MemorySessionTokenStorage implements FajiSessionTokenStorage {
  final Map<String, String> values = {};

  @override
  Future<String?> read(String key) async => values[key];

  @override
  Future<void> write(String key, String value) async {
    values[key] = value;
  }

  @override
  Future<void> delete(String key) async {
    values.remove(key);
  }
}

class _HoursController extends BusinessController {
  _HoursController()
    : super(
        repository: BusinessApiRepository(
          BusinessApiClient(
            const BusinessConfig(apiBaseUrl: 'https://api.example.test'),
            accessToken: () async => 'unused',
          ),
        ),
      ) {
    businessId = 'business-1';
    selectedBranchId = 'first';
    account = const BusinessIdentity(
      subject: 'owner',
      roles: {'merchant'},
      businessMemberships: {'business-1'},
      membershipRoles: {'business-1': 'owner'},
    );
    branches = [
      for (final id in ['first', 'second'])
        MerchantBranch(
          id: id,
          businessId: businessId,
          name: id,
          active: true,
          timezone: 'Africa/Lagos',
        ),
    ];
  }
  final first = Completer<List<BranchHour>>();
  final second = Completer<List<BranchHour>>();
  final requests = <String>[];
  List<BranchHour>? saved;

  void changeBranch() {
    selectedBranchId = 'second';
    notifyListeners();
  }

  @override
  Future<List<BranchHour>> loadBranchHours() {
    requests.add(selectedBranchId!);
    return selectedBranchId == 'first' ? first.future : second.future;
  }

  @override
  Future<bool> saveBranchHours(List<BranchHour> hours) async {
    saved = List.of(hours);
    return true;
  }
}

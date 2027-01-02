import 'dart:async';

import 'package:faji_app/core/customer_api/customer_api.dart';
import 'package:faji_app/features/activity/customer_activity_controller.dart';
import 'package:faji_app/features/activity/customer_activity_hub.dart';
import 'package:faji_app/features/activity/customer_activity_repository.dart';
import 'package:faji_app/features/support/application/customer_support_controller.dart';
import 'package:faji_app/features/support/data/repositories/customer_support_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const reservation = 'a13e4c80-1244-4160-a878-f868d4fb01d2';
const order = 'b13e4c80-1244-4160-a878-f868d4fb01d2';
const ride = 'c13e4c80-1244-4160-a878-f868d4fb01d2';
const payment = 'd13e4c80-1244-4160-a878-f868d4fb01d2';
const hold = 'e13e4c80-1244-4160-a878-f868d4fb01d2';
const branch = 'f13e4c80-1244-4160-a878-f868d4fb01d2';
const date = '2027-01-02T10:00:00Z';
Map<String, dynamic> reservationRow([String id = reservation]) => {
  'id': id,
  'businessId': branch,
  'branchId': branch,
  'availabilityId': branch,
  'guests': 2,
  'guestName': null,
  'status': 'confirmed',
  'createdAt': date,
};
final orderRow = {
  'id': order,
  'businessId': branch,
  'branchId': branch,
  'status': 'ready',
  'totalMinor': '12345',
  'currency': 'NGN',
  'createdAt': date,
};
final rideRow = {
  'id': ride,
  'status': 'requested',
  'amount_minor': '90000',
  'currency': 'NGN',
  'created_at': date,
};
final holdRow = {
  'id': hold,
  'paymentIntentId': payment,
  'kind': 'reservation',
  'status': 'confirmed',
  'quantity': 2,
  'expiresAt': date,
  'reservationId': reservation,
  'businessId': branch,
  'branchId': branch,
  'catalogueId': branch,
  'availabilityId': branch,
  'guestName': 'Fixture Guest',
  'createdAt': date,
};
final paymentRow = {
  'paymentIntentId': payment,
  'status': 'succeeded',
  'amountMinor': '12345',
  'currency': 'NGN',
  'createdAt': date,
  'verifiedAt': null,
  'events': [],
};
Map<String, dynamic> page(List<Object> items, {int? next}) => {
  'items': items,
  'nextOffset': next,
};

class FakeActivityApi implements AuthenticatedCustomerTransport {
  final calls = <String>[];
  final requests = <Map<String, dynamic>>[];
  final handlers = <String, FutureOr<Object?> Function()>{};
  @override
  Future<T> request<T>(
    String method,
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    final path = pathSegments.join('/');
    calls.add('$method $path');
    if (body != null) requests.add(body);
    final key = '$path:${queryParameters['offset'] ?? ''}';
    final callback = handlers[key] ?? handlers[path];
    if (callback == null) throw StateError('Unmocked request $key');
    return decode(await callback());
  }

  void defaults() {
    handlers.addAll({
      'customer/reservations:0': () => page([reservationRow()], next: 20),
      'customer/reservations:20': () => page([reservationRow()]),
      'customer/orders:0': () => page([orderRow]),
      'customer/paid-holds:0': () => page([holdRow]),
      'customer/rides:0': () => page([rideRow]),
      'customer/reservations/$reservation': () => reservationRow(),
      'customer/orders/$order': () => orderRow,
      'customer/orders/$order/payment-state': () => {
        'paymentIntentId': payment,
        'mode': 'simulated',
        'status': 'succeeded',
        'submitted': true,
        'delivery': true,
      },
      'customer/payments/$payment': () => paymentRow,
      'customer/rides/$ride': () => rideRow,
    });
  }
}

void main() {
  test('partial sections retain independently verified pages, retry, pagination and refresh', () async {
    final api = FakeActivityApi()..defaults();
    api.handlers['customer/rides:0'] = () => throw StateError('offline');
    final controller = CustomerActivityController(
      CustomerActivityRepository(api),
      () => 'owner',
    )..bind('owner');
    addTearDown(controller.dispose);
    await controller.refresh();
    expect(
      controller.sections[ActivityKind.reservation]!.items.single.id,
      reservation,
    );
    expect(
      controller.sections[ActivityKind.payment]!.items.single.status,
      'Payment status available in details',
    );
    expect(controller.sections[ActivityKind.ride]!.failed, isTrue);
    await controller.load(ActivityKind.reservation, more: true);
    expect(controller.sections[ActivityKind.reservation]!.items.length, 1);
    expect(controller.sections[ActivityKind.reservation]!.next, isNull);
    api.handlers['customer/rides:0'] = () => page([rideRow]);
    await controller.load(ActivityKind.ride);
    expect(
      controller.sections[ActivityKind.ride]!.items.single.status,
      'requested',
    );
    api.handlers['customer/reservations:0'] = () => page([]);
    await controller.refresh();
    expect(controller.sections[ActivityKind.reservation]!.items, isEmpty);
    expect(api.calls.every((call) => call.startsWith('GET ')), isTrue);
  });
  test('delayed previous-account page is discarded and detail never makes nested reads after account changes', () async {
    final api = FakeActivityApi()..defaults();
    var owner = 'first';
    final controller = CustomerActivityController(
      CustomerActivityRepository(api),
      () => owner,
    )..bind(owner);
    addTearDown(controller.dispose);
    final delayed = Completer<Object?>();
    api.handlers['customer/reservations:0'] = () => delayed.future;
    final old = controller.load(ActivityKind.reservation);
    owner = 'second';
    controller.bind(owner);
    api.handlers['customer/reservations:0'] = () => page([]);
    await controller.load(ActivityKind.reservation);
    delayed.complete(page([reservationRow()]));
    await old;
    expect(controller.sections[ActivityKind.reservation]!.items, isEmpty);
    final detail = Completer<Object?>();
    api.handlers['customer/orders/$order'] = () => detail.future;
    final oldDetail = controller.detail(ActivityKind.order, order, owner);
    owner = 'third';
    controller.bind(owner);
    detail.complete(orderRow);
    await expectLater(oldDetail, throwsStateError);
    expect(
      api.calls,
      isNot(contains('GET customer/orders/$order/payment-state')),
    );
  });
  test('payment requires verified timestamp; simulated order is never real payment', () async {
    final api = FakeActivityApi()..defaults();
    final repo = CustomerActivityRepository(api);
    final result = await repo.detail(
      ActivityKind.payment,
      payment,
      active: () => true,
    );
    expect(result.entry.status, 'Awaiting verified payment status');
    final item = await repo.detail(
      ActivityKind.order,
      order,
      active: () => true,
    );
    expect(item.simulated, isTrue);
    expect(item.delivery, isTrue);
    expect(
      CustomerActivityRepository.paymentLabel(
        item.payment!,
        simulated: item.simulated,
      ),
      'Simulation · no real charge',
    );
    api.handlers['customer/payments/$payment'] = () =>
        throw StateError('offline');
    final partial = await repo.detail(
      ActivityKind.order,
      order,
      active: () => true,
    );
    expect(partial.paymentUnavailable, isTrue);
    expect(partial.entry.status, 'ready');
  });
  test('verified status alone does not prove live capture; exact receipt and order link required', () async {
    final api = FakeActivityApi()..defaults();
    final repo = CustomerActivityRepository(api);
    final verified = '2099-01-01T12:01:00Z';
    api.handlers['customer/payments/$payment'] = () => {
      ...paymentRow,
      'createdAt': '2099-01-01T12:00:00Z',
      'verifiedAt': verified,
    };
    final raw = await repo.detail(
      ActivityKind.payment,
      payment,
      active: () => true,
    );
    expect(raw.entry.status, 'Payment reported; live payment not verified');
    Map<String, dynamic> receipt(String mode, {String amount = '12345'}) => {
      'id': payment,
      'amount_minor': amount,
      'currency': 'NGN',
      'verified_at': verified,
      'filename': 'receipt.txt',
      'contentType': 'text/plain',
      'content': 'Fixture receipt',
      'payment_mode': mode,
    };
    api.handlers['customer/payments/$payment/receipt'] = () => receipt('test');
    expect(
      (await repo.detail(
        ActivityKind.payment,
        payment,
        active: () => true,
      )).entry.status,
      'Test payment · no live charge',
    );
    api.handlers['customer/payments/$payment/receipt'] = () =>
        receipt('live', amount: '999');
    expect(
      (await repo.detail(
        ActivityKind.payment,
        payment,
        active: () => true,
      )).entry.status,
      'Payment reported; live payment not verified',
    );
    api.handlers['customer/payments/$payment/receipt'] = () => receipt('live');
    expect(
      (await repo.detail(
        ActivityKind.payment,
        payment,
        active: () => true,
      )).entry.status,
      'Verified payment',
    );
    api.handlers['customer/orders/$order/payment-state'] = () => {
      'paymentIntentId': payment,
      'mode': 'legacy',
      'status': 'failed',
      'submitted': false,
      'delivery': true,
    };
    final inconsistent = await repo.detail(
      ActivityKind.order,
      order,
      active: () => true,
    );
    expect(inconsistent.paymentUnavailable, isTrue);
    expect(inconsistent.payment, isNull);
    expect(inconsistent.delivery, isTrue);
  });

  testWidgets(
    'actual Activity route opens exact record, shows retry and real detail',
    (tester) async {
      final api = FakeActivityApi()..defaults();
      final controller = CustomerActivityController(
        CustomerActivityRepository(api),
        () => 'owner',
      );
      addTearDown(controller.dispose);
      await tester.pumpWidget(
        MaterialApp(home: CustomerActivityHub(controller: controller)),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Bookings'));
      await tester.pumpAndSettle();
      api.handlers['customer/reservations/$reservation'] = () =>
          throw StateError('offline');
      await tester.tap(
        find.byKey(const ValueKey('activity-reservation:$reservation')),
      );
      await tester.pumpAndSettle();
      expect(find.text('Could not load this record. Retry'), findsOneWidget);
      api.handlers['customer/reservations/$reservation'] = () =>
          reservationRow();
      await tester.tap(find.text('Could not load this record. Retry'));
      await tester.pumpAndSettle();
      expect(find.text(reservation), findsOneWidget);
      expect(
        api.calls
            .where((c) => c == 'GET customer/reservations/$reservation')
            .length,
        2,
      );
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );
  testWidgets(
    'direct contextual reservation support sends the exact owned reference only after tap',
    (tester) async {
      final api = FakeActivityApi()..defaults();
      api.handlers['customer/support'] = () => {
        'id': hold,
        'category': 'reservation',
        'resourceId': reservation,
        'subject': 'Booking help',
        'status': 'open',
        'createdAt': date,
        'updatedAt': date,
      };
      final controller = CustomerActivityController(
        CustomerActivityRepository(api),
        () => 'owner',
      )..bind('owner');
      final support = CustomerSupportController(CustomerSupportRepository(api))
        ..switchAccount('owner');
      addTearDown(controller.dispose);
      addTearDown(support.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: CustomerActivityDetail(
            controller: controller,
            kind: ActivityKind.reservation,
            id: reservation,
            owner: 'owner',
            support: support,
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(api.requests, isEmpty);
      await tester.tap(find.text('Get help with this record'));
      await tester.pumpAndSettle();
      await tester.enterText(find.byType(TextField).first, 'Booking help');
      await tester.enterText(
        find.byType(TextField).last,
        'Please check my reservation',
      );
      await tester.ensureVisible(find.text('Send request'));
      await tester.tap(find.text('Send request'));
      await tester.pumpAndSettle();
      expect(api.requests.single['resourceId'], reservation);
      expect(api.requests.single['category'], 'reservation');
      expect(find.text('Your support request was submitted.'), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );
}

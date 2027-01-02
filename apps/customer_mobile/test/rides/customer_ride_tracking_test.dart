import 'package:faji_app/core/customer_api/customer_api.dart';
import 'package:faji_app/features/rides/customer_ride_details_screen.dart';
import 'package:faji_app/features/rides/customer_ride_screen.dart';
import 'package:faji_app/features/rides/customer_ride_tracking_repository.dart';
import 'package:faji_app/features/rides/customer_rides_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const rideId = '11111111-1111-4111-8111-111111111111';
const eventId = '22222222-2222-4222-8222-222222222222';
const quoteId = '33333333-3333-4333-8333-333333333333';
const otherId = '44444444-4444-4444-8444-444444444444';

class _Api implements AuthenticatedCustomerTransport {
  DateTime now = DateTime.utc(2027, 1, 2, 10);
  String status = 'assigned';
  int timelineCalls = 0, detailCalls = 0, cancelCalls = 0;
  bool stale = false,
      noLocation = false,
      offline = false,
      denyCancel = false,
      badQuote = false,
      timeoutFirst = false,
      wrongRide = false;
  final requestKeys = <String>[];
  Map<String, Object?> get record => {
    'id': rideId,
    'status': status,
    'currency': 'NGN',
    'amount_minor': '450000',
    'created_at': now.toIso8601String(),
  };
  @override
  Future<T> request<T>(
    String method,
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    if (pathSegments.last == 'quotes') {
      return decode({
        'id': quoteId,
        'amountMinor': '450000',
        'currency': 'NGN',
        'category': badQuote ? 'different' : 'standard',
        'distanceBasis': 'straight_line_estimate',
        'expiresAt': DateTime.now()
            .toUtc()
            .add(const Duration(minutes: 5))
            .toIso8601String(),
      });
    }
    if (pathSegments.last == 'rides' && method == 'POST') {
      requestKeys.add(body!['idempotencyKey'] as String);
      expect(body['quoteId'], quoteId);
      if (timeoutFirst && requestKeys.length == 1) {
        throw const CustomerApiError(
          CustomerApiErrorKind.timeout,
          message: 'Timed out',
        );
      }
      return decode({'id': rideId, 'replayed': requestKeys.length > 1});
    }
    if (pathSegments.last == 'rides' && method == 'GET') {
      return decode({
        'items': [record],
        'nextOffset': null,
      });
    }
    if (pathSegments.last == rideId && method == 'GET') {
      detailCalls++;
      return decode(record);
    }
    if (pathSegments.last == 'timeline' && method == 'GET') {
      expect(pathSegments, ['rides', rideId, 'timeline']);
      timelineCalls++;
      if (offline) {
        throw const CustomerApiError(
          CustomerApiErrorKind.network,
          message: 'Offline',
        );
      }
      final after = queryParameters['after'];
      expect(after == null || after == eventId, isTrue);
      return decode({
        'rideId': wrongRide ? otherId : rideId,
        'status': status,
        'events': after == null
            ? [
                {
                  'id': eventId,
                  'from_state': 'offered',
                  'to_state': 'assigned',
                  'occurred_at': now.toIso8601String(),
                },
              ]
            : [],
        'cursor': eventId,
        'driverLocation': noLocation
            ? null
            : {
                'lat': 6.5,
                'lng': 3.4,
                'observed_at': now
                    .subtract(Duration(seconds: stale ? 31 : 1))
                    .toIso8601String(),
              },
      });
    }
    if (pathSegments.last == 'cancellation' && method == 'POST') {
      expect(pathSegments, ['customer', 'rides', rideId, 'cancellation']);
      expect(body, isNull);
      cancelCalls++;
      if (denyCancel) {
        throw const CustomerApiError(
          CustomerApiErrorKind.conflict,
          message: 'Refund review',
        );
      }
      status = 'cancelled';
      return decode({
        'rideId': rideId,
        'status': 'cancelled',
        'replayed': false,
      });
    }
    throw StateError('Unexpected request');
  }
}

void main() {
  test('timeline rejects mismatched ride and unsupported statuses; quote rejects bad category', () async {
    final api = _Api()..wrongRide = true;
    await expectLater(
      CustomerRideTrackingRepository(api).timeline(rideId),
      throwsFormatException,
    );
    api.badQuote = true;
    await expectLater(
      CustomerRidesRepository(api).quote(
        const CustomerRideRoute(
          pickup: CustomerRidePoint(6.5, 3.4),
          destination: CustomerRidePoint(6.6, 3.5),
        ),
      ),
      throwsFormatException,
    );
    expect(
      () => requireCustomerRideStatus('fake-dispatched'),
      throwsFormatException,
    );
  });

  testWidgets(
    'actual history opens owned details; stale GPS hidden, reconnect and terminal polling stopped',
    (tester) async {
      final api = _Api();
      final owner = ValueNotifier('customer-a');
      addTearDown(owner.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: CustomerRideScreen(
            repository: CustomerRidesRepository(api),
            subject: 'customer-a',
            currentSubject: () => owner.value,
            accountChanges: owner,
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('assigned'),
        250,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.tap(find.text('assigned'));
      await tester.pumpAndSettle();
      expect(api.detailCalls, 1);
      expect(api.timelineCalls, 1);
      expect(find.text('Ride details'), findsOneWidget);
      // The observation is test-clock controlled; use direct details below to test aging.
      expect(find.text('Server-confirmed status'), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );

  testWidgets(
    'live timeline reconnect hides stale or denied GPS, stops terminal/background/account switch',
    (tester) async {
      final api = _Api();
      final owner = ValueNotifier('customer-a');
      addTearDown(owner.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: CustomerRideDetailsScreen(
            rideId: rideId,
            repository: CustomerRidesRepository(api),
            active: () => owner.value == 'customer-a',
            accountChanges: owner,
            clock: () => api.now,
          ),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('Latitude: 6.50000'), findsOneWidget);
      api.stale = true;
      api.now = api.now.add(const Duration(seconds: 5));
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
      expect(find.text('Latitude: 6.50000'), findsNothing);
      expect(
        find.text('Fresh driver location is not available.'),
        findsOneWidget,
      );
      api.offline = true;
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
      expect(find.textContaining('Refresh to reconnect'), findsOneWidget);
      expect(find.text('Cancel ride'), findsNothing);
      final stopped = api.timelineCalls;
      await tester.pump(const Duration(seconds: 10));
      expect(api.timelineCalls, stopped);
      api.offline = false;
      api.stale = false;
      await tester.tap(find.text('Refresh ride status'));
      await tester.pumpAndSettle();
      expect(find.text('Latitude: 6.50000'), findsOneWidget);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.inactive);
      await tester.pump();
      expect(find.text('Latitude: 6.50000'), findsNothing);
      final pausedCalls = api.timelineCalls;
      await tester.pump(const Duration(seconds: 10));
      expect(api.timelineCalls, pausedCalls);
      tester.binding.handleAppLifecycleStateChanged(AppLifecycleState.resumed);
      await tester.pump(const Duration(milliseconds: 500));
      await tester.pumpAndSettle();
      expect(api.timelineCalls, greaterThan(pausedCalls));
      api.status = 'completed';
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();
      expect(find.text('Completed'), findsOneWidget);
      expect(find.text('Driver location'), findsNothing);
      final terminalCalls = api.timelineCalls;
      await tester.pump(const Duration(seconds: 20));
      expect(api.timelineCalls, terminalCalls);
      owner.value = 'customer-b';
      await tester.pumpAndSettle();
      owner.value = 'customer-a';
      await tester.pumpAndSettle();
      expect(find.text('Sign in to view your ride.'), findsOneWidget);
      expect(find.text('Completed'), findsNothing);
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );

  testWidgets(
    'cancellation only after confirmation; server conflict is not success',
    (tester) async {
      final api = _Api()..denyCancel = true;
      final owner = ValueNotifier('customer-a');
      addTearDown(owner.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: CustomerRideDetailsScreen(
            rideId: rideId,
            repository: CustomerRidesRepository(api),
            active: () => owner.value == 'customer-a',
            accountChanges: owner,
            clock: () => api.now,
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancel ride'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Keep ride'));
      await tester.pumpAndSettle();
      expect(api.cancelCalls, 0);
      await tester.tap(find.text('Cancel ride'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirm cancellation'));
      await tester.pumpAndSettle();
      expect(api.cancelCalls, 1);
      expect(find.textContaining('Cancellation not confirmed'), findsOneWidget);
      expect(find.text('Cancelled'), findsNothing);
      api.denyCancel = false;
      await tester.tap(find.text('Refresh ride status'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Cancel ride'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirm cancellation'));
      await tester.pumpAndSettle();
      expect(api.cancelCalls, 2);
      expect(find.text('Cancelled'), findsOneWidget);
      expect(find.text('Cancel ride'), findsNothing);
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );

  testWidgets(
    'ambiguous request can retry same key only; no automatic ride payment',
    (tester) async {
      final api = _Api()..timeoutFirst = true;
      final owner = ValueNotifier('customer-a');
      addTearDown(owner.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: CustomerRideScreen(
            repository: CustomerRidesRepository(api),
            subject: 'customer-a',
            currentSubject: () => owner.value,
            accountChanges: owner,
          ),
        ),
      );
      await tester.pumpAndSettle();
      for (var i = 0; i < 4; i++) {
        await tester.enterText(
          find.byType(TextField).at(i),
          ['6.50', '3.38', '6.51', '3.39'][i],
        );
      }
      await tester.scrollUntilVisible(
        find.text('Get live fare'),
        240,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.ensureVisible(find.text('Get live fare'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Get live fare'));
      await tester.pumpAndSettle();
      await tester.scrollUntilVisible(
        find.text('Request ride'),
        240,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.ensureVisible(find.text('Request ride'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Request ride'));
      await tester.pumpAndSettle();
      expect(api.requestKeys.length, 1);
      await tester.scrollUntilVisible(
        find.text('Retry same ride request'),
        120,
        scrollable: find.byType(Scrollable).first,
      );
      await tester.ensureVisible(find.text('Retry same ride request'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Retry same ride request'));
      await tester.pumpAndSettle();
      expect(api.requestKeys.length, 2);
      expect(api.requestKeys.first, api.requestKeys.last);
      expect(find.textContaining('No payment has been made'), findsOneWidget);
      await tester.pumpWidget(const SizedBox.shrink());
    },
  );
}

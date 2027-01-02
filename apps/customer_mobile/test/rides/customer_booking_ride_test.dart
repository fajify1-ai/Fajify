import 'package:faji_app/core/customer_api/customer_api.dart';
import 'package:faji_app/features/rides/customer_booking_ride_repository.dart';
import 'package:faji_app/features/rides/customer_booking_ride_screen.dart';
import 'package:faji_app/features/rides/customer_rides_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const booking = '11111111-1111-4111-8111-111111111111';
const ride = '22222222-2222-4222-8222-222222222222';
const link = '33333333-3333-4333-8333-333333333333';

class _Api implements AuthenticatedCustomerTransport {
  final keys = <String?>[];
  bool mismatch = false;
  @override
  Future<T> request<T>(
    String method,
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    if (method == 'GET') {
      if (pathSegments.last == 'rides') {
        return decode({
          'items': [
            {
              'id': ride,
              'status': 'requested',
              'currency': 'NGN',
              'amount_minor': '10000',
              'created_at': '2027-01-01T00:00:00Z',
            },
          ],
          'nextOffset': null,
        });
      }
      return decode({'items': [], 'nextOffset': null});
    }
    expect(method, 'POST');
    keys.add(requestKey);
    if (keys.length == 1) {
      throw const CustomerApiError(
        CustomerApiErrorKind.timeout,
        message: 'Timed out',
      );
    }
    return decode({
      'id': link,
      'reservationId': mismatch ? ride : booking,
      'rideId': ride,
      'status': 'active',
      'createdAt': '2027-01-01T00:00:00Z',
      'cancelledAt': null,
    });
  }
}

void main() {
  test('repository rejects no consent and fixture IDs before a request', () {
    final api = _Api();
    final repository = CustomerBookingRideRepository(api);
    expect(
      () => repository.bind(
        reservationId: booking,
        rideId: ride,
        requestKey: 'safe_key_1',
        consent: false,
      ),
      throwsArgumentError,
    );
    expect(
      () => repository.bind(
        reservationId: 'demo-booking',
        rideId: ride,
        requestKey: 'safe_key_1',
        consent: true,
      ),
      throwsArgumentError,
    );
    expect(api.keys, isEmpty);
  });
  test('mismatched server association cannot be accepted', () async {
    final api = _Api()..mismatch = true;
    api.keys.add('earlier_key');
    final repository = CustomerBookingRideRepository(api);
    await expectLater(
      repository.bind(
        reservationId: booking,
        rideId: ride,
        requestKey: 'safe_key_1',
        consent: true,
      ),
      throwsFormatException,
    );
  });
  testWidgets(
    'failed link keeps same key for explicit retry; account change hides data',
    (tester) async {
      final api = _Api();
      final owner = ValueNotifier('customer-a');
      addTearDown(owner.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: CustomerBookingRideScreen(
            reservationId: booking,
            mayLink: true,
            links: CustomerBookingRideRepository(api),
            rides: CustomerRidesRepository(api),
            active: () => owner.value == 'customer-a',
            accountChanges: owner,
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Link ride'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirm link'));
      await tester.pumpAndSettle();
      expect(find.textContaining('Link not confirmed'), findsOneWidget);
      expect(find.text('Linked'), findsNothing);
      await tester.tap(find.text('Link ride'));
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirm link'));
      await tester.pumpAndSettle();
      expect(api.keys.length, 2);
      expect(api.keys.first, api.keys.last);
      expect(find.text('Linked'), findsOneWidget);
      owner.value = 'customer-b';
      await tester.pumpAndSettle();
      expect(find.text('Linked'), findsNothing);
      expect(find.text('Sign in to view this booking.'), findsOneWidget);
      owner.value = 'customer-a';
      await tester.pumpAndSettle();
      expect(find.text('Linked'), findsNothing);
      expect(find.text('Sign in to view this booking.'), findsOneWidget);
    },
  );
  testWidgets(
    'account switch while consent dialog is open sends no association',
    (tester) async {
      final api = _Api();
      final owner = ValueNotifier('customer-a');
      addTearDown(owner.dispose);
      await tester.pumpWidget(
        MaterialApp(
          home: CustomerBookingRideScreen(
            reservationId: booking,
            mayLink: true,
            links: CustomerBookingRideRepository(api),
            rides: CustomerRidesRepository(api),
            active: () => owner.value == 'customer-a',
            accountChanges: owner,
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.tap(find.text('Link ride'));
      await tester.pumpAndSettle();
      owner.value = 'customer-b';
      await tester.pumpAndSettle();
      await tester.tap(find.text('Confirm link'));
      await tester.pumpAndSettle();
      expect(api.keys, isEmpty);
      expect(find.text('Sign in to view this booking.'), findsOneWidget);
    },
  );
}

import 'package:faji_app/core/customer_api/customer_api.dart';
import 'package:faji_app/features/rides/customer_rides_repository.dart';
import 'package:faji_app/features/rides/customer_ride_screen.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const id = '11111111-1111-4111-8111-111111111111';
class _RideApi implements AuthenticatedCustomerTransport {
  final requests = <Map<String, dynamic>?>[];
  bool requested = false;
  @override
  Future<T> request<T>(String method, List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    requests.add(body);
    if (pathSegments.last == 'quotes') {
      expect(body?['category'], 'standard');
      return decode({'id': id, 'amountMinor': '450000', 'currency': 'NGN',
        'expiresAt': DateTime.now().toUtc().add(const Duration(minutes: 5)).toIso8601String(),
        'distanceBasis': 'straight_line_estimate', 'category': 'standard'});
    }
    if (method == 'POST') {
      requested = true;
      expect(body?['quoteId'], id);
      expect((body?['idempotencyKey'] as String).length, greaterThanOrEqualTo(16));
      expect(body?.containsKey('requestKey'), isFalse);
      return decode({'id': id, 'replayed': false});
    }
    return decode({'items': [], 'nextOffset': null});
  }
}
void main() {
  testWidgets('native ride quote is separate from an explicit ride request', (tester) async {
    final api = _RideApi();
    final owner = ValueNotifier<String?>('customer-a');
    addTearDown(owner.dispose);
    await tester.pumpWidget(MaterialApp(home: CustomerRideScreen(
      repository: CustomerRidesRepository(api), subject: 'customer-a',
      currentSubject: () => owner.value, accountChanges: owner,
    )));
    await tester.pumpAndSettle();
    for (var i = 0; i < 4; i++) {
      await tester.enterText(find.byType(TextField).at(i), ['6.50', '3.38', '6.51', '3.39'][i]);
    }
    await tester.scrollUntilVisible(find.text('Get live fare'), 240, scrollable: find.byType(Scrollable).first);
    await tester.ensureVisible(find.text('Get live fare'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Get live fare'));
    await tester.pumpAndSettle();
    expect(api.requested, isFalse);
    await tester.scrollUntilVisible(find.text('Request ride'), 240, scrollable: find.byType(Scrollable).first);
    await tester.ensureVisible(find.text('Request ride'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Request ride'));
    await tester.pumpAndSettle();
    expect(api.requested, isTrue);
    owner.value = 'customer-b';
    await tester.pumpAndSettle();
    expect(find.text('Request ride'), findsNothing);
  });
}

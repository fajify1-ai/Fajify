import 'package:faji_app/core/customer_api/customer_api.dart';
import 'package:faji_app/features/customer_app_services.dart';
import 'package:faji_app/features/customer_transactions_screens.dart';
import 'package:faji_app/features/orders/application/orders_controller.dart';
import 'package:faji_app/features/orders/data/orders_repository.dart';
import 'package:faji_app/features/plans/application/planning_preferences.dart';
import 'package:faji_app/features/plans/data/repositories/planning_repository.dart';
import 'package:faji_app/features/plans/presentation/screens/customer_plan_booking_review.dart';
import 'package:faji_app/features/plans/presentation/screens/customer_recommendation_card.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const planId = '11111111-1111-4111-8111-111111111111';
const offeringId = '22222222-2222-4222-8222-222222222222';
const businessId = '33333333-3333-4333-8333-333333333333';
const branchId = '44444444-4444-4444-8444-444444444444';
const slotId = '55555555-5555-4555-8555-555555555555';
const holdId = '66666666-6666-4666-8666-666666666666';
const intentId = '77777777-7777-4777-8777-777777777777';

Map<String, dynamic> planJson({int revision = 3}) => {
  'id': planId,
  'revision': revision,
  'status': 'draft',
  'occasion': 'Dinner',
  'budgetMinor': '300000',
  'currency': 'NGN',
  'guests': 3,
  'startsAfter': '2099-01-01T16:00:00Z',
  'startsBefore': '2099-01-01T21:00:00Z',
  'location': 'Lagos',
  'categories': ['service'],
  'attributes': <String>[],
};
Map<String, dynamic> recommendationJson({
  String method = 'paid_hold',
  String amount = '180000',
  String category = 'service',
}) => {
  'id': offeringId,
  'availabilityId': slotId,
  'businessId': businessId,
  'branchId': branchId,
  'name': 'Dinner test',
  'category': category,
  'startsAt': '2099-01-01T18:00:00Z',
  'totalMinor': amount,
  'currency': 'NGN',
  'score': 90,
  'reasons': ['Matches time'],
  'bookingStatus': 'revalidation_required',
  'bookingMethod': method,
};
PlanBookingSelection selection({
  String method = 'paid_hold',
  String amount = '180000',
  String category = 'service',
}) => PlanBookingSelection(
  SavedCustomerPlan.fromJson(planJson()),
  PlanRecommendation.fromJson(
    recommendationJson(method: method, amount: amount, category: category),
  ),
);

class _Transport implements AuthenticatedCustomerTransport {
  Map<String, dynamic> plan = planJson();
  Map<String, dynamic> item = recommendationJson();
  Map<String, dynamic> hold = {
    'id': holdId,
    'paymentIntentId': intentId,
    'catalogueId': offeringId,
    'availabilityId': slotId,
    'amountMinor': '180000',
    'currency': 'NGN',
    'quantity': 3,
    'status': 'held',
    'expiresAt': '2099-01-01T17:00:00Z',
  };
  final calls = <String>[];
  final bodies = <Map<String, dynamic>>[];
  bool failFirstWrite = false;

  @override
  Future<T> request<T>(
    String method,
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    calls.add('$method ${pathSegments.join('/')}');
    if (method == 'POST' && pathSegments.length == 1) {
      return decode(plan);
    }
    if (method == 'POST') {
      expect(pathSegments, ['plans', planId, 'booking-holds']);
      expect(requestKey, body!['requestKey']);
      bodies.add(Map.of(body));
      if (failFirstWrite && bodies.length == 1) {
        throw const CustomerApiError(
          CustomerApiErrorKind.timeout,
          message: 'Timeout',
        );
      }
      return decode(hold);
    }
    return decode(
      pathSegments.last == 'recommendations'
          ? {
              'items': [item],
              'evaluatedAt': '2099-01-01T15:00:00Z',
              'alternatives': [],
            }
          : plan,
    );
  }
}

Future<void> _openReview(
  WidgetTester tester,
  _Transport transport,
  PlanBookingSelection selected,
  ValueNotifier<String?> owner,
) async {
  await tester.pumpWidget(
    MaterialApp(
      home: Builder(
        builder: (context) => Scaffold(
          body: ListView(
            children: [
              CustomerRecommendationCard(
                item: selected.item,
                onReview: (item) {
                  Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => CustomerPlanBookingReview(
                        selection: PlanBookingSelection(selected.plan, item),
                        repository: CustomerPlanningRepository(transport),
                        subject: 'owner',
                        currentSubject: () => owner.value,
                        accountChanges: owner,
                      ),
                    ),
                  );
                },
              ),
            ],
          ),
        ),
      ),
    ),
  );
  await tester.ensureVisible(find.text('Review booking'));
  await tester.tap(find.text('Review booking'));
  await tester.pumpAndSettle();
}

class _UnusedOrders implements CustomerOrdersRepository {
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

class _Services implements CustomerAppServices {
  _Services(_Transport transport)
    : planning = CustomerPlanningRepository(transport);
  @override
  final CustomerPlanningRepository planning;
  @override
  final orders = OrdersController(_UnusedOrders());
  @override
  String? subject = 'owner';
  @override
  void dispose() => orders.dispose();
  @override
  dynamic noSuchMethod(Invocation invocation) => super.noSuchMethod(invocation);
}

void main() {
  testWidgets(
    'fresh and saved server plan entrypoints open exact review with saved plan identity',
    (tester) async {
      for (final fresh in [true, false]) {
        final transport = _Transport();
        final services = _Services(transport);
        await tester.pumpWidget(
          CustomerServicesScope(
            services: services,
            child: MaterialApp(
              home: fresh
                  ? CustomerPlanRecommendationsScreen(
                      preferences: PlanningPreferences(
                        occasion: 'Dinner',
                        budgetMinor: BigInt.from(300000),
                        currency: 'NGN',
                        guests: 3,
                        startsAfter: DateTime.utc(2099, 1, 1, 16),
                        startsBefore: DateTime.utc(2099, 1, 1, 21),
                      ),
                    )
                  : const CustomerExistingPlanRecommendationsScreen(
                      planId: planId,
                    ),
            ),
          ),
        );
        await tester.pumpAndSettle();
        expect(
          transport.calls.first,
          fresh ? 'POST plans' : 'GET plans/$planId',
        );
        await tester.scrollUntilVisible(find.text('Review booking'), 240);
        await tester.ensureVisible(find.text('Review booking'));
        await tester.pumpAndSettle();
        await tester.tap(find.text('Review booking').hitTestable());
        await tester.pumpAndSettle();
        final screen = tester.widget<CustomerPlanBookingReview>(
          find.byType(CustomerPlanBookingReview),
        );
        expect(screen.selection.plan.id, planId);
        expect(screen.selection.plan.revision, 3);
        expect(screen.selection.plan.guests, 3);
        expect(screen.selection.item.availabilityId, slotId);
        expect(screen.selection.item.totalMinor, BigInt.from(180000));
        expect(transport.bodies, isEmpty);
        await tester.pumpWidget(const SizedBox());
        services.dispose();
      }
    },
  );

  test('IDs, method, range and exact integer money are validated', () {
    expect(selection().supportsHold, isTrue);
    expect(
      selection(method: 'free_reservation', amount: '0').supportsHold,
      isFalse,
    );
    expect(
      selection(method: 'ticket', category: 'event').supportsHold,
      isFalse,
    );
    expect(selection(amount: '9223372036854775808').supportsHold, isFalse);
    expect(selection(category: 'package').supportsHold, isTrue);
    expect(
      selection().matchesPlan(
        SavedCustomerPlan.fromJson(planJson(revision: 4)),
      ),
      isFalse,
    );
    expect(
      selection().matchesRecommendation(
        PlanRecommendation.fromJson(recommendationJson(amount: '180001')),
      ),
      isFalse,
    );
  });

  testWidgets(
    'recommendation review preserves exact selection, revalidates and retries the same hold request',
    (tester) async {
      final transport = _Transport()..failFirstWrite = true;
      final owner = ValueNotifier<String?>('owner');
      await _openReview(tester, transport, selection(), owner);
      expect(find.text('3 guests'), findsOneWidget);
      await tester.enterText(find.byType(TextField), '  Guest Name  ');
      await tester.ensureVisible(find.text('Request temporary hold'));
      await tester.tap(find.text('Request temporary hold'));
      await tester.pumpAndSettle();
      expect(transport.calls, [
        'GET plans/$planId',
        'GET plans/$planId/recommendations',
        'POST plans/$planId/booking-holds',
      ]);
      expect(transport.bodies.single, {
        'revision': 3,
        'availabilityId': slotId,
        'expectedTotalMinor': '180000',
        'guestName': 'Guest Name',
        'requestKey': isA<String>(),
      });
      await tester.tap(find.text('Retry same hold'));
      await tester.pumpAndSettle();
      expect(transport.bodies[1], transport.bodies[0]);
      expect(transport.calls.length, 4);
      expect(find.text('Server hold status: held'), findsOneWidget);
      expect(find.textContaining('not a completed booking'), findsOneWidget);
      owner.value = 'other';
      await tester.pumpAndSettle();
      expect(find.text('Sign in to review your booking.'), findsOneWidget);
      expect(find.text('Server hold status: held'), findsNothing);
      await tester.pumpWidget(const SizedBox());
      owner.dispose();
    },
  );

  testWidgets('price or plan revision change stops before POST', (
    tester,
  ) async {
    final transport = _Transport()..item = recommendationJson(amount: '190000');
    final owner = ValueNotifier<String?>('owner');
    await _openReview(tester, transport, selection(), owner);
    await tester.enterText(find.byType(TextField), 'Guest');
    await tester.ensureVisible(find.text('Request temporary hold'));
    await tester.tap(find.text('Request temporary hold'));
    await tester.pumpAndSettle();
    expect(transport.bodies, isEmpty);
    expect(
      find.textContaining('price or availability has changed'),
      findsOneWidget,
    );
    await tester.pumpWidget(const SizedBox());
    owner.dispose();
  });

  testWidgets(
    'ticket and free selection retain slot and do not submit unsupported contract',
    (tester) async {
      final transport = _Transport();
      final owner = ValueNotifier<String?>('owner');
      for (final selected in [
        selection(method: 'ticket', category: 'event'),
        selection(method: 'free_reservation', amount: '0'),
      ]) {
        await _openReview(tester, transport, selected, owner);
        expect(find.text('3 guests'), findsOneWidget);
        expect(
          find.text('Exact booking is not available for this option'),
          findsOneWidget,
        );
        expect(find.text('Request temporary hold'), findsNothing);
        await tester.pumpWidget(const SizedBox());
      }
      expect(transport.calls, isEmpty);
      owner.dispose();
    },
  );

  test('mismatched hold response is never accepted', () async {
    final transport = _Transport()..hold['quantity'] = 4;
    await expectLater(
      CustomerPlanningRepository(transport).createBookingHold(
        selection(),
        guestName: 'Guest',
        requestKey: 'request-123',
      ),
      throwsFormatException,
    );
  });
}

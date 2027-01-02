import 'dart:async';

import 'package:faji_app/features/cart/application/cart_controller.dart';
import 'package:faji_app/features/cart/data/cart_models.dart';
import 'package:faji_app/features/cart/data/cart_repository.dart';
import 'package:faji_app/features/cart/data/customer_api_transport.dart';
import 'package:faji_app/features/orders/application/orders_controller.dart';
import 'package:faji_app/features/payments/application/payment_controller.dart';
import 'package:faji_app/features/payments/data/customer_payments_repository.dart';
import 'package:faji_app/features/payments/presentation/customer_live_checkout_screen.dart';
import 'package:faji_app/features/orders/presentation/customer_order_tracking_screen.dart';
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/orders/data/order_models.dart';
import 'package:faji_app/features/orders/data/orders_repository.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:flutter/material.dart';
import 'package:faji_app/features/customer_activity_screens.dart';

const branch = '2f1a9e8c-62c3-4dd2-9874-0fdc50123456';
const business = '3f1a9e8c-62c3-4dd2-9874-0fdc50123456';
const product = '4f1a9e8c-62c3-4dd2-9874-0fdc50123456';
const orderId = '5f1a9e8c-62c3-4dd2-9874-0fdc50123456';

Map<String, dynamic> quote(String id, {String price = '125'}) => {
  'id': id,
  'name': 'Tea',
  'branch_id': branch,
  'branch_name': 'Central',
  'business_name': 'Cafe',
  'media': <dynamic>[],
  'price_minor': price,
  'currency': 'NGN',
};
Map<String, dynamic> cartJson({
  int revision = 0,
  List<dynamic>? items,
  List<dynamic>? quotes,
  bool checkoutEnabled = false,
}) => {
  'revision': revision,
  'items': items ?? <dynamic>[],
  'quotes': quotes ?? <dynamic>[],
  'checkoutEnabled': checkoutEnabled,
};
Map<String, dynamic> orderJson({String status = 'placed'}) => {
  'id': orderId,
  'businessId': business,
  'branchId': branch,
  'status': status,
  'totalMinor': '250',
  'currency': 'NGN',
  'createdAt': '2026-12-11T10:00:00.000Z',
  'items': [
    {'catalogueId': product, 'quantity': 2, 'unitPriceMinor': '125'},
  ],
};

class FakeTransport implements CustomerApiTransport {
  final calls =
      <
        ({
          String method,
          String path,
          Map<String, dynamic>? body,
          String subject,
        })
      >[];
  Future<Map<String, dynamic>> Function(
    String method,
    String path,
    Map<String, dynamic>? body,
  )?
  respond;
  @override
  Future<Map<String, dynamic>> send({
    required String expectedSubject,
    required String method,
    required String path,
    Map<String, dynamic>? body,
  }) async {
    calls.add((
      method: method,
      path: path,
      body: body,
      subject: expectedSubject,
    ));
    return await respond?.call(method, path, body) ?? {};
  }
}

class FakeCartRepository implements CustomerCartRepository {
  CustomerCart current = CustomerCart.fromJson(cartJson());
  CustomerApiException? nextError;
  int saves = 0;
  @override
  Future<CustomerCart> load(String subject) async => current;
  @override
  Future<CustomerCart> save(
    String subject, {
    required int revision,
    required List<CartLine> items,
  }) async {
    saves++;
    final error = nextError;
    nextError = null;
    if (error != null) throw error;
    current = CustomerCart(
      revision: revision + 1,
      items: List.of(items),
      quotes: current.quotes,
      checkoutEnabled: false,
    );
    return current;
  }
}

class FakeOrdersRepository implements CustomerOrdersRepository {
  int createCount = 0;
  int detailCalls = 0;
  String detailStatus = 'placed';
  Completer<CustomerOrderDetail>? pending;
  CreateOrderRequest? lastRequest;
  @override
  Future<CustomerOrderDetail> create(
    String subject,
    CreateOrderRequest request,
  ) {
    createCount++;
    lastRequest = request;
    return pending?.future ??
        Future.value(CustomerOrderDetail.fromJson(orderJson()));
  }

  @override
  Future<CustomerOrderPage> history(
    String subject, {
    int limit = 20,
    int offset = 0,
  }) async => const CustomerOrderPage(items: [], nextOffset: null);
  @override
  Future<CustomerOrderDetail> detail(String subject, String id) async {
    expect(id, orderId);
    detailCalls++;
    return CustomerOrderDetail.fromJson(orderJson(status: detailStatus));
  }
  @override
  Future<CustomerOrderDetail> cancel(String subject, String id) async =>
      CustomerOrderDetail.fromJson(orderJson(status: 'cancelled'));
}

void main() {
  test('live checkout route validates the branch without accepting a price', () {
    expect(CustomerDestination.validateArguments(
      CustomerDestination.checkout,
      const CustomerLiveCheckoutDestination(branchId: branch),
    ), isTrue);
    expect(CustomerDestination.validateArguments(
      CustomerDestination.checkout,
      const CustomerLiveCheckoutDestination(branchId: 'demo-venue'),
    ), isFalse);
  });

  testWidgets('real checkout reviews branch quote and never trusts simulated payment', (
    tester,
  ) async {
    final cartRepo = FakeCartRepository()
      ..current = CustomerCart.fromJson(cartJson(
        revision: 1,
        items: [{'catalogueId': product, 'quantity': 2}],
        quotes: [quote(product)],
        checkoutEnabled: true,
      ));
    final orderRepo = FakeOrdersRepository();
    final api = _CheckoutPaymentTransport();
    final cart = CartController(cartRepo);
    final orders = OrdersController(orderRepo);
    final payments = PaymentController(CustomerPaymentsRepository(
      request: api.request, accountIdentity: () async => 'account-a',
    ));
    addTearDown(cart.dispose);
    addTearDown(orders.dispose);
    addTearDown(payments.dispose);
    await cart.load('account-a');
    await orders.loadHistory('account-a');
    await tester.pumpWidget(MaterialApp(home: CustomerLiveCheckoutScreen(
      cart: cart, orders: orders, payments: payments,
      subject: 'account-a', branchId: branch,
    )));
    await tester.pumpAndSettle();
    expect(find.text('Tea'), findsOneWidget);
    expect(find.text('NGN 2.50'), findsOneWidget);
    expect(orderRepo.createCount, 0);
    await tester.scrollUntilVisible(find.text('Place order'), 200, scrollable: find.byType(Scrollable).first);
    await tester.ensureVisible(find.text('Place order'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Place order'));
    await tester.pumpAndSettle();
    expect(orderRepo.createCount, 1);
    expect(orderRepo.lastRequest!.items.single.expectedPriceMinor, '125');
    expect(orderRepo.lastRequest!.cartRevision, 1);
    expect(find.text('Order recorded'), findsOneWidget);
    expect(find.text('No verified payment'), findsOneWidget);
    expect(api.methods, ['GET']);
    await tester.ensureVisible(find.text('Prepare payment intent'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Prepare payment intent'));
    await tester.pumpAndSettle();
    expect(api.methods, ['GET', 'POST', 'GET', 'GET', 'GET']);
    expect(find.text('Simulated payment status; no money was moved.'), findsOneWidget);
    await tester.ensureVisible(find.text('Refresh payment status'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Refresh payment status'));
    await tester.pumpAndSettle();
    expect(api.methods, ['GET', 'POST', 'GET', 'GET', 'GET', 'GET', 'GET', 'GET']);
    expect(find.text('Simulated payment status; no money was moved.'), findsOneWidget);
    expect(find.text('Payment verified by server'), findsNothing);
    api.simulated = false;
    await tester.ensureVisible(find.text('Refresh payment status'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Refresh payment status'));
    await tester.pumpAndSettle();
    expect(find.text('Payment verified by server'), findsOneWidget);
    cart.clearAccount();
    orders.clearAccount();
    await tester.pumpAndSettle();
    expect(find.text('Sign in to review your checkout.'), findsOneWidget);
    expect(find.text('Payment verified by server'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  test('tracking destination accepts only a real typed order ID', () {
    expect(CustomerDestination.validateArguments(
      CustomerDestination.orderTracking,
      const CustomerOrderTrackingDestination(orderId: orderId),
    ), isTrue);
    expect(CustomerDestination.validateArguments(
      CustomerDestination.orderTracking,
      const CustomerOrderTrackingDestination(orderId: 'demo-order'),
    ), isFalse);
    expect(CustomerDestination.validateArguments(
      CustomerDestination.orderTracking, {'orderId': orderId},
    ), isFalse);
  });

  testWidgets('order tracking changes only when the server status changes', (
    tester,
  ) async {
    final repository = FakeOrdersRepository()..detailStatus = 'preparing';
    final controller = OrdersController(repository);
    addTearDown(controller.dispose);
    await controller.loadHistory('account-a');
    await tester.pumpWidget(MaterialApp(
      home: CustomerOrderTrackingScreen(
        controller: controller, subject: 'account-a', orderId: orderId,
      ),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Current server status: Preparing'), findsOneWidget);
    expect(repository.detailCalls, 1);
    await tester.pump(const Duration(seconds: 30));
    expect(find.text('Current server status: Preparing'), findsOneWidget);
    repository.detailStatus = 'ready';
    await tester.tap(find.byTooltip('Refresh server status'));
    await tester.pumpAndSettle();
    expect(find.text('Current server status: Ready'), findsOneWidget);
    expect(repository.detailCalls, 2);
    repository.detailStatus = 'cancelled';
    await tester.tap(find.byTooltip('Refresh server status'));
    await tester.pumpAndSettle();
    expect(find.text('Current server status: Cancelled'), findsOneWidget);
    expect(find.byKey(const ValueKey('order-stage-fulfilled')), findsNothing);
    controller.clearAccount();
    await tester.pumpAndSettle();
    expect(find.text('Sign in to view your order.'), findsOneWidget);
    expect(find.text('Current server status: Cancelled'), findsNothing);
    expect(tester.takeException(), isNull);
  });

  testWidgets('live cart groups branches and changes server-backed quantities', (
    tester,
  ) async {
    const otherBranch = '6f1a9e8c-62c3-4dd2-9874-0fdc50123456';
    const otherProduct = '7f1a9e8c-62c3-4dd2-9874-0fdc50123456';
    final fake = FakeCartRepository()
      ..current = CustomerCart.fromJson(cartJson(
        revision: 2,
        items: [
          {'catalogueId': product, 'quantity': 2},
          {'catalogueId': otherProduct, 'quantity': 1},
        ],
        quotes: [
          quote(product),
          {
            ...quote(otherProduct, price: '400'),
            'name': 'Coffee',
            'branch_id': otherBranch,
            'branch_name': 'West',
          },
        ],
      ));
    final controller = CartController(fake);
    addTearDown(controller.dispose);
    await controller.load('account-a');
    await tester.pumpWidget(MaterialApp(
      home: CustomerCartScreen(controller: controller),
    ));
    await tester.pumpAndSettle();
    expect(find.text('Central'), findsOneWidget);
    expect(find.text('West'), findsOneWidget);
    expect(find.text('3 items from 2 places'), findsOneWidget);
    final line = find.byKey(const ValueKey('cart-line-$product'));
    await tester.tap(find.descendant(of: line, matching: find.byTooltip('Add one')));
    await tester.pumpAndSettle();
    expect(controller.cart!.items.first.quantity, 3);
    expect(controller.cart!.revision, 3);
    expect(fake.saves, 1);
    final firstBranch = find.byKey(const ValueKey('cart-branch-$branch'));
    await tester.tap(find.descendant(
      of: firstBranch,
      matching: find.byTooltip('Remove venue items'),
    ));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Cancel'));
    await tester.pumpAndSettle();
    expect(fake.saves, 1);
    await tester.tap(find.descendant(
      of: firstBranch,
      matching: find.byTooltip('Remove venue items'),
    ));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Remove'));
    await tester.pumpAndSettle();
    expect(fake.saves, 2);
    expect(controller.cart!.items.single.catalogueId, otherProduct);
    expect(controller.cart!.revision, 4);
    expect(find.text('Central'), findsNothing);
    expect(find.text('West'), findsOneWidget);
    expect(tester.takeException(), isNull);
  });

  test(
    'cart retrieval parses server quote, subtotal and disabled checkout',
    () async {
      final transport = FakeTransport()
        ..respond = (_, _, _) async => {
          'data': cartJson(
            revision: 7,
            items: [
              {'catalogueId': product, 'quantity': 2},
            ],
            quotes: [quote(product)],
          ),
        };
      final cart = await ApiCustomerCartRepository(transport).load('account-a');
      expect(cart.revision, 7);
      expect(cart.subtotalMinor, BigInt.from(250));
      expect(cart.currency, 'NGN');
      expect(cart.checkoutEnabled, isFalse);
      expect(transport.calls.single.subject, 'account-a');
    },
  );

  test(
    'empty cart and invalid cart quantity are handled without floating point',
    () async {
      final transport = FakeTransport()
        ..respond = (_, _, _) async => {'data': cartJson()};
      final repository = ApiCustomerCartRepository(transport);
      final empty = await repository.load('account-a');
      expect(empty.items, isEmpty);
      expect(empty.subtotalMinor, BigInt.zero);
      expect(empty.currency, isNull);
      await expectLater(
        repository.save(
          'account-a',
          revision: 0,
          items: [const CartLine(catalogueId: product, quantity: 101)],
        ),
        throwsA(isA<CustomerApiException>()),
      );
      expect(transport.calls, hasLength(1));
    },
  );

  test(
    'branch preparation keeps unrelated branch products out of an order',
    () {
      const otherBranch = '6f1a9e8c-62c3-4dd2-9874-0fdc50123456';
      final cart = CustomerCart.fromJson(
        cartJson(
          items: [
            {'catalogueId': product, 'quantity': 2},
            {'catalogueId': otherBranch, 'quantity': 1},
          ],
          quotes: [
            quote(product),
            {...quote(otherBranch), 'branch_id': otherBranch},
          ],
        ),
      );
      final request = CreateOrderRequest.fromBranchCart(
        cart,
        branchId: branch,
        requestKey: 'branch_key_01',
      );
      expect(request.items.map((e) => e.catalogueId), [product]);
      expect(request.items.single.expectedPriceMinor, '125');
    },
  );

  test('merchant delivery uses exact atomic cart revision order route and validates eligibility', () async {
    final eligible = CustomerCart.fromJson(cartJson(revision: 9, checkoutEnabled: true,
      items: [{'catalogueId': product, 'quantity': 2}],
      quotes: [{...quote(product), 'merchant_delivery': true}]));
    final input = CreateOrderRequest.fromBranchCart(eligible,
      branchId: branch, requestKey: 'valid_delivery_01', deliveryAddress: 'QA complete address');
    expect(input.cartRevision, 9);
    expect(input.toJson()['deliveryAddress'], 'QA complete address');
    expect(input.toJson().containsKey('cartRevision'), isFalse);
    final transport = FakeTransport()..respond = (_, _, _) async => orderJson();
    await ApiCustomerOrdersRepository(transport).create('account-a', input);
    expect(transport.calls.single.path, '/api/v1/customer/cart/9/orders');
    expect(transport.calls.single.body?['deliveryAddress'], 'QA complete address');
    final ineligible = CustomerCart.fromJson(cartJson(
      items: [{'catalogueId': product, 'quantity': 2}], quotes: [quote(product)]));
    expect(() => CreateOrderRequest.fromBranchCart(ineligible, branchId: branch,
      requestKey: 'valid_delivery_02', deliveryAddress: 'QA complete address'), throwsFormatException);
  });

  test(
    'cart save sends revision; stale revision reloads and reapplies once',
    () async {
      final fake = FakeCartRepository();
      fake.nextError = const CustomerApiException(
        CustomerApiFailureKind.conflict,
        'stale',
      );
      fake.current = CustomerCart(
        revision: 4,
        items: [],
        quotes: [CartQuote.fromJson(quote(product))],
        checkoutEnabled: false,
      );
      final controller = CartController(fake);
      await controller.load('account-a');
      await controller.add(product);
      expect(fake.saves, 2);
      expect(controller.cart!.revision, 5);
      expect(controller.cart!.items.single.quantity, 1);
    },
  );

  test(
    'ambiguous cart PUT reloads server state without replaying the increment',
    () async {
      final fake = FakeCartRepository()
        ..current = CustomerCart(
          revision: 2,
          items: [],
          quotes: [CartQuote.fromJson(quote(product))],
          checkoutEnabled: false,
        )
        ..nextError = const CustomerApiException(
          CustomerApiFailureKind.network,
          'timeout',
        );
      final controller = CartController(fake);
      await controller.load('account-a');
      await controller.add(product);
      expect(fake.saves, 1);
      expect(controller.cart!.items, isEmpty);
      expect(controller.state, CartLoadState.loaded);
      expect(controller.errorMessage, contains('Review it'));
    },
  );

  test(
    'account switch clears state and stale cart response cannot repopulate',
    () async {
      final completer = Completer<CustomerCart>();
      final repo = _DelayedCartRepository(completer);
      final controller = CartController(repo);
      final loading = controller.load('account-a');
      controller.clearAccount();
      completer.complete(CustomerCart.fromJson(cartJson()));
      await loading;
      expect(controller.subject, isNull);
      expect(controller.cart, isNull);
    },
  );

  test(
    'order contract validates exact quantities, UUIDs and minor unit strings',
    () {
      final valid = CreateOrderRequest(
        branchId: branch,
        requestKey: 'request_0001',
        items: [
          const CreateOrderLine(
            catalogueId: product,
            quantity: 2,
            expectedPriceMinor: '125',
          ),
        ],
      );
      valid.validate();
      expect(
        () => CreateOrderRequest(
          branchId: branch,
          requestKey: 'request_0001',
          items: [
            const CreateOrderLine(
              catalogueId: product,
              quantity: 0,
              expectedPriceMinor: '125',
            ),
          ],
        ).validate(),
        throwsFormatException,
      );
      expect(() => parseMinorUnits('01'), throwsFormatException);
      expect(formatMinorUnits(12345, 'NGN'), 'NGN 123.45');
    },
  );

  test(
    'orders repository uses confirmed routes and preserves request key',
    () async {
      final transport = FakeTransport()
        ..respond = (method, path, _) async => path == '/api/v1/customer/orders'
            ? orderJson()
            : path.contains('cancellation')
            ? orderJson(status: 'cancelled')
            : path.contains('?')
            ? {
                'items': [orderJson()],
                'nextOffset': null,
              }
            : orderJson();
      final repository = ApiCustomerOrdersRepository(transport);
      final request = CreateOrderRequest(
        branchId: branch,
        requestKey: 'request_0001',
        items: [
          const CreateOrderLine(
            catalogueId: product,
            quantity: 2,
            expectedPriceMinor: '125',
          ),
        ],
      );
      expect(
        (await repository.create('account-a', request)).order.totalMinorUnits,
        250,
      );
      expect(transport.calls.first.body!['requestKey'], 'request_0001');
      expect(
        (await repository.history('account-a')).items.single.status,
        CustomerOrderStatus.placed,
      );
      expect(
        (await repository.detail('account-a', orderId)).items.single.quantity,
        2,
      );
      expect(
        (await repository.cancel('account-a', orderId)).order.status,
        CustomerOrderStatus.cancelled,
      );
      expect(
        transport.calls.map((call) => call.path),
        contains('/api/v1/customer/orders/$orderId'),
      );
    },
  );

  test(
    'demonstration identifiers are rejected before authenticated order calls',
    () async {
      final transport = FakeTransport();
      final repository = ApiCustomerOrdersRepository(transport);
      await expectLater(
        repository.detail('account-a', 'demo-product-1'),
        throwsFormatException,
      );
      expect(transport.calls, isEmpty);
    },
  );

  test(
    'late order history from a prior account cannot replace current history',
    () async {
      final delayed = _DelayedOrdersRepository();
      final controller = OrdersController(delayed);
      final oldLoad = controller.loadHistory('account-a');
      await controller.loadHistory('account-b');
      delayed.oldHistory.complete(
        CustomerOrderPage.fromJson({
          'items': [orderJson()],
          'nextOffset': null,
        }),
      );
      await oldLoad;
      expect(controller.subject, 'account-b');
      expect(controller.history, isEmpty);
    },
  );

  test('duplicate in-flight order submit is suppressed and timeout retry retains key', () async {
    final repo = FakeOrdersRepository()
      ..pending = Completer<CustomerOrderDetail>();
    final controller = OrdersController(repo);
    final request = CreateOrderRequest(
      branchId: branch,
      requestKey: 'same_key_0001',
      items: [
        const CreateOrderLine(
          catalogueId: product,
          quantity: 1,
          expectedPriceMinor: '125',
        ),
      ],
    );
    final first = controller.submit('account-a', request);
    final duplicate = await controller.submit('account-a', request);
    expect(duplicate, isNull);
    expect(repo.createCount, 1);
    repo.pending!.completeError(
      const CustomerApiException(CustomerApiFailureKind.network, 'timeout'),
    );
    await expectLater(first, throwsA(isA<CustomerApiException>()));
    final differentKey = CreateOrderRequest(
      branchId: branch,
      requestKey: 'new_request_0001',
      items: request.items,
    );
    await expectLater(
      controller.submit('account-a', differentKey),
      throwsA(isA<CustomerApiException>()),
    );
    repo.pending = null;
    await controller.submit('account-a', request);
    expect(repo.createCount, 2);
    expect(repo.lastRequest!.requestKey, 'same_key_0001');
  });
}

class _DelayedCartRepository implements CustomerCartRepository {
  _DelayedCartRepository(this.completer);
  final Completer<CustomerCart> completer;
  @override
  Future<CustomerCart> load(String subject) => completer.future;
  @override
  Future<CustomerCart> save(
    String subject, {
    required int revision,
    required List<CartLine> items,
  }) async => throw StateError('unused');
}

class _DelayedOrdersRepository implements CustomerOrdersRepository {
  final oldHistory = Completer<CustomerOrderPage>();
  @override
  Future<CustomerOrderDetail> create(
    String subject,
    CreateOrderRequest request,
  ) async => CustomerOrderDetail.fromJson(orderJson());
  @override
  Future<CustomerOrderPage> history(
    String subject, {
    int limit = 20,
    int offset = 0,
  }) => subject == 'account-a'
      ? oldHistory.future
      : Future.value(const CustomerOrderPage(items: [], nextOffset: null));
  @override
  Future<CustomerOrderDetail> detail(String subject, String id) async =>
      CustomerOrderDetail.fromJson(orderJson());
  @override
  Future<CustomerOrderDetail> cancel(String subject, String id) async =>
      CustomerOrderDetail.fromJson(orderJson(status: 'cancelled'));
}

class _CheckoutPaymentTransport {
  static const intentId = '88888888-8888-4888-8888-888888888888';
  final List<String> methods = [];
  bool simulated = true;
  bool prepared = false;

  Future<T> request<T>(
    String method, List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    methods.add(method);
    if (method == 'POST') {
      expect(pathSegments, ['customer', 'orders', orderId, 'payment-intent']);
      expect(body?['requestKey'], requestKey);
      prepared = true;
      return decode({
        'paymentIntentId': intentId, 'orderId': orderId,
        'status': 'pending', 'amountMinor': '250', 'currency': 'NGN',
        'checkoutEnabled': false,
      });
    }
    expect(method, 'GET');
    if (pathSegments.last == 'payment-state') {
      expect(pathSegments, ['customer', 'orders', orderId, 'payment-state']);
      return decode({
        'paymentIntentId': prepared ? intentId : null,
        'status': prepared ? 'succeeded' : null,
        'mode': prepared ? (simulated ? 'simulated' : 'legacy') : null,
        'submitted': prepared, 'delivery': false,
      });
    }
    if (pathSegments.last == 'receipt') {
      expect(pathSegments, ['customer', 'payments', intentId, 'receipt']);
      return decode({
        'id': intentId, 'amount_minor': '250', 'currency': 'NGN',
        'verified_at': '2026-12-23T10:01:00Z', 'payment_mode': simulated ? 'simulated' : 'live',
        'filename': 'receipt.txt', 'contentType': 'text/plain', 'content': 'Server receipt fixture',
      });
    }
    expect(pathSegments, ['customer', 'payments', intentId]);
    return decode({
      'paymentIntentId': intentId, 'status': 'succeeded',
      'amountMinor': '250', 'currency': 'NGN',
      'createdAt': '2026-12-23T10:00:00Z',
      'verifiedAt': '2026-12-23T10:01:00Z',
      'events': [
        {
          'type': simulated ? 'simulated_success' : 'provider_verified',
          'previousStatus': 'pending', 'status': 'succeeded',
          'createdAt': '2026-12-23T10:01:00Z',
        },
      ],
    });
  }
}

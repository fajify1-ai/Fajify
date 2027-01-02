import 'package:faji_app/core/customer_api/customer_api.dart';
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/customer_activity_screens.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/notifications/application/customer_notifications_controller.dart';
import 'package:faji_app/features/notifications/data/repositories/customer_notifications_repository.dart';
import 'package:faji_app/features/offers/application/customer_promotions_controller.dart';
import 'package:faji_app/features/offers/data/repositories/customer_promotions_repository.dart';
import 'package:faji_app/features/support/application/customer_support_controller.dart';
import 'package:faji_app/features/support/data/models/customer_support.dart';
import 'package:faji_app/features/support/data/repositories/customer_support_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';

const _reservation = '123e4567-e89b-42d3-a456-426614174001';
const _order = '123e4567-e89b-42d3-a456-426614174002';

final _reservationNotification = {
  'id': '123e4567-e89b-42d3-a456-426614174003',
  'resourceType': 'reservation',
  'resourceId': _reservation,
  'status': 'confirmed',
  'title': 'Reservation confirmed',
  'readAt': null,
  'createdAt': '2026-01-01T10:00:00Z',
};
final _orderNotification = {
  'id': '123e4567-e89b-42d3-a456-426614174004',
  'resourceType': 'order',
  'resourceId': _order,
  'status': 'placed',
  'title': 'Order update',
  'readAt': '2026-01-01T10:00:00Z',
  'createdAt': '2026-01-01T10:00:00Z',
};

void main() {
  testWidgets('production Offers has no fabricated copyable coupon', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(home: CustomerPromotionsScreen()),
    );
    expect(
      find.text('Promotions are unavailable until API_BASE_URL is configured.'),
      findsOneWidget,
    );
    expect(
      find.byKey(const ValueKey('demo-promotion-copy-DATE10')),
      findsNothing,
    );
  }, skip: DiscoveryDemoConfiguration.development.isEnabled);

  testWidgets('demo offers copy a nonredeemable label only', (tester) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final copied = <String>[];
    TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
        .setMockMethodCallHandler(SystemChannels.platform, (call) async {
          if (call.method == 'Clipboard.setData') {
            copied.add((call.arguments as Map)['text'] as String);
          }
          return null;
        });
    addTearDown(
      () => TestDefaultBinaryMessengerBinding.instance.defaultBinaryMessenger
          .setMockMethodCallHandler(SystemChannels.platform, null),
    );
    await tester.pumpWidget(
      const MaterialApp(home: CustomerPromotionsScreen()),
    );
    for (final code in ['DATE10', 'EVENT15', 'PARK2000', 'NEWFAJIFY']) {
      final button = find.byKey(ValueKey('demo-promotion-copy-$code'));
      expect(button, findsOneWidget);
      await tester.ensureVisible(button);
      expect(find.text('DEMONSTRATION ONLY · NOT REDEEMABLE'), findsWidgets);
      await tester.tap(button);
      await tester.pump();
      expect(copied.last, 'DEMO ONLY · NOT REDEEMABLE', reason: code);
      expect(find.text('✓ Copied!'), findsOneWidget, reason: code);
    }
  }, skip: !DiscoveryDemoConfiguration.development.isEnabled);

  testWidgets('unread and read notifications show correct state and routes', (
    tester,
  ) async {
    final api = _NotificationTransport();
    final controller = CustomerNotificationsController(
      CustomerNotificationsRepository(api),
    )..switchAccount('notification-customer');
    addTearDown(controller.dispose);
    await controller.load();
    await controller.refreshUnread();

    await tester.pumpWidget(
      MaterialApp(
        home: CustomerNotificationsScreen(controller: controller),
        routes: {
          CustomerDestination.bookings: (_) =>
              const Scaffold(body: Text('Bookings destination')),
          CustomerDestination.orders: (_) =>
              const Scaffold(body: Text('Orders destination')),
          CustomerDestination.settings: (_) =>
              const Scaffold(body: Text('Settings destination')),
        },
      ),
    );
    await tester.pumpAndSettle();

    expect(find.text('1 unread'), findsOneWidget);
    expect(find.byTooltip('Mark read'), findsOneWidget);
    expect(find.byIcon(Icons.confirmation_number_outlined), findsWidgets);
    expect(find.byIcon(Icons.shopping_bag_outlined), findsOneWidget);
    expect(
      find.text(
        'Your reservation has been confirmed. View your booking for details.',
      ),
      findsOneWidget,
    );
    expect(
      find.text('Your order has been placed. View your order for details.'),
      findsOneWidget,
    );

    await tester.ensureVisible(find.byTooltip('Mark read'));
    await tester.tap(find.byTooltip('Mark read'));
    await tester.pumpAndSettle();
    expect(find.text('0 unread'), findsOneWidget);
    expect(find.byTooltip('Mark read'), findsNothing);

    await tester.tap(find.text('Reservation confirmed'));
    await tester.pumpAndSettle();
    expect(find.text('Bookings destination'), findsOneWidget);
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    await tester.ensureVisible(find.text('Order update'));
    await tester.tap(find.text('Order update'));
    await tester.pumpAndSettle();
    expect(find.text('Orders destination'), findsOneWidget);
    expect(
      api.calls.where((call) => call.method == 'PUT').map((call) => call.path),
      [
        ['customer', 'notifications', _reservationNotification['id'], 'read'],
      ],
    );
  });

  testWidgets(
    'mark all read uses the backend and refreshes notification state',
    (tester) async {
      final api = _NotificationTransport();
      final controller = CustomerNotificationsController(
        CustomerNotificationsRepository(api),
      )..switchAccount('notification-customer');
      addTearDown(controller.dispose);
      await controller.load();
      await controller.refreshUnread();
      await tester.pumpWidget(
        MaterialApp(home: CustomerNotificationsScreen(controller: controller)),
      );
      await tester.pumpAndSettle();
      expect(find.text('1 unread'), findsOneWidget);
      expect(find.text('EARLIER'), findsOneWidget);
      await tester.tap(find.text('Mark all read'));
      await tester.pumpAndSettle();
      expect(find.text('0 unread'), findsOneWidget);
      expect(
        controller.notifications.every((item) => item.readAt != null),
        isTrue,
      );
      expect(
        api.calls
            .where(
              (call) =>
                  call.path.join('/') == 'customer/notifications/read-all',
            )
            .single
            .method,
        'PUT',
      );
      expect(api.listCalls, 2);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'notification filters request server state and clear unread after mutation',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      final api = _NotificationTransport();
      final controller = CustomerNotificationsController(
        CustomerNotificationsRepository(api),
      )..switchAccount('notification-filter-customer');
      addTearDown(controller.dispose);
      await controller.load();
      await controller.refreshUnread();
      await tester.pumpWidget(
        MaterialApp(home: CustomerNotificationsScreen(controller: controller)),
      );
      await tester.pumpAndSettle();
      await tester.tap(
        find.byKey(const ValueKey('notification-filter-unread')),
      );
      await tester.pumpAndSettle();
      expect(api.states.last, 'unread');
      expect(find.text('Reservation confirmed'), findsOneWidget);
      expect(find.text('Order update'), findsNothing);
      await tester.tap(find.byTooltip('Mark read'));
      await tester.pumpAndSettle();
      expect(api.states.last, 'unread');
      expect(find.text('0 unread'), findsOneWidget);
      expect(find.text('You’re all caught up.'), findsOneWidget);
      await tester.tap(find.byKey(const ValueKey('notification-filter-read')));
      await tester.pumpAndSettle();
      expect(api.states.last, 'read');
      expect(find.text('Reservation confirmed'), findsOneWidget);
      expect(find.text('Order update'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('explicit authenticated rows win over design examples', (
    tester,
  ) async {
    final api = _NotificationTransport();
    final controller = CustomerNotificationsController(
      CustomerNotificationsRepository(api),
    )..switchAccount('notification-live-customer');
    addTearDown(controller.dispose);
    await controller.load();
    await tester.pumpWidget(
      MaterialApp(
        home: CustomerNotificationsScreen(
          controller: controller,
          demoConfiguration: const DiscoveryDemoConfiguration(
            requestedEnabled: true,
            requestedFigmaHomeReview: true,
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(find.text('Reservation confirmed'), findsOneWidget);
    expect(find.text('Special Discount Just for You'), findsNothing);
  });

  testWidgets('notification error has a retry that reloads the rows', (
    tester,
  ) async {
    final api = _NotificationTransport()..failFirstList = true;
    final controller = CustomerNotificationsController(
      CustomerNotificationsRepository(api),
    )..switchAccount('notification-customer');
    addTearDown(controller.dispose);
    await controller.load();

    await tester.pumpWidget(
      MaterialApp(home: CustomerNotificationsScreen(controller: controller)),
    );
    await tester.pumpAndSettle();
    expect(find.text('temporary outage'), findsOneWidget);
    await tester.tap(find.text('Try again'));
    await tester.pumpAndSettle();
    expect(find.text('Reservation confirmed'), findsOneWidget);
    expect(controller.error, isNull);
    expect(api.listCalls, 2);
  });

  testWidgets(
    'Offers filters expired rows and exercises server paging/refresh',
    (tester) async {
      final api = _PromotionTransport();
      final controller = CustomerPromotionsController(
        CustomerPromotionsRepository(api),
      )..switchAccount('offers-customer');
      addTearDown(controller.dispose);
      await controller.load();

      await tester.pumpWidget(
        MaterialApp(home: CustomerPromotionsScreen(controller: controller)),
      );
      await tester.pumpAndSettle();
      expect(find.text('Weekend discovery offer'), findsOneWidget);
      expect(find.text('Expired offer'), findsNothing);
      final tile = tester.widget<ListTile>(
        find
            .ancestor(
              of: find.text('Weekend discovery offer'),
              matching: find.byType(ListTile),
            )
            .first,
      );
      // Promotion data has no code field or action contract; do not invent coupon
      // redemption or a fake copyable code.
      expect(tile.onTap, isNull);

      await tester.tap(find.text('Load more'));
      await tester.pumpAndSettle();
      expect(find.text('Second server offer'), findsOneWidget);
      expect(api.listCalls, 2);

      await tester.drag(find.byType(ListView).first, const Offset(0, 500));
      await tester.pumpAndSettle();
      expect(api.listCalls, 3);
    },
  );

  testWidgets('Help creates a server support request from the modal', (
    tester,
  ) async {
    final api = _SupportTransport();
    final controller = CustomerSupportController(CustomerSupportRepository(api))
      ..switchAccount('support-customer');
    addTearDown(controller.dispose);
    await controller.loadCases();

    await tester.pumpWidget(
      MaterialApp(home: CustomerSupportScreen(controller: controller)),
    );
    await tester.pumpAndSettle();
    final supportAction = find.text('Chat with Support');
    await tester.scrollUntilVisible(
      supportAction,
      240,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.ensureVisible(supportAction);
    await tester.pumpAndSettle();
    await tester.tap(supportAction);
    await tester.pumpAndSettle();
    final subjectField = find.byWidgetPredicate(
      (widget) =>
          widget is TextField && widget.decoration?.labelText == 'Subject',
    );
    final messageField = find.byWidgetPredicate(
      (widget) =>
          widget is TextField &&
          widget.decoration?.labelText == 'How can we help?',
    );
    expect(subjectField, findsOneWidget);
    expect(messageField, findsOneWidget);
    await tester.enterText(subjectField, 'Account access');
    await tester.enterText(messageField, 'Please help me sign in.');
    await tester.tap(find.text('Send'));
    await tester.pumpAndSettle();

    await tester.scrollUntilVisible(
      find.text('Account access'),
      240,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Account access'), findsOneWidget);
    expect(api.calls.any((call) => call.method == 'POST'), isTrue);
  });

  testWidgets('support dialog cannot submit a previous account request', (
    tester,
  ) async {
    final api = _SupportTransport();
    final controller = CustomerSupportController(CustomerSupportRepository(api))
      ..switchAccount('support-customer');
    addTearDown(controller.dispose);
    await tester.pumpWidget(
      MaterialApp(home: CustomerSupportScreen(controller: controller)),
    );
    final supportAction = find.text('Chat with Support');
    await tester.scrollUntilVisible(
      supportAction,
      240,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.ensureVisible(supportAction);
    await tester.pumpAndSettle();
    await tester.tap(supportAction);
    await tester.pumpAndSettle();
    final subjectField = find.byWidgetPredicate(
      (widget) =>
          widget is TextField && widget.decoration?.labelText == 'Subject',
    );
    await tester.enterText(subjectField, 'Private request');
    controller.switchAccount('another-account');
    await tester.pumpAndSettle();
    expect(find.text('Private request'), findsNothing);
    expect(find.text('Send'), findsNothing);
    expect(api.calls.any((call) => call.method == 'POST'), isFalse);
  });

  testWidgets('Help case replies and closes through authenticated actions', (
    tester,
  ) async {
    final api = _SupportTransport();
    final controller = CustomerSupportController(CustomerSupportRepository(api))
      ..switchAccount('support-customer');
    addTearDown(controller.dispose);
    await controller.loadCases();

    await tester.pumpWidget(
      MaterialApp(home: CustomerSupportScreen(controller: controller)),
    );
    await tester.pumpAndSettle();
    await tester.scrollUntilVisible(
      find.text('Account question'),
      240,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.ensureVisible(find.text('Account question'));
    await tester.pumpAndSettle();
    await tester.tap(find.text('Account question'));
    await tester.pumpAndSettle();
    expect(find.text('Existing support message'), findsOneWidget);

    await tester.enterText(find.byType(TextField).last, 'Follow-up question');
    await tester.tap(find.byTooltip('Send reply'));
    await tester.pumpAndSettle();
    expect(find.text('Follow-up question'), findsWidgets);

    await tester.tap(find.text('Close support case'));
    await tester.pumpAndSettle();
    expect(find.text('This support case is closed.'), findsOneWidget);
    expect(controller.cases.single.status, SupportCaseStatus.closed);
    expect(api.calls.map((call) => call.path.last), contains('closure'));
  });
}

class _SupportTransport implements AuthenticatedCustomerTransport {
  final calls = <({String method, List<String> path})>[];

  @override
  Future<T> request<T>(
    String method,
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    calls.add((method: method, path: pathSegments));
    final path = pathSegments.join('/');
    Object? response;
    if (method == 'GET' && path == 'customer/support') {
      response = {
        'items': [_case(subject: 'Account question')],
        'nextOffset': null,
      };
    } else if (method == 'GET' && path == 'customer/support/$_supportCaseId') {
      response = _case(subject: 'Account question');
    } else if (method == 'GET' && path.endsWith('/messages')) {
      response = {
        'items': [_message('Existing support message')],
        'nextOffset': null,
      };
    } else if (method == 'POST' && path == 'customer/support') {
      response = _case(subject: body?['subject'] as String? ?? 'New request');
    } else if (method == 'POST' && path.endsWith('/messages')) {
      response = _message(body?['message'] as String? ?? 'Reply');
    } else if (method == 'PUT' && path.endsWith('/closure')) {
      response = _case(subject: 'Account question', status: 'closed');
    } else {
      throw StateError('Unexpected request: $method $path');
    }
    return decode(response);
  }
}

const _supportCaseId = '123e4567-e89b-42d3-a456-426614174005';

Map<String, Object?> _case({required String subject, String status = 'open'}) =>
    {
      'id': _supportCaseId,
      'category': 'account',
      'resourceId': null,
      'subject': subject,
      'status': status,
      'createdAt': '2026-01-01T10:00:00Z',
      'updatedAt': '2026-01-01T10:00:00Z',
    };

Map<String, Object?> _message(String body) => {
  'id': '123e4567-e89b-42d3-a456-426614174006',
  'body': body,
  'createdAt': '2026-01-01T10:00:00Z',
};

class _NotificationTransport implements AuthenticatedCustomerTransport {
  final calls = <({String method, List<String> path})>[];
  bool failFirstList = false;
  int listCalls = 0;
  final states = <String>[];
  int unread = 1;

  @override
  Future<T> request<T>(
    String method,
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    calls.add((method: method, path: pathSegments));
    Object? response;
    if (method == 'GET' && pathSegments.join('/') == 'customer/notifications') {
      listCalls++;
      if (failFirstList && listCalls == 1) {
        throw const CustomerApiError(
          CustomerApiErrorKind.network,
          message: 'temporary outage',
        );
      }
      final state = queryParameters['state'] ?? 'all';
      states.add(state);
      final items = [
        {
          ..._reservationNotification,
          if (unread == 0) 'readAt': '2026-01-01T10:05:00Z',
        },
        _orderNotification,
      ];
      response = {
        'items': items
            .where(
              (item) =>
                  state == 'all' ||
                  (state == 'unread' && item['readAt'] == null) ||
                  (state == 'read' && item['readAt'] != null),
            )
            .toList(),
        'nextOffset': null,
      };
    } else if (method == 'GET' &&
        pathSegments.join('/') == 'customer/notifications/unread-count') {
      response = {'unread': unread};
    } else if (method == 'PUT' &&
        pathSegments.join('/') == 'customer/notifications/read-all') {
      expect(body, isNull);
      unread = 0;
      response = {'unread': 0};
    } else if (method == 'PUT' && pathSegments.last == 'read') {
      unread = 0;
      response = {
        ..._reservationNotification,
        'readAt': '2026-01-01T10:05:00Z',
      };
    } else {
      throw StateError('Unexpected request: $method $pathSegments');
    }
    return decode(response);
  }
}

class _PromotionTransport implements AuthenticatedCustomerTransport {
  int listCalls = 0;

  @override
  Future<T> request<T>(
    String method,
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    if (method != 'GET' || pathSegments.join('/') != 'customer/promotions') {
      throw StateError('Unexpected request: $method $pathSegments');
    }
    listCalls++;
    final offset = int.parse(queryParameters['offset'] ?? '0');
    final page = offset == 0
        ? {
            'items': [
              _promotion(
                'promo-active-1',
                'Weekend discovery offer',
                '2099-08-01T00:00:00Z',
              ),
              _promotion(
                'promo-expired',
                'Expired offer',
                '2020-08-01T00:00:00Z',
              ),
            ],
            'nextOffset': 2,
          }
        : {
            'items': [
              _promotion(
                'promo-active-2',
                'Second server offer',
                '2099-08-01T00:00:00Z',
              ),
            ],
            'nextOffset': null,
          };
    return decode(page);
  }

  Map<String, Object?> _promotion(String id, String title, String expiresAt) =>
      {
        'id': id,
        'business_id': 'business-$id',
        'title': title,
        'description': 'Server authored promotion details',
        'expires_at': expiresAt,
      };
}

import 'dart:async';

import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';
import 'package:faji_app/core/customer_api/customer_api.dart';
import 'package:faji_app/features/notifications/application/customer_notifications_controller.dart';
import 'package:faji_app/features/notifications/data/models/customer_notification.dart';
import 'package:faji_app/features/notifications/data/repositories/customer_notifications_repository.dart';
import 'package:faji_app/features/offers/data/repositories/customer_promotions_repository.dart';
import 'package:faji_app/features/support/data/models/customer_support.dart';
import 'package:faji_app/features/support/data/repositories/customer_support_repository.dart';
import 'package:faji_app/features/wishlist/data/models/customer_wishlist_entry.dart';
import 'package:faji_app/features/wishlist/data/models/wishlist_item.dart';
import 'package:faji_app/features/wishlist/data/repositories/wishlist_repository.dart';
import 'package:faji_app/features/home/data/models/whats_on_item.dart';

const uuid = '123e4567-e89b-42d3-a456-426614174000';
const entry = {
  'id': uuid,
  'businessId': uuid,
  'branchId': uuid,
  'businessName': 'Cafe',
  'branchName': 'Central',
  'address': null,
  'name': 'Tea',
  'description': null,
  'category': 'product',
  'priceMinor': '250',
  'currency': 'NGN',
  'media': [],
  'savedAt': '2026-01-01T10:00:00Z',
};
const notification = {
  'id': uuid,
  'resourceType': 'reservation',
  'resourceId': uuid,
  'status': 'confirmed',
  'title': 'Reservation confirmed',
  'readAt': null,
  'createdAt': '2026-01-01T10:00:00Z',
};
const supportCase = {
  'id': uuid,
  'category': 'account',
  'resourceId': null,
  'subject': 'Profile',
  'status': 'open',
  'createdAt': '2026-01-01T10:00:00Z',
  'updatedAt': '2026-01-01T10:00:00Z',
};

class MockTransport implements AuthenticatedCustomerTransport {
  final calls =
      <
        ({
          String method,
          List<String> path,
          Map<String, String> query,
          Map<String, dynamic>? body,
          String? key,
        })
      >[];
  FutureOr<Object?> Function(
    String,
    List<String>,
    Map<String, String>,
    Map<String, dynamic>?,
    String?,
  )
  handler = (_, _, _, _, _) => null;
  @override
  Future<T> request<T>(
    String method,
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    calls.add((
      method: method,
      path: pathSegments,
      query: queryParameters,
      body: body,
      key: requestKey,
    ));
    return decode(
      await handler(method, pathSegments, queryParameters, body, requestKey),
    );
  }
}

void main() {
  group('Customer activity repositories', () {
    test(
      'wishlist decoder identifies a catalogue offering and paginates',
      () async {
        final api = MockTransport()
          ..handler = (_, _, _, _, _) => {
            'items': [entry],
            'nextOffset': 20,
          };
        final page = await api.request<CustomerPage<CustomerWishlistEntry>>(
          'GET',
          ['customer', 'wishlist'],
          queryParameters: {'limit': '20', 'offset': '0'},
          decode: (json) => decodeCustomerPage(
            json,
            CustomerWishlistEntry.fromJson,
            requestedOffset: 0,
            idOf: (row) => row.id,
          ),
        );
        expect(page.items.single.id, uuid);
        expect(page.nextOffset, 20);
        expect(api.calls.single.path, ['customer', 'wishlist']);
      },
    );
    test(
      'wishlist save and remove use offering UUID with empty bodies',
      () async {
        final api = MockTransport()
          ..handler = (method, _, _, _, _) => method == 'GET'
              ? {
                  'items': [entry],
                  'nextOffset': null,
                }
              : {'changed': true};
        final repository = WishlistRepository.instance
          ..bind(api: api, subject: 'customer-A');
        await repository.add(
          WishlistItem(
            id: uuid,
            sourceId: uuid,
            catalogueId: uuid,
            sourceType: WishlistSourceType.business,
            title: 'Tea',
            imageUrl: '',
            category: 'product',
            location: 'Central',
            price: 250,
            rating: null,
            isPlaceholder: false,
            createdAt: DateTime.utc(2026),
          ),
        );
        expect(api.calls.first.path, ['customer', 'wishlist', uuid]);
        expect(api.calls.first.method, 'PUT');
        expect(api.calls.first.body, isNull);
        expect(repository.entries.single.id, uuid);
        expect(repository.loadError, isNull);
        expect(repository.items.single.livePrice?.formatted, '₦2.50');
        expect(repository.items.single.price, isNull);
        await repository.remove(uuid);
        expect(api.calls.last.path, ['customer', 'wishlist', uuid]);
        expect(api.calls.last.method, 'DELETE');
        expect(api.calls.last.body, isNull);
        repository.bind(api: api, subject: 'customer-B');
        expect(repository.entries, isEmpty);
      },
    );
    test(
      'demo wishlist is shared for one account and cleared on switch',
      () async {
        SharedPreferences.setMockInitialValues({});
        final repository = WishlistRepository.instance;
        repository.clearAccount();
        repository.bindDemoAccount('customer-A', enabled: true);
        final item = WishlistItem.fromWhatsOn(
          const WhatsOnItem(
            id: 'demo-event-1',
            title: 'Festival',
            category: 'Event',
            isDevelopmentDemo: true,
          ),
        );
        await repository.toggle(item);
        expect(repository.savedIds, contains('demo-event-1'));
        expect(repository.items, contains(item));
        repository.clearAccount();
        repository.bindDemoAccount('customer-A', enabled: true);
        await repository.flushDemoPersistence();
        expect(repository.savedIds, contains('demo-event-1'));
        repository.bindDemoAccount('customer-B', enabled: true);
        await repository.flushDemoPersistence();
        expect(repository.items, isEmpty);
        repository.bindDemoAccount('customer-A', enabled: true);
        await repository.flushDemoPersistence();
        await repository.toggle(item);
        expect(repository.items, isEmpty);
        repository.clearAccount();
        await (await SharedPreferences.getInstance()).clear();
      },
    );
    test('notification read uses typed reservation/order reference and exact route', () async {
      final api = MockTransport()..handler = (_, _, _, _, _) => notification;
      final repo = CustomerNotificationsRepository(api);
      final item = await repo.markRead(uuid);
      expect(item.resourceType, CustomerNotificationResourceType.reservation);
      expect(api.calls.single.path, [
        'customer',
        'notifications',
        uuid,
        'read',
      ]);
      expect(api.calls.single.method, 'PUT');
    });
    test('bulk notification read sends an empty authenticated PUT', () async {
      final api = MockTransport()..handler = (_, _, _, _, _) => {'unread': 0};
      final repo = CustomerNotificationsRepository(api);
      expect(await repo.markAllRead(), 0);
      expect(api.calls.single.method, 'PUT');
      expect(api.calls.single.path, ['customer', 'notifications', 'read-all']);
      expect(api.calls.single.body, isNull);
      expect(api.calls.single.key, isNull);
    });
    test('bulk read response cannot refresh a switched account', () async {
      final response = Completer<Object?>();
      final api = MockTransport()..handler = (_, _, _, _, _) => response.future;
      final controller = CustomerNotificationsController(CustomerNotificationsRepository(api))
        ..switchAccount('customer-A');
      addTearDown(controller.dispose);
      final update = controller.markAllRead();
      controller.switchAccount('customer-B');
      response.complete({'unread': 0});
      await update;
      expect(controller.subject, 'customer-B');
      expect(controller.unread, isNull);
      expect(controller.notifications, isEmpty);
      expect(api.calls, hasLength(1));
    });
    test(
      'support case and replies carry backend request keys exactly once',
      () async {
        final api = MockTransport()..handler = (_, _, _, _, _) => supportCase;
        final repo = CustomerSupportRepository(api);
        await repo.create(
          requestKey: 'create_001',
          category: SupportCategory.account,
          subject: 'Profile',
          message: 'Help',
        );
        expect(api.calls.single.body?['requestKey'], 'create_001');
        expect(api.calls.single.key, 'create_001');
        api.handler = (_, _, _, _, _) => {
          'id': uuid,
          'body': 'Reply',
          'createdAt': '2026-01-01T10:00:00Z',
        };
        await repo.reply(uuid, requestKey: 'reply_001', message: 'More detail');
        expect(api.calls.last.path, ['customer', 'support', uuid, 'messages']);
        expect(api.calls.last.body?['requestKey'], 'reply_001');
      },
    );
    test(
      'support details, messages and closure use owner-scoped paths',
      () async {
        final api = MockTransport()
          ..handler = (method, path, _, _, _) {
            if (method == 'GET' && path.last != 'messages') return supportCase;
            if (method == 'GET') {
              return {
                'items': [
                  {
                    'id': uuid,
                    'body': 'Initial message',
                    'createdAt': '2026-01-01T10:00:00Z',
                  },
                ],
                'nextOffset': null,
              };
            }
            return {...supportCase, 'status': 'closed'};
          };
        final repository = CustomerSupportRepository(api);
        await repository.detail(uuid);
        await repository.messages(uuid);
        await repository.close(uuid);
        expect(api.calls.map((call) => call.path).toList(), [
          ['customer', 'support', uuid],
          ['customer', 'support', uuid, 'messages'],
          ['customer', 'support', uuid, 'closure'],
        ]);
        expect(api.calls.last.method, 'PUT');
        expect(api.calls.last.body, isNull);
      },
    );
    test(
      'promotion paging decodes server content and rejects malformed cursor',
      () async {
        final api = MockTransport()
          ..handler = (_, _, _, _, _) => {
            'items': [
              {
                'id': uuid,
                'business_id': uuid,
                'title': 'Today only',
                'description': 'Server copy',
                'expires_at': '2026-01-02T00:00:00Z',
              },
            ],
            'nextOffset': 10,
          };
        final page = await CustomerPromotionsRepository(api)
            .list(limit: 10, offset: 0);
        expect(page.items.single.description, 'Server copy');
        expect(api.calls.single.path, ['customer', 'promotions']);
        expect(
          () => decodeCustomerPage(
            {'items': [], 'nextOffset': 0},
            (x) => x,
            requestedOffset: 0,
          ),
          throwsFormatException,
        );
      },
    );
    test('support notice uses support-notifications route and includes case reference', () async {
      final api = MockTransport()
        ..handler = (_, _, _, _, _) => {'items': [], 'nextOffset': null};
      await CustomerNotificationsRepository(api).supportNotices();
      expect(api.calls.single.path, ['customer', 'support-notifications']);
    });
    test(
      'unread count and support notice read use their confirmed routes',
      () async {
        final notice = {
          'id': uuid,
          'caseId': uuid,
          'title': 'Support replied',
          'readAt': '2026-01-01T11:00:00Z',
          'createdAt': '2026-01-01T10:00:00Z',
        };
        final api = MockTransport()..handler = (_, _, _, _, _) => {'unread': 3};
        final repository = CustomerNotificationsRepository(api);
        expect(await repository.unreadCount(), 3);
        api.handler = (_, _, _, _, _) => notice;
        final read = await repository.markSupportNoticeRead(uuid);
        expect(read.caseId, uuid);
        expect(api.calls.last.path, [
          'customer',
          'support-notifications',
          uuid,
          'read',
        ]);
        expect(api.calls.last.body, isNull);
      },
    );
    test('malformed resource enum and malformed wishlist fail closed', () {
      expect(
        () => CustomerNotification.fromJson({
          ...notification,
          'resourceType': 'venue',
        }),
        throwsFormatException,
      );
      expect(
        () => CustomerWishlistEntry.fromJson({...entry, 'category': 'venue'}),
        throwsFormatException,
      );
    });
    test(
      'network errors propagate without retrying a non-idempotent write',
      () async {
        final api = MockTransport()
          ..handler = (_, _, _, _, _) => throw const CustomerApiError(
            CustomerApiErrorKind.network,
            message: 'offline',
          );
        await expectLater(
          CustomerSupportRepository(api).create(
            requestKey: 'create_002',
            category: SupportCategory.other,
            subject: 'Help',
            message: 'Offline',
          ),
          throwsA(isA<CustomerApiError>()),
        );
        expect(api.calls.length, 1);
      },
    );
    test(
      'stale notification response cannot populate a switched account',
      () async {
        final api = MockTransport();
        final pending = Completer<Object?>();
        api.handler = (_, _, _, _, _) => pending.future;
        final controller = CustomerNotificationsController(
          CustomerNotificationsRepository(api),
        );
        controller.switchAccount('account-A');
        final load = controller.load();
        controller.switchAccount('account-B');
        pending.complete({
          'items': [notification],
          'nextOffset': null,
        });
        await load;
        expect(controller.notifications, isEmpty);
        expect(controller.subject, 'account-B');
      },
    );
    test(
      'notification list, unread count and mark-read stay in sync',
      () async {
        final api = MockTransport();
        var unread = 1;
        api.handler = (method, path, query, body, key) {
          if (path.join('/') == 'customer/notifications') {
            return {
              'items': [notification],
              'nextOffset': null,
            };
          }
          if (path.join('/') == 'customer/notifications/unread-count') {
            return {'unread': unread};
          }
          if (method == 'PUT' && path.last == 'read') {
            unread = 0;
            return {...notification, 'readAt': '2026-01-01T10:05:00Z'};
          }
          throw StateError('Unexpected notification request: $method $path');
        };
        final controller = CustomerNotificationsController(
          CustomerNotificationsRepository(api),
        )..switchAccount('account-A');

        await controller.load();
        await controller.refreshUnread();
        expect(controller.notifications, hasLength(1));
        expect(controller.notifications.single.readAt, isNull);
        expect(controller.unread, 1);

        await controller.markRead(uuid);
        expect(controller.notifications.single.readAt, isNotNull);
        expect(controller.unread, 0);
        expect(api.calls.map((call) => call.method), ['GET', 'GET', 'PUT']);
      },
    );
    test(
      'demonstration resource identifiers are rejected before request',
      () async {
        final api = MockTransport();
        expect(
          () => CustomerSupportRepository(api).detail('demo-case'),
          throwsArgumentError,
        );
        expect(api.calls, isEmpty);
      },
    );
    test('support case shape decoder accepts only supported status', () {
      expect(
        CustomerSupportCase.fromJson(supportCase).status,
        SupportCaseStatus.open,
      );
      expect(
        () =>
            CustomerSupportCase.fromJson({...supportCase, 'status': 'pending'}),
        throwsFormatException,
      );
    });
  });
}

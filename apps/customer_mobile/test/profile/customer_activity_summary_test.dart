import 'package:faji_app/core/customer_api/customer_api.dart';
import 'package:faji_app/features/profile/application/customer_activity_summary.dart';
import 'package:flutter_test/flutter_test.dart';

class _Api implements AuthenticatedCustomerTransport {
  _Api(this.pages);
  final Map<String, Map<String, dynamic>> pages;
  final List<String> calls = [];
  void Function()? afterRequest;

  @override
  Future<T> request<T>(
    String method,
    List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    expect(method, 'GET');
    expect(pathSegments.first, 'customer');
    final key = '${pathSegments.last}:${queryParameters['offset']}';
    calls.add(key);
    afterRequest?.call();
    return decode(pages[key]!);
  }
}

void main() {
  test('counts unique successful bookings, actual events and nonwithdrawn reviews across all pages', () async {
    final api = _Api({
      'reservations:0': {
        'items': [
          {'id': 'a', 'status': 'confirmed'},
          {'id': 'b', 'status': 'cancelled'},
        ],
        'nextOffset': 2,
      },
      'reservations:2': {
        'items': [
          {'id': 'a', 'status': 'confirmed'},
          {'id': 'c', 'status': 'completed'},
        ],
        'nextOffset': null,
      },
      'events:0': {
        'items': [
          {'id': 'e', 'is_owner': true},
          {'id': 'f', 'is_owner': false},
        ],
        'nextOffset': null,
      },
      'reviews:0': {
        'items': [
          {'id': 'r', 'withdrawn': false},
          {'id': 'x', 'withdrawn': true},
        ],
        'nextOffset': null,
      },
    });
    final repository = CustomerActivitySummaryRepository(api, () => 'subject');
    expect(await repository.count(CustomerActivityKind.bookings, 'subject'), 2);
    expect(await repository.count(CustomerActivityKind.events, 'subject'), 2);
    expect(await repository.count(CustomerActivityKind.reviews, 'subject'), 1);
    expect(api.calls, [
      'reservations:0',
      'reservations:2',
      'events:0',
      'reviews:0',
    ]);
  });

  test('empty history returns zero while invalid response fails', () async {
    final api = _Api({
      'events:0': {'items': [], 'nextOffset': null},
      'reviews:0': {'items': [], 'nextOffset': 0},
    });
    final repository = CustomerActivitySummaryRepository(api, () => 'subject');
    expect(await repository.count(CustomerActivityKind.events, 'subject'), 0);
    await expectLater(
      repository.count(CustomerActivityKind.reviews, 'subject'),
      throwsFormatException,
    );
  });

  test('stale account response cannot contribute to a new account', () async {
    var subject = 'first';
    final api = _Api({
      'events:0': {
        'items': [
          {'id': 'private-event'},
        ],
        'nextOffset': null,
      },
    });
    api.afterRequest = () => subject = 'second';
    final repository = CustomerActivitySummaryRepository(api, () => subject);
    await expectLater(
      repository.count(CustomerActivityKind.events, 'first'),
      throwsStateError,
    );
    await expectLater(
      repository.count(CustomerActivityKind.events, 'first'),
      throwsStateError,
    );
    expect(api.calls, ['events:0']);
  });
}

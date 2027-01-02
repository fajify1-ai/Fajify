import '../../../core/customer_api/customer_api.dart';

enum CustomerActivityKind { bookings, events, reviews }

/// Counts complete, authenticated history pages rather than displaying fixture
/// values or treating the first page as a total.
class CustomerActivitySummaryRepository {
  const CustomerActivitySummaryRepository(this.api, this.currentSubject);
  final AuthenticatedCustomerTransport api;
  final String? Function() currentSubject;

  Future<int> count(CustomerActivityKind kind, String subject) async {
    final route = switch (kind) {
      CustomerActivityKind.bookings => 'reservations',
      CustomerActivityKind.events => 'events',
      CustomerActivityKind.reviews => 'reviews',
    };
    final seen = <String>{};
    var offset = 0;
    for (var pageIndex = 0; pageIndex < 100; pageIndex++) {
      if (currentSubject() != subject) throw StateError('Account changed');
      final page = await api.request<CustomerPage<Map<String, dynamic>>>(
        'GET',
        ['customer', route],
        queryParameters: {'limit': '50', 'offset': '$offset'},
        decode: (value) => decodeCustomerPage(
          value,
          (row) => Map<String, dynamic>.from(row as Map),
          requestedOffset: offset,
        ),
      );
      if (currentSubject() != subject) throw StateError('Account changed');
      for (final row in page.items) {
        final id = row['id'];
        if (id is! String || id.isEmpty) {
          throw const FormatException('Invalid activity ID');
        }
        final include = switch (kind) {
          CustomerActivityKind.bookings => const [
            'confirmed',
            'checked_in',
            'completed',
          ].contains(row['status']),
          CustomerActivityKind.events => true,
          CustomerActivityKind.reviews => row['withdrawn'] == false,
        };
        if (include) seen.add(id);
      }
      final next = page.nextOffset;
      if (next == null) return seen.length;
      offset = next;
    }
    throw StateError('Activity history exceeds the supported count limit');
  }
}

import 'package:faji_app/core/customer_api/customer_api.dart';
import 'package:faji_app/core/theme/faji_theme.dart';
import 'package:faji_app/features/plans/data/repositories/planning_repository.dart';
import 'package:faji_app/features/plans/presentation/screens/customer_saved_plans_list.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const firstId = '11111111-1111-4111-8111-111111111111';
const secondId = '22222222-2222-4222-8222-222222222222';

class _Api implements AuthenticatedCustomerTransport {
  final DateTime start = DateTime.now().toUtc().add(const Duration(days: 2));
  Map<String, dynamic>? updated;
  bool archived = false;
  Map<String, dynamic> item(String id) => {
    'id': id, 'revision': 4, 'status': archived && id == firstId ? 'archived' : 'draft',
    'occasion': id == firstId ? (updated?['occasion'] ?? 'Birthday') : 'Dinner',
    'budgetMinor': '2500000', 'currency': 'NGN', 'guests': 3,
    'startsAfter': start.toIso8601String(),
    'startsBefore': start.add(const Duration(hours: 2)).toIso8601String(),
    'location': 'Lekki', 'latitude': 6.44, 'longitude': 3.45, 'radiusKm': 5,
    'categories': ['service'], 'attributes': ['fun'],
  };

  @override
  Future<T> request<T>(String method, List<String> pathSegments, {
    Map<String, String> queryParameters = const {},
    Map<String, dynamic>? body,
    String? requestKey,
    required CustomerJsonDecoder<T> decode,
  }) async {
    if (pathSegments.length == 1) {
      final more = queryParameters['offset'] == '20';
      return decode({'items': [item(more ? secondId : firstId)], 'nextOffset': more ? null : 20});
    }
    if (method == 'PUT') updated = body;
    if (method == 'POST') archived = true;
    return decode(item(pathSegments[1]));
  }
}

void main() {
  testWidgets('saved plans paginate, edit latest revision, preserve geography and archive only after confirmation', (tester) async {
    final api = _Api();
    final owner = ValueNotifier<String?>('account-a');
    addTearDown(owner.dispose);
    final opened = <String>[];
    await tester.pumpWidget(MaterialApp(theme: FajiTheme.light, home: CustomerSavedPlansList(
      repository: CustomerPlanningRepository(api), subject: 'account-a',
      currentSubject: () => owner.value, accountChanges: owner,
      onRecommendations: opened.add,
    )));
    await tester.pumpAndSettle();
    expect(find.text('Birthday'), findsOneWidget);
    await tester.tap(find.text('Recommendations'));
    expect(opened, [firstId]);
    await tester.tap(find.text('Load more'));
    await tester.pumpAndSettle();
    expect(find.text('Dinner'), findsOneWidget);
    await tester.tap(find.text('Edit').first);
    await tester.pumpAndSettle();
    await tester.enterText(find.byType(TextField).first, 'Updated Birthday');
    await tester.tap(find.text('Save changes'));
    await tester.pumpAndSettle();
    expect(api.updated?['revision'], 4);
    expect(api.updated?['latitude'], 6.44);
    expect(api.updated?['radiusKm'], 5);
    expect(api.updated?['occasion'], 'Updated Birthday');
    expect(find.text('Updated Birthday'), findsOneWidget);
    await tester.tap(find.text('Archive').first);
    await tester.pumpAndSettle();
    expect(api.archived, isFalse);
    await tester.tap(find.text('Archive').last);
    await tester.pumpAndSettle();
    expect(api.archived, isTrue);
    expect(find.textContaining('archived'), findsOneWidget);
    owner.value = 'account-b';
    await tester.pumpAndSettle();
    expect(find.text('Updated Birthday'), findsNothing);
  });
}

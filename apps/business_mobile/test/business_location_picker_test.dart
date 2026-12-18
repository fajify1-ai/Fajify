import 'dart:convert';

import 'package:faji_business/core/business_api.dart';
import 'package:faji_business/core/config.dart';
import 'package:faji_business/features/business_location_picker.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:http/http.dart' as http;
import 'package:http/testing.dart';

void main() {
  testWidgets('search finds a remote venue and confirms its resolved address', (
    tester,
  ) async {
    final requests = <http.Request>[];
    final client = MockClient((request) async {
      requests.add(request);
      return http.Response(
        jsonEncode([
          {
            'address': '12 Test Street, Lekki, Lagos',
            'city': 'Lagos',
            'area': 'Lekki',
            'latitude': 6.5,
            'longitude': 3.4,
          },
        ]),
        201,
      );
    });
    addTearDown(client.close);
    final api = BusinessApiClient(
      const BusinessConfig(apiBaseUrl: 'https://api.example.test/api/v1'),
      accessToken: () async => 'test-session',
      client: client,
    );
    BusinessPlace? confirmed;
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: SingleChildScrollView(
            child: BusinessLocationPicker(
              api: api,
              onConfirm: (place) => confirmed = place,
            ),
          ),
        ),
      ),
    );
    await tester.enterText(find.byType(TextField), 'Test Street');
    await tester.pump();
    await tester.tap(find.text('Search'));
    await tester.pumpAndSettle();
    expect(
      requests.single.url.path,
      '/api/v1/business/onboarding/location-search',
    );
    expect(jsonDecode(requests.single.body), {'query': 'Test Street'});
    await tester.tap(find.text('12 Test Street, Lekki, Lagos'));
    await tester.pumpAndSettle();
    expect(confirmed, isNull);
    await tester.ensureVisible(find.text('Confirm business location'));
    await tester.tap(find.text('Confirm business location'));
    await tester.pumpAndSettle();
    expect(confirmed?.area, 'Lekki');
    expect(confirmed?.latitude, 6.5);
    expect(find.text('Latitude'), findsNothing);
    expect(find.text('Longitude'), findsNothing);
  });
}

import 'dart:typed_data';

import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:faji_business/core/models.dart';
import 'package:faji_business/features/menu.dart';

void main() {
  test('menu photo validation checks size, extension and file signature', () {
    final jpeg = Uint8List.fromList([0xff, 0xd8, 0xff, 0x00]);
    final png = Uint8List.fromList([
      0x89,
      0x50,
      0x4e,
      0x47,
      0x0d,
      0x0a,
      0x1a,
      0x0a,
      0x00,
    ]);
    final maximumSizeJpeg = Uint8List(5 * 1024 * 1024)
      ..setRange(0, 3, [0xff, 0xd8, 0xff]);
    final oversizedJpeg = Uint8List(5 * 1024 * 1024 + 1)
      ..setRange(0, 3, [0xff, 0xd8, 0xff]);

    expect(isSupportedMenuImage('dish.jpg', jpeg), isTrue);
    expect(isSupportedMenuImage('dish.PNG', png), isTrue);
    expect(isSupportedMenuImage('dish.jpg', maximumSizeJpeg), isTrue);
    expect(isSupportedMenuImage('dish.png', jpeg), isFalse);
    expect(isSupportedMenuImage('dish.gif', jpeg), isFalse);
    expect(isSupportedMenuImage('dish.jpg', oversizedJpeg), isFalse);
  });

  test('availability updates preserve locally selected menu photos', () {
    final photo = Uint8List.fromList([0xff, 0xd8, 0xff]);
    final item = MenuItem('local', 'Soup', 'Mains', 250000, imageBytes: photo);

    expect(identical(item.withAvailability(false).imageBytes, photo), isTrue);
  });

  testWidgets('menu thumbnail falls back when an image asset is missing', (
    tester,
  ) async {
    await tester.pumpWidget(
      const MaterialApp(
        home: Scaffold(
          body: MenuThumbnail(
            item: MenuItem(
              'missing',
              'Soup',
              'Mains',
              100,
              imageAsset: 'assets/menu/missing.jpg',
            ),
          ),
        ),
      ),
    );
    await tester.pumpAndSettle();

    expect(find.byIcon(Icons.restaurant_outlined), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}

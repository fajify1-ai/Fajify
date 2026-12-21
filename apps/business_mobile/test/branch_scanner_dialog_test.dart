import 'package:faji_business/core/models.dart';
import 'package:faji_business/features/branch_scanner.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

const _ready = MerchantOrder(
  '10000000-0000-4000-8000-000000000001',
  'Ready preorder',
  'Test recipient',
  2500,
  OrderStage.ready,
  1,
  pickupRequired: true,
  paymentState: 'simulated_paid',
);
const _unpaid = MerchantOrder(
  '10000000-0000-4000-8000-000000000002',
  'Unpaid preorder',
  'Test recipient',
  2500,
  OrderStage.ready,
  1,
  pickupRequired: true,
  paymentState: 'pending',
);

Future<void> open(
  WidgetTester tester,
  BranchScannerDialog dialog, {
  ValueChanged<(String, String?)?>? result,
}) async {
  await tester.pumpWidget(
    MaterialApp(
      theme: ThemeData.dark(),
      home: Builder(
        builder: (context) => Scaffold(
          body: TextButton(
            onPressed: () async {
              final proof = await showDialog<(String, String?)>(
                context: context,
                builder: (_) => dialog,
              );
              result?.call(proof);
            },
            child: const Text('Open scanner'),
          ),
        ),
      ),
    ),
  );
  await tester.tap(find.text('Open scanner'));
  await tester.pumpAndSettle();
}

void main() {
  testWidgets('bounded dialog lays out a camera LayoutBuilder at phone size', (tester) async {
    await tester.binding.setSurfaceSize(const Size(320, 480));
    addTearDown(() => tester.binding.setSurfaceSize(null));
    await open(
      tester,
      BranchScannerDialog(
        order: true,
        orders: const [_ready],
        cameraBuilder: (_, capture) => LayoutBuilder(
          builder: (_, constraints) {
            expect(constraints.hasTightWidth, isTrue);
            expect(constraints.hasTightHeight, isTrue);
            return const Center(child: Text('Preview ready'));
          },
        ),
      ),
    );

    expect(tester.takeException(), isNull);
    expect(find.text('Verify order recipient'), findsOneWidget);
    expect(find.text('Preview ready'), findsOneWidget);
    expect(find.text('Enter recipient code').hitTestable(), findsOneWidget);
    await tester.tap(find.byTooltip('Close'));
    await tester.pumpAndSettle();
    expect(find.byType(BranchScannerDialog), findsNothing);
  });

  testWidgets('order manual fallback needs an eligible order and the full code', (tester) async {
    (String, String?)? returned;
    await open(
      tester,
      BranchScannerDialog(
        order: true,
        orders: const [_ready, _unpaid],
        cameraBuilder: (_, capture) => const Center(child: Text('Camera unavailable')),
      ),
      result: (value) => returned = value,
    );
    expect(find.text('Camera unavailable'), findsOneWidget);
    await tester.tap(find.text('Enter recipient code'));
    await tester.pumpAndSettle();
    expect(find.text('Camera unavailable'), findsNothing);

    final verify = find.widgetWithText(FilledButton, 'Verify and complete');
    await tester.enterText(find.byType(TextField), 'abcd ef01 2345');
    expect(tester.widget<FilledButton>(verify).onPressed, isNull);
    await tester.tap(find.byType(DropdownButton<String>));
    await tester.pumpAndSettle();
    expect(find.textContaining('Unpaid preorder'), findsNothing);
    await tester.tap(find.textContaining('Ready preorder').last);
    await tester.pumpAndSettle();
    expect(tester.widget<FilledButton>(verify).onPressed, isNull);

    await tester.enterText(find.byType(TextField), 'abcd ef01 2345 6789');
    await tester.pump();
    expect(tester.widget<FilledButton>(verify).onPressed, isNotNull);
    await tester.tap(verify);
    await tester.pumpAndSettle();
    expect(returned, (_ready.id, 'ABCDEF0123456789'));
  });

  testWidgets('a matching scan still needs explicit confirmation', (tester) async {
    (String, String?)? returned;
    await open(
      tester,
      BranchScannerDialog(
        order: true,
        orders: const [_ready],
        cameraBuilder: (_, capture) => TextButton(
          onPressed: () => capture('FAJI-ORDER:1:${_ready.id}:ABCDEF0123456789'),
          child: const Text('Scan synthetic recipient QR'),
        ),
      ),
      result: (value) => returned = value,
    );
    await tester.tap(find.text('Scan synthetic recipient QR'));
    await tester.pumpAndSettle();
    expect(returned, isNull);
    await tester.tap(find.text('Verify and complete'));
    await tester.pumpAndSettle();
    expect(returned, (_ready.id, 'ABCDEF0123456789'));
  });
}

import 'package:faji_business/app/business_app.dart';
import 'package:faji_business/core/business_api.dart';
import 'package:faji_business/core/business_controller.dart';
import 'package:faji_business/core/models.dart';
import 'package:faji_business/core/services.dart';
import 'package:faji_business/shared/business_ui.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:go_router/go_router.dart';

const _business = ValueKey('workspace-business-trigger');
const _branch = ValueKey('workspace-branch-trigger');
const _sheet = ValueKey('workspace-picker-sheet');
const _dialog = ValueKey('workspace-picker-dialog');

Finder _choice(String id) => find.byKey(ValueKey('workspace-choice-$id'));

class _HeaderController extends BusinessController {
  _HeaderController({this.sample = false})
    : super(repository: MockBusinessRepository(delay: Duration.zero)) {
    session = SessionStatus.merchant;
    // Keep the actual ShellRoute navigator mounted for platform Back.
    state = LoadState.data;
    businessId = sample ? 'demo-lagos' : 'company-1';
    account = const BusinessIdentity(
      subject: 'fixture-merchant',
      roles: {'merchant'},
      businessMemberships: {'company-1', 'company-2'},
      membershipRoles: {'company-1': 'manager', 'company-2': 'staff'},
      membershipStatuses: {'company-1': 'approved', 'company-2': 'pending'},
    );
    if (!sample) {
      selectedBranchId = 'branch-2';
      branches = const [
        MerchantBranch(
          id: 'branch-1',
          businessId: 'company-1',
          name: 'Ikeja Lagos',
          active: true,
          timezone: 'Africa/Lagos',
        ),
        MerchantBranch(
          id: 'branch-2',
          businessId: 'company-1',
          name: 'Victoria Island branch with a long name',
          active: true,
          timezone: 'Africa/Lagos',
        ),
        MerchantBranch(
          id: 'branch-3',
          businessId: 'company-1',
          name: 'Inactive branch',
          active: false,
          timezone: 'Africa/Lagos',
        ),
      ];
    }
  }

  final bool sample;
  bool allowDraftDiscard = true;
  final businessChanges = <String>[];
  final branchChanges = <String>[];

  void setLoadState(LoadState value) {
    state = value;
    notifyListeners();
  }

  @override
  bool get isSample => sample;

  @override
  bool? get openNow => sample ? true : false;

  @override
  String businessLabel(String id) => id == 'company-1'
      ? 'A very long branded business display name'
      : 'Food Joint';

  @override
  Future<bool> checkDraft(Future<bool> Function() prompt) async =>
      allowDraftDiscard;

  @override
  Future<void> selectBusiness(String id) async {
    businessChanges.add(id);
    businessId = id;
    selectedBranchId = null;
    branches = const [];
    notifyListeners();
  }

  @override
  Future<void> selectBranch(String id) async {
    branchChanges.add(id);
    selectedBranchId = id;
    notifyListeners();
  }
}

Future<GoRouter> _mount(
  WidgetTester tester,
  _HeaderController controller, {
  required Size size,
  bool dark = false,
  double textScale = 1,
  bool highContrast = false,
  String initialLocation = '/dashboard',
}) async {
  tester.view.devicePixelRatio = 1;
  tester.view.physicalSize = size;
  addTearDown(tester.view.resetPhysicalSize);
  addTearDown(tester.view.resetDevicePixelRatio);
  final router = GoRouter(
    initialLocation: initialLocation,
    routes: [
      ShellRoute(
        builder: (context, state, child) => BusinessShell(
          controller: controller,
          location: state.uri.toString(),
          child: child,
        ),
        routes: [
          for (final path in [
            '/dashboard',
            '/profile',
            '/notifications',
            '/scan',
          ])
            GoRoute(
              path: path,
              builder: (_, state) => Center(child: Text(state.uri.toString())),
            ),
        ],
      ),
    ],
  );
  addTearDown(router.dispose);
  addTearDown(controller.dispose);
  await tester.pumpWidget(
    MaterialApp.router(
      theme: businessTheme(darkMode: dark),
      routerConfig: router,
      builder: (context, child) => MediaQuery(
        data: MediaQuery.of(context).copyWith(
          textScaler: TextScaler.linear(textScale),
          disableAnimations: true,
          highContrast: highContrast,
        ),
        child: child!,
      ),
    ),
  );
  await tester.pumpAndSettle();
  return router;
}

void main() {
  testWidgets('phone shows both clipped glass surfaces, with safe controls', (
    tester,
  ) async {
    final router = await _mount(
      tester,
      _HeaderController(),
      size: const Size(390, 812),
      dark: true,
    );
    addTearDown(tester.view.resetViewInsets);
    final header = find.byKey(const ValueKey('business-glass-toolbar'));
    final dock = find.byKey(const ValueKey('business-glass-dock'));
    for (final target in [header, dock]) {
      expect(target, findsOneWidget);
      expect(
        find.descendant(of: target, matching: find.byType(BackdropFilter)),
        findsOneWidget,
      );
      expect(
        find.descendant(of: target, matching: find.byType(ClipRRect)),
        findsOneWidget,
      );
    }
    expect(tester.getRect(header).bottom, lessThan(tester.getRect(dock).top));
    expect(
      tester
          .widget<AppBar>(find.byType(AppBar))
          .systemOverlayStyle
          ?.statusBarIconBrightness,
      Brightness.light,
    );
    await tester.tap(find.byTooltip('Notifications'));
    await tester.pumpAndSettle();
    expect(router.routeInformationProvider.value.uri.path, '/notifications');
    tester.view.viewInsets = const FakeViewPadding(bottom: 280);
    await tester.pumpAndSettle();
    expect(dock, findsNothing);
    expect(header, findsOneWidget);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets('high contrast is solid; order scanner has no glass chrome', (
    tester,
  ) async {
    final router = await _mount(
      tester,
      _HeaderController(),
      size: const Size(390, 812),
      highContrast: true,
    );
    final header = find.byKey(const ValueKey('business-glass-toolbar'));
    final dock = find.byKey(const ValueKey('business-glass-dock'));
    for (final target in [header, dock]) {
      expect(target, findsOneWidget);
      expect(
        find.descendant(of: target, matching: find.byType(BackdropFilter)),
        findsNothing,
      );
    }
    expect(
      tester
          .widget<AppBar>(find.byType(AppBar))
          .systemOverlayStyle
          ?.statusBarIconBrightness,
      Brightness.dark,
    );
    router.go('/scan?type=order');
    await tester.pumpAndSettle();
    expect(header, findsNothing);
    expect(dock, findsNothing);
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
  });

  for (final viewport in [
    (width: 320.0, scale: 1.0, inline: false, dark: false),
    (width: 412.0, scale: 1.0, inline: false, dark: true),
    (width: 599.0, scale: 1.0, inline: false, dark: true),
    (width: 600.0, scale: 1.0, inline: true, dark: false),
    (width: 712.0, scale: 1.0, inline: true, dark: true),
    (width: 712.0, scale: 1.6, inline: false, dark: true),
    (width: 759.0, scale: 1.0, inline: true, dark: false),
    (width: 760.0, scale: 1.0, inline: true, dark: true),
    (width: 1024.0, scale: 1.0, inline: true, dark: false),
    (width: 1024.0, scale: 2.0, inline: false, dark: false),
  ]) {
    testWidgets('scope controls have a balanced layout at '
        '${viewport.width} dp and ${viewport.scale}x text', (tester) async {
      final c = _HeaderController();
      await _mount(
        tester,
        c,
        size: Size(viewport.width, 900),
        dark: viewport.dark,
        textScale: viewport.scale,
      );
      final business = find.byKey(_business);
      final branch = find.byKey(_branch);
      final businessBox = tester.getRect(business);
      final branchBox = tester.getRect(branch);
      for (final box in [businessBox, branchBox]) {
        expect(box.height, greaterThanOrEqualTo(48));
        expect(box.left, greaterThanOrEqualTo(16));
        expect(box.right, lessThanOrEqualTo(viewport.width - 8));
      }
      if (viewport.inline) {
        expect(businessBox.top, closeTo(branchBox.top, 1));
        expect(businessBox.width, closeTo(branchBox.width, 1));
        expect(branchBox.left, greaterThan(businessBox.right));
        final bell = tester.getRect(find.byTooltip('Notifications'));
        expect(branchBox.right, lessThanOrEqualTo(bell.left));
      } else {
        expect(branchBox.top, greaterThanOrEqualTo(businessBox.bottom));
        expect(branchBox.left, closeTo(16, 1));
        expect(branchBox.right, closeTo(viewport.width - 16, 1));
      }
      for (final trigger in [business, branch]) {
        final surface = tester.widget<Material>(
          find.descendant(of: trigger, matching: find.byType(Material)),
        );
        expect(surface.shape, isNull, reason: 'No high-contrast border');
        expect(surface.borderRadius, isNotNull);
      }
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    });
  }

  testWidgets('compact phone keeps business and branch choices separate', (
    tester,
  ) async {
    final c = _HeaderController();
    await _mount(tester, c, size: const Size(320, 690), textScale: 1.6);
    final business = find.byKey(_business);
    final branch = find.byKey(_branch);
    expect(
      find.descendant(
        of: business,
        matching: find.text(c.businessLabel('company-1')),
      ),
      findsOneWidget,
    );
    expect(
      find.descendant(of: branch, matching: find.text(c.selectedBranch!.name)),
      findsOneWidget,
    );
    await tester.tap(business);
    await tester.pumpAndSettle();
    final sheet = find.byKey(_sheet);
    expect(sheet, findsOneWidget);
    expect(tester.getSize(sheet).width, lessThan(320));
    expect(_choice('branch-1'), findsNothing);
    expect(tester.widget<ListTile>(_choice('company-1')).selected, isTrue);
    expect(find.text('Under review'), findsOneWidget);
    await tester.tap(_choice('company-1'));
    await tester.pumpAndSettle();
    expect(c.businessChanges, isEmpty);
    expect(c.selectedBranchId, 'branch-2');

    await tester.tap(branch);
    await tester.pumpAndSettle();
    expect(_choice('company-2'), findsNothing);
    expect(tester.widget<ListTile>(_choice('branch-2')).selected, isTrue);
    expect(tester.widget<ListTile>(_choice('branch-3')).enabled, isFalse);
    expect(find.text('Inactive'), findsOneWidget);

    // Android/system back cancels without changing scope.
    await tester.binding.handlePopRoute();
    await tester.pumpAndSettle();
    expect(sheet, findsNothing);
    expect(c.branchChanges, isEmpty);
    await tester.tap(branch);
    await tester.pumpAndSettle();
    await tester.tap(_choice('branch-1'));
    await tester.pumpAndSettle();
    expect(c.branchChanges, ['branch-1']);
    expect(c.selectedBranchId, 'branch-1');
    expect(c.businessChanges, isEmpty);
    for (final blocked in [LoadState.loading, LoadState.error]) {
      c.setLoadState(blocked);
      await tester.pumpAndSettle();
      // Neither picker may open while DataGate hides the nested Navigator.
      for (final trigger in [business, branch]) {
        final ink = find.descendant(
          of: trigger,
          matching: find.byType(InkWell),
        );
        expect(tester.widget<InkWell>(ink).onTap, isNull);
      }
    }
    expect(tester.takeException(), isNull);
    await tester.pumpWidget(const SizedBox());
  });

  testWidgets(
    'wide dark dialog honors Escape, outside dismissal and account actions',
    (tester) async {
      final c = _HeaderController();
      final router = await _mount(
        tester,
        c,
        size: const Size(1024, 768),
        dark: true,
      );
      final business = find.byKey(_business);
      final dialog = find.byKey(_dialog);
      await tester.tap(business);
      await tester.pumpAndSettle();
      expect(dialog, findsOneWidget);
      // Dialog's outer Align fills the viewport; measure its bounded panel.
      final panel = find.byKey(const ValueKey('workspace-picker-panel'));
      expect(tester.getSize(panel).width, lessThanOrEqualTo(480));
      for (var i = 0; i < 6; i++) {
        await tester.sendKeyEvent(LogicalKeyboardKey.tab);
        await tester.pump();
        expect(
          FocusManager.instance.primaryFocus?.context
              ?.findAncestorWidgetOfExactType<Dialog>(),
          isNotNull,
        );
      }
      await tester.sendKeyEvent(LogicalKeyboardKey.escape);
      await tester.pumpAndSettle();
      expect(dialog, findsNothing);
      await tester.tap(business);
      await tester.pumpAndSettle();
      await tester.tapAt(const Offset(4, 10));
      await tester.pumpAndSettle();
      expect(dialog, findsNothing);
      expect(c.businessChanges, isEmpty);

      c.allowDraftDiscard = false;
      await tester.tap(business);
      await tester.pumpAndSettle();
      await tester.tap(_choice('company-2'));
      await tester.pumpAndSettle();
      expect(c.businessChanges, isEmpty);
      expect(c.selectedBranchId, 'branch-2');
      c.allowDraftDiscard = true;
      await tester.tap(business);
      await tester.pumpAndSettle();
      await tester.tap(_choice('company-2'));
      await tester.pumpAndSettle();
      expect(c.businessChanges, ['company-2']);

      for (final entry in {
        'Notifications': '/notifications',
        'Business Management': '/profile?section=management',
        'My account': '/profile',
      }.entries) {
        await tester.tap(find.byTooltip(entry.key));
        await tester.pumpAndSettle();
        expect(
          router.routeInformationProvider.value.uri.toString(),
          entry.value,
        );
      }
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    },
  );

  testWidgets(
    'sample header still switches only the offline sample workspace',
    (tester) async {
      final c = _HeaderController(sample: true);
      await _mount(tester, c, size: const Size(390, 844), dark: true);
      expect(find.byKey(_branch), findsNothing);
      await tester.tap(find.byKey(_business));
      await tester.pumpAndSettle();
      expect(find.text('Switch sample data'), findsOneWidget);
      await tester.tap(_choice('demo-island'));
      await tester.pumpAndSettle();
      expect(c.businessChanges, ['demo-island']);
      expect(c.branchChanges, isEmpty);
      expect(tester.takeException(), isNull);
      await tester.pumpWidget(const SizedBox());
    },
  );
}

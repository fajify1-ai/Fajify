import 'package:faji_app/core/theme/faji_theme.dart';
import 'package:faji_app/features/home/data/models/home_discovery_query.dart';
import 'package:faji_app/features/home/data/models/home_promo.dart';
import 'package:faji_app/features/home/data/models/whats_on_item.dart';
import 'package:faji_app/features/home/presentation/widgets/home_category_filter.dart';
import 'package:faji_app/features/home/presentation/widgets/floating_home_nav.dart';
import 'package:faji_app/features/home/presentation/widgets/home_filter_sheet.dart';
import 'package:faji_app/features/home/presentation/widgets/home_search_bar.dart';
import 'package:faji_app/features/home/presentation/widgets/promo_banner_carousel.dart';
import 'package:faji_app/features/home/presentation/widgets/whats_on_section.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

void main() {
  test(
    'discovery query trims and collapses text; only q and location serialize',
    () {
      expect(
        HomeDiscoveryQuery.normalize('  dinner   near me  '),
        'dinner near me',
      );
      expect(HomeDiscoveryQuery.normalize(' \n\t '), isNull);
      expect(HomeDiscoveryQuery.normalize('x' * 121), hasLength(120));
      expect(
        const HomeDiscoveryQuery(
          q: 'dinner',
          location: 'Victoria Island',
        ).toQueryParameters(),
        {'q': 'dinner', 'location': 'Victoria Island'},
      );
      expect(const HomeDiscoveryQuery().toQueryParameters(), isEmpty);
    },
  );

  testWidgets('search supports query entry, submit, and accessible clear', (
    tester,
  ) async {
    final controller = TextEditingController();
    final changes = <String>[];
    final submitted = <String>[];
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: Scaffold(
          body: HomeSearchBar(
            controller: controller,
            onChanged: changes.add,
            onSubmitted: submitted.add,
            onFilter: () {},
            filterActive: false,
          ),
        ),
      ),
    );
    expect(
      tester
          .getSize(find.byKey(const ValueKey('home-search-field-container')))
          .height,
      48,
    );

    await tester.enterText(
      find.byKey(const ValueKey('home-search-field')),
      ' Dinner ',
    );
    await tester.pump();
    expect(changes, [' Dinner ']);
    expect(find.byKey(const ValueKey('home-search-clear')), findsOneWidget);
    await tester.testTextInput.receiveAction(TextInputAction.search);
    expect(submitted, [' Dinner ']);
    await tester.tap(find.byKey(const ValueKey('home-search-clear')));
    await tester.pump();
    expect(controller.text, isEmpty);
    expect(changes.last, isEmpty);
    expect(find.byTooltip('Clear search'), findsNothing);
    expect(tester.takeException(), isNull);
    controller.dispose();
  });

  testWidgets(
    'venue labels are accessible but unsupported chips do not filter',
    (tester) async {
      final semantics = tester.ensureSemantics();
      final selected = <String>[];
      await tester.pumpWidget(
        MaterialApp(
          theme: FajiTheme.light,
          home: Scaffold(
            body: HomeCategoryFilter(
              selectedCategory: 'All',
              onSelected: selected.add,
            ),
          ),
        ),
      );
      expect(homeCategories, [
        'All',
        'Restaurant',
        'Beach',
        'Cinema',
        'Park',
        'Bar',
        'Club',
        'Outdoor',
      ]);
      expect(
        tester
            .getSize(find.byKey(const ValueKey('home-category-viewport')))
            .height,
        44,
      );
      expect(
        find.bySemanticsLabel(RegExp('Restaurant venue filter unavailable')),
        findsOneWidget,
      );
      await tester.tap(find.text('All'));
      expect(selected, ['All']);
      await tester.tap(find.text('Restaurant'));
      await tester.pump();
      expect(selected, ['All']);
      await tester.drag(
        find.byKey(const ValueKey('home-category-scroll')),
        const Offset(-600, 0),
      );
      await tester.pumpAndSettle();
      expect(find.text('Outdoor'), findsOneWidget);
      semantics.dispose();
    },
  );

  testWidgets(
    'filter drafts do not apply on dismissal; only literal location applies',
    (tester) async {
      await tester.pumpWidget(
        MaterialApp(theme: FajiTheme.light, home: const _FilterHarness()),
      );
      await tester.tap(find.text('Open filters'));
      await tester.pumpAndSettle();
      expect(
        find.text('Budget filtering is not available yet.'),
        findsOneWidget,
      );
      expect(
        find.text('Rating filtering is not available yet.'),
        findsOneWidget,
      );
      final locationField = find.byKey(const ValueKey('home-filter-location'));
      await tester.enterText(locationField, '  Victoria Island  ');
      await tester.binding.handlePopRoute();
      await tester.pumpAndSettle();
      expect(find.text('Applied location: none'), findsOneWidget);

      await tester.tap(find.text('Open filters'));
      await tester.pumpAndSettle();
      await tester.enterText(locationField, 'Victoria Island');
      await tester.tap(find.byKey(const ValueKey('home-filter-apply')));
      await tester.pumpAndSettle();
      expect(find.text('Applied location: Victoria Island'), findsOneWidget);

      await tester.tap(find.text('Open filters'));
      await tester.pumpAndSettle();
      await tester.tap(find.byKey(const ValueKey('home-filter-clear')));
      expect(tester.widget<TextField>(locationField).controller!.text, isEmpty);
      await tester.tap(find.byKey(const ValueKey('home-filter-apply')));
      await tester.pumpAndSettle();
      expect(find.text('Applied location: none'), findsOneWidget);
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets(
    'promotion carousel handles empty, one, multiple, and missing images',
    (tester) async {
      const first = HomePromo(
        id: 'fixture-a',
        imagePath: 'missing-image-a.png',
        eyebrow: 'TEST CONTENT',
        title: 'First approved fixture',
        ctaText: 'Open details',
      );
      const second = HomePromo(
        id: 'fixture-b',
        imagePath: '',
        eyebrow: 'TEST CONTENT',
        title: 'Second approved fixture',
        ctaText: 'Unavailable destination',
      );
      var ctaCalls = 0;
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);

      await tester.pumpWidget(
        MaterialApp(
          theme: FajiTheme.light,
          home: Scaffold(body: PromoBannerCarousel(items: [])),
        ),
      );
      expect(
        find.byKey(const ValueKey('promo-carousel-empty')),
        findsOneWidget,
      );

      await tester.pumpWidget(
        MaterialApp(
          theme: FajiTheme.light,
          home: Scaffold(body: PromoBannerCarousel(items: const [first])),
        ),
      );
      await tester.pumpAndSettle();
      expect(find.text('First approved fixture'), findsOneWidget);
      expect(
        tester.getSize(find.byKey(const ValueKey('home-promo-viewport'))),
        const Size(390, 130),
      );
      expect(find.byIcon(Icons.local_offer_outlined), findsOneWidget);
      final disabledCta = tester.widget<FilledButton>(
        find.ancestor(
          of: find.text('Open details'),
          matching: find.byType(FilledButton),
        ),
      );
      expect(disabledCta.onPressed, isNull);

      await tester.pumpWidget(
        MaterialApp(
          theme: FajiTheme.light,
          home: Scaffold(
            body: PromoBannerCarousel(
              items: const [first, second],
              onCtaPressed: (_) => ctaCalls++,
              autoplay: false,
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      await tester.drag(
        find.byKey(const ValueKey('promo-carousel-pages')),
        const Offset(-300, 0),
      );
      await tester.pumpAndSettle();
      expect(find.text('Second approved fixture'), findsOneWidget);
      expect(
        tester
            .widget<Semantics>(
              find.byKey(const ValueKey('promo-page-indicator')),
            )
            .properties
            .label,
        'Slide 2 of 2',
      );
      await tester.tap(find.text('Unavailable destination'));
      expect(ctaCalls, 1);
    },
  );

  testWidgets('reduced motion disables carousel autoplay', (tester) async {
    const slides = [
      HomePromo(
        id: 'one',
        imagePath: '',
        eyebrow: '',
        title: 'One',
        ctaText: '',
      ),
      HomePromo(
        id: 'two',
        imagePath: '',
        eyebrow: '',
        title: 'Two',
        ctaText: '',
      ),
    ];
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        builder: (context, child) => MediaQuery(
          data: MediaQuery.of(context).copyWith(disableAnimations: true),
          child: child!,
        ),
        home: const Scaffold(body: PromoBannerCarousel(items: slides)),
      ),
    );
    await tester.pump(const Duration(seconds: 9));
    expect(find.text('One'), findsOneWidget);
    expect(find.text('Two'), findsNothing);
    await tester.pumpWidget(const SizedBox.shrink());
    await tester.pump(const Duration(seconds: 9));
    expect(tester.takeException(), isNull);
  });

  testWidgets('floating navigation and action match source dimensions', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(390, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    await tester.pumpWidget(
      MaterialApp(
        home: Scaffold(
          body: FloatingHomeNav(
            onNavigation: (_) {},
            onPlanForMe: () {},
            onBrowsePlans: () {},
          ),
        ),
      ),
    );
    expect(
      tester.getSize(find.byKey(const ValueKey('home-nav-bar'))),
      const Size(342, 67),
    );
    expect(
      tester
          .getSize(find.byKey(const ValueKey('home-plan-actions-toggle')))
          .width,
      60,
    );
  });

  testWidgets('What’s On cards scroll and unavailable actions stay disabled', (
    tester,
  ) async {
    const items = [
      WhatsOnItem(
        id: 'fixture-1',
        title: 'Approved fixture one',
        category: 'Event',
        image: 'missing-event-image.png',
        ctaText: 'Open event',
      ),
      WhatsOnItem(
        id: 'fixture-2',
        title: 'Approved fixture two',
        category: 'Offer',
      ),
    ];
    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: const Scaffold(
          body: SingleChildScrollView(child: WhatsOnSection(items: items)),
        ),
      ),
    );
    await tester.pumpAndSettle();
    expect(
      find.byKey(const PageStorageKey<String>('whats-on-scroll')),
      findsOneWidget,
    );
    expect(
      tester.getSize(find.byKey(const ValueKey('whats-on-card-fixture-1'))),
      const Size(220, 165),
    );
    final seeAll = tester.widget<TextButton>(
      find.ancestor(
        of: find.text('See all'),
        matching: find.byType(TextButton),
      ),
    );
    expect(seeAll.onPressed, isNull);
    final eventCta = tester.widget<FilledButton>(
      find.ancestor(
        of: find.text('Open event'),
        matching: find.byType(FilledButton),
      ),
    );
    expect(eventCta.onPressed, isNull);
    await tester.drag(
      find.byKey(const PageStorageKey<String>('whats-on-scroll')),
      const Offset(-300, 0),
    );
    await tester.pumpAndSettle();
    expect(find.text('Approved fixture two'), findsOneWidget);

    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: Scaffold(body: WhatsOnSection(items: [])),
      ),
    );
    expect(find.byKey(const ValueKey('whats-on-empty')), findsOneWidget);
    expect(tester.takeException(), isNull);
  });
}

class _FilterHarness extends StatefulWidget {
  const _FilterHarness();

  @override
  State<_FilterHarness> createState() => _FilterHarnessState();
}

class _FilterHarnessState extends State<_FilterHarness> {
  String? appliedLocation;

  @override
  Widget build(BuildContext context) => Scaffold(
    body: Center(
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text('Applied location: ${appliedLocation ?? 'none'}'),
          TextButton(
            onPressed: () => showModalBottomSheet<void>(
              context: context,
              isScrollControlled: true,
              builder: (context) => HomeFilterSheet(
                location: appliedLocation,
                onApply: (location) {
                  setState(() => appliedLocation = location);
                  Navigator.of(context).pop();
                },
              ),
            ),
            child: const Text('Open filters'),
          ),
        ],
      ),
    ),
  );
}

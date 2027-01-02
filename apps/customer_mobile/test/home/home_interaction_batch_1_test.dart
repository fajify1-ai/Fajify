import 'package:faji_app/core/theme/faji_theme.dart';
import 'package:faji_app/features/auth/application/auth_controller.dart';
import 'package:faji_app/features/auth/domain/auth_session.dart';
import 'package:faji_app/features/auth/presentation/auth_scope.dart';
import 'package:faji_app/features/auth/presentation/customer_auth_navigation.dart';
import 'package:faji_app/features/auth/presentation/screens/user_home_screen.dart';
import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/data/models/discovery_presentations.dart';
import 'package:faji_app/features/home/data/models/home_discovery_query.dart';
import 'package:faji_app/features/home/data/repositories/home_business_repository.dart';
import 'package:faji_app/features/home/presentation/screens/customer_prototype_screens.dart';
import 'package:faji_app/features/home/presentation/screens/venue_detail_screen.dart';
import 'package:faji_app/features/home/presentation/widgets/home_filter_sheet.dart';
import 'package:faji_app/features/home/presentation/widgets/venue_card.dart';
import 'package:faji_app/features/wishlist/data/repositories/wishlist_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

import '../auth/fake_auth_repository.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets(
    'filter choices cover every location, budget and rating alternative; clear, apply and barrier close work',
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      String? appliedLocation;
      HomeDemoFilters? appliedFilters;

      await tester.pumpWidget(
        MaterialApp(
          theme: FajiTheme.light,
          home: Scaffold(
            body: Builder(
              builder: (context) => TextButton(
                onPressed: () => showModalBottomSheet<void>(
                  context: context,
                  isScrollControlled: true,
                  builder: (sheetContext) => HomeFilterSheet(
                    demoMode: true,
                    onDemoFiltersApply: (filters) =>
                        appliedFilters = filters,
                    onApply: (location) {
                      appliedLocation = location;
                      Navigator.of(sheetContext).pop();
                    },
                  ),
                ),
                child: const Text('Open filters'),
              ),
            ),
          ),
        ),
      );

      Future<void> open() async {
        await tester.tap(find.text('Open filters'));
        await tester.pumpAndSettle();
      }

      await open();
      for (final location in const [
        'Lekki',
        'Victoria Island',
        'Ikeja',
        'Ikoyi',
        'Yaba',
        'Surulere',
      ]) {
        await tester.ensureVisible(find.text(location));
        await tester.tap(find.text(location));
        await tester.pump();
        expect(
          tester
              .widget<TextField>(
                find.byKey(const ValueKey('home-filter-location')),
              )
              .controller!
              .text,
          location,
        );
      }

      for (final budget in const [
        'Under ₦10k',
        '₦10k–₦30k',
        '₦30k–₦60k',
        '₦60k–₦100k',
        '₦100k+',
      ]) {
        await tester.ensureVisible(find.text(budget));
        await tester.tap(find.text(budget));
        await tester.pump();
        expect(
          tester
              .widget<ChoiceChip>(
                find.ancestor(
                  of: find.text(budget),
                  matching: find.byType(ChoiceChip),
                ),
              )
              .selected,
          isTrue,
          reason: budget,
        );
      }
      await tester.ensureVisible(find.text('₦100k+'));
      await tester.tap(find.text('₦100k+'));
      await tester.pump();
      expect(
        tester
            .widget<ChoiceChip>(
              find.ancestor(
                of: find.text('₦100k+'),
                matching: find.byType(ChoiceChip),
              ),
            )
            .selected,
        isFalse,
      );

      for (final rating in const ['4.5+', '4.0+', '3.5+', 'Any']) {
        await tester.ensureVisible(find.text(rating));
        await tester.tap(find.text(rating));
        await tester.pump();
        expect(
          tester
              .widget<ChoiceChip>(
                find.ancestor(
                  of: find.text(rating),
                  matching: find.byType(ChoiceChip),
                ),
              )
              .selected,
          isTrue,
          reason: rating,
        );
      }

      await tester.ensureVisible(
        find.byKey(const ValueKey('home-filter-clear')),
      );
      await tester.tap(find.byKey(const ValueKey('home-filter-clear')));
      await tester.pump();
      expect(
        tester
            .widget<TextField>(
              find.byKey(const ValueKey('home-filter-location')),
            )
            .controller!
            .text,
        isEmpty,
      );
      await tester.ensureVisible(
        find.byKey(const ValueKey('home-filter-apply')),
      );
      await tester.tap(find.byKey(const ValueKey('home-filter-apply')));
      await tester.pumpAndSettle();
      expect(appliedLocation, isNull);
      expect(appliedFilters, isNull);

      await open();
      await tester.tapAt(const Offset(20, 20));
      await tester.pumpAndSettle();
      expect(find.text('Open filters'), findsOneWidget);
      expect(appliedLocation, isNull, reason: 'barrier dismissal is cancel');
      expect(appliedFilters, isNull, reason: 'barrier dismissal is cancel');
      expect(tester.takeException(), isNull);
    },
  );

  testWidgets('Home health information toggles and its panel does not navigate', (
    tester,
  ) async {
    tester.view.physicalSize = const Size(320, 844);
    tester.view.devicePixelRatio = 1;
    addTearDown(tester.view.resetPhysicalSize);
    addTearDown(tester.view.resetDevicePixelRatio);
    final venue = DiscoveryDemoPlaceholders.venues.first.summary;
    var expanded = false;
    var navigationCalls = 0;

    await tester.pumpWidget(
      MaterialApp(
        theme: FajiTheme.light,
        home: Scaffold(
          body: StatefulBuilder(
            builder: (context, setState) => VenueCard(
              venue: venue,
              isPlaceholder: true,
              demoCategoryLabel: 'Restaurant',
              demoPriceLabel: '₦25,000+',
              demoRatingLabel: '4.8',
              demoHealthScores: const [86, 94, 92],
              demoHealthInfoExpanded: expanded,
              onDemoHealthInfoChanged: (value) =>
                  setState(() => expanded = value),
              onSelected: (_) => navigationCalls++,
            ),
          ),
        ),
      ),
    );

    await tester.tap(find.byKey(ValueKey('venue-health-info-${venue.id}')));
    await tester.pumpAndSettle();
    expect(find.text('How quickly this venue responds to booking requests.'),
        findsOneWidget);
    expect(
      find.text('Average customer satisfaction from post-visit reviews.'),
      findsOneWidget,
    );
    expect(
      find.text('Consistency of food, service, and overall experience.'),
      findsOneWidget,
    );

    await tester.tap(
      find.byKey(ValueKey('venue-health-info-panel-${venue.id}')),
    );
    await tester.pumpAndSettle();
    expect(expanded, isTrue);
    expect(navigationCalls, 0, reason: 'health text consumes the tap');

    await tester.tap(find.byKey(ValueKey('venue-health-info-${venue.id}')));
    await tester.pumpAndSettle();
    expect(expanded, isFalse);
    expect(find.byKey(ValueKey('venue-health-info-panel-${venue.id}')),
        findsNothing);
    expect(navigationCalls, 0);
    expect(tester.takeException(), isNull);
  });

  testWidgets(
    "Home saved heart, notification, What's On body and See all actions respond",
    (tester) async {
      tester.view.physicalSize = const Size(390, 844);
      tester.view.devicePixelRatio = 1;
      addTearDown(tester.view.resetPhysicalSize);
      addTearDown(tester.view.resetDevicePixelRatio);
      SharedPreferences.setMockInitialValues({});
      WishlistRepository.instance.clearAccount();
      final repository = FakeAuthRepository()
        ..session = AuthSession(
          subject: 'home-interaction-batch-one',
          provider: IdentityProvider.betterAuth,
          expiresAt: DateTime.now().add(const Duration(hours: 1)),
          emailVerified: true,
          customerAccess: true,
        );
      final auth = AuthController(repository);
      await auth.restore();
      const demo = DiscoveryDemoConfiguration(requestedEnabled: true);

      await tester.pumpWidget(
        AuthScope(
          controller: auth,
          child: MaterialApp(
            theme: FajiTheme.light,
            home: UserHomeScreen(
              repository: _EmptyDiscoveryRepository(),
              demoConfiguration: demo,
            ),
            onGenerateRoute: (settings) {
              if (settings.name == CustomerDestination.planForMe) {
                return MaterialPageRoute<void>(
                  builder: (_) => const Scaffold(
                    body: Text('Plan For Me destination reached'),
                  ),
                );
              }
              if (settings.name == CustomerDestination.browsePlans) {
                return MaterialPageRoute<void>(
                  builder: (_) => const Scaffold(
                    body: Text('Browse Plans destination reached'),
                  ),
                );
              }
              if (settings.name == '/customer/notifications') {
                return MaterialPageRoute<void>(
                  builder: (_) => const Scaffold(
                    body: Text('Notifications destination reached'),
                  ),
                );
              }
              if (settings.name == CustomerDestination.offers) {
                return MaterialPageRoute<void>(
                  builder: (_) => const Scaffold(
                    body: Text('Offer destination reached'),
                  ),
                );
              }
              if (settings.name == CustomerDestination.venueDetail) {
                final destination =
                    settings.arguments! as CustomerVenueDestination;
                return MaterialPageRoute<void>(
                  builder: (_) => Scaffold(
                    body: Text('Venue ${destination.venueId}'),
                  ),
                );
              }
              return null;
            },
          ),
        ),
      );
      await tester.pumpAndSettle();

      // The four-second debug disclosure is intentionally non-interactive.
      await tester.pump(const Duration(seconds: 5));
      await tester.pumpAndSettle();

      final planActions = find.byKey(
        const ValueKey('home-plan-actions-toggle'),
      );
      await tester.tap(planActions);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Plan For Me'));
      await tester.pumpAndSettle();
      expect(find.text('Plan For Me destination reached'), findsOneWidget);
      tester.state<NavigatorState>(find.byType(Navigator).first).pop();
      await tester.pumpAndSettle();

      await tester.tap(planActions);
      await tester.pumpAndSettle();
      await tester.tap(find.text('Browse Plans'));
      await tester.pumpAndSettle();
      expect(find.text('Browse Plans destination reached'), findsOneWidget);
      tester.state<NavigatorState>(find.byType(Navigator).first).pop();
      await tester.pumpAndSettle();

      await tester.tap(find.byTooltip('Notifications'));
      await tester.pumpAndSettle();
      expect(find.text('Notifications destination reached'), findsOneWidget);
      tester.state<NavigatorState>(find.byType(Navigator).first).pop();
      await tester.pumpAndSettle();

      for (final (index, promo) in [
        (1, 'demo-promo-offer'),
        (2, 'demo-promo-rooftop'),
        (3, 'demo-promo-beach'),
        (4, 'demo-promo-city'),
      ]) {
        if (index > 1) {
          await tester.tap(find.bySemanticsLabel('Show promotion $index'));
          await tester.pump(const Duration(milliseconds: 350));
          await tester.pumpAndSettle();
        }
        final promoCta = find.byKey(ValueKey('promo-cta-$promo'));
        await tester.ensureVisible(promoCta);
        await tester.tap(promoCta);
        await tester.pumpAndSettle();
        switch (promo) {
          case 'demo-promo-offer':
            expect(find.text('Offer destination reached'), findsOneWidget);
          case 'demo-promo-rooftop':
            expect(find.text('Venue demo-venue-shiro-lagos'), findsOneWidget);
          case 'demo-promo-beach':
            expect(
              find.text('Venue demo-venue-landmark-beach'),
              findsOneWidget,
            );
          case 'demo-promo-city':
            expect(find.text('Plan For Me destination reached'), findsOneWidget);
        }
        tester.state<NavigatorState>(find.byType(Navigator).first).pop();
        await tester.pumpAndSettle();
      }

      final homeScroll = find.byKey(const ValueKey('customer-home-scroll'));
      final homeScrollable = find
          .descendant(of: homeScroll, matching: find.byType(Scrollable))
          .first;
      final festivalCard = find.byKey(
        const ValueKey('whats-on-open-demo-whats-on-festival'),
      );
      await tester.scrollUntilVisible(
        festivalCard,
        320,
        scrollable: homeScrollable,
      );
      expect(festivalCard, findsOneWidget);
      await tester.tap(festivalCard);
      await tester.pumpAndSettle();
      expect(find.byType(CustomerDemoEventDetailScreen), findsOneWidget);
      tester.state<NavigatorState>(find.byType(Navigator).first).pop();
      await tester.pumpAndSettle();

      final seeAll = find.byKey(const ValueKey('whats-on-see-all'));
      await tester.drag(homeScrollable, const Offset(0, 180));
      await tester.pumpAndSettle();
      await tester.ensureVisible(seeAll);
      await tester.tap(seeAll);
      await tester.pumpAndSettle();
      expect(find.byType(CustomerDemoEventsScreen), findsOneWidget);
      expect(find.text('Art Lagos Festival'), findsOneWidget);
      tester.state<NavigatorState>(find.byType(Navigator).first).pop();
      await tester.pumpAndSettle();

      const savedVenueId = 'demo-venue-shiro-lagos';
      final savedHeart = find.byKey(
        const ValueKey('venue-save-action-$savedVenueId'),
      );
      await tester.scrollUntilVisible(
        savedHeart,
        320,
        scrollable: homeScrollable,
      );
      await tester.tap(savedHeart);
      await tester.pumpAndSettle();
      expect(WishlistRepository.instance.isSaved(savedVenueId), isTrue);
      expect(
        tester.widget<IconButton>(savedHeart).tooltip,
        'Remove venue from wishlist',
      );
      await tester.tap(savedHeart);
      await tester.pumpAndSettle();
      expect(WishlistRepository.instance.isSaved(savedVenueId), isFalse);

      final healthInfo = find.byKey(
        const ValueKey('venue-health-info-$savedVenueId'),
      );
      await tester.drag(homeScrollable, const Offset(0, 150));
      await tester.pumpAndSettle();
      await tester.ensureVisible(healthInfo);
      await tester.tap(healthInfo);
      await tester.pumpAndSettle();
      expect(
        find.text('How quickly this venue responds to booking requests.'),
        findsOneWidget,
      );
      final healthPanel = find.byKey(
        const ValueKey('venue-health-info-panel-$savedVenueId'),
      );
      await tester.ensureVisible(healthPanel);
      await tester.tap(healthPanel);
      await tester.pumpAndSettle();
      expect(find.byType(UserHomeScreen), findsOneWidget);
      expect(find.text('Shiro Lagos'), findsOneWidget);
      expect(find.byType(VenueDetailScreen), findsNothing);
      await tester.drag(homeScrollable, const Offset(0, 150));
      await tester.pumpAndSettle();
      await tester.ensureVisible(healthInfo);
      await tester.tap(healthInfo);
      await tester.pumpAndSettle();
      expect(healthPanel, findsNothing);

      await WishlistRepository.instance.flushDemoPersistence();
      await tester.pumpWidget(const SizedBox.shrink());
      WishlistRepository.instance.clearAccount();
      await (await SharedPreferences.getInstance()).clear();
      auth.dispose();
      await repository.changes.close();
    },
  );
}

class _EmptyDiscoveryRepository extends CustomerDiscoveryRepository {
  @override
  Future<DiscoveryPage<VenueSummary>> loadHomeVenuePage({
    HomeDiscoveryQuery query = const HomeDiscoveryQuery(),
    int offset = 0,
    int limit = 20,
  }) async => const DiscoveryPage(items: [], nextOffset: null);
}

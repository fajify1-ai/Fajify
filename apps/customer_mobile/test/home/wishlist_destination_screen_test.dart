import 'package:faji_app/features/home/data/development_discovery_placeholders.dart';
import 'package:faji_app/features/home/presentation/screens/customer_prototype_screens.dart';
import 'package:faji_app/features/home/presentation/screens/temporary_home_destinations.dart';
import 'package:faji_app/features/wishlist/data/models/wishlist_item.dart';
import 'package:faji_app/features/wishlist/data/repositories/wishlist_repository.dart';
import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:shared_preferences/shared_preferences.dart';

void main() {
  TestWidgetsFlutterBinding.ensureInitialized();

  testWidgets('Wishlist opens the saved event and heart removes it', (
    tester,
  ) async {
    SharedPreferences.setMockInitialValues({});
    final repository = WishlistRepository.instance;
    repository.clearAccount();
    repository.bindDemoAccount('wishlist-screen-customer', enabled: true);
    final event = DiscoveryDemoPlaceholders.whatsOn.firstWhere(
      (item) => item.category.toLowerCase() == 'event',
    );
    await repository.toggle(WishlistItem.fromWhatsOn(event));
    await repository.flushDemoPersistence();
    final savedItemId = repository.items.single.id;

    await tester.pumpWidget(const MaterialApp(home: WishlistScreen()));
    await tester.pumpAndSettle();
    expect(find.text(event.title), findsOneWidget);
    expect(find.text('1 saved place'), findsOneWidget);

    await tester.tap(find.text('View Event'));
    await tester.pumpAndSettle();
    expect(find.byType(CustomerDemoEventDetailScreen), findsOneWidget);
    expect(find.text('Book Ticket'), findsOneWidget);
    await tester.tap(find.byIcon(Icons.arrow_back).first);
    await tester.pumpAndSettle();
    expect(find.text(event.title), findsOneWidget);

    await tester.tap(find.byKey(ValueKey('wishlist-remove-$savedItemId')));
    await tester.pumpAndSettle();
    expect(repository.items, isEmpty);
    await tester.drag(find.byType(ListView).first, const Offset(0, 900));
    await tester.pumpAndSettle();
    expect(find.text('Nothing saved yet'), findsOneWidget);
    expect(find.text('0 saved places'), findsOneWidget);

    repository.clearAccount();
    await (await SharedPreferences.getInstance()).clear();
  }, skip: !DiscoveryDemoConfiguration.development.isEnabled);
}

import 'package:flutter/material.dart';

import '../../../auth/presentation/customer_auth_navigation.dart';
import '../../data/customer_demo_commerce_state.dart';
import 'nok_review_cart_screen.dart';
import '../../../home/data/development_discovery_placeholders.dart';

/// Cross-venue cart presentation. A combined production checkout is unavailable.
class GlobalCartScreen extends StatefulWidget {
  const GlobalCartScreen({
    super.key,
    required this.onBack,
    this.onOpenRestaurant,
  });

  final VoidCallback onBack;
  final VoidCallback? onOpenRestaurant;

  @override
  State<GlobalCartScreen> createState() => _GlobalCartScreenState();
}

class _GlobalCartScreenState extends State<GlobalCartScreen> {
  static const _red = Color(0xfffa3f38);
  String _promoDraft = '';
  String? _paymentMethod;

  void _openRestaurant(BuildContext context) {
    if (widget.onOpenRestaurant != null) {
      widget.onOpenRestaurant!();
      return;
    }
    Navigator.of(context).pushNamed(
      CustomerDestination.venueDetail,
      arguments: const CustomerVenueDestination(
        venueId: 'demo-venue-dominos-pizza',
        businessId: 'demo-business-dominos-pizza',
        isPlaceholder: true,
      ),
    );
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: CustomerDemoCommerceState.instance,
    builder: (context, _) {
      final cart = CustomerDemoCommerceState.instance;
      final reviewVenues = [
        if (DiscoveryDemoConfiguration.development.isFigmaHomeReview &&
            cart.nokLines.isNotEmpty)
          'nok',
        if (DiscoveryDemoConfiguration.development.isFigmaHomeReview &&
            cart.skyLines.isNotEmpty)
          'sky',
        if (DiscoveryDemoConfiguration.development.isFigmaHomeReview &&
            cart.shiroLines.isNotEmpty)
          'shiro',
        if (DiscoveryDemoConfiguration.development.isFigmaHomeReview &&
            cart.hardRockLines.isNotEmpty)
          'hardrock',
      ];
      Widget diningCart(BuildContext ctx, String venue) => NokReviewCartScreen(
        sky: venue == 'sky',
        shiro: venue == 'shiro',
        hardRock: venue == 'hardrock',
        onAddMore: () => Navigator.of(ctx).pushNamed(
          CustomerDestination.venueDetail,
          arguments: CustomerVenueDestination(
            venueId: venue == 'sky'
                ? 'demo-venue-sky-bar'
                : venue == 'shiro'
                ? 'demo-venue-shiro-lagos'
                : venue == 'hardrock'
                ? 'demo-venue-hard-rock-cafe'
                : 'demo-venue-nok-by-alara',
            businessId: venue == 'sky'
                ? 'demo-business-sky-bar'
                : venue == 'shiro'
                ? 'demo-business-shiro-lagos'
                : venue == 'hardrock'
                ? 'demo-business-hard-rock-cafe'
                : 'demo-business-nok-by-alara',
            isPlaceholder: true,
          ),
        ),
      );
      Widget group(String venue) => Card(
        child: ListTile(
          leading: ClipRRect(
            borderRadius: BorderRadius.circular(10),
            child: Image.asset(
              venue == 'sky'
                  ? skyVenueImage
                  : venue == 'shiro'
                  ? shiroVenueImage
                  : venue == 'hardrock'
                  ? hardRockVenueImage
                  : nokVenueImage,
              width: 44,
              height: 44,
              fit: BoxFit.cover,
            ),
          ),
          title: Text(
            venue == 'sky'
                ? 'Sky Bar Lagos'
                : venue == 'shiro'
                ? 'Shiro Lagos'
                : venue == 'hardrock'
                ? 'Hard Rock Cafe'
                : 'Nok by Alara',
          ),
          subtitle: Text(
            '${cart.diningLines(sky: venue == 'sky', shiro: venue == 'shiro', hardRock: venue == 'hardrock').fold<int>(0, (sum, line) => sum + line.quantity)} items · separate review checkout',
          ),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).push(
            MaterialPageRoute<void>(builder: (ctx) => diningCart(ctx, venue)),
          ),
        ),
      );
      if (cart.lines.isEmpty && reviewVenues.length == 1) {
        return diningCart(context, reviewVenues.single);
      }
      if (cart.lines.isEmpty && reviewVenues.length > 1) {
        return Scaffold(
          appBar: AppBar(title: const Text('My Cart')),
          body: ListView(
            padding: const EdgeInsets.all(20),
            children: [for (final venue in reviewVenues) group(venue)],
          ),
        );
      }

      final content = cart.lines.isEmpty
          ? Center(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Text('🛒', style: TextStyle(fontSize: 56)),
                  const SizedBox(height: 12),
                  const Text(
                    'Your cart is empty',
                    style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800),
                  ),
                  const Text(
                    'Browse places and add items to start your order.',
                  ),
                  TextButton(
                    key: const ValueKey('global-cart-explore'),
                    onPressed: widget.onBack,
                    child: const Text(
                      'Explore restaurants',
                      style: TextStyle(color: _red),
                    ),
                  ),
                ],
              ),
            )
          : ListView(
              padding: const EdgeInsets.all(20),
              children: [
                for (final sky in reviewVenues) group(sky),
                Container(
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: const Color(0xffeeeeee)),
                  ),
                  child: Column(
                    children: [
                      Material(
                        color: Colors.white,
                        child: ListTile(
                          key: const ValueKey('global-cart-venue'),
                          onTap: () => _openRestaurant(context),
                          leading: ClipRRect(
                            borderRadius: BorderRadius.circular(10),
                            child: Image.asset(
                              'assets/home_images/photo-1513104890138-7c749659a591.jpg',
                              width: 46,
                              height: 46,
                              fit: BoxFit.cover,
                            ),
                          ),
                          title: const Text(
                            "Domino's Pizza",
                            style: TextStyle(fontWeight: FontWeight.w800),
                          ),
                          subtitle: Text(
                            '${cart.itemCount} items · ₦${cart.subtotalNaira}',
                          ),
                          trailing: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              TextButton(
                                key: const ValueKey('global-cart-add-more'),
                                onPressed: widget.onBack,
                                child: const Text(
                                  'Add more',
                                  style: TextStyle(color: _red),
                                ),
                              ),
                              IconButton(
                                key: const ValueKey('global-cart-clear-venue'),
                                tooltip: 'Remove all items from this venue',
                                onPressed: () => cart.clearVenue(
                                  CustomerDemoDeliveryMenu.venueId,
                                ),
                                icon: const Icon(Icons.close, color: _red),
                              ),
                            ],
                          ),
                        ),
                      ),
                      const Divider(height: 1),
                      for (final line in cart.lines)
                        ListTile(
                          key: ValueKey('global-cart-line-${line.item.id}'),
                          leading: ClipRRect(
                            borderRadius: BorderRadius.circular(8),
                            child: line.item.imageAsset.isEmpty
                                ? const SizedBox(
                                    width: 52,
                                    height: 52,
                                    child: Icon(Icons.restaurant),
                                  )
                                : Image.asset(
                                    line.item.imageAsset,
                                    width: 52,
                                    height: 52,
                                    fit: BoxFit.cover,
                                  ),
                          ),
                          title: Text(
                            line.item.name,
                            style: const TextStyle(fontSize: 13),
                          ),
                          subtitle: Text('₦${line.item.priceNaira}'),
                          trailing: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              IconButton(
                                key: ValueKey(
                                  'global-cart-remove-${line.item.id}',
                                ),
                                tooltip: 'Remove ${line.item.name}',
                                onPressed: () => cart.remove(line.item.id),
                                icon: const Icon(
                                  Icons.delete_outline,
                                  color: _red,
                                ),
                              ),
                              IconButton(
                                key: ValueKey(
                                  'global-cart-decrement-${line.item.id}',
                                ),
                                tooltip: 'Remove one ${line.item.name}',
                                onPressed: () => cart.decrement(line.item.id),
                                icon: const Icon(
                                  Icons.remove_circle_outline,
                                  color: _red,
                                ),
                              ),
                              Text('${line.quantity}'),
                              IconButton(
                                key: ValueKey(
                                  'global-cart-increment-${line.item.id}',
                                ),
                                tooltip: 'Add one ${line.item.name}',
                                onPressed: () => cart.increment(line.item.id),
                                icon: const Icon(Icons.add_circle, color: _red),
                              ),
                            ],
                          ),
                        ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                Container(
                  padding: const EdgeInsets.all(16),
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(18),
                  ),
                  child: Column(
                    children: [
                      _sum("Domino's Pizza", cart.subtotalNaira),
                      _sum(
                        'Service charge preview (5%)',
                        (cart.subtotalNaira * .05).round(),
                      ),
                      const Divider(),
                      _sum(
                        'Total preview',
                        (cart.subtotalNaira * 1.05).round(),
                        strong: true,
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 16),
                ExpansionTile(
                  key: const ValueKey('global-cart-promo-toggle'),
                  title: const Text('Have a promo code?'),
                  subtitle: const Text('Demo only · no discount is applied.'),
                  children: [
                    Padding(
                      padding: const EdgeInsets.fromLTRB(16, 0, 16, 12),
                      child: TextField(
                        key: const ValueKey('global-cart-promo-input'),
                        onChanged: (value) =>
                            setState(() => _promoDraft = value),
                        decoration: const InputDecoration(
                          labelText: 'Demo code reference',
                        ),
                      ),
                    ),
                  ],
                ),
                if (DiscoveryDemoConfiguration.development.isEnabled) ...[
                  const SizedBox(height: 12),
                  const Text('Payment Method'),
                  for (final method in const ['Card', 'Wallet', 'Transfer'])
                    ChoiceChip(
                      key: ValueKey(
                        'global-cart-payment-${method.toLowerCase()}',
                      ),
                      label: Text(method),
                      selected: _paymentMethod == method.toLowerCase(),
                      onSelected: (_) =>
                          setState(() => _paymentMethod = method.toLowerCase()),
                    ),
                  Text(
                    _promoDraft.isEmpty
                        ? 'Local demonstration only. Combined checkout is unavailable.'
                        : 'Code entered for preview only; no discount is applied.',
                    style: const TextStyle(fontSize: 12, color: Colors.black54),
                  ),
                ],
                const SizedBox(height: 16),
                const Text(
                  'The prototype combines items across places. Production multi-merchant checkout is not available; this is a local demonstration only.',
                  style: TextStyle(fontSize: 12, color: Colors.black54),
                ),
              ],
            );
      return Scaffold(
        backgroundColor: const Color(0xfff8f8f8),
        appBar: AppBar(
          leading: IconButton(
            key: const ValueKey('global-cart-back'),
            onPressed: widget.onBack,
            icon: const Icon(Icons.chevron_left),
          ),
          title: Column(
            children: [
              const Text(
                'My Cart',
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
              ),
              if (cart.itemCount > 0)
                Text(
                  '${cart.itemCount} items · 1 place',
                  style: const TextStyle(fontSize: 12, color: Colors.black54),
                ),
            ],
          ),
        ),
        body: content,
        bottomNavigationBar: cart.lines.isEmpty
            ? null
            : SafeArea(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: FilledButton(
                    onPressed: null,
                    style: FilledButton.styleFrom(
                      backgroundColor: _red,
                      padding: const EdgeInsets.all(16),
                    ),
                    child: const Text('Combined checkout unavailable'),
                  ),
                ),
              ),
      );
    },
  );

  static Widget _sum(String label, int value, {bool strong = false}) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 5),
    child: Row(
      children: [
        Expanded(
          child: Text(
            label,
            overflow: TextOverflow.ellipsis,
            maxLines: 1,
            style: TextStyle(fontWeight: strong ? FontWeight.w800 : null),
          ),
        ),
        const SizedBox(width: 8),
        Text(
          '₦$value',
          style: TextStyle(
            color: strong ? _red : null,
            fontWeight: strong ? FontWeight.w800 : null,
          ),
        ),
      ],
    ),
  );
}

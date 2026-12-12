import 'package:flutter/material.dart';

import '../../data/customer_demo_commerce_state.dart';

/// Cross-venue cart presentation. A combined production checkout is unavailable.
class GlobalCartScreen extends StatelessWidget {
  const GlobalCartScreen({super.key, required this.onBack});

  final VoidCallback onBack;
  static const _red = Color(0xfffa3f38);

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: CustomerDemoCommerceState.instance,
    builder: (context, _) {
      final cart = CustomerDemoCommerceState.instance;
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
                    onPressed: onBack,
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
                Container(
                  decoration: BoxDecoration(
                    color: Colors.white,
                    borderRadius: BorderRadius.circular(20),
                    border: Border.all(color: const Color(0xffeeeeee)),
                  ),
                  child: Column(
                    children: [
                      ListTile(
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
                        trailing: TextButton(
                          onPressed: onBack,
                          child: const Text(
                            'Add more',
                            style: TextStyle(color: _red),
                          ),
                        ),
                      ),
                      const Divider(height: 1),
                      for (final line in cart.lines)
                        ListTile(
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
                                onPressed: () => cart.decrement(line.item.id),
                                icon: const Icon(
                                  Icons.remove_circle_outline,
                                  color: _red,
                                ),
                              ),
                              Text('${line.quantity}'),
                              IconButton(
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
            onPressed: onBack,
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
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(
          label,
          style: TextStyle(fontWeight: strong ? FontWeight.w800 : null),
        ),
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

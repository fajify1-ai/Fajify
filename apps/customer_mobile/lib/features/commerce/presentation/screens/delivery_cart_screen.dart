import 'package:flutter/material.dart';

import '../../data/customer_demo_commerce_state.dart';

/// Opt-in demonstration cart for the Figma delivery flow. This screen is
/// intentionally local-only and never invokes order or payment APIs.
class DeliveryCartScreen extends StatefulWidget {
  const DeliveryCartScreen({
    super.key,
    required this.onBack,
    required this.onCheckout,
    this.onReviewCheckout,
  });
  final VoidCallback onBack;
  final VoidCallback onCheckout;
  final ValueChanged<DeliveryCheckoutSelection>? onReviewCheckout;

  @override
  State<DeliveryCartScreen> createState() => _DeliveryCartScreenState();
}

class DeliveryCheckoutSelection {
  const DeliveryCheckoutSelection({
    required this.lines,
    required this.address,
    required this.totalNaira,
    required this.deliveryFeeNaira,
  });
  final List<CustomerDemoCartLine> lines;
  final String address;
  final int totalNaira;
  final int deliveryFeeNaira;
}

class _DeliveryCartScreenState extends State<DeliveryCartScreen> {
  static const _red = Color(0xfffa3f38);
  bool _promoOpen = false;
  bool _addressEdit = false;
  final Set<String> _selectedSuggestions = {};
  final _address = TextEditingController(
    text: '12, Adeniran Ogunsanya street, Surulere, Lagos',
  );

  @override
  void dispose() {
    _address.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: CustomerDemoCommerceState.instance,
    builder: (context, _) {
      final cart = CustomerDemoCommerceState.instance;
      final itemCount = cart.itemCount + _selectedSuggestions.length;
      final subtotal = cart.subtotalNaira + 2000 * _selectedSuggestions.length;
      final fee = cart.deliveryOfferActive && subtotal >= 15000 ? 0 : 500;
      final total = subtotal + fee;
      return Scaffold(
        backgroundColor: const Color(0xfff8f8f8),
        appBar: AppBar(
          backgroundColor: Colors.white,
          leading: IconButton(
            onPressed: widget.onBack,
            icon: const Icon(Icons.chevron_left, size: 30),
          ),
          titleSpacing: 0,
          title: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Your Cart ($itemCount)',
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.w800,
                ),
              ),
              const Text(
                '●  Open till 09:00 pm',
                style: TextStyle(color: Color(0xff22b969), fontSize: 12),
              ),
            ],
          ),
        ),
        body: cart.lines.isEmpty
            ? const Center(child: Text('Your delivery cart is empty'))
            : ListView(
                padding: const EdgeInsets.fromLTRB(20, 16, 20, 130),
                children: [
                  _surface(
                    Row(
                      children: [
                        ClipOval(
                          child: Image.asset(
                            'assets/home_images/photo-1513104890138-7c749659a591.jpg',
                            width: 48,
                            height: 48,
                            fit: BoxFit.cover,
                          ),
                        ),
                        const SizedBox(width: 12),
                        const Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                "Domino's Pizza (Surulere)",
                                style: TextStyle(
                                  fontWeight: FontWeight.w700,
                                  fontSize: 14,
                                ),
                              ),
                              Text(
                                '✦ Verified   |   ◷ 30-45min',
                                style: TextStyle(
                                  color: Colors.black54,
                                  fontSize: 12,
                                ),
                              ),
                            ],
                          ),
                        ),
                        TextButton(
                          onPressed: widget.onBack,
                          child: const Text(
                            'Change',
                            style: TextStyle(color: _red),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  Container(
                    padding: const EdgeInsets.all(14),
                    decoration: BoxDecoration(
                      color: const Color(0xfffff5f5),
                      border: Border.all(color: const Color(0xffffd6d4)),
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Row(
                      children: [
                        Expanded(
                          child: _addressEdit
                              ? TextField(
                                  controller: _address,
                                  maxLines: 2,
                                  decoration: const InputDecoration(
                                    labelText: 'Deliver to',
                                  ),
                                )
                              : Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    const Text(
                                      'Deliver to',
                                      style: TextStyle(
                                        fontSize: 11,
                                        color: Colors.black54,
                                      ),
                                    ),
                                    SizedBox(
                                      width: 240,
                                      child: Text(
                                        _address.text,
                                        style: const TextStyle(
                                          fontWeight: FontWeight.w600,
                                          fontSize: 13,
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                        ),
                        TextButton(
                          onPressed: () =>
                              setState(() => _addressEdit = !_addressEdit),
                          child: Text(
                            _addressEdit ? 'Save' : 'Edit',
                            style: const TextStyle(color: _red),
                          ),
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 16),
                  Container(
                    clipBehavior: Clip.antiAlias,
                    decoration: BoxDecoration(
                      color: Colors.white,
                      border: Border.all(color: const Color(0xffeeeeee)),
                      borderRadius: BorderRadius.circular(16),
                    ),
                    child: Column(
                      children: [
                        for (var i = 0; i < cart.lines.length; i++) ...[
                          _deliveryLine(cart.lines[i]),
                          if (i < cart.lines.length - 1)
                            const Divider(height: 1),
                        ],
                      ],
                    ),
                  ),
                  const SizedBox(height: 20),
                  const Text(
                    'You might also like',
                    style: TextStyle(fontWeight: FontWeight.w700, fontSize: 15),
                  ),
                  const SizedBox(height: 10),
                  SizedBox(
                    height: 190,
                    child: ListView(
                      scrollDirection: Axis.horizontal,
                      children: [
                        for (final suggestion in [
                          ('s1', 'photo-1567620905732-2d1ec7ab7445.jpg'),
                          ('s2', 'photo-1574071318508-1cdbab80d002.jpg'),
                          ('s3', 'photo-1519984388953-d2406bc725e1.jpg'),
                        ])
                          Container(
                            width: 120,
                            margin: const EdgeInsets.only(right: 12),
                            decoration: BoxDecoration(
                              color: Colors.white,
                              border: Border.all(
                                color: const Color(0xffeeeeee),
                              ),
                              borderRadius: BorderRadius.circular(16),
                            ),
                            clipBehavior: Clip.antiAlias,
                            child: Column(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Image.asset(
                                  'assets/home_images/${suggestion.$2}',
                                  height: 80,
                                  width: 120,
                                  fit: BoxFit.cover,
                                  errorBuilder: (_, _, _) =>
                                      const SizedBox(height: 80),
                                ),
                                Padding(
                                  padding: const EdgeInsets.all(9),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Text(
                                        'Jollof Rice',
                                        style: TextStyle(
                                          fontSize: 12,
                                          fontWeight: FontWeight.w700,
                                        ),
                                      ),
                                      Text(
                                        '₦2,000',
                                        style: TextStyle(
                                          color: _red,
                                          fontWeight: FontWeight.w800,
                                        ),
                                      ),
                                      SizedBox(height: 3),
                                      SizedBox(
                                        width: 100,
                                        height: 32,
                                        child: OutlinedButton(
                                          key: ValueKey(
                                            'delivery-suggestion-${suggestion.$1}',
                                          ),
                                          onPressed: () => setState(() {
                                            if (!_selectedSuggestions.add(
                                              suggestion.$1,
                                            )) {
                                              _selectedSuggestions.remove(
                                                suggestion.$1,
                                              );
                                            }
                                          }),
                                          style: OutlinedButton.styleFrom(
                                            padding: EdgeInsets.zero,
                                            side: const BorderSide(
                                              color: _red,
                                              width: 2,
                                            ),
                                            shape: RoundedRectangleBorder(
                                              borderRadius:
                                                  BorderRadius.circular(9),
                                            ),
                                          ),
                                          child: Icon(
                                            _selectedSuggestions.contains(
                                                  suggestion.$1,
                                                )
                                                ? Icons.check
                                                : Icons.add,
                                            color: _red,
                                            size: 18,
                                          ),
                                        ),
                                      ),
                                    ],
                                  ),
                                ),
                              ],
                            ),
                          ),
                      ],
                    ),
                  ),
                  const SizedBox(height: 12),
                  _surface(
                    ListTile(
                      contentPadding: const EdgeInsets.symmetric(
                        horizontal: 14,
                      ),
                      leading: const Icon(Icons.sell_outlined, color: _red),
                      title: const Text(
                        'Have a promo code?',
                        style: TextStyle(fontSize: 13),
                      ),
                      trailing: TextButton(
                        onPressed: () =>
                            setState(() => _promoOpen = !_promoOpen),
                        child: const Text(
                          'Apply ›',
                          style: TextStyle(color: _red),
                        ),
                      ),
                    ),
                  ),
                  if (_promoOpen)
                    const Padding(
                      padding: EdgeInsets.only(top: 8),
                      child: TextField(
                        decoration: InputDecoration(
                          hintText: 'Enter promo code',
                          helperText:
                              'Promo redemption is not active in this demo.',
                          filled: true,
                          fillColor: Colors.white,
                          border: OutlineInputBorder(),
                        ),
                      ),
                    ),
                  const SizedBox(height: 12),
                  _surface(
                    Padding(
                      padding: const EdgeInsets.all(16),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Order Summary',
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 12),
                          _summaryRow('Subtotal ($itemCount items)', subtotal),
                          _summaryRow('Delivery Fee', fee),
                          if (cart.deliveryOfferActive)
                            Text(
                              fee == 0
                                  ? 'Weekend Special · free delivery (preview)'
                                  : 'Spend ₦15,000 to unlock free delivery (preview)',
                              style: const TextStyle(fontSize: 11),
                            ),
                          const Divider(),
                          _summaryRow('Total', total, strong: true),
                        ],
                      ),
                    ),
                  ),
                ],
              ),
        bottomNavigationBar: cart.lines.isEmpty
            ? null
            : SafeArea(
                top: false,
                child: Container(
                  padding: const EdgeInsets.fromLTRB(20, 12, 20, 12),
                  decoration: const BoxDecoration(
                    color: Colors.white,
                    border: Border(top: BorderSide(color: Color(0xffeeeeee))),
                  ),
                  child: Row(
                    children: [
                      Expanded(
                        child: Column(
                          mainAxisSize: MainAxisSize.min,
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              '$itemCount items',
                              style: const TextStyle(
                                fontSize: 11,
                                color: Colors.black54,
                              ),
                            ),
                            Text(
                              '₦${total.toStringAsFixed(0)}',
                              style: const TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ],
                        ),
                      ),
                      FilledButton(
                        onPressed: () {
                          if (_address.text.trim().isEmpty) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              const SnackBar(
                                content: Text('Enter a delivery address.'),
                              ),
                            );
                            return;
                          }
                          final review = widget.onReviewCheckout;
                          if (review == null) {
                            widget.onCheckout();
                            return;
                          }
                          final lines = <CustomerDemoCartLine>[
                            ...cart.lines,
                            for (final suggestion in [
                              ('s1', 'photo-1567620905732-2d1ec7ab7445.jpg'),
                              ('s2', 'photo-1574071318508-1cdbab80d002.jpg'),
                              ('s3', 'photo-1519984388953-d2406bc725e1.jpg'),
                            ])
                              if (_selectedSuggestions.contains(suggestion.$1))
                                CustomerDemoCartLine(
                                  item: CustomerDemoMenuItem(
                                    id: 'demo-delivery-suggestion-${suggestion.$1}',
                                    name: 'Jollof Rice',
                                    description: 'Design preview add-on',
                                    tag: '',
                                    tagColor: 0xfffa3f38,
                                    priceNaira: 2000,
                                    rating: '',
                                    reviewCount: '',
                                    imageAsset:
                                        'assets/home_images/${suggestion.$2}',
                                    category: 'Extras',
                                  ),
                                  quantity: 1,
                                ),
                          ];
                          review(
                            DeliveryCheckoutSelection(
                              lines: List.unmodifiable(lines),
                              address: _address.text.trim(),
                              totalNaira: total,
                              deliveryFeeNaira: fee,
                            ),
                          );
                        },
                        style: FilledButton.styleFrom(
                          backgroundColor: _red,
                          padding: const EdgeInsets.symmetric(
                            horizontal: 20,
                            vertical: 15,
                          ),
                        ),
                        child: const Text(
                          'Proceed to Checkout',
                          style: TextStyle(fontWeight: FontWeight.w800),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
      );
    },
  );

  Widget _deliveryLine(CustomerDemoCartLine line) => Padding(
    padding: const EdgeInsets.all(12),
    child: Row(
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(12),
          child: line.item.imageAsset.isEmpty
              ? const SizedBox(
                  width: 80,
                  height: 72,
                  child: Icon(Icons.restaurant),
                )
              : Image.asset(
                  line.item.imageAsset,
                  width: 80,
                  height: 72,
                  fit: BoxFit.cover,
                ),
        ),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                line.item.name,
                style: const TextStyle(
                  fontWeight: FontWeight.w800,
                  fontSize: 13,
                ),
              ),
              Text(
                line.item.description,
                style: const TextStyle(fontSize: 11, color: Colors.black54),
              ),
              Text(
                '🎉 ${line.item.tag}',
                style: const TextStyle(fontSize: 11, color: _red),
              ),
              Text(
                '₦${line.item.priceNaira}',
                style: const TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
        ),
        Column(
          crossAxisAlignment: CrossAxisAlignment.end,
          children: [
            IconButton(
              key: ValueKey('delivery-cart-remove-${line.item.id}'),
              tooltip: 'Remove ${line.item.name}',
              onPressed: () =>
                  CustomerDemoCommerceState.instance.remove(line.item.id),
              icon: const Icon(Icons.delete_outline, size: 18),
              constraints: const BoxConstraints.tightFor(width: 30, height: 28),
              padding: EdgeInsets.zero,
            ),
            Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                IconButton(
                  key: ValueKey('delivery-cart-decrement-${line.item.id}'),
                  onPressed: () => CustomerDemoCommerceState.instance.decrement(
                    line.item.id,
                  ),
                  icon: const Icon(Icons.remove, color: _red, size: 18),
                  constraints: const BoxConstraints.tightFor(
                    width: 28,
                    height: 30,
                  ),
                  padding: EdgeInsets.zero,
                ),
                Text('${line.quantity}'),
                IconButton(
                  key: ValueKey('delivery-cart-increment-${line.item.id}'),
                  onPressed: () => CustomerDemoCommerceState.instance.increment(
                    line.item.id,
                  ),
                  icon: const Icon(Icons.add, color: _red, size: 18),
                  constraints: const BoxConstraints.tightFor(
                    width: 28,
                    height: 30,
                  ),
                  padding: EdgeInsets.zero,
                ),
              ],
            ),
            Text(
              '₦${line.totalNaira}',
              style: const TextStyle(fontWeight: FontWeight.w800, fontSize: 13),
            ),
          ],
        ),
      ],
    ),
  );

  Widget _surface(Widget child) => Container(
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(
      color: Colors.white,
      border: Border.all(color: const Color(0xffeeeeee)),
      borderRadius: BorderRadius.circular(16),
    ),
    child: Material(
      color: Colors.white,
      borderRadius: BorderRadius.circular(16),
      child: child,
    ),
  );
  Widget _summaryRow(String label, int amount, {bool strong = false}) =>
      Padding(
        padding: const EdgeInsets.symmetric(vertical: 4),
        child: Row(
          mainAxisAlignment: MainAxisAlignment.spaceBetween,
          children: [
            Expanded(
              child: Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  fontSize: strong ? 14 : 13,
                  fontWeight: strong ? FontWeight.w800 : FontWeight.normal,
                ),
              ),
            ),
            const SizedBox(width: 8),
            Text(
              '₦$amount',
              style: TextStyle(
                color: strong ? _red : null,
                fontWeight: strong ? FontWeight.w800 : FontWeight.normal,
              ),
            ),
          ],
        ),
      );
}

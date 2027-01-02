import 'package:flutter/material.dart';

import '../../../auth/presentation/auth_scope.dart';
import '../../../auth/presentation/customer_auth_navigation.dart';
import '../../../home/data/development_discovery_placeholders.dart';
import '../../data/customer_demo_commerce_state.dart';
import 'order_tracking_screen.dart';

const hardRockVenueImage =
    'assets/home_images/photo-1568644396922-5c3bfae12521.jpg';
const parkVenueImage =
    'assets/home_images/photo-1566073771259-6a8506099945.jpg';
const silverbirdVenueImage =
    'assets/home_images/photo-1517604931442-7e0c8ed2963c.jpg';
const nokVenueImage = 'assets/home_images/photo-1649970967701-7ad717f520a4.jpg';
const skyVenueImage = 'assets/home_images/photo-1658394818344-20f0f11a9121.jpg';
const shiroVenueImage =
    'assets/home_images/photo-1414235077428-338989a2e8c0.jpg';
const landmarkVenueImage =
    'assets/home_images/photo-1507525428034-b723cf961d3e.jpg';
const _red = Color(0xfffa3f38);
String nokMoney(int value) =>
    '₦${value.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',')}';
bool _canReview(BuildContext context) {
  final auth = AuthScope.maybeOf(context);
  final subject = CustomerDemoCommerceState.instance.accountSubject;
  return DiscoveryDemoConfiguration.development.isFigmaHomeReview &&
      auth?.canAccessCustomer == true &&
      subject != null &&
      auth?.state.session?.subject == subject;
}

class NokReviewCartScreen extends StatefulWidget {
  const NokReviewCartScreen({
    super.key,
    required this.onAddMore,
    this.sky = false,
    this.shiro = false,
    this.hardRock = false,
  });
  final bool sky;
  final bool shiro;
  final bool hardRock;
  final VoidCallback onAddMore;
  @override
  State<NokReviewCartScreen> createState() => _NokReviewCartScreenState();
}

class _NokReviewCartScreenState extends State<NokReviewCartScreen> {
  final _store = CustomerDemoCommerceState.instance;
  String get _merchant => widget.sky
      ? 'Sky Bar Lagos'
      : widget.shiro
      ? 'Shiro Lagos'
      : widget.hardRock
      ? 'Hard Rock Cafe'
      : 'Nok by Alara';
  String get _image => widget.sky
      ? skyVenueImage
      : widget.shiro
      ? shiroVenueImage
      : widget.hardRock
      ? hardRockVenueImage
      : nokVenueImage;
  final _code = TextEditingController();
  bool _promoOpen = false;
  String? _notice;
  String? _payment;
  bool _placed = false;
  @override
  void dispose() {
    _code.dispose();
    super.dispose();
  }

  Widget _panel(Widget child) => Card(
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
    elevation: 0,
    margin: const EdgeInsets.only(bottom: 14),
    child: Padding(padding: const EdgeInsets.all(14), child: child),
  );
  void _previewOrder(List<CustomerDemoCartLine> lines, int total) {
    if (_placed || _payment == null || lines.isEmpty || !_canReview(context)) {
      return;
    }
    final order = NokReviewOrder(
      lines: List.unmodifiable(lines),
      totalNaira: total,
      sky: widget.sky,
      shiro: widget.shiro,
      hardRock: widget.hardRock,
    );
    if (!_store.recordNokOrder(order)) return;
    _placed = true;
    Navigator.of(context).pushReplacement(
      MaterialPageRoute<void>(
        builder: (_) => NokReviewOrderTracking(order: order),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (!_canReview(context)) {
      return const Scaffold(
        body: Center(child: Text('Cart preview unavailable.')),
      );
    }
    return AnimatedBuilder(
      animation: _store,
      builder: (context, _) {
        final lines = _store.diningLines(
          sky: widget.sky,
          shiro: widget.shiro,
          hardRock: widget.hardRock,
        );
        final subtotal = lines.fold<int>(
          0,
          (sum, line) => sum + line.totalNaira,
        );
        final fee = (subtotal * .05).round();
        final total = subtotal + fee;
        final count = lines.fold<int>(0, (sum, line) => sum + line.quantity);
        return Scaffold(
          appBar: AppBar(
            title: const Text(
              'My Cart',
              style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
            ),
          ),
          body: lines.isEmpty
              ? Center(
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Icon(
                        Icons.shopping_bag_outlined,
                        size: 52,
                        color: _red,
                      ),
                      const SizedBox(height: 10),
                      const Text('Your cart is empty'),
                      TextButton(
                        onPressed: widget.onAddMore,
                        child: const Text('Explore restaurants'),
                      ),
                    ],
                  ),
                )
              : ListView(
                  padding: const EdgeInsets.all(18),
                  children: [
                    Text(
                      '$count item${count == 1 ? '' : 's'} from 1 place',
                      style: const TextStyle(fontSize: 12),
                    ),
                    const SizedBox(height: 10),
                    _panel(
                      Column(
                        children: [
                          Row(
                            children: [
                              ClipRRect(
                                borderRadius: BorderRadius.circular(10),
                                child: Image.asset(
                                  _image,
                                  width: 44,
                                  height: 44,
                                  fit: BoxFit.cover,
                                ),
                              ),
                              const SizedBox(width: 8),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      _merchant,
                                      style: TextStyle(
                                        fontWeight: FontWeight.w800,
                                        fontSize: 14,
                                      ),
                                    ),
                                    Text(
                                      nokMoney(subtotal),
                                      style: const TextStyle(fontSize: 12),
                                    ),
                                  ],
                                ),
                              ),
                              TextButton(
                                onPressed: widget.onAddMore,
                                child: const Text(
                                  'Add more',
                                  style: TextStyle(fontSize: 12),
                                ),
                              ),
                              IconButton(
                                tooltip: widget.sky
                                    ? 'Clear Sky Bar cart'
                                    : widget.shiro
                                    ? 'Clear Shiro cart'
                                    : widget.hardRock
                                    ? 'Clear Hard Rock cart'
                                    : 'Clear Nok cart',
                                onPressed: () => _store.clearDiningCart(
                                  sky: widget.sky,
                                  shiro: widget.shiro,
                                  hardRock: widget.hardRock,
                                ),
                                icon: const Icon(
                                  Icons.close,
                                  color: _red,
                                  size: 20,
                                ),
                              ),
                            ],
                          ),
                          const Divider(),
                          for (final line in lines)
                            Padding(
                              padding: const EdgeInsets.symmetric(vertical: 6),
                              child: Row(
                                children: [
                                  ClipRRect(
                                    borderRadius: BorderRadius.circular(10),
                                    child: line.item.imageAsset.isEmpty
                                        ? const SizedBox(
                                            width: 56,
                                            height: 56,
                                            child: Icon(
                                              Icons.restaurant_outlined,
                                            ),
                                          )
                                        : Image.asset(
                                            line.item.imageAsset,
                                            width: 56,
                                            height: 56,
                                            fit: BoxFit.cover,
                                          ),
                                  ),
                                  const SizedBox(width: 10),
                                  Expanded(
                                    child: Column(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        Text(
                                          line.item.name,
                                          style: const TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                        Text(
                                          nokMoney(line.item.priceNaira),
                                          style: const TextStyle(
                                            fontSize: 13,
                                            color: _red,
                                            fontWeight: FontWeight.w700,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  IconButton(
                                    key: ValueKey(
                                      'nok-cart-minus-${line.item.id}',
                                    ),
                                    tooltip: 'Remove one ${line.item.name}',
                                    onPressed: () =>
                                        _store.decrement(line.item.id),
                                    icon: const Icon(
                                      Icons.remove_circle_outline,
                                      color: _red,
                                    ),
                                  ),
                                  Text('${line.quantity}'),
                                  IconButton(
                                    key: ValueKey(
                                      'nok-cart-plus-${line.item.id}',
                                    ),
                                    tooltip: 'Add one ${line.item.name}',
                                    onPressed: () =>
                                        _store.increment(line.item.id),
                                    icon: const Icon(
                                      Icons.add_circle,
                                      color: _red,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          const Divider(),
                          ListTile(
                            contentPadding: EdgeInsets.zero,
                            leading: const Icon(
                              Icons.calendar_month_outlined,
                              color: _red,
                            ),
                            title: const Text(
                              'Also want to book a table?',
                              style: TextStyle(
                                fontSize: 13,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            subtitle: const Text(
                              'Add a reservation from the venue page',
                              style: TextStyle(fontSize: 11),
                            ),
                            trailing: const Icon(Icons.chevron_right),
                            onTap: widget.onAddMore,
                          ),
                        ],
                      ),
                    ),
                    _panel(
                      Column(
                        children: [
                          ListTile(
                            contentPadding: EdgeInsets.zero,
                            leading: const Icon(
                              Icons.local_offer_outlined,
                              color: _red,
                            ),
                            title: const Text(
                              'Have a promo code?',
                              style: TextStyle(fontSize: 13),
                            ),
                            trailing: const Text(
                              'Apply ›',
                              style: TextStyle(color: _red),
                            ),
                            onTap: () =>
                                setState(() => _promoOpen = !_promoOpen),
                          ),
                          if (_promoOpen) ...[
                            Row(
                              children: [
                                Expanded(
                                  child: TextField(
                                    controller: _code,
                                    decoration: const InputDecoration(
                                      hintText: 'Enter promo code',
                                    ),
                                  ),
                                ),
                                const SizedBox(width: 8),
                                FilledButton(
                                  onPressed: () => setState(
                                    () => _notice =
                                        !widget.sky &&
                                            !widget.shiro &&
                                            !widget.hardRock &&
                                            _code.text.trim().toUpperCase() ==
                                                'FAJIFY50'
                                        ? 'FAJIFY50 is the demo reservation offer. Use it when booking a table; real redemption requires the backend.'
                                        : 'This promo code is not available in the review.',
                                  ),
                                  child: const Text('Apply'),
                                ),
                              ],
                            ),
                            if (_notice != null)
                              Padding(
                                padding: const EdgeInsets.only(top: 8),
                                child: Text(
                                  _notice!,
                                  style: const TextStyle(fontSize: 12),
                                ),
                              ),
                          ],
                        ],
                      ),
                    ),
                    _panel(
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Order Summary',
                            style: TextStyle(
                              fontSize: 15,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          const SizedBox(height: 10),
                          _sum(_merchant, subtotal),
                          _sum('Service charge preview (5%)', fee),
                          const Divider(),
                          _sum('Total', total, strong: true),
                        ],
                      ),
                    ),
                    _panel(
                      Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          const Text(
                            'Payment Method',
                            style: TextStyle(
                              fontWeight: FontWeight.w800,
                              fontSize: 15,
                            ),
                          ),
                          const Text(
                            'Demo selection only. No charge will be taken.',
                            style: TextStyle(fontSize: 11),
                          ),
                          for (final (id, name, colors) in [
                            (
                              'visa',
                              'VISA · •••• 4242',
                              [
                                const Color(0xff1a1a2e),
                                const Color(0xff16213e),
                              ],
                            ),
                            (
                              'mastercard',
                              'MASTERCARD · •••• 1984',
                              [
                                const Color(0xff2d1b69),
                                const Color(0xff11998e),
                              ],
                            ),
                          ])
                            Padding(
                              padding: const EdgeInsets.only(top: 10),
                              child: InkWell(
                                borderRadius: BorderRadius.circular(14),
                                key: ValueKey('nok-cart-pay-$id'),
                                onTap: () => setState(() => _payment = id),
                                child: Container(
                                  padding: const EdgeInsets.all(16),
                                  decoration: BoxDecoration(
                                    gradient: LinearGradient(colors: colors),
                                    borderRadius: BorderRadius.circular(14),
                                    border: Border.all(
                                      color: _payment == id
                                          ? _red
                                          : Colors.transparent,
                                      width: 2,
                                    ),
                                  ),
                                  child: Row(
                                    children: [
                                      Expanded(
                                        child: Text(
                                          name,
                                          style: const TextStyle(
                                            color: Colors.white,
                                            fontWeight: FontWeight.w800,
                                          ),
                                        ),
                                      ),
                                      Icon(
                                        _payment == id
                                            ? Icons.check_circle
                                            : Icons.radio_button_unchecked,
                                        color: Colors.white,
                                      ),
                                    ],
                                  ),
                                ),
                              ),
                            ),
                          ListTile(
                            contentPadding: EdgeInsets.zero,
                            key: const ValueKey('nok-cart-pay-transfer'),
                            title: const Text('Bank Transfer'),
                            subtitle: const Text('Preview only'),
                            leading: const Icon(
                              Icons.account_balance_outlined,
                              color: _red,
                            ),
                            trailing: Icon(
                              _payment == 'transfer'
                                  ? Icons.check_circle
                                  : Icons.radio_button_unchecked,
                            ),
                            onTap: () => setState(() => _payment = 'transfer'),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
          bottomNavigationBar: lines.isEmpty
              ? null
              : SafeArea(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        if (_payment == null)
                          const Text(
                            'Select a payment method to continue',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 11),
                          ),
                        FilledButton(
                          key: const ValueKey('nok-cart-place-preview'),
                          onPressed: _payment == null
                              ? null
                              : () => _previewOrder(lines, total),
                          style: FilledButton.styleFrom(
                            backgroundColor: _red,
                            foregroundColor: Colors.white,
                            padding: const EdgeInsets.all(15),
                          ),
                          child: Text(
                            'Preview order · ${nokMoney(total)}',
                            style: const TextStyle(fontWeight: FontWeight.w800),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
        );
      },
    );
  }

  Widget _sum(String label, int value, {bool strong = false}) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 4),
    child: Row(
      children: [
        Expanded(
          child: Text(
            label,
            style: TextStyle(
              fontSize: 13,
              fontWeight: strong ? FontWeight.w800 : null,
            ),
          ),
        ),
        Text(
          nokMoney(value),
          style: TextStyle(
            fontWeight: strong ? FontWeight.w800 : null,
            color: strong ? _red : null,
          ),
        ),
      ],
    ),
  );
}

class NokReviewOrderTracking extends StatelessWidget {
  const NokReviewOrderTracking({super.key, required this.order});
  final NokReviewOrder order;
  @override
  Widget build(BuildContext context) {
    if (!_canReview(context)) {
      return const Scaffold(
        body: Center(child: Text('Order preview unavailable.')),
      );
    }
    return OrderTrackingScreen(
      merchantName: order.merchantName,
      imageAsset: order.delivery
          ? 'assets/home_images/photo-1513104890138-7c749659a591.jpg'
          : order.sky
          ? skyVenueImage
          : order.shiro
          ? shiroVenueImage
          : order.hardRock
          ? hardRockVenueImage
          : nokVenueImage,
      totalLabel: nokMoney(order.totalNaira),
      itemLabel: '${order.count} items · demo only',
      onBack: () => Navigator.of(context).maybePop(),
      onHome: () => Navigator.of(context).popUntil(
        (route) =>
            route.settings.name == CustomerDestination.home || route.isFirst,
      ),
      onMyOrders: () => Navigator.of(context).push(
        MaterialPageRoute<void>(builder: (_) => const NokReviewOrdersScreen()),
      ),
    );
  }
}

class NokReviewOrdersScreen extends StatelessWidget {
  const NokReviewOrdersScreen({super.key});
  @override
  Widget build(BuildContext context) {
    if (!_canReview(context)) {
      return const Scaffold(
        body: Center(child: Text('Order preview unavailable.')),
      );
    }
    return Scaffold(
      appBar: AppBar(title: const Text('My Orders')),
      body: ListView(
        padding: const EdgeInsets.all(20),
        children: [
          const Text(
            'Local order previews only. No restaurant or courier has been contacted.',
            style: TextStyle(fontSize: 12),
          ),
          if (CustomerDemoCommerceState.instance.nokOrders.isEmpty)
            const Padding(
              padding: EdgeInsets.all(20),
              child: Text('No demo orders yet.'),
            ),
          for (final order in CustomerDemoCommerceState.instance.nokOrders)
            NokReviewOrderCard(order: order),
        ],
      ),
    );
  }
}

class NokReviewOrderCard extends StatelessWidget {
  const NokReviewOrderCard({super.key, required this.order});
  final NokReviewOrder order;
  @override
  Widget build(BuildContext context) => Card(
    child: Padding(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(10),
                child: Image.asset(
                  order.delivery
                      ? 'assets/home_images/photo-1513104890138-7c749659a591.jpg'
                      : order.sky
                      ? skyVenueImage
                      : order.shiro
                      ? shiroVenueImage
                      : order.hardRock
                      ? hardRockVenueImage
                      : nokVenueImage,
                  width: 52,
                  height: 52,
                  fit: BoxFit.cover,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Text(
                  order.merchantName,
                  style: TextStyle(fontWeight: FontWeight.w800),
                ),
              ),
              Text(
                nokMoney(order.totalNaira),
                style: const TextStyle(
                  color: _red,
                  fontWeight: FontWeight.w700,
                ),
              ),
            ],
          ),
          for (final line in order.lines)
            Padding(
              padding: const EdgeInsets.only(top: 6),
              child: Text(
                '${line.quantity} × ${line.item.name}',
                style: const TextStyle(fontSize: 12),
              ),
            ),
          OutlinedButton(
            onPressed: () => Navigator.of(context).push(
              MaterialPageRoute<void>(
                builder: (_) => NokReviewOrderTracking(order: order),
              ),
            ),
            child: const Text('Track preview'),
          ),
        ],
      ),
    ),
  );
}

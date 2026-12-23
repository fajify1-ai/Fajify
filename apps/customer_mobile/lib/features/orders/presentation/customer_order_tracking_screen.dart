import 'package:flutter/material.dart';

import '../../../core/theme/faji_colors.dart';
import '../../cart/data/cart_models.dart' show formatMinorUnitsBigInt, isUuid;
import '../application/orders_controller.dart';
import '../data/order_models.dart';

/// Uses only merchant/server order states. A driver map, delivery ETA and
/// simulated status transitions must not be presented as real fulfilment.
class CustomerOrderTrackingScreen extends StatefulWidget {
  const CustomerOrderTrackingScreen({
    required this.controller, required this.subject, required this.orderId, super.key,
  });
  final OrdersController controller;
  final String subject, orderId;

  @override
  State<CustomerOrderTrackingScreen> createState() => _CustomerOrderTrackingScreenState();
}

class _CustomerOrderTrackingScreenState extends State<CustomerOrderTrackingScreen> {
  CustomerOrderDetail? _detail;
  String? _error;
  bool _loading = true;
  int _generation = 0;

  bool get _active => widget.controller.subject == widget.subject;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (!_active || !isUuid(widget.orderId)) {
      if (mounted) setState(() => _loading = false);
      return;
    }
    final generation = ++_generation;
    setState(() { _loading = true; _error = null; });
    try {
      final value = await widget.controller.detail(widget.subject, widget.orderId);
      if (!mounted || !_active || generation != _generation) return;
      setState(() {
        if (value == null || value.order.id != widget.orderId) {
          _error = 'Order status could not be verified. Refresh to try again.';
        } else {
          _detail = value;
        }
      });
    } catch (_) {
      if (mounted && _active && generation == _generation) {
        setState(() => _error = 'Unable to refresh order status.');
      }
    } finally {
      if (mounted && generation == _generation) setState(() => _loading = false);
    }
  }

  static const _stages = [
    (CustomerOrderStatus.placed, 'Order placed', Icons.receipt_long_outlined),
    (CustomerOrderStatus.accepted, 'Accepted', Icons.check_circle_outline),
    (CustomerOrderStatus.preparing, 'Preparing', Icons.restaurant_outlined),
    (CustomerOrderStatus.ready, 'Ready', Icons.shopping_bag_outlined),
    (CustomerOrderStatus.fulfilled, 'Fulfilled', Icons.verified_outlined),
  ];

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(title: const Text('Order tracking'), actions: [
      IconButton(tooltip: 'Refresh server status', onPressed: _loading ? null : _load,
        icon: const Icon(Icons.refresh)),
    ]),
    body: AnimatedBuilder(animation: widget.controller, builder: (context, _) {
      if (!_active) return const Center(child: Text('Sign in to view your order.'));
      final detail = _detail;
      if (detail == null) {
        if (_loading) return const Center(child: CircularProgressIndicator());
        return Center(child: TextButton(onPressed: _load,
          child: Text(_error ?? 'Order is unavailable. Try again.')));
      }
      final order = detail.order;
      final cancelled = order.status == CustomerOrderStatus.cancelled;
      final index = _stages.indexWhere((stage) => stage.$1 == order.status);
      return RefreshIndicator(
        onRefresh: _load,
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(18),
          children: [
            if (_loading) const LinearProgressIndicator(),
            if (_error != null) Text(_error!, style: const TextStyle(color: FajiColors.primary)),
            Card(child: Padding(
              padding: const EdgeInsets.all(20),
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text('Order ${order.id.substring(0, 8)}',
                  style: const TextStyle(fontSize: 23, fontWeight: FontWeight.w800)),
                const SizedBox(height: 8),
                Text('Current server status: ${cancelled ? "Cancelled" : _stages[index].$2}',
                  style: const TextStyle(color: FajiColors.primary, fontWeight: FontWeight.w700)),
                const SizedBox(height: 8),
                Text('Total: ${formatMinorUnitsBigInt(BigInt.parse(order.totalMinor), order.currency)}'),
              ]),
            )),
            const SizedBox(height: 12),
            const Text('Order progress', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800)),
            Card(child: Column(children: [
              if (cancelled)
                const ListTile(leading: Icon(Icons.cancel_outlined, color: FajiColors.primary), title: Text('Cancelled'),
                  subtitle: Text('The server reports that this order is cancelled.'))
              else
                for (var i = 0; i < _stages.length; i++)
                  ListTile(
                    key: ValueKey('order-stage-${_stages[i].$1.name}'),
                    leading: Icon(_stages[i].$3,
                      color: i <= index ? FajiColors.primary : FajiColors.textSecondary),
                    title: Text(_stages[i].$2),
                    subtitle: Text(i < index ? 'Previous stage' : i == index ? 'Current status' : 'Pending'),
                    trailing: i < index ? const Icon(Icons.check) : null,
                  ),
            ])),
            const SizedBox(height: 12),
            const Text('Order items', style: TextStyle(fontSize: 19, fontWeight: FontWeight.w800)),
            Card(child: Column(children: [
              for (var i = 0; i < detail.items.length; i++)
                ListTile(
                  title: Text('Item ${i + 1} · ${detail.items[i].catalogueId.substring(0, 8)}'),
                  subtitle: Text('${detail.items[i].quantity} × ${formatMinorUnitsBigInt(BigInt.parse(detail.items[i].unitPriceMinor), order.currency)}'),
                ),
            ])),
            const SizedBox(height: 12),
            const Text('Live rider location and delivery ETA are not available from the server.',
              style: TextStyle(color: FajiColors.textSecondary)),
          ],
        ),
      );
    }),
  );
}

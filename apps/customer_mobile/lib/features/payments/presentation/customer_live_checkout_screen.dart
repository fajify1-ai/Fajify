import 'package:flutter/material.dart';

import '../../../core/customer_api/customer_api.dart' show createRequestKey;
import '../../../core/theme/faji_colors.dart';
import '../../auth/presentation/customer_auth_navigation.dart';
import '../../cart/application/cart_controller.dart';
import '../../cart/data/cart_models.dart';
import '../../cart/presentation/cart_quote_thumbnail.dart';
import '../../orders/application/orders_controller.dart';
import '../../orders/data/order_models.dart';
import '../application/payment_controller.dart';
import '../data/payment_models.dart';

/// The real checkout review uses a single branch's current server quote.
/// Payment collection is not supported by this build; a prepared intent is
/// never treated as proof of payment.
class CustomerLiveCheckoutScreen extends StatefulWidget {
  const CustomerLiveCheckoutScreen({
    required this.cart,
    required this.orders,
    required this.payments,
    required this.subject,
    required this.branchId,
    super.key,
  });
  final CartController cart;
  final OrdersController orders;
  final PaymentController payments;
  final String subject, branchId;

  @override
  State<CustomerLiveCheckoutScreen> createState() => _CustomerLiveCheckoutScreenState();
}

class _CustomerLiveCheckoutScreenState extends State<CustomerLiveCheckoutScreen> {
  late String _orderKey = createRequestKey();
  late final String _paymentKey = createRequestKey();
  CustomerOrderDetail? _placed;
  PreparedPaymentIntent? _intent;
  PaymentStatusView? _payment;
  bool _busy = false;
  bool _delivery = false;
  final _address = TextEditingController();
  String? _error;

  bool get _active => widget.cart.subject == widget.subject &&
      widget.orders.subject == widget.subject;

  @override
  void dispose() {
    _address.dispose();
    super.dispose();
  }

  Future<void> _place() async {
    if (!_active || _busy || _placed != null) return;
    final cart = widget.cart.cart;
    if (cart == null) return;
    if (widget.orders.pendingRequest == null && !cart.checkoutEnabled) {
      setState(() => _error = 'Checkout is unavailable for this cart. Refresh before ordering.');
      return;
    }
    if (widget.orders.pendingRequest == null && _delivery &&
        (_address.text.trim().length < 8 || _address.text.trim().length > 300)) {
      setState(() => _error = 'Enter a complete delivery address.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      final pending = widget.orders.pendingRequest;
      if (pending != null && pending.branchId != widget.branchId) {
        throw StateError('Resolve the earlier order before starting another.');
      }
      final request = pending ?? CreateOrderRequest.fromBranchCart(
        cart, branchId: widget.branchId, requestKey: _orderKey,
        deliveryAddress: _delivery ? _address.text : null,
      );
      final result = await widget.orders.submit(widget.subject, request);
      if (!mounted || !_active) return;
      if (result == null || result.order.branchId != widget.branchId) {
        setState(() => _error = 'Order was not confirmed. Review Orders before retrying.');
        return;
      }
      setState(() => _placed = result);
      await widget.orders.loadHistory(widget.subject);
      if (mounted && _active) await widget.cart.load(widget.subject);
    } catch (_) {
      if (mounted && _active) {
        if (widget.orders.pendingRequest == null) {
          _orderKey = createRequestKey();
        }
        setState(() => _error = widget.orders.pendingRequest != null
          ? 'Order result is unknown. Retry the same server request to reconcile it.'
          : widget.orders.errorMessage ?? 'Unable to place this order. Review your cart.');
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _prepare() async {
    if (!_active || _busy || _placed == null || _intent != null) return;
    setState(() { _busy = true; _error = null; });
    try {
      final order = _placed!.order;
      final intent = await widget.payments.prepareOrderPayment(
        orderId: order.id, requestKey: _paymentKey,
      );
      if (!mounted || !_active) return;
      if (intent.orderId != order.id ||
          intent.amountMinor != BigInt.parse(order.totalMinor) ||
          intent.currency != order.currency) {
        setState(() => _error = 'Payment intent does not match the server order. No payment was confirmed.');
        return;
      }
      setState(() => _intent = intent);
    } catch (_) {
      if (mounted && _active) {
        setState(() => _error = 'Payment intent was not confirmed. Retry uses the same request key.');
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _refreshPayment() async {
    final intent = _intent;
    if (!_active || _busy || intent == null) return;
    setState(() { _busy = true; _error = null; });
    try {
      final status = await widget.payments.paymentStatus(intent.paymentIntentId);
      if (!mounted || !_active) return;
      if (status.paymentIntentId != intent.paymentIntentId ||
          status.amountMinor != intent.amountMinor ||
          status.currency != intent.currency) {
        setState(() => _error = 'Payment status did not match the order. No payment was confirmed.');
        return;
      }
      setState(() => _payment = status);
    } catch (_) {
      if (mounted && _active) {
        setState(() => _error = 'Unable to refresh payment status. No new charge was made.');
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(
      title: const Text('Checkout', style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
      centerTitle: true, toolbarHeight: 76, backgroundColor: FajiColors.surface,
      bottom: const PreferredSize(preferredSize: Size.fromHeight(1),
        child: Divider(height: 1, color: FajiColors.border)),
    ),
    body: AnimatedBuilder(
      animation: Listenable.merge([widget.cart, widget.orders, widget.payments]),
      builder: (context, _) {
        if (!_active) return const Center(child: Text('Sign in to review your checkout.'));
        final placed = _placed;
        if (placed != null) return _placedOrder(context, placed);
        final cart = widget.cart.cart;
        if (cart == null) return const Center(child: Text('Load your cart before checkout.'));
        final quotes = {for (final quote in cart.quotes) quote.catalogueId: quote};
        final lines = cart.items.where((line) => quotes[line.catalogueId]?.branchId == widget.branchId).toList();
        final pending = widget.orders.pendingRequest;
        final retrying = pending != null && pending.branchId == widget.branchId;
        final currencies = lines.map((line) => quotes[line.catalogueId]!.currency).toSet();
        if (!retrying && (lines.isEmpty || currencies.length != 1)) {
          return const Center(child: Text('A current single-venue server quote is required.'));
        }
        final subtotal = lines.fold<BigInt>(
          BigInt.zero,
          (sum, line) => sum + quotes[line.catalogueId]!.unitPriceMinor * BigInt.from(line.quantity),
        );
        final offersDelivery = lines.isNotEmpty &&
            lines.every((line) => quotes[line.catalogueId]!.merchantDelivery);
        final busy = _busy || widget.cart.state == CartLoadState.saving || widget.orders.busy;
        final hasConflict = pending != null && pending.branchId != widget.branchId;
        return Column(children: [
          Expanded(child: ListView(padding: const EdgeInsets.all(20), children: [
          Container(
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: FajiColors.surface, border: Border.all(color: FajiColors.border),
              borderRadius: BorderRadius.circular(20),
            ),
            child: Row(children: [
              Container(
                width: 52, height: 52,
                decoration: BoxDecoration(color: FajiColors.secondary, borderRadius: BorderRadius.circular(14)),
                child: const Icon(Icons.restaurant_outlined, color: FajiColors.primary, size: 26),
              ),
              const SizedBox(width: 12),
              Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text(retrying ? 'Review earlier order' : quotes[lines.first.catalogueId]!.branchName,
                  style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                if (!retrying)
                  Text(quotes[lines.first.catalogueId]!.businessName,
                    style: const TextStyle(fontSize: 12, color: FajiColors.textSecondary)),
              ])),
            ]),
          ),
          const SizedBox(height: 12),
          if (pending != null && pending.branchId == widget.branchId)
            Card(child: Column(children: [
              const ListTile(title: Text('Previously submitted request')),
              for (final line in pending.items)
                ListTile(
                  title: Text('Item ${line.catalogueId.substring(0, 8)}'),
                  subtitle: Text('${line.quantity} × ${line.expectedPriceMinor} minor units'),
                ),
              if (pending.deliveryAddress != null)
                const ListTile(title: Text('Delivery address retained from the earlier request')),
              const ListTile(subtitle: Text('The server will reconcile this same request; no new order is constructed from the cart.')),
            ]))
          else
          Card(child: Column(children: [
            const ListTile(title: Text('Order summary', style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700))),
            for (final line in lines)
              ListTile(
                leading: CartQuoteThumbnail(quote: quotes[line.catalogueId], size: 58),
                title: Text(quotes[line.catalogueId]!.name),
                subtitle: Text('${line.quantity} × ${formatMinorUnitsBigInt(quotes[line.catalogueId]!.unitPriceMinor, currencies.single)}'),
              ),
            const Divider(),
            ListTile(
              title: const Text('Server quoted subtotal'),
              trailing: Text(formatMinorUnitsBigInt(subtotal, currencies.single),
                style: const TextStyle(fontWeight: FontWeight.w800, color: FajiColors.primary)),
            ),
          ])),
          const SizedBox(height: 14),
          if (!retrying) Card(child: Padding(padding: const EdgeInsets.all(14), child: Column(
            crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Fulfilment', style: TextStyle(fontWeight: FontWeight.w800)),
              const SizedBox(height: 6),
              Wrap(spacing: 8, children: [
                ChoiceChip(label: const Text('Pickup'), selected: !_delivery,
                  onSelected: busy ? null : (_) => setState(() { _delivery = false; _error = null; })),
                ChoiceChip(label: const Text('Delivery'), selected: _delivery && offersDelivery,
                  onSelected: busy || !offersDelivery ? null : (_) => setState(() { _delivery = true; _error = null; })),
              ]),
              if (!offersDelivery) const Text('Delivery is not offered by this branch.'),
              if (_delivery && offersDelivery) TextField(
                controller: _address, enabled: !busy, maxLength: 300,
                decoration: const InputDecoration(labelText: 'Complete delivery address'),
                maxLines: 2,
              ),
              if (_delivery && offersDelivery)
                const Text('Delivery is arranged by this merchant. No courier location or added delivery fee is estimated here.'),
            ],
          ))),
          const SizedBox(height: 14),
          const Card(child: ListTile(
            leading: Icon(Icons.credit_card_outlined),
            title: Text('Payment'),
            subtitle: Text('Payment collection is not enabled in this app build. Placing an order does not charge your account.'),
          )),
          if (!retrying && !cart.checkoutEnabled)
            const Text('Checkout is unavailable for this cart. Refresh before ordering.', style: TextStyle(color: FajiColors.primary)),
          if (hasConflict)
            const Text('Resolve the earlier order for another venue before placing this one.',
              style: TextStyle(color: FajiColors.primary)),
          if (_error != null) Text(_error!, style: const TextStyle(color: FajiColors.primary)),
          if (retrying)
            const Text('Retry will reuse the exact earlier request, not the changed cart.'),
          const SizedBox(height: 16),
          ])),
          Container(
            width: double.infinity,
            decoration: const BoxDecoration(
              color: FajiColors.surface,
              border: Border(top: BorderSide(color: FajiColors.border)),
            ),
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 20),
            child: SafeArea(top: false, child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text('No payment is collected by this order.',
                  style: TextStyle(fontSize: 12, color: FajiColors.textSecondary)),
                const SizedBox(height: 8),
                SizedBox(width: double.infinity, child: FilledButton(
                  onPressed: busy || hasConflict || (!retrying && !cart.checkoutEnabled) || (!retrying && _delivery && !offersDelivery) ? null : _place,
                  style: FilledButton.styleFrom(minimumSize: const Size(48, 56),
                    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16))),
                  child: Row(children: [
                    const Icon(Icons.receipt_long_outlined, size: 18),
                    const SizedBox(width: 8),
                    Expanded(child: Text(_busy ? 'Submitting…' : pending != null && !hasConflict
                      ? 'Retry same order' : 'Place order')),
                    const Icon(Icons.chevron_right, size: 18),
                  ]),
                )),
              ],
            )),
          ),
        ]);
      },
    ),
  );

  Widget _placedOrder(BuildContext context, CustomerOrderDetail detail) {
    final order = detail.order;
    final intent = _intent;
    final payment = _payment;
    final paymentLabel = switch (payment?.customerState) {
      CustomerPaymentState.verifiedSuccess => 'Payment verified by server',
      CustomerPaymentState.cancelled => 'Payment cancelled',
      CustomerPaymentState.failed => 'Payment failed',
      CustomerPaymentState.pending => 'Payment not verified',
      null => 'No verified payment',
    };
    return ListView(padding: const EdgeInsets.all(20), children: [
      const Icon(Icons.receipt_long_outlined, size: 54, color: FajiColors.primary),
      const SizedBox(height: 10),
      const Text('Order recorded', textAlign: TextAlign.center,
        style: TextStyle(fontSize: 25, fontWeight: FontWeight.w800)),
      Card(child: Padding(padding: const EdgeInsets.all(18), child: Column(
        crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Order reference'),
          SelectableText(order.id),
          Text('Server status: ${order.status.name}'),
          Text('Total: ${formatMinorUnitsBigInt(BigInt.parse(order.totalMinor), order.currency)}'),
        ],
      ))),
      const SizedBox(height: 16),
      Card(child: Padding(padding: const EdgeInsets.all(18), child: Column(
        crossAxisAlignment: CrossAxisAlignment.start, children: [
          const Text('Payment status', style: TextStyle(fontWeight: FontWeight.w800)),
          const SizedBox(height: 8),
          Text(paymentLabel),
          if (payment?.isSimulated == true)
            const Text('Simulated status; not proof of payment.'),
          if (intent != null) Text('Intent: ${intent.status.name}'),
          const Text('No card details are collected and no charge is initiated by this screen.',
            style: TextStyle(color: FajiColors.textSecondary)),
          if (intent == null && order.status == CustomerOrderStatus.placed)
            TextButton(onPressed: _busy ? null : _prepare, child: const Text('Prepare payment intent')),
          if (intent != null)
            TextButton(onPressed: _busy ? null : _refreshPayment, child: const Text('Refresh payment status')),
        ],
      ))),
      if (_busy) const LinearProgressIndicator(),
      if (_error != null) Text(_error!, style: const TextStyle(color: FajiColors.primary)),
      const SizedBox(height: 14),
      OutlinedButton(
        onPressed: () => Navigator.of(context).pushNamed<void>(CustomerDestination.orderTracking,
          arguments: CustomerOrderTrackingDestination(orderId: order.id)),
        child: const Text('Track order'),
      ),
      TextButton(
        onPressed: () => Navigator.of(context).pushNamedAndRemoveUntil(
          CustomerDestination.orders, (route) => false),
        child: const Text('View my orders'),
      ),
    ]);
  }
}

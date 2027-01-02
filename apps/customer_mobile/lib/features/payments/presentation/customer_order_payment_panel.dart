import 'package:flutter/material.dart';

import '../../../core/customer_api/customer_api.dart' show createRequestKey;
import '../../cart/data/cart_models.dart' show formatMinorUnitsBigInt;
import '../../orders/data/order_models.dart';
import '../application/payment_controller.dart';
import '../data/payment_models.dart';

/// Shared live order payment review. Uses only the authenticated, server-linked
/// intent and never launches the disabled simulator or a provider-return URL.
class CustomerOrderPaymentPanel extends StatefulWidget {
  const CustomerOrderPaymentPanel({
    required this.detail,
    required this.payments,
    required this.subject,
    required this.currentSubject,
    required this.accountChanges,
    super.key,
  });
  final CustomerOrderDetail detail;
  final PaymentController payments;
  final String subject;
  final String? Function() currentSubject;
  final Listenable accountChanges;

  @override
  State<CustomerOrderPaymentPanel> createState() =>
      _CustomerOrderPaymentPanelState();
}

class _CustomerOrderPaymentPanelState extends State<CustomerOrderPaymentPanel> {
  final _key = createRequestKey();
  OrderPaymentLink? _link;
  PaymentStatusView? _status;
  CustomerReceipt? _receipt;
  List<CustomerRefund>? _refunds;
  bool _busy = false, _crossedAccount = false, _attempted = false;
  String? _error;
  bool get _active =>
      !_crossedAccount && widget.currentSubject() == widget.subject;
  CustomerOrder get _order => widget.detail.order;
  BigInt get _amount => BigInt.parse(_order.totalMinor);
  bool get _validItemization =>
      widget.detail.items.isNotEmpty &&
      widget.detail.items.fold(
            BigInt.zero,
            (total, item) =>
                total +
                BigInt.parse(item.unitPriceMinor) * BigInt.from(item.quantity),
          ) ==
          _amount;
  bool get _canPrepare =>
      _order.status == CustomerOrderStatus.placed &&
      _order.currency == 'NGN' &&
      _validItemization &&
      _amount > BigInt.zero &&
      _amount <= BigInt.parse('9007199254740991');

  @override
  void initState() {
    super.initState();
    widget.accountChanges.addListener(_accountChanged);
    _refresh();
  }

  void _accountChanged() {
    if (widget.currentSubject() != widget.subject && !_crossedAccount) {
      setState(() {
        _crossedAccount = true;
        _link = null;
        _status = null;
        _receipt = null;
        _refunds = null;
        _error = null;
      });
    }
  }

  @override
  void dispose() {
    widget.accountChanges.removeListener(_accountChanged);
    super.dispose();
  }

  Future<void> _refresh() async {
    if (!_active || _busy) return;
    setState(() {
      _busy = true;
      _link = null;
      _status = null;
      _receipt = null;
      _refunds = null;
      _error = null;
    });
    try {
      final link = await widget.payments.orderPaymentState(_order.id);
      if (!mounted || !_active) return;
      final id = link.paymentIntentId;
      if (id == null) {
        setState(() => _link = link);
        return;
      }
      final status = await widget.payments.paymentStatus(id);
      if (!mounted || !_active) return;
      if (status.paymentIntentId.toLowerCase() != id.toLowerCase() ||
          status.amountMinor != _amount ||
          status.currency != _order.currency ||
          status.status != link.status ||
          !_validItemization) {
        throw const FormatException('Payment does not match order.');
      }
      CustomerReceipt? receipt;
      if (status.status == PaymentStatus.succeeded &&
          status.verifiedAt != null) {
        receipt = await widget.payments.receipt(id);
        if (!mounted || !_active) return;
        if (!receipt.matches(status)) {
          throw const FormatException('Receipt does not match payment.');
        }
      }
      setState(() {
        _link = link;
        _status = status;
        _receipt = receipt;
      });
    } catch (_) {
      if (mounted && _active) {
        setState(
          () =>
              _error = 'Could not verify the linked payment. Refresh to retry.',
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _prepare() async {
    if (!_active ||
        _busy ||
        !_canPrepare ||
        _link == null ||
        _link!.paymentIntentId != null) {
      return;
    }
    setState(() {
      _busy = true;
      _attempted = true;
      _error = null;
    });
    try {
      final result = await widget.payments.prepareOrderPayment(
        orderId: _order.id,
        requestKey: _key,
      );
      if (!mounted || !_active) return;
      if (result.orderId.toLowerCase() != _order.id.toLowerCase() ||
          result.amountMinor != _amount ||
          result.currency != _order.currency ||
          result.checkoutEnabled) {
        throw const FormatException('Payment does not match order.');
      }
      // Do not trust the preparation response to establish payment success.
      setState(() => _link = null);
    } catch (_) {
      if (mounted && _active) {
        setState(() {
          _link = null;
          _error = 'Payment preparation outcome is unknown. Refresh the order payment before retrying.';
        });
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
    if (mounted && _active && _error == null) await _refresh();
  }

  Future<void> _loadRefunds() async {
    final id = _link?.paymentIntentId;
    if (!_active || _busy || id == null) return;
    setState(() {
      _busy = true;
      _error = null;
      _refunds = null;
    });
    try {
      final page = await widget.payments.refunds();
      if (!mounted || !_active) return;
      setState(
        () => _refunds = page.items
            .where(
              (item) => item.paymentIntentId.toLowerCase() == id.toLowerCase(),
            )
            .toList(),
      );
    } catch (_) {
      if (mounted && _active) {
        setState(() => _error = 'Could not load refund information.');
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  String get _label {
    final status = _status;
    if (status == null) return 'No verified payment';
    if (status.status == PaymentStatus.cancelled) return 'Payment cancelled';
    if (status.status == PaymentStatus.failed) return 'Payment failed';
    if (status.status == PaymentStatus.pending) {
      return _link?.submitted == true
          ? 'Payment processing (not verified)'
          : 'Payment not verified';
    }
    if (_link?.mode == 'simulated' ||
        status.isSimulated ||
        _receipt?.isSimulated == true) {
      return 'Simulated payment status; no money was moved.';
    }
    if (_receipt?.paymentMode == ReceiptPaymentMode.test) {
      return 'Test payment; not a live charge.';
    }
    if (_receipt?.verifiesLivePayment(status) == true &&
        _link?.mode == 'legacy') {
      return 'Payment verified by server';
    }
    return 'Payment not verified';
  }

  @override
  Widget build(BuildContext context) {
    if (!_active) return const Text('Sign in to review payment.');
    final receipt = _receipt;
    final status = _status;
    final showReceipt =
        receipt != null &&
        status != null &&
        receipt.matches(status) &&
        !receipt.isSimulated &&
        !status.isSimulated &&
        _link?.mode != 'simulated' &&
        receipt.paymentMode != ReceiptPaymentMode.unknown;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Text(
          'Payment status',
          style: TextStyle(fontWeight: FontWeight.w800),
        ),
        const SizedBox(height: 8),
        Text(_label),
        const Text(
          'No card details are collected and no charge is initiated by this screen.',
        ),
        if (!_validItemization)
          const Text(
            'Server order itemization does not match the total. Refresh before continuing.',
          ),
        if (_link?.paymentIntentId != null)
          Text('Payment reference: ${_link!.paymentIntentId}'),
        if (_link != null && _link!.paymentIntentId == null && _canPrepare)
          TextButton(
            onPressed: _busy ? null : _prepare,
            child: Text(
              _attempted
                  ? 'Retry same payment preparation'
                  : 'Prepare payment intent',
            ),
          ),
        TextButton(
          onPressed: _busy ? null : _refresh,
          child: const Text('Refresh payment status'),
        ),
        if (showReceipt) ...[
          // The receipt content is inline so account changes remove it with the
          // surrounding account-scoped view instead of leaving a modal behind.
          ExpansionTile(
            title: Text(
              receipt.paymentMode == ReceiptPaymentMode.test
                  ? 'View test receipt'
                  : 'View server receipt',
            ),
            children: [SelectableText(receipt.content)],
          ),
        ],
        if (_link?.paymentIntentId != null)
          TextButton(
            onPressed: _busy ? null : _loadRefunds,
            child: const Text('View refund information'),
          ),
        if (_refunds != null)
          Text(
            _refunds!.isEmpty
                ? 'No refund records for this payment in the loaded results.'
                : _refunds!
                      .map(
                        (item) =>
                            '${item.status.name} · ${formatMinorUnitsBigInt(item.amountMinor, _order.currency)} · ${item.reason}',
                      )
                      .join('\n'),
          ),
        if (_busy) const LinearProgressIndicator(),
        if (_error != null) Text(_error!),
      ],
    );
  }
}

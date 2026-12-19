import '../shared/business_language.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../core/business_api.dart' show BusinessApiRepository;
import '../core/business_controller.dart';
import '../core/models.dart';
import 'merchant_forms.dart';
import 'branch_scanner.dart';
import '../shared/business_ui.dart';

const _orderFilters = [
  'Active',
  'New',
  'Preparing',
  'Ready',
  'Completed',
  'Accepted',
  'Cancelled',
];

bool _matchesOrderFilter(MerchantOrder order, String filter) =>
    filter == 'Active'
    ? order.stage != OrderStage.completed && order.stage != OrderStage.cancelled
    : stageLabel(order.stage) == filter;

Color orderColor(OrderStage stage) => switch (stage) {
  OrderStage.fresh => brand,
  OrderStage.accepted || OrderStage.preparing => amber,
  OrderStage.ready || OrderStage.completed => good,
  OrderStage.cancelled => brand,
};

Color _orderActionColor(OrderStage stage) => switch (stage) {
  OrderStage.fresh || OrderStage.cancelled => brand,
  OrderStage.accepted || OrderStage.preparing => const Color(0xFFF59E0B),
  OrderStage.ready || OrderStage.completed => const Color(0xFF22C55E),
};

Color _orderActionTextColor(OrderStage stage) =>
    stage == OrderStage.fresh ? Colors.white : const Color(0xFF17120A);

String nextAction(OrderStage stage) => switch (stage) {
  OrderStage.fresh => 'Accept',
  OrderStage.accepted => 'Start preparation',
  OrderStage.preparing => 'Mark Ready',
  OrderStage.ready => 'Complete',
  OrderStage.completed => 'Completed',
  OrderStage.cancelled => 'Cancelled',
};

class OrdersPage extends StatefulWidget {
  const OrdersPage({super.key, required this.controller});
  final BusinessController controller;

  @override
  State<OrdersPage> createState() => _OrdersPageState();
}

class _OrdersPageState extends State<OrdersPage> {
  @override
  Widget build(BuildContext context) {
    final controller = widget.controller;
    final visibleOrders = controller.data.orders
        .where((order) => _matchesOrderFilter(order, controller.orderFilter))
        .toList(growable: false);

    return PageBody(
      title: 'Orders',
      subtitle: context.businessText('Track every order from new to completed'),
      children: [
        if (!controller.canTransact)
          const Text('Order actions require business approval.'),
        if (!controller.isSample && controller.canTransact && controller.selectedBranchId != null)
          WalkInForm(key: ValueKey((controller.businessId, controller.selectedBranchId)), controller: controller),
        if (controller.isSample || (controller.canTransact && controller.selectedBranchId != null))
          _OrderQrBanner(controller),
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          child: Row(
            children: [
              for (final filter in _orderFilters)
                Padding(
                  padding: const EdgeInsets.only(right: 8),
                  child: _OrderFilterPill(
                    label: context.businessText(filter),
                    count: controller.data.orders
                        .where((order) => _matchesOrderFilter(order, filter))
                        .length,
                    selected: controller.orderFilter == filter,
                    onTap: () =>
                        setState(() => controller.orderFilter = filter),
                  ),
                ),
            ],
          ),
        ),
        if (visibleOrders.isEmpty)
          _OrderEmptyState(filter: controller.orderFilter)
        else
          Column(
            children: [
              for (final order in visibleOrders)
                Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: OrderCard(controller: controller, order: order),
                ),
            ],
          ),
      ],
    );
  }
}

class _OrderQrBanner extends StatelessWidget {
  const _OrderQrBanner(this.controller);
  final BusinessController controller;

  @override
  Widget build(BuildContext context) {
    final dark = Theme.of(context).brightness == Brightness.dark;
    final ink = dark ? const Color(0xFFFBB033) : const Color(0xFF754700);
    return Material(
      color: dark ? const Color(0xFF1C150B) : const Color(0xFFFFF6E2),
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(context.businessTokens.radius16),
        side: BorderSide(color: dark ? const Color(0xFF594315) : const Color(0xFFEBCE96)),
      ),
      child: InkWell(
        onTap: () {
          if (controller.isSample) {
            context.go('/scan?type=order');
          } else if (!controller.busy) {
            scanBranch(context, controller, order: true);
          }
        },
        child: Padding(
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          child: Row(
            children: [
              Container(
                width: 32,
                height: 32,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: const Color(0xFFF59E0B),
                  borderRadius: BorderRadius.circular(
                    context.businessTokens.radius10,
                  ),
                ),
                child: const Icon(
                  Icons.qr_code_2,
                  color: Colors.white,
                  size: 18,
                ),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      context.businessText('Scan QR to Verify Order Recipient'),
                      style: TextStyle(
                        color: ink,
                        fontSize: 13,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                    if (controller.isSample) Text(
                      'DEMO · simulation only',
                      style: TextStyle(color: ink, fontSize: 11),
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _OrderFilterPill extends StatelessWidget {
  const _OrderFilterPill({
    required this.label,
    required this.count,
    required this.selected,
    required this.onTap,
  });
  final String label;
  final int count;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Semantics(
      button: true,
      selected: selected,
      label: '$label, $count orders',
      child: Material(
        color: selected ? brand : context.businessTokens.surface,
        borderRadius: BorderRadius.circular(24),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(minHeight: 44),
            child: Padding(
              padding: const EdgeInsets.symmetric(horizontal: 11, vertical: 6),
              child: Center(
                child: Text(
                  '$label $count',
                  style: TextStyle(
                    color: selected
                        ? Colors.white
                        : context.businessTokens.mutedText,
                    fontSize: 11,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ),
            ),
          ),
        ),
      ),
    );
  }
}

class _OrderEmptyState extends StatelessWidget {
  const _OrderEmptyState({required this.filter});
  final String filter;

  @override
  Widget build(BuildContext context) {
    final normalized = filter.toLowerCase();
    return Panel(
      padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 20),
      child: Column(
        children: [
          Icon(Icons.receipt_long_outlined, color: context.businessTokens.mutedText, size: 28),
          const SizedBox(height: 8),
          Text(
            context.businessText('No $normalized orders'),
            textAlign: TextAlign.center,
            style: const TextStyle(fontWeight: FontWeight.w600, fontSize: 14),
          ),
          const SizedBox(height: 4),
          Text(
            context.businessText('Orders matching this status will appear here.'),
            textAlign: TextAlign.center,
            style: TextStyle(color: context.businessTokens.mutedText, fontSize: 12),
          ),
        ],
      ),
    );
  }
}

String _proofLabel(MerchantOrder order) =>
    order.delivery ? 'Verify delivery' : 'Verify pickup';

Future<bool?> _advanceWithProof(
  BuildContext context,
  BusinessController controller,
  MerchantOrder order,
) async {
  if (!order.needsProof) return controller.advance(order.id);
  final branch = controller.selectedBranchId;
  final business = controller.businessId;
  var code = '';
  final proof = await showDialog<String>(
    context: context,
    builder: (dialog) => StatefulBuilder(
      builder: (context, update) => AlertDialog(
        scrollable: true,
      title: Text(context.businessText(_proofLabel(order))),
        content: TextField(
          autofocus: true,
          autocorrect: false,
          enableSuggestions: false,
          textCapitalization: TextCapitalization.characters,
          decoration: InputDecoration(labelText: context.businessText('Recipient code')),
          onChanged: (value) => update(() => code = value.trim().toUpperCase()),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog),
            child: Text(context.businessText('Cancel')),
          ),
          FilledButton(
            onPressed: RegExp(r'^[A-F0-9]{16}$').hasMatch(code)
                ? () => Navigator.pop(dialog, code)
                : null,
            child: Text(context.businessText('Verify')),
          ),
        ],
      ),
    ),
  );
  if (proof == null || !context.mounted || business != controller.businessId ||
      branch != controller.selectedBranchId) {
    return null;
  }
  return controller.verifyRecipient(order.id, proof);
}

class OrderCard extends StatelessWidget {
  const OrderCard({
    super.key,
    required this.controller,
    required this.order,
    this.detail = false,
  });
  final BusinessController controller;
  final MerchantOrder order;
  final bool detail;

  @override
  Widget build(BuildContext context) {
    final tokens = context.businessTokens;
    final newOrder = order.stage == OrderStage.fresh;
    return Panel(
      padding: const EdgeInsets.all(16),
      borderColor: newOrder ? brand.withValues(alpha: .22) : tokens.border,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(
                child: Text(
                  order.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.onSurface,
                    fontSize: 15,
                    fontWeight: FontWeight.w500,
                  ),
                ),
              ),
              const SizedBox(width: 8),
              _OrderStatusBadge(stage: order.stage),
            ],
          ),
          const SizedBox(height: 2),
          Text(
            '${order.guest} · ${_relativeOrderTime(order.minutesAgo)}',
            maxLines: 1,
            overflow: TextOverflow.ellipsis,
            style: TextStyle(color: tokens.mutedText, fontSize: 11),
          ),
          const SizedBox(height: 2),
          Text(
            order.id.toUpperCase(),
            style: const TextStyle(
              color: brand,
              fontSize: 10,
              fontWeight: FontWeight.w500,
            ),
          ),
          if (order.paymentBlocked)
                Text(context.businessText(order.paymentLabel), style: TextStyle(color: context.businessTokens.warning, fontSize: 12)),
          const Divider(height: 13, thickness: .6),
          LayoutBuilder(
            builder: (context, constraints) {
              final amount = Text(
                orderAmount(order),
                style: const TextStyle(
                  color: brand,
                  fontSize: 15,
                  fontWeight: FontWeight.w700,
                ),
              );
              if (detail) return amount;

              final actions = Wrap(
                alignment: WrapAlignment.end,
                spacing: 5,
                runSpacing: 3,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  TextButton(
                    onPressed: () => _showOrderDetails(
                      context,
                      controller: controller,
                      order: order,
                    ),
                    style: TextButton.styleFrom(
                      foregroundColor: Theme.of(context).colorScheme.onSurface,
                      backgroundColor: tokens.background,
                      minimumSize: const Size(0, 44),
                      padding: const EdgeInsets.symmetric(horizontal: 10),
                      shape: const StadiumBorder(),
                      tapTargetSize: MaterialTapTargetSize.padded,
                    ),
                    child: Text(
                context.businessText('View details'),
                style: const TextStyle(fontSize: 11),
                    ),
                  ),
                  if (controller.canTransact && !order.paymentBlocked && _canAdvance(order.stage))
                    _OrderActionButton(
                      orderId: order.id,
                      stage: order.stage,
                    label: context.businessText(order.needsProof ? _proofLabel(order) : nextAction(order.stage)),
                      busy: controller.busy,
                      onPressed: () async {
                        final saved = await _advanceWithProof(context, controller, order);
                        if (saved == null) return;
                        if (context.mounted) feedback(context, saved);
                      },
                    ),
                  if (order.stage == OrderStage.completed)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 5),
                      child: Text(
                      '${context.businessText('Completed')} ✓',
                        style: TextStyle(
                        color: context.businessTokens.success,
                          fontSize: 11,
                          fontWeight: FontWeight.w500,
                        ),
                      ),
                    ),
                ],
              );

              if (constraints.maxWidth < 306 || MediaQuery.textScalerOf(context).scale(14) > 16) {
                return Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [amount, const SizedBox(height: 2), actions],
                );
              }
              return Row(
                children: [
                  Expanded(child: amount),
                  const SizedBox(width: 8),
                  Expanded(flex: 2, child: actions),
                ],
              );
            },
          ),
        ],
      ),
    );
  }
}

bool _canAdvance(OrderStage stage) =>
    stage != OrderStage.completed && stage != OrderStage.cancelled;

class _OrderStatusBadge extends StatelessWidget {
  const _OrderStatusBadge({required this.stage});
  final OrderStage stage;

  @override
  Widget build(BuildContext context) {
    final label = stage == OrderStage.completed ? 'Done' : stageLabel(stage);
    final color = stage == OrderStage.completed
        ? const Color(0xFF626262)
        : context.businessTokens.statusInk(orderColor(stage));
    final tokens = context.businessTokens;
    return Container(
      constraints: const BoxConstraints(minHeight: 26),
      padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 4),
      decoration: BoxDecoration(
        color: color.withValues(
          alpha: stage == OrderStage.completed ? .22 : .14,
        ),
        borderRadius: BorderRadius.circular(tokens.statusPillRadius),
      ),
      child: Center(
        child: Text(
          context.businessText(label),
          style: TextStyle(
            color: stage == OrderStage.completed ? tokens.mutedText : color,
            fontSize: 10,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
    );
  }
}

class _OrderActionButton extends StatelessWidget {
  const _OrderActionButton({
    required this.orderId,
    required this.stage,
    required this.label,
    required this.busy,
    required this.onPressed,
  });
  final String orderId;
  final OrderStage stage;
  final String label;
  final bool busy;
  final VoidCallback onPressed;

  @override
  Widget build(BuildContext context) => FilledButton(
    key: ValueKey('advance-$orderId'),
    onPressed: busy ? null : onPressed,
    style: FilledButton.styleFrom(
      backgroundColor: _orderActionColor(stage),
      foregroundColor: _orderActionTextColor(stage),
      minimumSize: const Size(0, 44),
      padding: const EdgeInsets.symmetric(horizontal: 10),
      shape: const StadiumBorder(),
      tapTargetSize: MaterialTapTargetSize.padded,
    ),
    child: Text(
      label,
      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600),
    ),
  );
}

void _showOrderDetails(
  BuildContext context, {
  required BusinessController controller,
  required MerchantOrder order,
}) {
  final scope = (controller.account?.subject, controller.businessId, controller.selectedBranchId);
  showModalBottomSheet<void>(
    context: context,
    isScrollControlled: true,
    useSafeArea: true,
    useRootNavigator: true,
    backgroundColor: Colors.transparent,
    builder: (_) => LayoutBuilder(
      builder: (context, constraints) => Material(
        key: const ValueKey('order-details-modal'),
        color: context.businessTokens.surface,
        clipBehavior: Clip.antiAlias,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.vertical(
            top: Radius.circular(context.businessTokens.radius22),
          ),
        ),
        child: ConstrainedBox(
          constraints: BoxConstraints(maxHeight: constraints.maxHeight),
          child: AnimatedBuilder(
            animation: controller,
          builder: (context, _) {
            final current = controller.data.orders
                .where((candidate) => candidate.id == order.id).firstOrNull;
            if (!controller.isSample && (current == null ||
                scope != (controller.account?.subject, controller.businessId, controller.selectedBranchId))) {
              return const SafeArea(child: Padding(
                padding: EdgeInsets.all(24),
                child: Text('Order unavailable'),
              ));
            }
            return _OrderDetailsPanel(
              controller: controller,
              order: current ?? order,
              isSheet: true,
            );
          },
          ),
        ),
      ),
    ),
  );
}

class OrderDetailPage extends StatelessWidget {
  const OrderDetailPage({
    super.key,
    required this.controller,
    required this.id,
  });
  final BusinessController controller;
  final String id;

  @override
  Widget build(BuildContext context) {
    final matches = controller.data.orders.where((order) => order.id == id);
    if (matches.isEmpty) {
      return PageBody(
        title: 'Order not found',
        subtitle: id,
        children: [
          TextButton(
            onPressed: () => context.go('/orders'),
            child: Text(context.businessText('Back to orders')),
          ),
        ],
      );
    }

    return PageBody(
      title: 'Order details',
      subtitle: id,
      children: [
        _OrderDetailsPanel(
          controller: controller,
          order: matches.first,
          isSheet: false,
        ),
        TextButton(
          onPressed: () => context.go('/orders'),
          child: Text(context.businessText('Back to orders')),
        ),
      ],
    );
  }
}

class _FinancialRow extends StatelessWidget {
  const _FinancialRow({
    required this.label,
    required this.value,
    this.labelColor = muted,
    this.valueColor = muted,
    this.emphasized = false,
  });

  final String label;
  final String value;
  final Color labelColor;
  final Color valueColor;
  final bool emphasized;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(
        child: Text(
          label,
          style: TextStyle(
            color: labelColor == muted ? context.businessTokens.mutedText : labelColor,
            fontSize: emphasized ? 12 : 11,
            fontWeight: emphasized ? FontWeight.w500 : FontWeight.w400,
          ),
        ),
      ),
      Text(
        value,
        textAlign: TextAlign.end,
        style: TextStyle(
          color: valueColor == muted ? Theme.of(context).colorScheme.onSurface : valueColor,
          fontSize: emphasized ? 14 : 11,
          fontWeight: emphasized ? FontWeight.w600 : FontWeight.w400,
        ),
      ),
    ],
  );
}

class _SampleFinancialBreakdown extends StatelessWidget {
  const _SampleFinancialBreakdown({required this.order});
  final MerchantOrder order;

  @override
  Widget build(BuildContext context) {
    // This fixture is UI-only demo data. Production data is intentionally not
    // derived or exposed here when it is unavailable from the backend.
    const demoCommissionRatePercent = 12;
    final amount = order.amount;
    if (amount == null) return const Text('Amount unavailable');
    final commissionMinor = (amount * demoCommissionRatePercent / 100)
        .round();
    final netMinor = amount - commissionMinor;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _FinancialRow(
          label: 'Customer paid',
          value: orderAmount(order),
          valueColor: Theme.of(context).colorScheme.onSurface,
          emphasized: true,
        ),
        const Divider(height: 13, thickness: .6),
        _FinancialRow(
          label: 'Sample commission ($demoCommissionRatePercent%)',
          value: '-${money(commissionMinor, currency: order.currency)}',
          valueColor: Theme.of(context).colorScheme.onSurface,
        ),
        const Divider(height: 13, thickness: .6),
        _FinancialRow(
          label: 'Sample net earnings',
          value: money(netMinor, currency: order.currency),
          labelColor: muted,
          valueColor: good,
          emphasized: true,
        ),
      ],
    );
  }
}

class _LiveOrderSummary extends StatelessWidget {
  const _LiveOrderSummary({required this.order});
  final MerchantOrder order;

  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.stretch,
    children: [
      _FinancialRow(
        label: context.businessText('Order total'),
        value: orderAmount(order),
        emphasized: true,
      ),
      Text(context.businessText(order.paymentLabel), style: TextStyle(color: order.paymentState == null ||
          order.paymentBlocked ? context.businessTokens.warning : context.businessTokens.success)),
      if (order.payment case final payment?) ...[
        SelectableText(payment.id, style: Theme.of(context).textTheme.bodySmall),
        _FinancialRow(label: context.businessText('Payment'), value: money(payment.gross, currency: order.currency)),
        if (payment.platform case final share?)
          _FinancialRow(label: context.businessText(payment.cancelled ? 'Platform penalty' : 'Commission'),
            value: money(share, currency: order.currency)),
        if (payment.business case final share?)
          _FinancialRow(label: context.businessText(payment.cancelled ? 'Business penalty' : 'Business share'),
            value: money(share, currency: order.currency)),
        if (payment.refunded > 0)
          _FinancialRow(label: context.businessText('Refunded'), value: money(payment.refunded, currency: order.currency)),
      ],
      if (order.delivery)
        Text(order.deliveryAddress ?? 'Merchant delivery'),
    ],
  );
}

class _OrderDetailsPanel extends StatefulWidget {
  const _OrderDetailsPanel({
    required this.controller,
    required this.order,
    required this.isSheet,
  });
  final BusinessController controller;
  final MerchantOrder order;
  final bool isSheet;

  @override
  State<_OrderDetailsPanel> createState() => _OrderDetailsPanelState();
}

class _OrderDetailsPanelState extends State<_OrderDetailsPanel> {
  bool _confirmingCancellation = false;
  String? _cancellationReason;

  @override
  Widget build(BuildContext context) {
    final liveApi = widget.controller.repository is BusinessApiRepository;
    final terminal =
        widget.order.stage == OrderStage.completed ||
        widget.order.stage == OrderStage.cancelled;
    final details = _detailsContent();
    if (!widget.isSheet) {
      return Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          details,
          if (!terminal)
            _confirmingCancellation ? _sheetActionArea(liveApi) : _orderActions(liveApi),
        ],
      );
    }

    return Column(
      mainAxisSize: MainAxisSize.min,
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Flexible(
          fit: FlexFit.loose,
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(16, 7, 16, 8),
            child: details,
          ),
        ),
        if (!terminal) _sheetActionArea(liveApi),
      ],
    );
  }

  Widget _detailsContent() {
    final order = widget.order;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        if (widget.isSheet) ...[
          Center(
            child: Container(
              width: 38,
              height: 4,
              decoration: BoxDecoration(
                color: context.businessTokens.mutedText,
                borderRadius: BorderRadius.circular(8),
              ),
            ),
          ),
          const SizedBox(height: 8),
        ],
        Row(
          children: [
            const Expanded(
              child: Text(
                'ORDER DETAILS',
                style: TextStyle(
                  color: brand,
                  fontSize: 11,
                  fontWeight: FontWeight.w600,
                  letterSpacing: .5,
                ),
              ),
            ),
            if (widget.isSheet)
              Tooltip(
                message: 'Close order details',
                child: Material(
                  color: Colors.transparent,
                  child: InkWell(
                    onTap: () => Navigator.of(context).pop(),
                    borderRadius: BorderRadius.circular(12),
                    child: SizedBox(
                      width: 44,
                      height: 44,
                      child: Center(
                        child: Container(
                          width: 32,
                          height: 32,
                          decoration: BoxDecoration(
                            color: context.businessTokens.statTileSurface,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: const Icon(Icons.close, size: 15),
                        ),
                      ),
                    ),
                  ),
                ),
              ),
          ],
        ),
        Text(
          order.id.toUpperCase(),
          style: TextStyle(
            color: Theme.of(context).colorScheme.onSurface,
            fontSize: 16,
            fontWeight: FontWeight.w600,
          ),
        ),
        if (widget.isSheet)
          const Divider(height: 11, thickness: .6),
        LayoutBuilder(
          builder: (context, constraints) {
            final customerAndTime = Row(
              children: [
                Expanded(
                  child: Text(
                    order.guest,
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(color: context.businessTokens.mutedText, fontSize: 12),
                  ),
                ),
                const SizedBox(width: 8),
                Flexible(
                  child: Text(
                    'Received ${_receivedTime(order)}',
                    maxLines: 1,
                    overflow: TextOverflow.ellipsis,
                    textAlign: TextAlign.end,
                    style: TextStyle(color: context.businessTokens.mutedText, fontSize: 11),
                  ),
                ),
              ],
            );
            final orderSummary = Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  order.title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: TextStyle(
                    color: Theme.of(context).colorScheme.onSurface,
                    fontSize: 14,
                    fontWeight: FontWeight.w500,
                  ),
                ),
                const SizedBox(height: 3),
                if (constraints.maxWidth >= 310)
                  customerAndTime
                else
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        order.guest,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(color: context.businessTokens.mutedText, fontSize: 12),
                      ),
                      Text(
                        'Received ${_receivedTime(order)}',
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(color: context.businessTokens.mutedText, fontSize: 11),
                      ),
                    ],
                  ),
              ],
            );
            return Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: orderSummary),
                const SizedBox(width: 8),
                _OrderStatusBadge(stage: order.stage),
              ],
            );
          },
        ),
        const SizedBox(height: 10),
        _OrderProgressPanel(stage: order.stage),
        if (order.stage == OrderStage.cancelled) ...[
          if (_cancellationReasons[order.cancellationReason] case final reason?)
            Text('Cancellation reason: $reason'),
          if (order.cancelledAt case final timestamp?)
            Text('Cancelled on ${MaterialLocalizations.of(context).formatMediumDate(timestamp.toLocal())} at '
                '${MaterialLocalizations.of(context).formatTimeOfDay(TimeOfDay.fromDateTime(timestamp.toLocal()))}'),
        ],
        const SizedBox(height: 9),
        if (widget.controller.isSample)
          _SampleFinancialBreakdown(order: order)
        else
          _LiveOrderSummary(order: order),
        if (order.lines.isNotEmpty) ...[
          const SizedBox(height: 8),
          _OrderLines(order: order),
        ],
        const SizedBox(height: 8),
        Text(
          _financialDisclosure(),
          style: TextStyle(color: context.businessTokens.mutedText, fontSize: 10, height: 1.3),
        ),
        if (order.stage != OrderStage.completed &&
            order.stage != OrderStage.cancelled &&
            _confirmingCancellation) ...[
          const SizedBox(height: 8),
          _CancellationConfirmation(
            reason: _cancellationReason,
            onChanged: widget.controller.busy ? null : (value) => setState(() => _cancellationReason = value),
          ),
        ],
      ],
    );
  }

  String _financialDisclosure() {
    if (widget.controller.isSample) {
      return 'DEMO · Sample totals only; not a settlement balance. No live order or payment was changed.';
    }
    return widget.controller.canManageBusiness
        ? 'View payment shares in Earnings.'
        : '';
  }

  Widget _sheetActionArea(bool liveApi) {
    if (!widget.controller.canTransact) {
      return const Padding(
        padding: EdgeInsets.all(16),
        child: Text('Order actions require business approval.'),
      );
    }
    final busy = widget.controller.busy;
    if (_confirmingCancellation) {
      return SafeArea(
        key: const ValueKey('order-details-action-area'),
        top: false,
        child: Padding(
          padding: const EdgeInsets.fromLTRB(16, 8, 16, 10),
          child: Row(
            children: [
              Expanded(
                flex: 2,
                child: TextButton(
                  onPressed: busy
                      ? null
                      : () => setState(() => _confirmingCancellation = false),
                  style: TextButton.styleFrom(
                    foregroundColor: Theme.of(context).colorScheme.onSurface,
                    backgroundColor: context.businessTokens.statTileSurface,
                    minimumSize: const Size.fromHeight(44),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(13),
                    ),
                  ),
                  child: Text(context.businessText('Keep Order')),
                ),
              ),
              const SizedBox(width: 8),
              Expanded(
                flex: 3,
                child: FilledButton(
                  onPressed: busy || _cancellationReason == null ? null : _cancelOrder,
                  style: FilledButton.styleFrom(
                    backgroundColor: brand,
                    foregroundColor: Colors.white,
                    minimumSize: const Size.fromHeight(44),
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(13),
                    ),
                  ),
                  child: Text(context.businessText('Confirm Cancel')),
                ),
              ),
            ],
          ),
        ),
      );
    }

    return SafeArea(
      key: const ValueKey('order-details-action-area'),
      top: false,
      child: Padding(
        padding: const EdgeInsets.fromLTRB(16, 8, 16, 10),
        child: Row(
          children: [
            Expanded(
              flex: 2,
              child: FilledButton(
                onPressed: liveApi && !busy
                    ? () => setState(() => _confirmingCancellation = true)
                    : null,
                style: FilledButton.styleFrom(
                  backgroundColor: context.businessTokens.statTileSurface,
                  foregroundColor: brand,
                  disabledBackgroundColor: context.businessTokens.statTileSurface,
                  disabledForegroundColor: context.businessTokens.mutedText,
                  minimumSize: const Size.fromHeight(44),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(13),
                  ),
                ),
                child: Text(context.businessText('Cancel Order')),
              ),
            ),
            const SizedBox(width: 8),
            Expanded(
              flex: 3,
              child: FilledButton(
                onPressed: busy || widget.order.paymentBlocked ? null : _advanceOrder,
                style: FilledButton.styleFrom(
                  backgroundColor: _orderActionColor(widget.order.stage),
                  foregroundColor: _orderActionTextColor(widget.order.stage),
                  minimumSize: const Size.fromHeight(44),
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(13),
                  ),
                ),
              child: Text(context.businessText(widget.order.needsProof ? _proofLabel(widget.order) : _sheetActionLabel(widget.order.stage))),
              ),
            ),
          ],
        ),
      ),
    );
  }

  String _sheetActionLabel(OrderStage stage) => switch (stage) {
    OrderStage.fresh => 'Accept Order',
    OrderStage.accepted => 'Start Preparation',
    OrderStage.preparing => 'Mark Ready',
    OrderStage.ready => 'Complete Order',
    OrderStage.completed => 'Completed',
    OrderStage.cancelled => 'Cancelled',
  };

  Widget _orderActions(bool liveApi) {
    final stage = widget.order.stage;
    return Wrap(
      alignment: WrapAlignment.end,
      spacing: 8,
      runSpacing: 8,
      children: [
        if (liveApi)
          OutlinedButton(
            onPressed: widget.controller.busy
                ? null
                : () => setState(() => _confirmingCancellation = true),
            style: OutlinedButton.styleFrom(
              foregroundColor: brand,
              side: BorderSide(color: brand.withValues(alpha: .5)),
              minimumSize: const Size(0, 44),
              padding: const EdgeInsets.symmetric(horizontal: 14),
              shape: const StadiumBorder(),
            ),
            child: Text(context.businessText('Cancel order'), style: const TextStyle(fontSize: 12)),
          )
        else
          Tooltip(
            message: 'Cancellation is not available for sample orders.',
            child: OutlinedButton(
              onPressed: null,
              style: OutlinedButton.styleFrom(
                minimumSize: const Size(0, 44),
                padding: const EdgeInsets.symmetric(horizontal: 14),
                shape: const StadiumBorder(),
              ),
              child: Text(context.businessText('Cancel order'), style: const TextStyle(fontSize: 12)),
            ),
          ),
        FilledButton(
          onPressed: widget.controller.busy || widget.order.paymentBlocked ? null : _advanceOrder,
          style: FilledButton.styleFrom(
            backgroundColor: _orderActionColor(stage),
            foregroundColor: _orderActionTextColor(stage),
            minimumSize: const Size(0, 44),
            padding: const EdgeInsets.symmetric(horizontal: 16),
            shape: const StadiumBorder(),
          ),
            child: Text(context.businessText(widget.order.needsProof ? _proofLabel(widget.order) : nextAction(stage)), style: const TextStyle(fontSize: 12)),
        ),
      ],
    );
  }

  Future<void> _advanceOrder() async {
    final saved = await _advanceWithProof(context, widget.controller, widget.order);
    if (saved == null) return;
    if (!mounted) return;
    feedback(context, saved);
    if (saved && widget.isSheet) Navigator.of(context).pop();
  }

  Future<void> _cancelOrder() async {
    final saved = await widget.controller.cancelOrder(widget.order.id, reason: _cancellationReason);
    if (!mounted) return;
    feedback(context, saved);
    if (saved && widget.isSheet) Navigator.of(context).pop();
    if (!saved) setState(() => _confirmingCancellation = false);
  }
}

const _cancellationReasons = {
  'item_unavailable': 'Item unavailable',
  'unable_to_fulfil': 'Unable to fulfil the order',
  'other': 'Other reason',
};

class _CancellationConfirmation extends StatelessWidget {
  const _CancellationConfirmation({required this.reason, required this.onChanged});
  final String? reason;
  final ValueChanged<String?>? onChanged;

  @override
  Widget build(BuildContext context) {
    return Panel(
      padding: const EdgeInsets.all(14),
      color: context.businessTokens.scanSurface,
      borderColor: context.businessTokens.scanBorder,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            context.businessText('Cancel this order?'),
            style: const TextStyle(
              color: brand,
              fontSize: 15,
              fontWeight: FontWeight.w700,
            ),
          ),
          const SizedBox(height: 5),
          Text(
            context.businessText('Cancelling stops preparation. Refunds follow the payment policy.'),
            style: TextStyle(color: context.businessTokens.mutedText, fontSize: 13, height: 1.4),
          ),
          const SizedBox(height: 12),
          DropdownButtonFormField<String>(
            initialValue: reason,
            decoration: const InputDecoration(labelText: 'Cancellation reason'),
            items: [
              for (final entry in _cancellationReasons.entries)
                DropdownMenuItem(value: entry.key, child: Text(entry.value)),
            ],
            onChanged: onChanged,
          ),
        ],
      ),
    );
  }
}

class _OrderProgressPanel extends StatelessWidget {
  const _OrderProgressPanel({required this.stage});
  final OrderStage stage;

  @override
  Widget build(BuildContext context) {
    final completedCount = switch (stage) {
      OrderStage.fresh || OrderStage.accepted => 1,
      OrderStage.preparing => 2,
      OrderStage.ready => 3,
      OrderStage.completed => 4,
      OrderStage.cancelled => 0,
    };
    const labels = ['New', 'Preparing', 'Ready', 'Completed'];
    return Container(
      key: const ValueKey('order-progress-panel'),
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 9),
      decoration: BoxDecoration(
        color: context.businessTokens.statTileSurface,
        borderRadius: BorderRadius.circular(14),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Order progress',
            style: TextStyle(
              color: Theme.of(context).colorScheme.onSurface,
              fontSize: 11,
              fontWeight: FontWeight.w600,
            ),
          ),
          const SizedBox(height: 10),
          LayoutBuilder(
            builder: (context, constraints) {
              final cellWidth = constraints.maxWidth / labels.length;
              return ConstrainedBox(
                constraints: const BoxConstraints(minHeight: 52),
                child: Stack(
                  children: [
                    for (var index = 0; index < labels.length - 1; index++)
                      Positioned(
                        left: cellWidth * (index + .5) + 12,
                        width: cellWidth - 24,
                        top: 11,
                        child: Container(
                          height: 2,
                          color: index + 1 < completedCount
                              ? good
                              : context.businessTokens.border,
                        ),
                      ),
                    SizedBox(width: double.infinity,
                      child: Column(
                        children: [
                          Row(
                            children: [
                              for (
                                var index = 0;
                                index < labels.length;
                                index++
                              )
                                Expanded(
                                  child: Center(
                                    child: Container(
                                      width: 24,
                                      height: 24,
                                      decoration: BoxDecoration(
                                        shape: BoxShape.circle,
                                        color: index < completedCount
                                            ? good
                                            : context.businessTokens.capacityTrack,
                                      ),
                                      alignment: Alignment.center,
                                      child: index < completedCount
                                          ? const Icon(
                                              Icons.check,
                                              color: Colors.white,
                                              size: 15,
                                            )
                                          : Text(
                                              '${index + 1}',
                                              style: TextStyle(
                                                color: Theme.of(context).colorScheme.onSurface,
                                                fontSize: 11,
                                                fontWeight: FontWeight.w500,
                                              ),
                                            ),
                                    ),
                                  ),
                                ),
                            ],
                          ),
                          const SizedBox(height: 4),
                          Row(
                            children: [
                              for (
                                var index = 0;
                                index < labels.length;
                                index++
                              )
                                Expanded(
                                  child: Text(
                                    labels[index],
                                    textAlign: TextAlign.center,
                                    style: TextStyle(
                                      color: index < completedCount
                                          ? Theme.of(context).colorScheme.onSurface
                                          : context.businessTokens.mutedText,
                                      fontSize: 9,
                                    ),
                                  ),
                                ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              );
            },
          ),
          if (stage == OrderStage.accepted) ...[
            const SizedBox(height: 5),
            Text(
              context.businessText('Accepted · waiting to start preparation'),
              style: TextStyle(color: context.businessTokens.mutedText, fontSize: 10),
            ),
          ],
          if (stage == OrderStage.cancelled)
            Padding(padding: const EdgeInsets.only(top: 6),
              child: Text(context.businessText('Order cancelled'),
                style: Theme.of(context).textTheme.bodySmall)),
        ],
      ),
    );
  }
}

class _OrderLines extends StatelessWidget {
  const _OrderLines({required this.order});
  final MerchantOrder order;

  @override
  Widget build(BuildContext context) {
    if (order.lines.isEmpty) {
      return Panel(
        padding: const EdgeInsets.all(14),
        child: Text(
          context.businessText('Item details unavailable.'),
          style: TextStyle(color: context.businessTokens.mutedText, fontSize: 11),
        ),
      );
    }
    return Panel(
      padding: const EdgeInsets.all(14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Text(
            'Order items',
            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 6),
          for (final line in order.lines)
            Padding(
              padding: const EdgeInsets.symmetric(vertical: 5),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Text(
                      '${line.quantity} × ${line.name}',
                      style: const TextStyle(fontSize: 12),
                    ),
                  ),
                  Text(
                    line.totalMinor == null
                        ? 'Amount unavailable'
                        : money(line.totalMinor!, currency: order.currency),
                    style: const TextStyle(
                      fontSize: 12,
                      fontWeight: FontWeight.w600,
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

String _relativeOrderTime(int minutesAgo) {
  if (minutesAgo < 1) return 'just now';
  if (minutesAgo < 60) return '$minutesAgo min ago';
  if (minutesAgo < 1440) return '${minutesAgo ~/ 60} hr ago';
  return '${minutesAgo ~/ 1440} days ago';
}

String _receivedTime(MerchantOrder order) {
  final createdAt = order.createdAt;
  if (createdAt == null) return _relativeOrderTime(order.minutesAgo);
  final value = createdAt.toLocal();
  final hour = value.hour % 12 == 0 ? 12 : value.hour % 12;
  final minute = value.minute.toString().padLeft(2, '0');
  return '${value.day.toString().padLeft(2, '0')}/'
      '${value.month.toString().padLeft(2, '0')}/${value.year} · '
      '$hour:$minute ${value.hour < 12 ? 'AM' : 'PM'}';
}

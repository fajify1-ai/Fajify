import 'package:flutter/material.dart';

import '../core/theme/faji_colors.dart';
import 'customer_app_services.dart';
import 'orders/data/order_models.dart';
import 'auth/presentation/customer_auth_navigation.dart';
import 'payments/data/payment_models.dart';
import 'plans/application/planning_preferences.dart';
import 'plans/data/repositories/planning_repository.dart';
import 'plans/presentation/screens/customer_recommendation_card.dart';

class CustomerOrdersScreen extends StatefulWidget {
  const CustomerOrdersScreen({super.key});
  @override
  State<CustomerOrdersScreen> createState() => _CustomerOrdersScreenState();
}

class _CustomerOrdersScreenState extends State<CustomerOrdersScreen> {
  CustomerOrderDetail? _detail;
  String? _owner;
  int _detailGeneration = 0;
  bool _busy = false;
  String? _error;
  @override
  Widget build(BuildContext context) {
    final services = CustomerServicesScope.maybeOf(context);
    final orders = services?.orders;
    return Scaffold(
      backgroundColor: FajiColors.background,
      appBar: AppBar(
        title: const Text('Orders'),
        backgroundColor: FajiColors.background,
      ),
      body: services == null || orders == null
          ? const Center(
              child: Text(
                'Orders are unavailable until API_BASE_URL is configured.',
              ),
            )
          : AnimatedBuilder(
              animation: orders,
              builder: (context, _) {
                final owner = services.subject;
                if (_owner != owner) {
                  _owner = owner;
                  _detailGeneration++;
                  _detail = null;
                  _busy = false;
                  _error = null;
                }
                if (owner == null) {
                  return const Center(child: Text('Sign in to view your orders.'));
                }
                if (orders.busy && orders.history.isEmpty) {
                  return const Center(child: CircularProgressIndicator());
                }
                if (orders.errorMessage != null && orders.history.isEmpty) {
                  return Center(
                    child: Column(
                      mainAxisSize: MainAxisSize.min,
                      children: [
                        Text(orders.errorMessage!),
                        TextButton(
                          onPressed: () =>
                              orders.loadHistory(services.subject!),
                          child: const Text('Retry'),
                        ),
                      ],
                    ),
                  );
                }
                if (orders.history.isEmpty) {
                  return const Center(child: Text('No orders yet.'));
                }
                return ListView(
                  padding: const EdgeInsets.all(16),
                  children: [
                    for (final order in orders.history)
                      Card(
                        child: ListTile(
                          title: Text('Order ${order.id.substring(0, 8)}'),
                          subtitle: Text(
                            '${order.status.name} · ${order.currency} ${_major(order.totalMinor)}',
                          ),
                          onTap: () async {
                            final generation = ++_detailGeneration;
                            setState(() {
                              _busy = true;
                              _error = null;
                              _detail = null;
                            });
                            try {
                              final detail = await orders.detail(owner, order.id);
                              if (mounted && services.subject == owner &&
                                  generation == _detailGeneration) {
                                setState(() => _detail = detail);
                              }
                            } catch (_) {
                              if (mounted && services.subject == owner &&
                                  generation == _detailGeneration) {
                                setState(() => _error = 'Unable to load order details.');
                              }
                            } finally {
                              if (mounted && generation == _detailGeneration) {
                                setState(() => _busy = false);
                              }
                            }
                          },
                        ),
                      ),
                    if (orders.nextOffset != null)
                      TextButton(
                        onPressed: () async {
                          await orders.loadHistory(
                            services.subject!,
                            offset: orders.nextOffset!,
                          );
                        },
                        child: const Text('Load more'),
                      ),
                    if (_busy) const LinearProgressIndicator(),
                    if (_error != null) Text(_error!),
                    if (_detail != null)
                      _OrderDetailCard(
                        key: ValueKey((owner, _detail!.order.id)),
                        detail: _detail!,
                        services: services,
                        onChanged: (updated) {
                          if (!mounted || services.subject != owner ||
                              _detail?.order.id != updated.order.id) {
                            return;
                          }
                          setState(() => _detail = updated);
                          orders.loadHistory(owner);
                        },
                      ),
                  ],
                );
              },
            ),
    );
  }
}

class _OrderDetailCard extends StatefulWidget {
  const _OrderDetailCard({
    super.key,
    required this.detail,
    required this.services,
    required this.onChanged,
  });
  final CustomerOrderDetail detail;
  final CustomerAppServices services;
  final ValueChanged<CustomerOrderDetail> onChanged;
  @override
  State<_OrderDetailCard> createState() => _OrderDetailCardState();
}

class _OrderDetailCardState extends State<_OrderDetailCard> {
  PreparedPaymentIntent? _intent;
  PaymentStatusView? _status;
  List<CustomerRefund>? _refunds;
  String? _error;
  bool _busy = false;
  @override
  Widget build(BuildContext context) {
    final order = widget.detail.order;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              'Order details · ${order.status.name}',
              style: Theme.of(context).textTheme.titleMedium,
            ),
            for (final item in widget.detail.items)
              Text(
                '${item.quantity} × ${item.catalogueId} · ${order.currency} ${_major(item.unitPriceMinor)}',
              ),
            OutlinedButton.icon(
              onPressed: () => Navigator.of(context).pushNamed<void>(
                CustomerDestination.orderTracking,
                arguments: CustomerOrderTrackingDestination(orderId: order.id),
              ),
              icon: const Icon(Icons.track_changes),
              label: const Text('Track order'),
            ),
            if (order.status == CustomerOrderStatus.placed)
              TextButton(
                onPressed: _busy
                    ? null
                    : () async {
                        setState(() {
                          _busy = true;
                          _error = null;
                        });
                        try {
                          final updated = await widget.services.orders.cancel(
                            widget.services.subject!,
                            order.id,
                          );
                          if (updated != null) widget.onChanged(updated);
                        } catch (e) {
                          setState(() => _error = '$e');
                        } finally {
                          if (mounted) setState(() => _busy = false);
                        }
                      },
                child: const Text('Request cancellation'),
              ),
            if (_intent == null)
              FilledButton(
                onPressed: _busy
                    ? null
                    : () async {
                        setState(() {
                          _busy = true;
                          _error = null;
                        });
                        try {
                          _intent = await widget.services.payments
                              .prepareOrderPayment(
                                orderId: order.id,
                                requestKey:
                                    'intent_${DateTime.now().microsecondsSinceEpoch}',
                              );
                        } catch (e) {
                          _error = '$e';
                        } finally {
                          if (mounted) setState(() => _busy = false);
                        }
                      },
                child: const Text('Prepare payment intent'),
              ),
            if (_intent != null) ...[
              Text(
                'Payment intent ${_intent!.paymentIntentId} · ${_intent!.status.name}',
              ),
              const Text(
                'Checkout is unavailable. Payment is not confirmed by preparing an intent.',
              ),
              TextButton(
                onPressed: _busy
                    ? null
                    : () async {
                        setState(() {
                          _busy = true;
                          _error = null;
                        });
                        try {
                          _status = await widget.services.payments
                              .paymentStatus(_intent!.paymentIntentId);
                        } catch (e) {
                          _error = '$e';
                        } finally {
                          if (mounted) setState(() => _busy = false);
                        }
                      },
                child: const Text('Refresh payment status'),
              ),
              if (_status != null)
                Text(
                  'Server status: ${_status!.customerState.name}${_status!.verifiedAt == null ? '' : ' · verified ${_status!.verifiedAt}'}',
                ),
              TextButton(
                onPressed: _busy
                    ? null
                    : () async {
                        try {
                          final receipt = await widget.services.payments
                              .receipt(_intent!.paymentIntentId);
                          if (!context.mounted) return;
                          if (!receipt.isSimulated) {
                            showDialog<void>(
                              context: context,
                              builder: (_) => AlertDialog(
                                title: const Text('Receipt'),
                                content: SingleChildScrollView(
                                  child: Text(receipt.content),
                                ),
                              ),
                            );
                          }
                        } catch (e) {
                          setState(() => _error = '$e');
                        }
                      },
                child: const Text('View server receipt'),
              ),
              TextButton(
                onPressed: _busy
                    ? null
                    : () async {
                        try {
                          final page = await widget.services.payments.refunds();
                          if (mounted) {
                            setState(
                              () => _refunds = page.items
                                  .where(
                                    (r) =>
                                        r.paymentIntentId ==
                                        _intent!.paymentIntentId,
                                  )
                                  .toList(),
                            );
                          }
                        } catch (e) {
                          if (mounted) setState(() => _error = '$e');
                        }
                      },
                child: const Text('View refund information'),
              ),
              if (_refunds != null)
                Text(
                  _refunds!.isEmpty
                      ? 'No refund records for this payment.'
                      : _refunds!
                            .map(
                              (r) =>
                                  '${r.status.name} · ${r.reason} · ${r.createdAt.toLocal()}',
                            )
                            .join('\n'),
                ),
            ],
            if (_error != null)
              Text(_error!, style: const TextStyle(color: Colors.red)),
            if (_busy) const LinearProgressIndicator(),
          ],
        ),
      ),
    );
  }
}

class CustomerTicketsScreen extends StatefulWidget {
  const CustomerTicketsScreen({super.key});
  @override
  State<CustomerTicketsScreen> createState() => _CustomerTicketsScreenState();
}

class CustomerPlanRecommendationsScreen extends StatefulWidget {
  const CustomerPlanRecommendationsScreen({
    super.key,
    required this.preferences,
  });
  final PlanningPreferences preferences;
  @override
  State<CustomerPlanRecommendationsScreen> createState() =>
      _CustomerPlanRecommendationsScreenState();
}

class CustomerSavedPlansScreen extends StatefulWidget {
  const CustomerSavedPlansScreen({super.key});
  @override
  State<CustomerSavedPlansScreen> createState() =>
      _CustomerSavedPlansScreenState();
}

class _CustomerSavedPlansScreenState extends State<CustomerSavedPlansScreen> {
  Future<dynamic>? _future;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _future ??= _load();
  }

  Future<dynamic> _load() =>
      CustomerServicesScope.maybeOf(context)!.planning.list();
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Saved Plans')),
    body: FutureBuilder<dynamic>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text('Saved plans are unavailable: ${snapshot.error}'),
                TextButton(
                  onPressed: () => setState(() => _future = _load()),
                  child: const Text('Retry'),
                ),
              ],
            ),
          );
        }
        if (!snapshot.hasData) {
          return const Center(child: CircularProgressIndicator());
        }
        final page = snapshot.data!;
        if (page.items.isEmpty) {
          return const Center(child: Text('No saved plans yet.'));
        }
        return ListView(
          children: [
            for (final plan in page.items)
              Card(
                child: ListTile(
                  title: Text(plan.occasion),
                  subtitle: Text(
                    '${plan.status} · ${plan.guests} guests · ${plan.currency} ${_major(plan.budgetMinor)}',
                  ),
                  onTap: () => Navigator.of(context).push(
                    MaterialPageRoute<void>(
                      builder: (_) => CustomerExistingPlanRecommendationsScreen(
                        planId: plan.id,
                      ),
                    ),
                  ),
                  trailing: plan.status == 'archived'
                      ? null
                      : IconButton(
                          tooltip: 'Archive plan',
                          icon: const Icon(Icons.archive_outlined),
                          onPressed: () async {
                            await CustomerServicesScope.maybeOf(context)!
                                .planning
                                .archive(plan.id);
                            if (mounted) setState(() => _future = _load());
                          },
                        ),
                ),
              ),
          ],
        );
      },
    ),
  );
}

class CustomerExistingPlanRecommendationsScreen extends StatefulWidget {
  const CustomerExistingPlanRecommendationsScreen({
    super.key,
    required this.planId,
  });
  final String planId;
  @override
  State<CustomerExistingPlanRecommendationsScreen> createState() =>
      _CustomerExistingPlanRecommendationsScreenState();
}

class _CustomerExistingPlanRecommendationsScreenState
    extends State<CustomerExistingPlanRecommendationsScreen> {
  Future<PlanRecommendationPage>? _future;
  CustomerAppServices? _services;
  String? _owner;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final services = CustomerServicesScope.maybeOf(context);
    if (_services == null && services != null && services.subject != null) {
      _services = services;
      _owner = services.subject;
      _future = services.planning.recommendations(widget.planId);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Plan Recommendations')),
    body: _services == null ? const Center(child: Text('Sign in to view your saved plan.'))
      : AnimatedBuilder(animation: _services!.orders, builder: (context, _) {
      if (_services?.subject != _owner) {
        return const Center(child: Text('Sign in to view your saved plan.'));
      }
      return FutureBuilder<PlanRecommendationPage>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text('${snapshot.error}'),
                TextButton(
                  onPressed: () => setState(
                    () =>
                        _future = _services!.planning.recommendations(widget.planId),
                  ),
                  child: const Text('Retry'),
                ),
              ],
            ),
          );
        }
        if (!snapshot.hasData) {
          return const Center(child: CircularProgressIndicator());
        }
        return ListView(
          padding: const EdgeInsets.all(20),
          children: [
            for (final item in snapshot.data!.items)
              CustomerRecommendationCard(item: item),
            if (snapshot.data!.items.isEmpty)
              const ListTile(title: Text('No matching recommendations yet.')),
            for (final alt in snapshot.data!.alternatives)
              ListTile(title: Text(alt)),
          ],
        );
      },
    );
    }),
  );
}

class _CustomerPlanRecommendationsScreenState
    extends State<CustomerPlanRecommendationsScreen> {
  Future<PlanRecommendationPage>? _future;
  String? _planId;
  CustomerAppServices? _services;
  String? _owner;

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final services = CustomerServicesScope.maybeOf(context);
    if (_services == null && services != null && services.subject != null) {
      _services = services;
      _owner = services.subject;
      _future = _submit();
    }
  }

  Future<PlanRecommendationPage> _submit() async {
    final services = _services!;
    final repo = services.planning;
    final owner = _owner;
    if (services.subject != owner) throw StateError('Account changed.');
    final id = _planId ?? (await repo.create(widget.preferences)).id;
    if (services.subject != owner) throw StateError('Account changed.');
    _planId = id;
    return repo.recommendations(id);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(
      title: const Text('Your Faji Plans'),
      backgroundColor: FajiColors.background,
    ),
    body: _services == null ? const Center(child: Text('Sign in to create your plan.'))
      : AnimatedBuilder(animation: _services!.orders, builder: (context, _) {
      if (_services?.subject != _owner) {
        return const Center(child: Text('Sign in to view your recommendations.'));
      }
      return FutureBuilder<PlanRecommendationPage>(
      future: _future,
      builder: (context, snapshot) {
        if (snapshot.hasError) {
          return Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text('Plans could not be loaded: ${snapshot.error}'),
                if (_planId != null)
                  TextButton(
                    onPressed: () => setState(() => _future = _submit()),
                    child: const Text('Retry recommendations'),
                  )
                else
                  const Text(
                    'Check Saved Plans before submitting again to avoid creating a duplicate plan.',
                  ),
              ],
            ),
          );
        }
        if (!snapshot.hasData) {
          return const Center(child: CircularProgressIndicator());
        }
        final page = snapshot.data!;
        return ListView(
          padding: const EdgeInsets.all(20),
          children: [
            Text(
              'Your plan is saved. Choose an experience to review its current availability.',
            ),
            TextButton(
              onPressed: () => Navigator.of(context).pushNamed<void>(CustomerDestination.savedPlans),
              child: const Text('View saved plans'),
            ),
            for (final item in page.items)
              CustomerRecommendationCard(item: item),
            if (page.items.isEmpty) const Text('No matching plans yet.'),
            for (final alt in page.alternatives) Text('Alternative: $alt'),
          ],
        );
      },
    );
    }),
  );
}

class _CustomerTicketsScreenState extends State<CustomerTicketsScreen> {
  Future<void>? _loading;
  List<dynamic> _tickets = const [];
  String? _error;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _loading ??= _load();
  }

  Future<void> _load() async {
    final repo = CustomerServicesScope.maybeOf(context)?.tickets;
    if (repo == null) return;
    try {
      final page = await repo.list();
      if (mounted) {
        setState(() {
          _tickets = page.items;
          _error = null;
        });
      }
    } catch (e) {
      if (mounted) setState(() => _error = '$e');
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('My Tickets')),
    body: _error != null
        ? Center(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(_error!),
                TextButton(
                  onPressed: () => setState(() => _loading = _load()),
                  child: const Text('Retry'),
                ),
              ],
            ),
          )
        : _tickets.isEmpty
        ? const Center(child: Text('No server-issued tickets yet.'))
        : ListView(
            children: [
              for (final ticket in _tickets)
                ListTile(
                  title: Text('Ticket ${ticket.id}'),
                  subtitle: Text(
                    '${ticket.status} · ${ticket.startsAt.toLocal()}',
                  ),
                  trailing: ticket.backendIssuedCredential == null
                      ? null
                      : const Icon(Icons.qr_code_2),
                ),
            ],
          ),
  );
}

String _major(String minor) {
  final amount = BigInt.parse(minor);
  return '${amount ~/ BigInt.from(100)}.${(amount % BigInt.from(100)).toString().padLeft(2, '0')}';
}

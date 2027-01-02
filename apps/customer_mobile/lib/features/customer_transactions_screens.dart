import 'package:flutter/material.dart';

import '../core/theme/faji_colors.dart';
import 'customer_app_services.dart';
import 'orders/data/order_models.dart';
import 'auth/presentation/customer_auth_navigation.dart';
import 'payments/data/payment_models.dart';
import 'plans/application/planning_preferences.dart';
import 'plans/data/repositories/planning_repository.dart';
import 'plans/presentation/screens/customer_recommendation_card.dart';
import 'plans/presentation/screens/customer_plan_booking_review.dart';
import 'plans/presentation/screens/customer_saved_plans_list.dart';
import 'tickets/presentation/customer_live_tickets_screen.dart';
import 'home/data/development_discovery_placeholders.dart';
import 'commerce/presentation/screens/cinema_ticket_review_screen.dart';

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

class CustomerSavedPlansScreen extends StatelessWidget {
  const CustomerSavedPlansScreen({super.key});
  @override
  Widget build(BuildContext context) {
    final services = CustomerServicesScope.maybeOf(context);
    if (services == null) {
      return Scaffold(
        appBar: AppBar(title: const Text('Saved Plans')),
        body: const Center(
          child: Text(
            'Saved plans are unavailable until the API is configured.',
          ),
        ),
      );
    }
    return AnimatedBuilder(
      animation: services.orders,
      builder: (context, _) {
        final subject = services.subject;
        if (subject == null) {
          return Scaffold(
            appBar: AppBar(title: const Text('Saved Plans')),
            body: const Center(
              child: Text('Sign in to view your saved plans.'),
            ),
          );
        }
        return CustomerSavedPlansList(
          key: ValueKey(subject),
          repository: services.planning,
          subject: subject,
          currentSubject: () => services.subject,
          accountChanges: services.orders,
          onRecommendations: (id) => Navigator.of(context).push<void>(
            MaterialPageRoute<void>(
              builder: (_) =>
                  CustomerExistingPlanRecommendationsScreen(planId: id),
            ),
          ),
        );
      },
    );
  }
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
  SavedCustomerPlan? _plan;
  CustomerAppServices? _services;
  String? _owner;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final services = CustomerServicesScope.maybeOf(context);
    if (_services == null && services != null && services.subject != null) {
      _services = services;
      _owner = services.subject;
      _future = _load();
    }
  }

  Future<PlanRecommendationPage> _load() async {
    final services = _services!;
    final plan = await services.planning.get(widget.planId);
    if (services.subject != _owner) throw StateError('Account changed.');
    final page = await services.planning.recommendations(plan.id);
    if (services.subject != _owner) throw StateError('Account changed.');
    _plan = plan;
    return page;
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Plan Recommendations')),
    body: _services == null
        ? const Center(child: Text('Sign in to view your saved plan.'))
        : AnimatedBuilder(
            animation: _services!.orders,
            builder: (context, _) {
              if (_services?.subject != _owner) {
                return const Center(
                  child: Text('Sign in to view your saved plan.'),
                );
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
                  return ListView(
                    padding: const EdgeInsets.all(20),
                    children: [
                      for (final item in snapshot.data!.items)
                        CustomerRecommendationCard(
                          item: item,
                          onReview: (selected) => _openPlanReview(
                            context,
                            _services!,
                            _owner!,
                            _plan!,
                            selected,
                          ),
                        ),
                      if (snapshot.data!.items.isEmpty)
                        const ListTile(
                          title: Text('No matching recommendations yet.'),
                        ),
                      for (final alt in snapshot.data!.alternatives)
                        ListTile(title: Text(alt)),
                    ],
                  );
                },
              );
            },
          ),
  );
}

class _CustomerPlanRecommendationsScreenState
    extends State<CustomerPlanRecommendationsScreen> {
  Future<PlanRecommendationPage>? _future;
  String? _planId;
  SavedCustomerPlan? _plan;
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
    final plan = _planId == null
        ? await repo.create(widget.preferences)
        : await repo.get(_planId!);
    final id = plan.id;
    if (services.subject != owner) throw StateError('Account changed.');
    _planId = id;
    final page = await repo.recommendations(id);
    if (services.subject != owner) throw StateError('Account changed.');
    _plan = plan;
    return page;
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(
      title: const Text('Your Faji Plans'),
      backgroundColor: FajiColors.background,
    ),
    body: _services == null
        ? const Center(child: Text('Sign in to create your plan.'))
        : AnimatedBuilder(
            animation: _services!.orders,
            builder: (context, _) {
              if (_services?.subject != _owner) {
                return const Center(
                  child: Text('Sign in to view your recommendations.'),
                );
              }
              return FutureBuilder<PlanRecommendationPage>(
                future: _future,
                builder: (context, snapshot) {
                  if (snapshot.hasError) {
                    return Center(
                      child: Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          const Text(
                            'Plans could not be loaded. Please check your connection.',
                          ),
                          if (_planId != null)
                            TextButton(
                              onPressed: () =>
                                  setState(() => _future = _submit()),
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
                  return CustomerPlanResultsBody(
                    preferences: widget.preferences,
                    page: snapshot.data!,
                    onReview: (item) => _openPlanReview(
                      context,
                      _services!,
                      _owner!,
                      _plan!,
                      item,
                    ),
                    onSavedPlans: () =>
                        Navigator.of(context)
                            .pushNamed<void>(CustomerDestination.savedPlans),
                  );
                },
              );
            },
          ),
  );
}

void _openPlanReview(
  BuildContext context,
  CustomerAppServices services,
  String owner,
  SavedCustomerPlan plan,
  PlanRecommendation item,
) {
  if (services.subject != owner) return;
  Navigator.of(context).push<void>(
    MaterialPageRoute<void>(
      builder: (_) => CustomerPlanBookingReview(
        selection: PlanBookingSelection(plan, item),
        repository: services.planning,
        subject: owner,
        currentSubject: () => services.subject,
        accountChanges: services.orders,
      ),
    ),
  );
}

class _CustomerTicketsScreenState extends State<CustomerTicketsScreen> {
  @override
  Widget build(BuildContext context) {
    final review = DiscoveryDemoConfiguration.development.isFigmaHomeReview;
    final services = CustomerServicesScope.maybeOf(context);
    final subject = services?.subject;
    if (services == null || subject == null) {
      if (review) return const CinemaReviewTicketsScreen();
      return const Scaffold(
        body: Center(child: Text('Sign in to view server-issued tickets.')),
      );
    }
    return CustomerLiveTicketsScreen(
      key: ValueKey(subject),
      repository: services.tickets,
      subject: subject,
      currentSubject: () => services.subject,
      accountChanges: services.orders,
      emptyReviewFallback: review ? const CinemaReviewTicketsScreen() : null,
    );
  }
}

String _major(String minor) {
  final amount = BigInt.parse(minor);
  return '${amount ~/ BigInt.from(100)}.${(amount % BigInt.from(100)).toString().padLeft(2, '0')}';
}

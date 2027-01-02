import 'package:flutter/material.dart';

import '../../core/customer_api/customer_api.dart';
import '../../core/theme/faji_colors.dart';
import '../auth/presentation/auth_scope.dart';
import '../auth/presentation/customer_auth_navigation.dart';
import '../customer_app_services.dart';
import '../support/application/customer_support_controller.dart';
import '../support/data/models/customer_support.dart';
import 'customer_activity_controller.dart';
import 'customer_activity_repository.dart';

/// Additional owned Activity surface; leaves the approved Bookings and Profile
/// layouts and their existing detailed actions intact.
class CustomerActivityHub extends StatefulWidget {
  const CustomerActivityHub({super.key, this.controller});
  final CustomerActivityController? controller;
  @override
  State<CustomerActivityHub> createState() => _CustomerActivityHubState();
}

class _CustomerActivityHubState extends State<CustomerActivityHub> {
  CustomerActivityController? _controller;
  CustomerAppServices? _services;
  ActivityKind? _filter;
  String? _owner;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final services = CustomerServicesScope.maybeOf(context);
    final auth = AuthScope.maybeOf(context);
    final owner =
        widget.controller?.currentSubject() ??
        (auth?.canAccessCustomer == true ? auth?.state.session?.subject : null);
    if (_controller == null ||
        (_services != services && widget.controller == null)) {
      if (widget.controller == null) _controller?.dispose();
      _controller =
          widget.controller ??
          (services == null
              ? null
              : CustomerActivityController(
                  CustomerActivityRepository(services.api),
                  () => services.subject,
                ));
      _services = services;
      _owner = null;
    }
    if (_owner != owner) {
      _owner = owner;
      _controller?.bind(owner);
      final controller = _controller;
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && owner == _owner && controller == _controller) {
          controller?.refresh();
        }
      });
    }
  }

  @override
  void dispose() {
    if (widget.controller == null) _controller?.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text('My Activity'),
      actions: [
        IconButton(
          tooltip: 'Refresh activity',
          onPressed: _controller?.refresh,
          icon: const Icon(Icons.refresh),
        ),
      ],
    ),
    body: _controller == null
        ? const Center(child: Text('Sign in to see your activity.'))
        : AnimatedBuilder(
            animation: _controller!,
            builder: (context, _) {
              final controller = _controller!, owner = controller.subject;
              if (owner == null || !controller.active(owner)) {
                return const Center(
                  child: Text('Sign in to see your activity.'),
                );
              }
              final kinds = _filter == null ? ActivityKind.values : [_filter!];
              final items = [
                for (final kind in kinds) ...controller.sections[kind]!.items,
              ]..sort((a, b) => b.createdAt.compareTo(a.createdAt));
              return RefreshIndicator(
                onRefresh: controller.refresh,
                child: ListView(
                  physics: const AlwaysScrollableScrollPhysics(),
                  padding: const EdgeInsets.all(16),
                  children: [
                    Wrap(
                      spacing: 8,
                      children: [
                        ChoiceChip(
                          label: const Text('All'),
                          selected: _filter == null,
                          onSelected: (_) => setState(() => _filter = null),
                        ),
                        for (final kind in ActivityKind.values)
                          ChoiceChip(
                            label: Text(kind.label),
                            selected: _filter == kind,
                            onSelected: (_) => setState(() => _filter = kind),
                          ),
                      ],
                    ),
                    if (kinds.contains(ActivityKind.payment))
                      const Padding(
                        padding: EdgeInsets.symmetric(vertical: 8),
                        child: Text(
                          'Payments here are linked to paid holds. Open an order for its payment status.',
                        ),
                      ),
                    for (final kind in kinds)
                      if (controller.sections[kind]!.loading)
                        LinearProgressIndicator(
                          key: ValueKey('activity-loading-${kind.name}'),
                        ),
                    for (final kind in kinds)
                      if (controller.sections[kind]!.failed)
                        ListTile(
                          title: Text('${kind.label} could not refresh.'),
                          subtitle: const Text(
                            'Previously loaded items may be out of date.',
                          ),
                          trailing: TextButton(
                            onPressed: () => controller.load(kind),
                            child: const Text('Retry'),
                          ),
                        ),
                    if (items.isEmpty &&
                        kinds.every(
                          (kind) =>
                              controller.sections[kind]!.loaded &&
                              !controller.sections[kind]!.failed,
                        ))
                      const Padding(
                        padding: EdgeInsets.all(28),
                        child: Center(child: Text('No activity yet.')),
                      ),
                    for (final item in items)
                      Card(
                        child: ListTile(
                          key: ValueKey('activity-${item.key}'),
                          leading: Icon(
                            _icon(item.kind),
                            color: FajiColors.primary,
                          ),
                          title: Text(item.title),
                          subtitle: Text(
                            '${item.status}\n${MaterialLocalizations.of(context).formatMediumDate(item.createdAt.toLocal())}',
                          ),
                          isThreeLine: true,
                          trailing: const Icon(Icons.chevron_right),
                          onTap: () => Navigator.of(context).push<void>(
                            MaterialPageRoute(
                              builder: (_) => CustomerActivityDetail(
                                controller: controller,
                                kind: item.kind,
                                id: item.id,
                                owner: owner,
                                support: _services?.support,
                              ),
                            ),
                          ),
                        ),
                      ),
                    for (final kind in kinds)
                      if (controller.sections[kind]!.next != null)
                        TextButton(
                          onPressed: controller.sections[kind]!.loading
                              ? null
                              : () => controller.load(kind, more: true),
                          child: Text('Load more ${kind.label.toLowerCase()}'),
                        ),
                  ],
                ),
              );
            },
          ),
  );
}

IconData _icon(ActivityKind kind) => switch (kind) {
  ActivityKind.reservation => Icons.event_available_outlined,
  ActivityKind.order => Icons.receipt_long_outlined,
  ActivityKind.payment => Icons.payments_outlined,
  ActivityKind.ride => Icons.directions_car_outlined,
};

/// Owns a fresh detail request scoped to the selected resource and account.
/// Notification deep links use this exact same surface, not a generic history.
class CustomerActivityDetail extends StatefulWidget {
  const CustomerActivityDetail({
    super.key,
    required this.controller,
    required this.kind,
    required this.id,
    required this.owner,
    this.support,
    this.disposeController = false,
  });
  final CustomerActivityController controller;
  final ActivityKind kind;
  final String id, owner;
  final CustomerSupportController? support;
  final bool disposeController;
  @override
  State<CustomerActivityDetail> createState() => _CustomerActivityDetailState();
}

class _CustomerActivityDetailState extends State<CustomerActivityDetail> {
  ActivityDetail? _detail;
  bool _loading = true, _failed = false;
  int _generation = 0;
  bool get _active => widget.controller.active(widget.owner);
  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted) _load();
    });
  }

  @override
  void dispose() {
    _generation++;
    if (widget.disposeController) widget.controller.dispose();
    super.dispose();
  }

  Future<void> _load() async {
    if (!_active) return;
    final generation = ++_generation;
    setState(() {
      _detail = null;
      _loading = true;
      _failed = false;
    });
    try {
      final result = await widget.controller.detail(
        widget.kind,
        widget.id,
        widget.owner,
      );
      if (mounted && _active && generation == _generation) {
        setState(() {
          _detail = result;
          _failed = result == null;
        });
      }
    } catch (_) {
      if (mounted && _active && generation == _generation) {
        setState(() => _failed = true);
      }
    } finally {
      if (mounted && generation == _generation) {
        setState(() => _loading = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) {
    // Rebuild on the actual auth notifier as well as the activity controller.
    AuthScope.maybeOf(context);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Activity details'),
        actions: [
          IconButton(
            tooltip: 'Refresh details',
            onPressed: _loading ? null : _load,
            icon: const Icon(Icons.refresh),
          ),
        ],
      ),
      body: AnimatedBuilder(
        animation: widget.controller,
        builder: (context, _) {
          if (!_active) {
            return const Center(
              child: Text('Account changed. Reopen your activity.'),
            );
          }
          if (_loading) return const Center(child: CircularProgressIndicator());
          if (_failed || _detail == null) {
            return Center(
              child: TextButton(
                onPressed: _load,
                child: const Text('Could not load this record. Retry'),
              ),
            );
          }
          final detail = _detail!, entry = detail.entry;
          final payment = detail.payment;
          final supported =
              entry.kind == ActivityKind.reservation ||
              entry.kind == ActivityKind.order;
          return ListView(
            padding: const EdgeInsets.all(20),
            children: [
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(18),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Icon(
                        _icon(entry.kind),
                        color: FajiColors.primary,
                        size: 32,
                      ),
                      const SizedBox(height: 12),
                      Text(
                        entry.title,
                        style: Theme.of(context).textTheme.headlineSmall,
                      ),
                      const SizedBox(height: 8),
                      Text(entry.status),
                      const SizedBox(height: 8),
                      const Text('Server reference'),
                      SelectableText(entry.id),
                      if (entry.amountMinor != null && entry.currency != null)
                        Text(_amount(entry.amountMinor!, entry.currency!)),
                      if (entry.kind == ActivityKind.order) ...[
                        const SizedBox(height: 8),
                        const Text('Payment'),
                        Text(
                          detail.paymentUnavailable
                              ? 'Payment status could not load. Refresh to retry.'
                              : payment == null
                              ? 'No payment intent is recorded.'
                              : CustomerActivityRepository.paymentLabel(
                                  payment,
                                  simulated: detail.simulated,
                                  receipt: detail.receipt,
                                ),
                        ),
                        if (payment != null)
                          SelectableText(payment.paymentIntentId),
                        if (detail.delivery)
                          const Text(
                            'Delivery by the branch. Live courier location and dispatch are unavailable.',
                          ),
                      ],
                      if (entry.kind == ActivityKind.ride)
                        const Text(
                          'Ride-specific support and courier orchestration are unavailable.',
                        ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 16),
              if (supported && widget.support?.subject == widget.owner)
                FilledButton(
                  onPressed: () => showModalBottomSheet<void>(
                    context: context,
                    isScrollControlled: true,
                    builder: (_) => _ContextSupport(
                      controller: widget.support!,
                      owner: widget.owner,
                      entry: entry,
                    ),
                  ),
                  child: const Text('Get help with this record'),
                )
              else if (!supported)
                const Text(
                  'Support cannot be linked to this record. Use general Help & Support.',
                ),
              TextButton(
                onPressed: () =>
                    Navigator.of(context).pushNamed(CustomerDestination.help),
                child: const Text('Help & Support'),
              ),
            ],
          );
        },
      ),
    );
  }
}

String _amount(BigInt minor, String currency) {
  final major = minor ~/ BigInt.from(100),
      remainder = (minor % BigInt.from(100)).toString().padLeft(2, '0');
  return '$currency $major.$remainder';
}

class _ContextSupport extends StatefulWidget {
  const _ContextSupport({
    required this.controller,
    required this.owner,
    required this.entry,
  });
  final CustomerSupportController controller;
  final String owner;
  final ActivityEntry entry;
  @override
  State<_ContextSupport> createState() => _ContextSupportState();
}

class _ContextSupportState extends State<_ContextSupport> {
  final _subject = TextEditingController(), _message = TextEditingController();
  final _key = createRequestKey();
  bool _submitted = false, _done = false;
  @override
  void dispose() {
    _subject.dispose();
    _message.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => SafeArea(
    child: Padding(
      padding: EdgeInsets.fromLTRB(
        20,
        20,
        20,
        20 + MediaQuery.viewInsetsOf(context).bottom,
      ),
      child: AnimatedBuilder(
        animation: widget.controller,
        builder: (context, _) {
          final controller = widget.controller;
          if (controller.subject != widget.owner) {
            return const Text('Account changed. Reopen Help & Support.');
          }
          if (_done) {
            return const Padding(
              padding: EdgeInsets.all(20),
              child: Text('Your support request was submitted.'),
            );
          }
          return SingleChildScrollView(
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                const Text(
                  'New support request',
                  style: TextStyle(fontSize: 20, fontWeight: FontWeight.bold),
                ),
                Text('Linked to ${widget.entry.title}'),
                SelectableText(widget.entry.id),
                TextField(
                  controller: _subject,
                  enabled: !_submitted,
                  maxLength: 120,
                  decoration: const InputDecoration(labelText: 'Subject'),
                ),
                TextField(
                  controller: _message,
                  enabled: !_submitted,
                  maxLength: 2000,
                  maxLines: 4,
                  decoration: const InputDecoration(
                    labelText: 'How can we help?',
                  ),
                ),
                if (controller.error != null) Text(controller.error!),
                FilledButton(
                  onPressed: controller.writing
                      ? null
                      : () async {
                          if (_subject.text.trim().length < 2 ||
                              _message.text.trim().isEmpty) {
                            return;
                          }
                          setState(() => _submitted = true);
                          final result = await controller.create(
                            requestKey: _key,
                            category:
                                widget.entry.kind == ActivityKind.reservation
                                ? SupportCategory.reservation
                                : SupportCategory.order,
                            resourceId: widget.entry.id,
                            subjectText: _subject.text.trim(),
                            message: _message.text.trim(),
                          );
                          if (mounted &&
                              controller.subject == widget.owner &&
                              result != null) {
                            setState(() => _done = true);
                          }
                        },
                  child: Text(_submitted ? 'Retry request' : 'Send request'),
                ),
                TextButton(
                  onPressed: () => Navigator.pop(context),
                  child: const Text('Close'),
                ),
              ],
            ),
          );
        },
      ),
    ),
  );
}

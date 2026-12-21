import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../core/branch_services.dart';
import '../core/business_api.dart';
import '../core/business_controller.dart';
import '../core/models.dart';
import '../shared/business_ui.dart';
import 'branch_scanner.dart';
import 'branch_services_copy.dart';

typedef _ToolCopy = ({
  String name,
  String description,
  String? metric,
  IconData icon,
  Color inkLight,
  Color inkDark,
});

const _tools = <BranchService, _ToolCopy>{
  BranchService.reservations: (
    name: 'Table & Seat Reservations',
    description: 'Let guests book in advance',
    metric: 'Bookings · 30 days',
    icon: Icons.event_seat_outlined,
    inkLight: Color(0xFFA72C29), inkDark: Color(0xFFFF8882),
  ),
  BranchService.ordering: (
    name: 'In-Venue Ordering',
    description: 'Accept customer orders for pickup',
    metric: 'Orders · 7 days',
    icon: Icons.receipt_long_outlined,
    inkLight: Color(0xFF825212), inkDark: Color(0xFFF6BB62),
  ),
  BranchService.tickets: (
    name: 'Event Tickets',
    description: 'Sell tickets for scheduled events',
    metric: 'Tickets issued',
    icon: Icons.confirmation_number_outlined,
    inkLight: Color(0xFF6743A8), inkDark: Color(0xFFBC9AFF),
  ),
  BranchService.merchantDelivery: (
    name: 'Deliver with your own team',
    description: 'Offer delivery at no extra charge. Your team handles delivery and verifies the recipient code.',
    metric: 'All orders this week',
    icon: Icons.local_shipping_outlined,
    inkLight: Color(0xFF216345), inkDark: Color(0xFF77D5AA),
  ),
  BranchService.platformCourier: (
    name: 'Platform courier access',
    description: 'Request delivery access. Pickup uses In-Venue Ordering.',
    metric: null,
    icon: Icons.delivery_dining_outlined,
    inkLight: Color(0xFF295B8B), inkDark: Color(0xFF92C7FF),
  ),
  BranchService.loyalty: (
    name: 'Loyalty & Rewards',
    description: 'Register interest in rewards for returning guests',
    metric: null,
    icon: Icons.loyalty_outlined,
    inkLight: Color(0xFF884820), inkDark: Color(0xFFFFB789),
  ),
  BranchService.packages: (
    name: 'Curated Date Packages',
    description: 'Offer bookable experiences with available components',
    metric: 'Package bookings',
    icon: Icons.calendar_month_outlined,
    inkLight: Color(0xFF953B68), inkDark: Color(0xFFFCA6CB),
  ),
  BranchService.addOns: (
    name: 'Package Add-ons',
    description: 'Include optional extras in customer package quotes',
    metric: 'Configured extras',
    icon: Icons.add_circle_outline,
    inkLight: Color(0xFF1B6762), inkDark: Color(0xFF71D7CC),
  ),
};

class BranchServicesPage extends StatefulWidget {
  const BranchServicesPage({
    super.key,
    required this.controller,
    this.catalogue,
    this.exit,
  });

  final BusinessController controller;
  final Widget? catalogue;
  final Widget? exit;

  @override
  State<BranchServicesPage> createState() => _BranchServicesPageState();
}

class _BranchServicesPageState extends State<BranchServicesPage> {
  BranchServicesSettings? _settings;
  bool _loading = true;
  String? _error;
  BranchService? _saving;
  BranchService? _changed;
  String? _actionError;
  String? _notice;
  int _request = 0;

  BusinessController get _controller => widget.controller;
  bool get _prepareDrafts =>
      _controller.canManageBusiness && _controller.businessApproval == 'pending';
  Object get _scope => (
    _controller.account?.subject,
    _controller.businessId,
    _controller.selectedBranchId,
  );

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    final request = ++_request;
    final scope = _scope;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final data = await _controller.loadBranchServices();
      if (!mounted || request != _request || scope != _scope) return;
      setState(() => _settings = data);
    } on BusinessApiFailure catch (failure) {
      if (!mounted || request != _request || scope != _scope) return;
      setState(() => _error = failure.message);
    } finally {
      if (mounted && request == _request && scope == _scope) {
        setState(() => _loading = false);
      }
    }
  }

  Future<void> _change(BranchService service, bool enabled) async {
    if (_saving != null || _loading || !_controller.canChangeBranchServices) return;
    final scope = _scope;
    setState(() {
      _saving = service;
      _changed = service;
      _actionError = null;
      _notice = null;
    });
    try {
      final data = await _controller.saveBranchService(service, enabled);
      if (!mounted || scope != _scope) return;
      setState(() {
        if (data == null) {
          _actionError = 'Could not save changes. Please retry.';
        } else {
          _settings = data;
          _notice = service.isRequest
              ? enabled ? '{name} requested for admin review.' : '{name} request withdrawn.'
              : enabled ? '{name} enabled.' : '{name} paused.';
        }
      });
    } on BusinessApiFailure catch (failure) {
      if (!mounted || scope != _scope) return;
      setState(() => _actionError = failure.message);
    } finally {
      if (mounted && scope == _scope) setState(() => _saving = null);
    }
  }

  void _createDraft(String kind) => context.go(
    Uri(path: '/menu/new', queryParameters: {'kind': kind}).toString(),
  );

  Future<void> _configure(BranchService service) async {
    final scope = _scope;
    final kind = service == BranchService.tickets ? 'event' : 'package';
    final candidates = _controller.data.menu
        .where((item) => item.kind == kind && item.active)
        .toList(growable: false);
    if (candidates.isEmpty) {
      final create = await showDialog<bool>(
        context: context,
        builder: (dialog) => AlertDialog(
          title: Text(dialog.branchServiceText('No experiences yet')),
          content: Text(dialog.branchServiceText('Add an event or package to your menu first.')),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialog),
              child: Text(dialog.branchServiceText('Close')),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialog, true),
              child: Text(dialog.branchServiceText('Open menu')),
            ),
          ],
        ),
      );
      if (create == true && mounted && scope == _scope) context.go('/menu');
      return;
    }
    final chosen = await showDialog<MenuItem>(
      context: context,
      builder: (dialog) => SimpleDialog(
        title: Text(_message(dialog, 'Configure {name}', _tools[service]!.name)),
        children: [
          for (final item in candidates)
            SimpleDialogOption(
              onPressed: () => Navigator.pop(dialog, item),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 8),
                child: Text(item.name),
              ),
            ),
        ],
      ),
    );
    if (!mounted || chosen == null || scope != _scope) return;
    context.go('/menu/${Uri.encodeComponent(chosen.id)}');
  }

  @override
  Widget build(BuildContext context) {
    final data = _settings;
    return RefreshIndicator(
      onRefresh: () async {
        if (_saving == null && !_loading) await _load();
      },
      child: PageBody(
        title: 'Services',
        subtitle: context.branchServiceText('Choose which Fajify tools your business uses'),
        storageKey: 'branch-services-${_controller.businessId}-${_controller.selectedBranchId}',
        children: [
          if (data == null && _loading)
            Panel(
              child: Semantics(
                label: context.branchServiceText('Loading services…'),
                liveRegion: true,
                child: const Center(child: CircularProgressIndicator()),
              ),
            ),
          if (data != null)
            _SuiteSummary(
              settings: data,
              businessName: _controller.businessName,
              prepareDrafts: _prepareDrafts,
              canManage: _controller.canManageBusiness && _controller.canTransact,
            ),
          if (data != null && _loading) const LinearProgressIndicator(),
          if (_error != null)
            Panel(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Semantics(liveRegion: true, child: Text(context.branchServiceText(_error!))),
                  const SizedBox(height: 8),
                  OutlinedButton.icon(
                    onPressed: _loading ? null : _load,
                    icon: const Icon(Icons.refresh),
                    label: Text(context.branchServiceText('Try again')),
                  ),
                ],
              ),
            ),
          if (data != null)
            for (final service in BranchService.values)
              _BranchToolCard(
                key: ValueKey('branch-service-${service.apiKey}'),
                service: service,
                settings: data,
                prepareDrafts: _prepareDrafts,
                editable: _controller.canChangeBranchServices && !_loading && _saving == null,
                canManage: _controller.canManageBusiness && _controller.canTransact,
                saving: _saving == service,
                notice: _changed == service ? _notice : null,
                error: _changed == service ? _actionError : null,
                onChange: (enabled) => _change(service, enabled),
                onDraft: !_prepareDrafts || service.draftKind == null
                    ? null
                    : () => _createDraft(service.draftKind!),
                onManage: switch (service) {
                  BranchService.reservations => () => context.go('/reservations'),
                  BranchService.ordering || BranchService.merchantDelivery =>
                    () => context.go('/orders'),
                  BranchService.tickets || BranchService.packages || BranchService.addOns
                      when _controller.canManageBusiness && (_controller.canTransact || _prepareDrafts) =>
                    () => _configure(service),
                  _ => null,
                },
                onRedeem: service == BranchService.tickets &&
                    _controller.canTransact && _controller.hasActiveBranchServices
                    ? () => scanBranch(context, _controller, order: false)
                    : null,
              ),
          if (widget.catalogue case final catalogue?) catalogue,
          if (widget.exit case final exit?) exit,
        ],
      ),
    );
  }
}

String _message(BuildContext context, String key, String name) =>
    context.branchServiceText(key).replaceAll('{name}', context.branchServiceText(name));

class _SuiteSummary extends StatelessWidget {
  const _SuiteSummary({
    required this.settings,
    required this.businessName,
    required this.prepareDrafts,
    required this.canManage,
  });

  final BranchServicesSettings settings;
  final String businessName;
  final bool prepareDrafts;
  final bool canManage;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final branch = settings.branchName.trim();
    final caption = prepareDrafts
        ? 'Prepare drafts while your business is under review. Customer availability starts after approval.'
        : canManage
        ? 'Pausing affects new customer activity. Existing orders and bookings remain available.'
        : 'Only owners and managers of approved businesses can change services.';
    return Panel(
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Expanded(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  context.branchServiceText('FAJIFY BUSINESS SUITE'),
                  style: theme.textTheme.labelMedium?.copyWith(letterSpacing: 1),
                ),
                const SizedBox(height: 8),
                Text(
                  prepareDrafts ? context.branchServiceText('Prepare services')
                      : context.branchServiceText('{count} of {total} enabled')
                          .replaceAll('{count}', '${settings.enabledCount}')
                          .replaceAll('{total}', '${BranchService.values.length}'),
                  style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 8),
                Text(branch.isEmpty ? businessName : branch, style: theme.textTheme.labelLarge),
                const SizedBox(height: 3),
                Text(context.branchServiceText(caption), style: theme.textTheme.bodySmall),
              ],
            ),
          ),
          const SizedBox(width: 12),
          Icon(Icons.star_outline_rounded, color: context.businessTokens.statusInk(brand), size: 30),
        ],
      ),
    );
  }
}

class _BranchToolCard extends StatelessWidget {
  const _BranchToolCard({
    super.key,
    required this.service,
    required this.settings,
    required this.prepareDrafts,
    required this.editable,
    required this.canManage,
    required this.saving,
    required this.onChange,
    this.notice,
    this.error,
    this.onDraft,
    this.onManage,
    this.onRedeem,
  });

  final BranchService service;
  final BranchServicesSettings settings;
  final bool prepareDrafts;
  final bool editable;
  final bool canManage;
  final bool saving;
  final ValueChanged<bool> onChange;
  final String? notice;
  final String? error;
  final VoidCallback? onDraft;
  final VoidCallback? onManage;
  final VoidCallback? onRedeem;

  @override
  Widget build(BuildContext context) {
    final copy = _tools[service]!;
    final theme = Theme.of(context);
    final tokens = context.businessTokens;
    final ink = theme.brightness == Brightness.dark ? copy.inkDark : copy.inkLight;
    final active = settings.isActive(service);
    final status = prepareDrafts
        ? service.draftKind == null ? 'After approval' : 'Draft available'
        : service.isRequest ? active ? 'Requested' : 'By request'
        : active ? 'Enabled'
        : service == BranchService.merchantDelivery ? 'Disabled' : 'Paused';
    final manageLabel = switch (service) {
      BranchService.reservations => _message(context, 'Manage {name}', 'Reservations'),
      BranchService.ordering || BranchService.merchantDelivery => _message(context, 'Manage {name}', 'Orders'),
      _ => _message(context, 'Configure {name}', copy.name),
    };
    return Panel(
      borderColor: active && !service.isRequest ? ink.withValues(alpha: .55) : tokens.border,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Padding(
                padding: const EdgeInsets.only(top: 2),
                child: Icon(copy.icon, color: ink, size: 20),
              ),
              const SizedBox(width: 10),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Semantics(
                      header: true,
                      child: Text(
                        context.branchServiceText(copy.name),
                        style: theme.textTheme.titleMedium?.copyWith(
                          color: ink,
                          fontWeight: FontWeight.w700,
                        ),
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(context.branchServiceText(copy.description), style: theme.textTheme.bodySmall),
                  ],
                ),
              ),
              if (!prepareDrafts && !service.isRequest) ...[
                const SizedBox(width: 6),
                Semantics(
                  label: context.branchServiceText(copy.name),
                  child: Switch(
                    key: ValueKey('branch-service-toggle-${service.apiKey}'),
                    value: active,
                    onChanged: editable ? onChange : null,
                  ),
                ),
              ],
            ],
          ),
          const SizedBox(height: 8),
          Align(
            alignment: AlignmentDirectional.centerStart,
            child: StatusPill(context.branchServiceText(status), color: active && !prepareDrafts ? ink : muted),
          ),
          if (saving) ...[
            const SizedBox(height: 10),
            Semantics(
              label: context.branchServiceText('Saving…'),
              liveRegion: true,
              child: const LinearProgressIndicator(),
            ),
          ],
          if (notice != null || error != null) ...[
            const SizedBox(height: 10),
            Semantics(
              liveRegion: true,
              child: Text(
                error != null ? context.branchServiceText(error!) : _message(context, notice!, copy.name),
                style: error == null ? theme.textTheme.bodySmall
                    : theme.textTheme.bodySmall?.copyWith(color: theme.colorScheme.error),
              ),
            ),
          ],
          if (!prepareDrafts && active && copy.metric != null) ...[
            const SizedBox(height: 12),
            LayoutBuilder(builder: (context, constraints) {
              final width = service.hasListings && constraints.maxWidth >= 246
                  ? (constraints.maxWidth - 8) / 2
                  : constraints.maxWidth;
              return Wrap(
                spacing: 8,
                runSpacing: 8,
                children: [
                  SizedBox(width: width, child: _Metric(copy.metric!, settings.metric(service), ink)),
                  if (service.hasListings)
                    SizedBox(width: width, child: _Metric('Published items', settings.listings(service), ink)),
                ],
              );
            }),
          ],
          if (!prepareDrafts && (service.isRequest || !active) && editable) ...[
            const SizedBox(height: 8),
            OutlinedButton.icon(
              onPressed: () => onChange(!active),
              icon: Icon(service.isRequest && active ? Icons.undo : Icons.arrow_forward),
              label: Text(service.isRequest
                  ? context.branchServiceText(active ? 'Withdraw request' : 'Request access')
                  : _message(context, 'Enable {name}', copy.name)),
            ),
          ],
          if (!prepareDrafts && service.isRequest && !canManage) ...[
            const SizedBox(height: 8),
            Text(context.branchServiceText('Contact a business manager'), style: theme.textTheme.bodySmall),
          ],
          if (onDraft != null || onManage != null || onRedeem != null) ...[
            const SizedBox(height: 8),
            if (onDraft != null)
              OutlinedButton.icon(
                onPressed: onDraft,
                icon: const Icon(Icons.add),
                label: Text(context.branchServiceText('Create draft')),
              ),
            if (onManage != null)
              FilledButton.tonalIcon(
                onPressed: onManage,
                icon: const Icon(Icons.arrow_forward),
                label: Text(manageLabel, textAlign: TextAlign.center),
              ),
            if (onRedeem != null)
              OutlinedButton.icon(
                onPressed: onRedeem,
                icon: const Icon(Icons.qr_code_scanner),
                label: Text(context.branchServiceText('Redeem ticket')),
              ),
          ],
        ],
      ),
    );
  }
}

class _Metric extends StatelessWidget {
  const _Metric(this.label, this.value, this.ink);
  final String label;
  final int value;
  final Color ink;

  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(11),
    decoration: BoxDecoration(
      color: ink.withValues(alpha: .08),
      borderRadius: BorderRadius.circular(12),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(context.branchServiceText(label), style: Theme.of(context).textTheme.bodySmall),
        const SizedBox(height: 4),
        Text(
          MaterialLocalizations.of(context).formatDecimal(value),
          style: Theme.of(context).textTheme.titleMedium?.copyWith(
            color: ink,
            fontWeight: FontWeight.w700,
          ),
        ),
      ],
    ),
  );
}

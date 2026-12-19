import '../shared/business_language.dart';
import 'package:flutter/material.dart';

import '../core/business_api.dart';
import '../core/business_controller.dart';
import '../shared/business_ui.dart';

class StaffPage extends StatefulWidget {
  const StaffPage({super.key, required this.controller});

  final BusinessController controller;

  @override
  State<StaffPage> createState() => _StaffPageState();
}

class _StaffPageState extends State<StaffPage> {
  List<MerchantStaffGrant> _grants = const [];
  bool _loading = true;
  bool _loadFailed = false;
  String? _businessId;

  @override
  void initState() {
    super.initState();
    widget.controller.addListener(_controllerChanged);
    _load();
  }

  @override
  void dispose() {
    widget.controller.removeListener(_controllerChanged);
    super.dispose();
  }

  void _controllerChanged() {
    if (_businessId != widget.controller.businessId && !_loading) _load();
  }

  Future<void> _load() async {
    final business = widget.controller.businessId;
    setState(() {
      if (_businessId != business) _grants = const [];
      _businessId = business;
      _loading = true;
    });
    try {
      final grants = await widget.controller.loadStaff();
      if (mounted && business == widget.controller.businessId) {
        setState(() {
          _grants = grants;
          _loadFailed = false;
        });
      }
    } on Exception {
      if (business == widget.controller.businessId) _loadFailed = true;
    } finally {
      if (mounted) {
        setState(() => _loading = false);
        if (business != widget.controller.businessId) _load();
      }
    }
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: widget.controller,
    builder: (context, _) {
      final controller = widget.controller;
      final visibleGrants = _grants
          .where(
            (grant) => grant.role != 'staff' || grant.resourceType == 'branch',
          )
          .toList(growable: false);
      if (controller.isSample || !controller.canManageBusiness) {
        return Scaffold(
          body: SafeArea(
            child: PageBody(
              title: 'Staff access',
              subtitle: 'Staff access is available to owners and managers.',
              children: [
                _StaffNotice(
                  message: controller.isSample
                      ? 'Sample mode does not create identity or access grants.'
                      : 'Owner or manager access is required.',
                ),
              ],
            ),
          ),
        );
      }
      return Scaffold(
        body: SafeArea(
          child: PageBody(
            title: 'Staff access',
            subtitle: controller.isBusinessOwner
                ? 'Manage access for existing Business accounts.'
                : 'Only the business owner can change access.',
            children: [
              if (controller.error != null)
                _StaffNotice(message: controller.error!),
              Row(
                children: [
                  Expanded(
                    child: Text(
                  context.businessText('Access grants'),
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                  ),
                  IconButton(
              tooltip: context.businessText('Refresh staff'),
                    onPressed: _loading ? null : _load,
                    icon: const Icon(Icons.refresh),
                  ),
                  if (controller.isBusinessOwner && controller.canTransact)
                    FilledButton.icon(
                      onPressed: controller.busy ? null : _grant,
                      icon: const Icon(Icons.person_add_alt_1),
                      label: Text(context.businessText('Grant access')),
                    ),
                ],
              ),
              if (_loading)
              const BusinessLoading()
              else if (_loadFailed)
                const _StaffNotice(
                  message:
                      'Staff grants could not be loaded. Retry after checking the error above.',
                )
              else if (visibleGrants.isEmpty)
                const _StaffNotice(
                  message: 'No staff grants were returned for this business.',
                )
              else
                for (final grant in visibleGrants)
                  Card(
                    child: ListTile(
                      leading: CircleAvatar(
                        child: Icon(
                          grant.active
                              ? Icons.person_outline
                              : Icons.person_off_outlined,
                        ),
                      ),
                      title: Text(grant.email ?? _shortSubject(grant.subject)),
                      subtitle: Text(
                        '${grant.role} · ${_grantScope(grant)}'
                        '${grant.active ? '' : ' · revoked'}',
                      ),
                      trailing:
                          controller.isBusinessOwner &&
                              grant.active &&
                              (grant.role == 'manager' ||
                                  grant.resourceType == 'branch')
                          ? IconButton(
                              tooltip: 'Revoke grant',
                              onPressed: controller.busy
                                  ? null
                                  : () => _revoke(grant),
                              icon: const Icon(Icons.remove_circle_outline),
                            )
                          : null,
                    ),
                  ),
            ],
          ),
        ),
      );
    },
  );

  String _grantScope(MerchantStaffGrant grant) {
    if (grant.resourceType != 'branch') return 'All branches';
    return widget.controller.branches
            .where((branch) => branch.id == grant.resourceId && branch.active)
            .firstOrNull
            ?.name ??
        'Inactive branch';
  }

  Future<void> _grant() async {
    final business = widget.controller.businessId;
    final value = await showDialog<_GrantInput>(
      context: context,
      builder: (context) => _GrantDialog(branches: widget.controller.branches),
    );
    if (value == null || !mounted || business != widget.controller.businessId) {
      return;
    }
    final saved = await widget.controller.grantStaff(
      email: value.email,
      role: value.role,
      branchId: value.branchId,
    );
    if (!mounted) return;
    if (saved) {
      await _load();
    } else {
      _showError();
    }
  }

  Future<void> _revoke(MerchantStaffGrant grant) async {
    final business = widget.controller.businessId;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(context.businessText('Revoke staff access?')),
        content: Text(
          'Revoke the ${grant.role} grant for ${_shortSubject(grant.subject)}?',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: Text(context.businessText('Keep access')),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: Text(context.businessText('Revoke')),
          ),
        ],
      ),
    );
    if (confirmed != true ||
        !mounted ||
        business != widget.controller.businessId) {
      return;
    }
    final saved = await widget.controller.revokeStaff(
      subject: grant.subject,
      role: grant.role,
      branchId: grant.resourceType == 'branch' ? grant.resourceId : null,
    );
    if (!mounted) return;
    if (saved) {
      await _load();
    } else {
      _showError();
    }
  }

  void _showError() {
    final message = widget.controller.error;
    if (message == null || message.isEmpty) return;
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }
}

class _GrantInput {
  const _GrantInput(this.email, this.role, this.branchId);

  final String email;
  final String role;
  final String? branchId;
}

class _GrantDialog extends StatefulWidget {
  const _GrantDialog({required this.branches});

  final List<MerchantBranch> branches;

  @override
  State<_GrantDialog> createState() => _GrantDialogState();
}

class _GrantDialogState extends State<_GrantDialog> {
  final _formKey = GlobalKey<FormState>();
  final _email = TextEditingController();
  String _role = 'staff';
  String? _branchId;

  List<MerchantBranch> get _activeBranches =>
      widget.branches.where((branch) => branch.active).toList(growable: false);

  @override
  void dispose() {
    _email.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    scrollable: true,
    title: Text(context.businessText('Grant staff access')),
    content: Form(
      key: _formKey,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          TextFormField(
            controller: _email,
                decoration: InputDecoration(
                  labelText: context.businessText('Verified Business account email'),
            ),
            keyboardType: TextInputType.emailAddress,
            maxLength: 254,
            validator: (value) =>
                !RegExp(
                  r'^[^\s@]+@[^\s@]+\.[^\s@]+$',
                ).hasMatch(value?.trim() ?? '')
                      ? context.businessText('Enter the verified Business account email.')
                : null,
          ),
          DropdownButtonFormField<String>(
            initialValue: _role,
                decoration: InputDecoration(labelText: context.businessText('Role')),
                items: [
                  DropdownMenuItem(value: 'manager', child: Text(context.businessText('Manager'))),
                  DropdownMenuItem(value: 'staff', child: Text(context.businessText('Staff'))),
            ],
            onChanged: (value) {
              if (value != null) {
                setState(() {
                  _role = value;
                  _branchId = value == 'manager'
                      ? null
                      : _activeBranches.firstOrNull?.id;
                });
              }
            },
          ),
          DropdownButtonFormField<String?>(
            key: ValueKey(_role),
            initialValue: _role == 'manager' ? null : _branchId,
                isExpanded: true,
                decoration: InputDecoration(labelText: context.businessText('Scope')),
            items: [
              if (_role == 'manager')
                    DropdownMenuItem<String?>(
                  value: null,
                      child: Text(context.businessText('Business-wide')),
                ),
              if (_role == 'staff')
                for (final branch in _activeBranches)
                  DropdownMenuItem<String?>(
                    value: branch.id,
                    child: Text(branch.name, overflow: TextOverflow.ellipsis),
                  ),
            ],
            validator: (value) => _role == 'staff' && value == null
                ? 'Select an active branch for staff access.'
                : null,
            onChanged: (value) => setState(() => _branchId = value),
          ),
          if (_role == 'staff' && _activeBranches.isEmpty)
            const Padding(
              padding: EdgeInsets.only(top: 8),
              child: Text(
                'Create an active branch before granting staff access.',
              ),
            ),
        ],
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: Text(context.businessText('Cancel')),
      ),
      FilledButton(
        onPressed: () {
          if (!_formKey.currentState!.validate()) return;
          Navigator.pop(
            context,
            _GrantInput(_email.text.trim(), _role, _branchId),
          );
        },
        child: Text(context.businessText('Grant')),
      ),
    ],
  );
}

class _StaffNotice extends StatelessWidget {
  const _StaffNotice({required this.message});

  final String message;

  @override
  Widget build(BuildContext context) => Panel(
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        const Icon(Icons.info_outline),
        const SizedBox(width: 12),
          Expanded(child: Text(context.businessText(message))),
      ],
    ),
  );
}

String _shortSubject(String subject) => subject.length <= 12
    ? subject
    : '${subject.substring(0, 6)}…${subject.substring(subject.length - 4)}';

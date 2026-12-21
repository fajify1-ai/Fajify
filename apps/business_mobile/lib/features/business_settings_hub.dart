import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../core/business_controller.dart';
import '../shared/business_language.dart';
import '../shared/business_ui.dart';

/// The Business web settings hierarchy, using the native Business destinations.
class BusinessSettingsHub extends StatelessWidget {
  const BusinessSettingsHub({super.key, required this.controller, required this.back});

  final BusinessController controller;
  final Widget back;

  Future<void> _switchBusiness(BuildContext context) async {
    final c = controller;
    final subject = c.account?.subject;
    final current = c.businessId;
    final choice = await showDialog<String>(
      context: context,
      builder: (dialog) => SimpleDialog(
        title: Text(dialog.businessText('Switch business')),
        children: [
          for (final id in c.account?.businessMemberships ?? const <String>{})
            SimpleDialogOption(
              onPressed: () => Navigator.pop(dialog, id),
              child: ListTile(
                contentPadding: EdgeInsets.zero,
                title: Text(c.businessLabel(id)),
                leading: const Icon(Icons.storefront_outlined),
                trailing: id == current ? const Icon(Icons.check, color: brand) : null,
              ),
            ),
        ],
      ),
    );
    if (!context.mounted || choice == null || choice == current ||
        subject != c.account?.subject || current != c.businessId ||
        !(c.account?.businessMemberships.contains(choice) ?? false) || c.busy) {
      return;
    }
    await c.selectBusiness(choice);
  }

  @override
  Widget build(BuildContext context) {
    final c = controller;
    final canManage = c.canManageBusiness;
    final branch = c.selectedBranch;
    final hasBranch = branch?.active == true;
    final canSwitch = (c.account?.businessMemberships.length ?? 0) > 1;
    final options = <_SettingsOption>[
      if (canManage)
        _SettingsOption(Icons.storefront_outlined, 'Business profile',
          '/profile?section=venue-profile', enabled: hasBranch),
      if (canManage && c.hasBusinessScope)
        const _SettingsOption(Icons.verified_outlined, 'Business verification',
          '/profile?section=verification'),
      if (canManage)
        _SettingsOption(Icons.location_on_outlined, 'Location & contact',
          '/profile?section=venue-contact', enabled: hasBranch),
      if (canManage)
        _SettingsOption(Icons.schedule_outlined, 'Operating hours',
          '/operations?section=hours', enabled: hasBranch),
      if (canManage)
        const _SettingsOption(Icons.people_outline, 'Staff & permissions', '/staff?from=business-settings'),
      if (canManage)
        _SettingsOption(Icons.photo_library_outlined, 'Photos & Gallery',
          '/profile?section=venue-gallery', enabled: hasBranch),
      if (canManage)
        _SettingsOption(Icons.account_balance_wallet_outlined,
          'Bank and payout', '/earnings?from=business-settings', enabled: c.canTransact),
      const _SettingsOption(Icons.account_tree_outlined,
        'Manage branches', '/operations?section=branches'),
    ];
    return PageBody(
      title: 'Business settings',
      // Business names load independently; the controller falls back to
      // the selected branch name. The workspace tile already shows it.
      subtitle: c.businessName == branch?.name ? '' : c.businessName,
      children: [
        back,
        Panel(
          key: const ValueKey('business-settings-workspace'),
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              ListTile(
                leading: const Icon(Icons.location_on_outlined),
                title: Text(branch?.name ?? context.businessText('No active branch')),
                subtitle: Text(context.businessText('Selected branch')),
                trailing: c.branches.any((branch) => branch.active)
                    ? const Icon(Icons.chevron_right, size: 18) : null,
                onTap: c.branches.any((branch) => branch.active)
                    ? () => context.push('/operations?section=branches') : null,
              ),
              if (canSwitch) ...[
                const Divider(height: 1),
                ListTile(
                  leading: const Icon(Icons.swap_horiz),
                  title: Text(context.businessText('Switch business')),
                  trailing: const Icon(Icons.chevron_right, size: 18),
                  onTap: c.busy ? null : () => _switchBusiness(context),
                ),
              ],
            ],
          ),
        ),
        if (canManage && !hasBranch)
          Text(
            context.businessText('Create or activate a branch in Manage branches to edit branch settings.'),
            style: Theme.of(context).textTheme.bodySmall,
          ),
        if (canManage && !c.canTransact)
          Text(
            context.businessText('Financial balances become available after your business is approved.'),
            style: Theme.of(context).textTheme.bodySmall,
          ),
        _SettingsGroup(
          key: const ValueKey('business-settings-options'),
          options: options,
        ),
        if (canManage) const SectionHeading('More tools'),
        if (canManage) _SettingsGroup(options: [
          const _SettingsOption(Icons.tune, 'Branch operations', '/operations'),
          if (canManage)
            const _SettingsOption(Icons.analytics_outlined, 'Reports', '/reports?from=business-settings'),
          const _SettingsOption(Icons.star_border, 'Services', '/services?from=business-settings'),
          const _SettingsOption(Icons.add_business_outlined,
            'Register another business', '/business-setup?new=true'),
        ]),
        if (c.isBusinessOwner) ...[
          const SectionHeading('Delete & restore'),
          const _SettingsGroup(options: [
            _SettingsOption(Icons.restore, 'Delete or restore branches',
              '/profile?section=recovery', recovery: true),
            _SettingsOption(Icons.restore_outlined, 'Delete or restore a business',
              '/profile?section=business-settings-recovery', recovery: true),
          ]),
        ],
      ],
    );
  }
}

class _SettingsOption {
  const _SettingsOption(this.icon, this.label, this.route,
      {this.enabled = true, this.recovery = false});
  final IconData icon;
  final String label;
  final String route;
  final bool enabled;
  final bool recovery;
}

class _SettingsGroup extends StatelessWidget {
  const _SettingsGroup({super.key, required this.options});
  final List<_SettingsOption> options;

  Widget _tile(BuildContext context, _SettingsOption option) => ListTile(
    key: ValueKey('business-setting-${option.route}'),
    leading: Icon(option.icon, size: 20,
      color: option.recovery ? context.businessTokens.statusInk(brand) : null),
    title: Text(context.businessText(option.label)),
    trailing: const Icon(Icons.chevron_right, size: 18),
    minTileHeight: 56,
    enabled: option.enabled,
    onTap: option.enabled ? () => context.push(option.route) : null,
  );

  @override
  Widget build(BuildContext context) => LayoutBuilder(
    builder: (context, box) {
      final wide = box.maxWidth >= 600 && MediaQuery.textScalerOf(context).scale(16) <= 21;
      if (!wide) {
        return Panel(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              for (var i = 0; i < options.length; i++) ...[
                if (i > 0) const Divider(height: 1),
                _tile(context, options[i]),
              ],
            ],
          ),
        );
      }
      return Column(
        children: [
          for (var i = 0; i < options.length; i += 2) ...[
            if (i > 0) const SizedBox(height: 8),
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(child: Panel(padding: EdgeInsets.zero, child: _tile(context, options[i]))),
                const SizedBox(width: 8),
                Expanded(child: i + 1 < options.length
                    ? Panel(padding: EdgeInsets.zero, child: _tile(context, options[i + 1]))
                    : const SizedBox()),
              ],
            ),
          ],
        ],
      );
    },
  );
}

class BusinessManagementPage extends StatelessWidget {
  const BusinessManagementPage({super.key, required this.controller, required this.back});
  final BusinessController controller;
  final Widget back;

  Future<void> _open(BuildContext context, String id, {required bool settings}) async {
    final c = controller;
    final subject = c.account?.subject;
    if (c.busy || !(c.account?.businessMemberships.contains(id) ?? false)) return;
    if (id != c.businessId) await c.selectBusiness(id);
    if (!context.mounted || c.account?.subject != subject ||
        c.businessId != id || !c.hasBusinessScope) {
      return;
    }
    if (settings) {
      context.push('/profile?section=business');
    } else {
      context.go('/dashboard');
    }
  }

  @override
  Widget build(BuildContext context) {
    final memberships = controller.account?.businessMemberships.toList() ?? [];
    return PageBody(
      title: 'Business Management',
      subtitle: 'Manage your businesses and locations from one place.',
      children: [
        back,
        for (final id in memberships)
          Panel(
            key: ValueKey('business-management-$id'),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.storefront_outlined),
                  title: Text(controller.businessLabel(id)),
                  subtitle: switch (controller.account?.membershipStatuses[id]) {
                    'approved' => Text(context.businessText('Approved')),
                    'pending' => Text(context.businessText('Under review')),
                    'rejected' => Text(context.businessText('Rejected')),
                    _ => null,
                  },
                  trailing: controller.businessId == id
                      ? const Icon(Icons.check, color: brand) : null,
                ),
                Wrap(
                  spacing: 8,
                  runSpacing: 4,
                  children: [
                    OutlinedButton.icon(
                      key: ValueKey('business-management-settings-$id'),
                      onPressed: controller.busy ? null : () => _open(context, id, settings: true),
                      icon: const Icon(Icons.settings_outlined),
                      label: Text(context.businessText('Business settings')),
                    ),
                    TextButton(
                      onPressed: controller.busy ? null : () => _open(context, id, settings: false),
                      child: Text(context.businessText('Open business')),
                    ),
                  ],
                ),
              ],
            ),
          ),
        OutlinedButton.icon(
          onPressed: () => context.push('/business-setup?new=true'),
          icon: const Icon(Icons.add_business_outlined),
          label: Text(context.businessText('Register another business')),
        ),
        OutlinedButton.icon(
          onPressed: () => context.push('/profile?section=management-recovery'),
          icon: const Icon(Icons.restore_outlined),
          label: Text(context.businessText('Business recovery')),
        ),
      ],
    );
  }
}

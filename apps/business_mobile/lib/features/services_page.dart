import '../shared/business_language.dart';
import 'package:flutter/material.dart';

import '../core/business_controller.dart';
import '../core/models.dart' show money;
import '../shared/business_ui.dart';
import 'branch_services_page.dart';
import 'branch_services_copy.dart';

const serviceColors = [
  brand,
  amber,
  Color(0xFFB99AFF),
  good,
  Color(0xFF84B2FF),
  Color(0xFFFFAD70),
  Color(0xFFFF8CC6),
  Color(0xFF6DDCC6),
];

class ServicesPage extends StatelessWidget {
  const ServicesPage({super.key, required this.controller, this.onExit});
  final BusinessController controller;
  final VoidCallback? onExit;
  @override
  Widget build(BuildContext context) {
    final exit = onExit == null ? null : _exitButton(context);
    if (!controller.isSample) {
      if (!controller.hasActiveBranchServices) {
        return PageBody(
          title: 'Services',
          subtitle: 'Choose which Fajify tools your business uses',
          children: [
            emptyState(context.branchServiceText('Select a branch to view services.')),
            if (exit != null) exit,
          ],
        );
      }
      final items = _catalogueCards(context).toList(growable: false);
      return BranchServicesPage(
        key: ValueKey((
          controller.account?.subject,
          controller.businessId,
          controller.selectedBranchId,
        )),
        controller: controller,
        exit: exit,
        catalogue: items.isEmpty ? null : Panel(
          padding: EdgeInsets.zero,
          child: ExpansionTile(
            title: Text(context.branchServiceText('Individual service listings')),
            subtitle: Text(context.branchServiceText(
              'Manage publication for individual services without pausing branch tools.',
            )),
            childrenPadding: const EdgeInsets.fromLTRB(12, 0, 12, 12),
            children: [
              for (final item in items)
                Padding(padding: const EdgeInsets.only(top: 8), child: item),
            ],
          ),
        ),
      );
    }
    return PageBody(
    title: 'Services',
    subtitle: context.businessText('Choose which Fajify tools your business uses'),
    children: [
      Container(
        decoration: BoxDecoration(
          color: context.businessTokens.surface,
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: context.businessTokens.border),
        ),
        child: Stack(
          children: [
            Positioned(
              right: 12,
              top: 10,
              child: Icon(
                Icons.star_rounded,
                size: 52,
                color: brand.withValues(alpha: .12),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(14, 12, 58, 12),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Text(
                    'FAJIFY BUSINESS SUITE',
                    style: TextStyle(
                      color: brand,
                      fontSize: 10,
                      fontWeight: FontWeight.w700,
                      letterSpacing: 1,
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                  '${controller.data.services.where((s) => s.enabled).length} of ${controller.data.services.length} ${context.businessText('active')}',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      fontSize: 16,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 5),
                  Text(
                    controller.isSample
                        ? 'Preview your business capabilities. Changes are local to this sample session.'
                        : controller.businessName,
                    style: TextStyle(
                      color: Theme.of(context).colorScheme.onSurfaceVariant,
                      fontSize: 10,
                      height: 1.35,
                    ),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
      if (controller.data.services.isEmpty)
        emptyState('No sample services. Restore populated data from Demo controls.'),
      ..._catalogueCards(context),
      if (exit != null) exit,
    ],
    );
  }

  Widget _exitButton(BuildContext context) => FilledButton.icon(
        onPressed: onExit,
        icon: const Icon(Icons.swap_horiz),
        label: const Text('Switch to Customer App'),
        style: FilledButton.styleFrom(
          foregroundColor: Theme.of(context).colorScheme.onSurface,
          backgroundColor: context.businessTokens.surface,
          minimumSize: const Size.fromHeight(40),
          padding: const EdgeInsets.symmetric(horizontal: 12),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
        ),
      );

  Iterable<Widget> _catalogueCards(BuildContext context) =>
    controller.data.services.indexed.map((entry) {
        final service = entry.$2;
        final color = Theme.of(context).brightness == Brightness.light
            ? Theme.of(context).colorScheme.onSurface
            : serviceColors[entry.$1 % serviceColors.length];
        final editable = !controller.busy && controller.canManageBusiness &&
            (service.enabled || controller.canTransact);
        Future<void> change(bool enabled) async {
          final id = controller.businessId;
          if (controller.isSample) {
            final confirmed = await confirmDemo(
              context,
              '${enabled ? 'Enable' : 'Disable'} ${service.name}?',
              'This changes a local preview only. It does not publish a service or activate an integration.',
            );
            if (!confirmed) return;
          }
          if (id != controller.businessId || !context.mounted) return;
          final ok = await controller.setService(service.id, enabled);
          if (context.mounted) feedback(context, ok);
        }

        return Container(
          decoration: BoxDecoration(
            color: context.businessTokens.surface,
            borderRadius: BorderRadius.circular(17),
            border: Border.all(
              color: service.enabled
                  ? color.withValues(alpha: .42)
                  : context.businessTokens.border,
            ),
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                color: service.enabled
                    ? color.withValues(alpha: .10)
                    : context.businessTokens.surface,
                padding: const EdgeInsets.fromLTRB(12, 9, 8, 8),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            service.name,
                            style: TextStyle(
                              color: service.enabled
                                  ? color
                                  : Theme.of(context).colorScheme.onSurface,
                              fontSize: 15,
                              fontWeight: FontWeight.w500,
                            ),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            service.description,
                            style: TextStyle(
                              color: Theme.of(
                                context,
                              ).colorScheme.onSurfaceVariant,
                              fontSize: 12,
                              height: 1.25,
                            ),
                          ),
                        ],
                      ),
                    ),
                    Semantics(
                      label: controller.isSample
                          ? '${service.name} demo activation'
                          : '${service.name} publication',
                      child: SizedBox(
                        width: 48,
                        height: 38,
                        child: FittedBox(
                          fit: BoxFit.scaleDown,
                          child: Switch(
                            value: service.enabled,
                            materialTapTargetSize:
                                MaterialTapTargetSize.shrinkWrap,
                            activeThumbColor: Colors.white,
                            activeTrackColor: color,
                            inactiveThumbColor: Colors.white,
                            inactiveTrackColor: context.businessTokens.capacityTrack,
                            onChanged: editable ? change : null,
                          ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              if (service.enabled)
                Padding(
                  padding: const EdgeInsets.fromLTRB(10, 8, 10, 10),
                  child: Row(
                    children: [
                      Expanded(
                        child: _ServiceMetric(
                          service.metricLabel,
                          service.metricValue,
                          color,
                        ),
                      ),
                      const SizedBox(width: 8),
                      Expanded(
                        child: _ServiceMetric(
                          service.amountLabel,
                          money(service.amount),
                          color,
                        ),
                      ),
                    ],
                  ),
                )
              else if (editable)
                Padding(
                  padding: const EdgeInsets.fromLTRB(10, 9, 10, 10),
                  child: SizedBox(
                    height: 36,
                    width: double.infinity,
                    child: OutlinedButton(
                      onPressed: () => change(true),
                      style: OutlinedButton.styleFrom(
                        foregroundColor: color,
                        backgroundColor: color.withValues(alpha: .055),
                        side: BorderSide(color: color.withValues(alpha: .38)),
                        minimumSize: Size.zero,
                        padding: const EdgeInsets.symmetric(horizontal: 10),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(10),
                        ),
                      ),
                      child: Stack(
                        alignment: Alignment.center,
                        children: [
                          Padding(
                            padding: const EdgeInsets.symmetric(horizontal: 18),
                            child: Text(
                                context.businessText('Enable {name}').replaceAll('{name}', service.name),
                              maxLines: 1,
                              overflow: TextOverflow.ellipsis,
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                          const Positioned(
                            right: 0,
                            child: Icon(Icons.arrow_forward, size: 15),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
            ],
          ),
        );
    });

}

class _ServiceMetric extends StatelessWidget {
  const _ServiceMetric(this.label, this.value, this.color);
  final String label;
  final String value;
  final Color color;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 9, vertical: 8),
    decoration: BoxDecoration(
      color: color.withValues(alpha: .075),
      borderRadius: BorderRadius.circular(10),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Text(
          label,
          maxLines: 1,
          overflow: TextOverflow.ellipsis,
          style: TextStyle(color: color, fontSize: 9),
        ),
        const SizedBox(height: 4),
        Text(
          value,
          style: TextStyle(
            color: color,
            fontSize: 14,
            fontWeight: FontWeight.w600,
          ),
        ),
      ],
    ),
  );
}

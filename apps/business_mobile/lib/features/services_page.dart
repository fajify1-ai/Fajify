import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../core/business_controller.dart';
import '../shared/business_ui.dart';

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
  Widget build(BuildContext context) => PageBody(
    title: 'Services',
    subtitle: 'Choose which Faji tools your business uses',
    children: [
      Container(
        decoration: BoxDecoration(
          color: const Color(0xFF0D0D0D),
          borderRadius: BorderRadius.circular(18),
          border: Border.all(color: const Color(0xFF202020)),
        ),
        child: Stack(
          children: [
            const Positioned(
              right: 12,
              top: 10,
              child: Icon(
                Icons.star_rounded,
                size: 52,
                color: Color(0xFF24100F),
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
                    '${controller.data.services.where((s) => s.enabled).length} of ${controller.data.services.length} active',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                      fontSize: 16,
                      fontWeight: FontWeight.w700,
                    ),
                  ),
                  const SizedBox(height: 5),
                  Text(
                    controller.isSample
                        ? 'Preview your business capabilities. Changes are local to this sample session.'
                        : 'Business services from this branch catalogue. Publication is confirmed by the server.',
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
      if (!controller.isSample &&
          !controller.canTransact &&
          controller.canManageBusiness &&
          controller.selectedBranch != null)
        OutlinedButton(
          onPressed: () => context.go('/menu/new'),
          child: const Text('Prepare a draft service, event or package'),
        ),
      if (controller.data.services.isEmpty)
        emptyState(
          controller.isSample
              ? 'No sample services. Restore populated data from Demo controls.'
              : 'No service catalogue items are available for this branch.',
        ),
      ...controller.data.services.indexed.map((entry) {
        final service = entry.$2;
        final color = serviceColors[entry.$1 % serviceColors.length];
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
            color: const Color(0xFF151515),
            borderRadius: BorderRadius.circular(17),
            border: Border.all(
              color: service.enabled
                  ? color.withValues(alpha: .42)
                  : const Color(0xFF242424),
            ),
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Container(
                color: service.enabled
                    ? color.withValues(alpha: .10)
                    : const Color(0xFF191919),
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
                              fontSize: 12,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          const SizedBox(height: 3),
                          Text(
                            service.description,
                            style: TextStyle(
                              color: Theme.of(
                                context,
                              ).colorScheme.onSurfaceVariant,
                              fontSize: 10,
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
                            inactiveTrackColor: const Color(0xFF383838),
                            onChanged: controller.busy ? null : change,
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
                          '₦${_amount(service.amount)}',
                          color,
                        ),
                      ),
                    ],
                  ),
                )
              else
                Padding(
                  padding: const EdgeInsets.fromLTRB(10, 9, 10, 10),
                  child: SizedBox(
                    height: 36,
                    width: double.infinity,
                    child: OutlinedButton(
                      onPressed: controller.busy ? null : () => change(true),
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
                              'Enable ${service.name}',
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
      }),
      FilledButton.icon(
        onPressed:
            onExit ??
            () => preview(
              context,
              'Customer app handoff',
              'The customer application is a separate workstream. Its verified app or website link will be connected after Developer 2 publishes the handoff contract.',
            ),
        icon: const Icon(Icons.swap_horiz),
        label: const Text('Switch to Customer App'),
        style: FilledButton.styleFrom(
          foregroundColor: Colors.white,
          backgroundColor: const Color(0xFF1B1B1B),
          minimumSize: const Size.fromHeight(40),
          padding: const EdgeInsets.symmetric(horizontal: 12),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(12),
          ),
          textStyle: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600),
        ),
      ),
      TextButton(
        onPressed: controller.logout,
        style: TextButton.styleFrom(
          foregroundColor: Theme.of(context).colorScheme.onSurfaceVariant,
          minimumSize: const Size.fromHeight(36),
          textStyle: const TextStyle(fontSize: 12),
        ),
        child: const Text('Log Out'),
      ),
    ],
  );
}

String _amount(int amount) => (amount ~/ 100).toString().replaceAllMapped(
  RegExp(r'\B(?=(\d{3})+(?!\d))'),
  (_) => ',',
);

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

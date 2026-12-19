import '../shared/business_language.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../core/business_api.dart' show MerchantOverview;
import '../core/business_controller.dart';
import '../core/models.dart';
import '../shared/business_ui.dart';
import 'branch_scanner.dart';

class DashboardPage extends StatelessWidget {
  const DashboardPage({
    super.key,
    required this.controller,
    this.onThemeChanged,
  });
  final BusinessController controller;
  final ValueChanged<bool>? onThemeChanged;
  @override
  Widget build(BuildContext context) {
    final mutedColor = Theme.of(context).colorScheme.onSurfaceVariant;
    final data = controller.data;
    final live = !controller.isSample;
    final metrics = controller.overview;
    final today = lagosClock(DateTime.now());
    final date = MaterialLocalizations.of(context).formatFullDate(today);
    final slots = controller.availabilityRecords.where(
      (s) => s.active && sameDay(lagosClock(s.startsAt), today),
    );
    final seats = slots.fold<int>(0, (n, s) => n + s.capacity);
    final booked = slots.fold<int>(0, (n, s) => n + s.reserved);
    final upcoming = data.reservations.where((r) => live
        ? r.scheduleKnown && r.status == 'confirmed' && !r.date.isBefore(today)
        : !r.date.isBefore(DateTime(2026, 8, 30))).toList()
      ..sort((a, b) => a.date.compareTo(b.date));
    if (!controller.hasBusinessScope) {
      return PageBody(
        title: 'Dashboard',
        subtitle: 'Welcome to your Business workspace',
        children: [
          const Panel(
            child: Text(
                'Register your business to get started.',
            ),
          FilledButton(
            onPressed: () => context.go('/business-setup'),
            child: const Text('Register business'),
          ),
          OutlinedButton(
          FilledButton(
            onPressed: controller.refreshWorkspace,
            child: const Text('Refresh business access'),
          ),
          OutlinedButton(
            onPressed: () => context.go('/profile'),
            child: const Text('Profile & settings'),
          ),
        ],
      );
    }
    final approvalNotice = !controller.canTransact
        ? Panel(
            child: Text(
              controller.businessApproval == 'rejected'
                  ? 'Business approval was declined. Review your business verification.'
                  : 'Business under review. You can prepare your menu and services. Publishing and transactions are available after approval.',
            ),
          )
        : null;
    if (controller.state == LoadState.empty &&
        (!live || !controller.canTransact || controller.selectedBranchId == null)) {
      return PageBody(
        title: 'Dashboard',
        subtitle: live ? date : 'Your business at a glance',
        children: live
            ? [
                if (approvalNotice != null) approvalNotice,
                if (metrics != null) ...[
                  _Performance(metrics),
                  _Week(metrics, today),
                ],
                if (controller.canManageBusiness) TextButton(onPressed: () => context.go('/earnings'), child: Text(context.businessText('View balance'))),
                Panel(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        '${controller.overview?.branches ?? 0} active branches',
                      ),
                      Text(
                        '${controller.overview?.catalogueItems ?? 0} active catalogue items',
                      ),
                      Text('${controller.overview?.orders ?? 0} orders'),
                      Text(
                        '${controller.overview?.reservations ?? 0} reservations',
                      ),
                      const SizedBox(height: 8),
                      OutlinedButton(
                        onPressed: () => context.go('/operations'),
                        child: const Text('Manage branch operations'),
                      ),
                    ],
                  ),
                ),
                emptyState(
                  'No activity has been returned for this branch yet.',
                ),
              ]
            : [
                emptyState(
                  'No sample activity. Use Demo controls to restore the populated scenario.',
                ),
              ],
      );
    }
    final active = data.orders
        .where((o) => o.stage != OrderStage.completed &&
            o.stage != OrderStage.cancelled)
        .length;
    final completed = data.orders
        .where((order) => order.stage == OrderStage.completed)
        .length;
    final pending = live ? upcoming.length :
        data.reservations.where((r) => !r.confirmed).length;
    final handled = live ? data.reservations.length :
        data.reservations.length - pending;
    return PageBody(
      title: 'Dashboard',
      subtitle: live
          ? date
          : 'Sunday, 30 August 2026 · Sample data',
      children: [
        if (approvalNotice != null) approvalNotice,
        if (!live || controller.overview != null) Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      context.businessText(live
                          ? (metrics?.revenue(today) == null ? 'FULFILLED ORDER VALUE' : 'TODAY’S REVENUE')
                          : 'TODAY’S SAMPLE REVENUE'),
                      style: TextStyle(color: mutedColor, fontSize: 12),
                    ),
                  ),
                  if (controller.canManageBusiness)
                    TextButton(
                      onPressed: () => context.go('/earnings'),
                      style: TextButton.styleFrom(
                        backgroundColor: brand.withValues(alpha: .1),
                        foregroundColor: brand,
                        padding: const EdgeInsets.symmetric(
                          horizontal: 14,
                          vertical: 8,
                        ),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(20),
                        ),
                      ),
                      child: Text(context.businessText('View balance')),
                    ),
                ],
              ),
              Text(
                live
                    ? money(metrics?.revenue(today) ?? metrics?.fulfilledOrderTotalMinor ?? 0)
                    : money(14000000),
                  style: const TextStyle(fontSize: 29, fontWeight: FontWeight.w500, letterSpacing: -.8),
              ),
              if (live && metrics?.revenue(today) != null)
                  const Text('Before refunds and fees · all branches'),
                if (!live) ...[
                const SizedBox(height: 8),
                const Text(
                  '+18.4% from last week',
                  style: TextStyle(color: good, fontSize: 12),
                ),
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 12),
                  child: Divider(),
                ),
                Row(
                  children: [
                    Expanded(child: _Metric('Available balance', '₦320,000')),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Customer rating',
                            style: TextStyle(color: mutedColor, fontSize: 12),
                          ),
                          const SizedBox(height: 6),
                          const Row(
                            children: [
                              Text(
                                '4.8',
                                style: TextStyle(
                                  fontSize: 20,
                                  fontWeight: FontWeight.w600,
                                ),
                              ),
                              SizedBox(width: 4),
                              Icon(Icons.star_rounded, color: amber, size: 20),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              ],
            ],
          ),
        ),
        if (live && metrics != null) _Performance(metrics),
        if (!live) Panel(
          child: Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Semantics(
                label: 'Business health 91 out of 100',
                child: SizedBox(
                  width: 58,
                  height: 58,
                  child: Stack(
                    alignment: Alignment.center,
                    children: [
                      CircularProgressIndicator(
                        value: .91,
                        strokeWidth: 4,
                        backgroundColor: Theme.of(
                          context,
                        ).colorScheme.surfaceContainerHighest,
                        valueColor: const AlwaysStoppedAnimation<Color>(good),
                      ),
                      const Column(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          Text(
                            '91',
                            style: TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w600,
                              height: 1,
                            ),
                          ),
                          Text(
                            '/100',
                            style: TextStyle(fontSize: 9, height: 1),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    const Wrap(
                      spacing: 8,
                      runSpacing: 4,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text(
                          'Business health',
                          style: TextStyle(fontWeight: FontWeight.w600),
                        ),
                        StatusPill('Excellent', color: good),
                      ],
                    ),
                    const SizedBox(height: 4),
                    Wrap(
                      spacing: 4,
                      runSpacing: 2,
                      children: [
                        const Text(
                          '+ 2 points',
                          style: TextStyle(
                            color: good,
                            fontSize: 12,
                            fontWeight: FontWeight.w500,
                          ),
                        ),
                        Text(
                          '· Updated 5 min ago',
                          style: TextStyle(color: mutedColor, fontSize: 12),
                        ),
                      ],
                    ),
                    const SizedBox(height: 8),
                    const Text(
                      'Response speed has dipped. Two booking requests still need attention.',
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 4),
              Icon(
                Icons.chevron_right,
                color: Theme.of(context).colorScheme.onSurfaceVariant,
              ),
            ],
          ),
        ),
        if (live)
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                if (seats > 0) ...[
                  Row(
                    children: [
                      const Expanded(child: Text('Today’s capacity')),
                      Text('$booked / $seats', style: const TextStyle(color: brand)),
                    ],
                  ),
                  const SizedBox(height: 12),
                LinearProgressIndicator(
                  value: (booked / seats).clamp(0, 1).toDouble(),
                  minHeight: 8, borderRadius: BorderRadius.circular(8),
                  backgroundColor: context.businessTokens.capacityTrack,
                ),
                const SizedBox(height: 8),
                Wrap(alignment: WrapAlignment.spaceBetween, spacing: 12, children: [
                  Text('${(booked * 100 / seats).round()}% booked', style: Theme.of(context).textTheme.bodySmall),
                  Text('${(seats - booked).clamp(0, seats)} seats available', style: Theme.of(context).textTheme.labelMedium),
                ]),
                ] else
                  const Text('No seatings scheduled today.'),
                OutlinedButton(
                  onPressed: () => context.go('/operations'),
                  child: const Text('Manage branch operations'),
                ),
              ],
            ),
          )
        else
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Row(
                  children: [
                    Expanded(child: Text("Today’s capacity")),
                    Text('8 / 12', style: TextStyle(color: brand)),
                  ],
                ),
                SizedBox(height: 6),
                Text(
                  'Table capacity',
                  style: TextStyle(color: mutedColor, fontSize: 12),
                ),
                SizedBox(height: 14),
                LinearProgressIndicator(
                  value: 8 / 12,
                  minHeight: 7,
                  semanticsLabel: 'Eight of twelve tables booked',
                ),
                SizedBox(height: 10),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Expanded(
                      child: Text(
                        '67% booked',
                        style: TextStyle(color: mutedColor),
                      ),
                    ),
                    Expanded(
                      child: Text(
                        '4 tables available',
                        textAlign: TextAlign.end,
                      ),
                    ),
                  ],
                ),
              ],
            ),
          ),
        LayoutBuilder(
          builder: (context, constraints) => Wrap(
            spacing: 12,
            runSpacing: 12,
            children: [
              SizedBox(
                width: (constraints.maxWidth - 12) / 2,
                child: Panel(
                  child: _Metric(
                    'RESERVATIONS',
                    '$handled',
                    detail: live ? '$pending upcoming' : 'handled · $pending pending',
                  ),
                ),
              ),
              SizedBox(
                width: (constraints.maxWidth - 12) / 2,
                child: Panel(
                  child: _Metric(
                    'ORDERS',
                    '$completed',
                    detail: 'completed · $active active',
                  ),
                ),
              ),
            ],
          ),
        ),
        SectionHeading(
          'Next tasks',
          action: StatusPill('${pending + active}', color: brand),
        ),
        Panel(
          padding: EdgeInsets.zero,
          child: Column(
            children: [
              ListTile(
                leading: const Icon(Icons.schedule, color: amber),
                title: Text(live ? '$pending upcoming bookings' :
                    '$pending bookings awaiting confirmation'),
                subtitle: const Text('Review your upcoming guests'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () => context.go('/reservations?pending=true'),
              ),
              const Divider(height: 1),
              ListTile(
                leading: const Icon(Icons.receipt_long_outlined, color: brand),
                title: Text('$active active orders'),
                subtitle: const Text('Keep your kitchen moving'),
                trailing: const Icon(Icons.chevron_right),
                onTap: () {
                  controller.orderFilter = 'Active';
                  context.go('/orders');
                },
              ),
            ],
          ),
        ),
        if (!live || controller.canManageBusiness ||
            (controller.canTransact && controller.selectedBranchId != null))
          const SectionHeading('Quick actions'),
        Wrap(
          spacing: 10,
          runSpacing: 10,
          children: [
            if (!live || (controller.canTransact && controller.selectedBranchId != null))
              _QuickAction(
                Icons.qr_code_scanner,
                'Scan QR',
                 () {
                  if (live) {
                    scanBranch(context, controller, order: false);
                  } else {
                    context.go('/scan?type=reservation');
                  }
                },
              ),
            if (controller.canManageBusiness)
              _QuickAction(Icons.add, 'Add item', () => context.go('/menu/new')),
            if (controller.isBusinessOwner)
              _QuickAction(
                Icons.account_balance_wallet_outlined,
                'Withdraw',
                () => context.go('/earnings?withdraw=true'),
              ),
          ],
        ),
        if (!live) const RevenueChart(),
        if (live && metrics != null) _Week(metrics, today),
        Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SectionHeading(
              'Upcoming',
              action: TextButton(
                onPressed: () => context.go('/reservations'),
                child: Text(context.businessText('View all')),
              ),
            ),
            Text(
              'Your next confirmed bookings',
              style: Theme.of(context).textTheme.bodySmall,
            ),
          ],
        ),
        if (live && upcoming.isEmpty) emptyState('No upcoming bookings.'),
        ...upcoming.take(3)
            .map((r) => ReservationTile(reservation: r)),
      ],
    );
  }
}

class _Metric extends StatelessWidget {
  const _Metric(this.label, this.value, {this.detail});
  final String label;
  final String value;
  final String? detail;
  @override
  Widget build(BuildContext context) => Column(
    crossAxisAlignment: CrossAxisAlignment.start,
    children: [
      Text(
        context.businessText(label),
        style: TextStyle(
          color: Theme.of(context).colorScheme.onSurfaceVariant,
          fontSize: 12,
        ),
      ),
      const SizedBox(height: 6),
      Text(
        value,
        style: const TextStyle(fontSize: 20, fontWeight: FontWeight.w600),
      ),
      if (detail != null) ...[
        const SizedBox(height: 6),
        Text(
          detail!,
          style: TextStyle(
            color: Theme.of(context).colorScheme.onSurfaceVariant,
            fontSize: 12,
          ),
        ),
      ],
    ],
  );
}

class _QuickAction extends StatelessWidget {
  const _QuickAction(this.icon, this.label, this.onTap);
  final IconData icon;
  final String label;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => OutlinedButton(
    onPressed: onTap,
    style: OutlinedButton.styleFrom(
      backgroundColor: context.businessTokens.surface,
      padding: const EdgeInsets.symmetric(horizontal: 8),
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
    ),
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 12),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Container(
            width: 36,
            height: 36,
            alignment: Alignment.center,
            decoration: BoxDecoration(
              color: brand.withValues(alpha: .12),
              borderRadius: BorderRadius.circular(10),
            ),
            child: Icon(icon, color: brand),
          ),
          const SizedBox(height: 8),
          Text(context.businessText(label), textAlign: TextAlign.center),
        ],
      ),
    ),
  );
}

class ReservationTile extends StatelessWidget {
  const ReservationTile({super.key, required this.reservation});
  final Reservation reservation;
  @override
  Widget build(BuildContext context) {
    const weekdays = ['MON', 'TUE', 'WED', 'THU', 'FRI', 'SAT', 'SUN'];
    final weekday = weekdays[reservation.date.weekday - DateTime.monday];
    return Panel(
      padding: EdgeInsets.zero,
      child: ListTile(
        leading: !reservation.scheduleKnown
            ? const SizedBox(width: 52, child: Icon(Icons.event_busy))
            : Container(
          width: 52,
          height: 56,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: brand.withValues(alpha: .1),
            borderRadius: BorderRadius.circular(10),
          ),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                weekday,
                style: const TextStyle(
                  color: brand,
                  fontSize: 9,
                  fontWeight: FontWeight.w600,
                ),
              ),
              Text(
                '${reservation.date.day}',
                style: const TextStyle(color: brand, fontSize: 18, height: 1.1),
              ),
            ],
          ),
        ),
        title: Text(reservation.displayName),
        subtitle: Text(reservation.summary(DateTime.now())),
          trailing: StatusPill(
          reservation.statusLabel,
          color: reservation.status == 'cancelled' || reservation.status == 'missed_order'
              ? amber : reservation.confirmed ? good : muted,
        ),
        onTap: () => context.go('/reservations/${reservation.id}'),
      ),
    );
  }
}

class RevenueChart extends StatelessWidget {
  const RevenueChart({super.key});
  static const values = [65000, 110000, 90000, 140000, 115000, 180000, 153000];
  static const days = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  @override
  Widget build(BuildContext context) {
    final peakIndex = values.indexOf(values.reduce((a, b) => a > b ? a : b));
    return Panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          const Row(
            children: [
              Expanded(child: Text('Revenue this week')),
              StatusPill('+18.4%'),
            ],
          ),
          const SizedBox(height: 6),
          Text(
            money(values.reduce((a, b) => a + b) * 100),
            style: const TextStyle(fontSize: 22, fontWeight: FontWeight.w600),
          ),
          const SizedBox(height: 20),
          SizedBox(
            height: 120,
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.end,
              children: List.generate(
                values.length,
                (i) => Expanded(
                  child: Semantics(
                    label:
                        '${days[i]} sample revenue ${money(values[i] * 100)}',
                    child: Tooltip(
                      message: money(values[i] * 100),
                      child: Padding(
                        padding: const EdgeInsets.symmetric(horizontal: 4),
                        child: Column(
                          mainAxisAlignment: MainAxisAlignment.end,
                          children: [
                            Container(
                              height: values[i] / 180000 * 80,
                              decoration: BoxDecoration(
                                color: i == peakIndex
                                    ? brand
                                    : Theme.of(
                                        context,
                                      ).colorScheme.surfaceContainerHighest,
                                borderRadius: BorderRadius.circular(5),
                              ),
                            ),
                            const SizedBox(height: 8),
                            Text(
                              days[i],
                              style: TextStyle(
                                color: i == peakIndex
                                    ? brand
                                    : Theme.of(
                                        context,
                                      ).colorScheme.onSurfaceVariant,
                                fontSize: 10,
                                fontWeight: i == peakIndex
                                    ? FontWeight.w600
                                    : FontWeight.normal,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ),
            ),
          ),
        ],
      ),
    );
  }
}

class _Performance extends StatelessWidget {
  const _Performance(this.metrics);
  final MerchantOverview metrics;
  @override
  Widget build(BuildContext context) {
    final score = metrics.health;
    final rating = metrics.rating;
    return Panel(child: Row(children: [
      SizedBox.square(dimension: 56, child: Stack(alignment: Alignment.center, children: [
        Positioned.fill(child: CircularProgressIndicator(
          value: score == null ? 0.0 : (score / 100).clamp(0.0,1.0).toDouble(),
          color: context.businessTokens.success, strokeCap: StrokeCap.round, strokeWidth: 5,
          backgroundColor: context.businessTokens.capacityTrack,
        )),
          Column(mainAxisSize: MainAxisSize.min, children: [
            Text(score == null ? '—' : '$score', style: Theme.of(context).textTheme.titleMedium),
            if (score != null) Text('/100', style: Theme.of(context).textTheme.labelSmall),
          ]),
      ])),
      const SizedBox(width: 14),
      Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(context.businessText('Business health'), style: Theme.of(context).textTheme.titleSmall),
        const SizedBox(height: 6),
        Text(context.businessText(score == null ? 'Insufficient activity' :
            score >= 85 ? 'Excellent' : score >= 70 ? 'Good' : 'Needs attention'),
          style: Theme.of(context).textTheme.bodySmall),
      ])),
      const SizedBox(width: 12),
      Expanded(child: _Metric('Customer rating', rating == null ? '—' : '${rating.toStringAsFixed(1)} ★',
        detail: '${metrics.reviews} reviews')),
    ]));
  }
}

class _Week extends StatelessWidget {
  const _Week(this.metrics, this.today);
  final MerchantOverview metrics;
  final DateTime today;

  @override
  Widget build(BuildContext context) {
    final values = metrics.week(today);
    final complete = values.take(today.weekday).every((value) => value != null);
    final total = values.whereType<int>().fold<int>(0, (sum, v) => sum + v);
    final peak = values.whereType<int>().fold<int>(1, (n, v) => v > n ? v : n);
    return Panel(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      _Metric('Revenue this week', complete ? money(total) : '—'),
      const SizedBox(height: 16),
      if (!complete) const Text('Daily collections unavailable') else
        Row(crossAxisAlignment: CrossAxisAlignment.end, children: [
          for (var i = 0; i < 7; i++)
            Expanded(child: Tooltip(
              message: values[i] == null ? 'Upcoming' : money(values[i]!),
              child: Column(children: [
                Container(
                  height: 3 + 76 * (values[i] ?? 0) / peak,
                  margin: const EdgeInsets.symmetric(horizontal: 3),
                  decoration: BoxDecoration(
                    borderRadius: BorderRadius.circular(5),
                    color: today.weekday == i + 1 ? brand : Theme.of(context).colorScheme.outline,
                  ),
                ),
                const SizedBox(height: 6),
                Text(RevenueChart.days[i], style: Theme.of(context).textTheme.labelSmall),
              ]),
            )),
        ]),
    ]));
  }
}

import '../shared/business_language.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../core/business_controller.dart';
import '../core/models.dart';
import '../shared/business_ui.dart';
import '../shared/business_filter_pill.dart';
import 'dashboard.dart';
import 'merchant_forms.dart';
import 'branch_scanner.dart';

const monthNames = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const weekdayNames = [
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
  'Sunday',
];
String dateLabel(DateTime date) =>
    '${date.day} ${monthNames[date.month - 1]} ${date.year}';
String selectedDayLabel(DateTime date) =>
    '${weekdayNames[date.weekday - DateTime.monday]}, ${date.day} ${monthNames[date.month - 1]}';

class ReservationsPage extends StatefulWidget {
  const ReservationsPage({
    super.key,
    required this.controller,
    this.pendingOnly = false,
  });
  final BusinessController controller;
  final bool pendingOnly;
  @override
  State<ReservationsPage> createState() => _ReservationsPageState();
}

class _ReservationsPageState extends State<ReservationsPage> {
  bool expanded = false;
  String statusFilter = 'All';

  void moveMonth(int delta) {
    final c = widget.controller;
    setState(() {
      c.calendarMonth = DateTime(c.calendarMonth.year, c.calendarMonth.month + delta);
      c.selectedDate = c.calendarMonth;
      expanded = false;
    });
  }
  @override
  Widget build(BuildContext context) {
    final c = widget.controller;
    final theme = Theme.of(context);
    final tokens = context.businessTokens;
    final month = c.calendarMonth;
    final selected = c.data.reservations
        .where((r) => r.scheduleKnown && sameDay(r.date, c.selectedDate))
        .toList()..sort((a, b) => a.date.compareTo(b.date));
    final guests = selected.fold(0, (sum, r) => sum + r.party);
    final capacitySlots = c.availabilityRecords
        .where((slot) => slot.active && sameDay(lagosClock(slot.startsAt), c.selectedDate))
        .toList();
    final capacity = c.isSample
        ? 40
        : capacitySlots.fold(0, (sum, slot) => sum + slot.capacity);
    final reserved = c.isSample
        ? guests
        : capacitySlots.fold(0, (sum, slot) => sum + slot.reserved);
    final visibleStatus = widget.pendingOnly || c.isSample ? 'All' : statusFilter;
    final filtered = c.data.reservations
        .where((r) => visibleStatus == 'All' || r.statusLabel == visibleStatus)
        .where(
          (r) =>
              !widget.pendingOnly ||
              (c.isSample ? !r.confirmed :
                  r.scheduleKnown && r.status == 'confirmed' && !r.date.isBefore(lagosClock(DateTime.now()))),
        )
        .toList();
    final offset = DateTime(month.year, month.month).weekday % 7;
    final days = DateTime(month.year, month.month + 1, 0).day;
    return PageBody(
      title: 'Reservations',
      subtitle: context.businessText('Review and manage guest bookings'),
      children: [
        if (!c.isSample && c.canManageBusiness && c.canTransact && c.selectedBranchId != null)
          CalendarForm(key: ValueKey((c.businessId, c.selectedBranchId)), controller: c),
        if (c.isSample || (c.canTransact && c.selectedBranchId != null))
          _ScanGuestQrCard(onTap: () {
            if (c.isSample) {
              context.go('/scan?type=reservation');
            } else if (!c.busy) {
              scanBranch(context, c, order: false);
            }
          }),
        SegmentedButton<bool>(
          segments: [
            ButtonSegment(value: true, label: Text(context.businessText('Calendar'))),
            ButtonSegment(value: false, label: Text(context.businessText('All Reservations'))),
          ],
          showSelectedIcon: false,
          selected: {c.calendarView && !widget.pendingOnly},
          style: ButtonStyle(
            backgroundColor: WidgetStateProperty.resolveWith(
              (states) => states.contains(WidgetState.selected)
                  ? tokens.selectedSegmentSurface
                  : tokens.unselectedSegmentSurface,
            ),
            foregroundColor: WidgetStatePropertyAll(
              theme.colorScheme.onSurface,
            ),
            side: WidgetStatePropertyAll(
              BorderSide(color: tokens.border, width: tokens.borderWidth),
            ),
            shape: WidgetStatePropertyAll(
              RoundedRectangleBorder(
                borderRadius: BorderRadius.circular(tokens.radius16),
              ),
            ),
          ),
          onSelectionChanged: (value) {
            setState(() => c.calendarView = value.first);
            if (widget.pendingOnly) context.go('/reservations');
          },
        ),
        if (c.calendarView && !widget.pendingOnly) ...[
          Panel(
            child: Column(
              children: [
                Row(
                  children: [
                    IconButton(
                      tooltip: context.businessText('Previous month'),
                      onPressed: () => moveMonth(-1),
                      icon: const Icon(Icons.chevron_left),
                    ),
                    Expanded(
                      child: Text(
                        '${monthNames[month.month - 1]} ${month.year}',
                        textAlign: TextAlign.center,
                        style: theme.textTheme.titleSmall,
                      ),
                    ),
                    IconButton(
                      tooltip: context.businessText('Next month'),
                      onPressed: () => moveMonth(1),
                      icon: const Icon(Icons.chevron_right),
                    ),
                  ],
                ),
                Text(
                  context.businessText('Tap a day to see reservations'),
                  style: theme.textTheme.bodySmall,
                ),
                SizedBox(height: tokens.spacing12),
                Row(
                  children: const ['S', 'M', 'T', 'W', 'T', 'F', 'S']
                      .map(
                        (d) => Expanded(
                          child: Center(
                            child: Text(d, style: theme.textTheme.labelSmall),
                          ),
                        ),
                      )
                      .toList(),
                ),
                SizedBox(height: tokens.spacing8),
                GridView.builder(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: ((offset + days + 6) ~/ 7) * 7,
                  gridDelegate: SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 7,
                    childAspectRatio: tokens.calendarAspectRatio,
                    crossAxisSpacing: tokens.spacing4,
                    mainAxisSpacing: tokens.spacing4,
                  ),
                  itemBuilder: (context, index) {
                    final day = index - offset + 1;
                    if (day < 1 || day > days) return const SizedBox.shrink();
                    final date = DateTime(month.year, month.month, day);
                    final dayBookings = c.data.reservations
                        .where((r) => r.scheduleKnown && sameDay(r.date, date))
                        .toList();
                    final bookings = dayBookings.length;
                    final chosen = sameDay(date, c.selectedDate);
                    final dayCapacitySlots = c.availabilityRecords
                        .where((slot) => slot.active && sameDay(lagosClock(slot.startsAt), date))
                        .toList();
                    final dayCapacity = c.isSample
                        ? capacity
                        : dayCapacitySlots.fold(
                            0,
                            (sum, slot) => sum + slot.capacity,
                          );
                    final dayReserved = c.isSample
                        ? dayBookings.fold(0, (sum, reservation) {
                            return sum + reservation.party;
                          })
                        : dayCapacitySlots.fold(
                            0,
                            (sum, slot) => sum + slot.reserved,
                          );
                    return Semantics(
                      label: dayCapacity > 0
                          ? '${dateLabel(date)}, $bookings bookings, $dayReserved of $dayCapacity guests'
                          : '${dateLabel(date)}, $bookings bookings',
                      selected: chosen,
                      child: InkWell(
                        key: ValueKey('day-${date.year}-${date.month}-$day'),
                        borderRadius: BorderRadius.circular(tokens.radius12),
                        onTap: () => setState(() {
                          c.selectedDate = date;
                          expanded = false;
                        }),
                        child: Container(
                          decoration: BoxDecoration(
                            color: chosen
                                ? theme.colorScheme.primary
                                : bookings > 0
                                ? tokens.bookedDaySurface
                                : null,
                            borderRadius: BorderRadius.circular(
                              tokens.radius12,
                            ),
                            border: bookings > 0 && !chosen
                                ? Border.all(
                                    color: tokens.bookedDayBorder,
                                    width: tokens.calendarCellBorderWidth,
                                  )
                                : null,
                          ),
                          child: Center(
                            child: FittedBox(
                              fit: BoxFit.scaleDown,
                              child: Column(
                                mainAxisSize: MainAxisSize.min,
                                children: [
                                  Text(
                                    '$day',
                                    style: theme.textTheme.labelLarge?.copyWith(
                                      color: chosen
                                          ? theme.colorScheme.onPrimary
                                          : theme.colorScheme.onSurface,
                                    ),
                                  ),
                                  if (bookings > 0)
                                    Text(
                                      '$bookings bk',
                                      style: theme.textTheme.labelSmall
                                          ?.copyWith(
                                            color: chosen
                                                ? theme.colorScheme.onPrimary
                                                : theme.colorScheme.primary,
                                          ),
                                    ),
                                  if (bookings > 0 && dayCapacity > 0)
                                    Text(
                                      '$dayReserved/$dayCapacity',
                                      style: theme.textTheme.labelSmall
                                          ?.copyWith(
                                            color: chosen
                                                ? theme.colorScheme.onPrimary
                                                : theme
                                                      .colorScheme
                                                      .onSurfaceVariant,
                                          ),
                                    ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                    );
                  },
                ),
                SizedBox(height: tokens.spacing8),
                Divider(
                  height: tokens.spacing16,
                  thickness: tokens.borderWidth,
                  color: tokens.border,
                ),
                Wrap(
                  alignment: WrapAlignment.spaceBetween,
                  spacing: tokens.spacing12,
                  runSpacing: tokens.spacing8,
                  children: [
                    _CalendarLegendItem(
                      color: tokens.available,
                      label: 'Available',
                    ),
                    _CalendarLegendItem(
                      color: tokens.fillingUp,
                      label: 'Filling up',
                    ),
                    _CalendarLegendItem(
                      color: tokens.nearFull,
                      label: 'Near full',
                    ),
                  ],
                ),
              ],
            ),
          ),
          Panel(
            padding: EdgeInsets.all(tokens.spacing12),
            child: _SelectedDayCapacity(
              date: c.selectedDate,
              bookingCount: selected.length,
              capacity: capacity,
              reserved: reserved,
              showNoAvailability: !c.isSample && capacitySlots.isEmpty,
            ),
          ),
          Panel(
            padding: EdgeInsets.zero,
            child: ExpansionTile(
              key: PageStorageKey('agenda-${c.businessId}-${c.selectedBranchId}-${c.selectedDate}'),
              title: Text(
                context.businessText('View {count} reservations').replaceAll('{count}', '${selected.length}'),
                style: theme.textTheme.titleSmall,
              ),
              subtitle: Text(
                context.businessText('Guest details and actions'),
                style: theme.textTheme.bodySmall,
              ),
              initiallyExpanded: expanded,
              onExpansionChanged: (value) => expanded = value,
              children: selected.isEmpty
                  ? [
                      Padding(
                        padding: EdgeInsets.all(tokens.spacing18),
                        child: Text(context.businessText('No reservations for this date.')),
                      ),
                    ]
                  : selected
                        .map(
                          (r) => ListTile(
                            title: Text(r.displayName),
                            subtitle: Text(r.summary(DateTime.now())),
                            trailing: const Icon(Icons.chevron_right),
                            onTap: () => context.go('/reservations/${r.id}'),
                          ),
                        )
                        .toList(),
            ),
          ),
        ] else ...[
          if (!widget.pendingOnly && !c.isSample)
            SingleChildScrollView(
              key: const ValueKey('reservation-status-filters'),
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  for (final label in {
                    'All',
                    'Confirmed',
                    'Checked in',
                    'Missed Order',
                    'Completed',
                    'Cancelled',
                    ...c.data.reservations.map((r) => r.statusLabel),
                  })
                    Padding(
                      padding: const EdgeInsetsDirectional.only(end: 8),
                      child: BusinessFilterPill(
                        key: ValueKey('reservation-filter-$label'),
                        label: context.businessText(label),
                        count: label == 'All'
                            ? c.data.reservations.length
                            : c.data.reservations
                                  .where((r) => r.statusLabel == label)
                                  .length,
                        selected: statusFilter == label,
                        onPressed: () => setState(() => statusFilter = label),
                      ),
                    ),
                ],
              ),
            )
          else
          Text(
            widget.pendingOnly
                ? (c.isSample
                      ? 'Pending sample reservations'
                      : 'Confirmed reservations')
                : (c.isSample ? 'All sample reservations' : 'All reservations'),
            style: theme.textTheme.titleSmall,
          ),
          if (filtered.isEmpty) emptyState(context.businessText('No reservations in this view.')),
          ...filtered.map((r) => ReservationTile(reservation: r)),
        ],
      ],
    );
  }
}

class _ScanGuestQrCard extends StatelessWidget {
  const _ScanGuestQrCard({required this.onTap});
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tokens = context.businessTokens;
    return Material(
      color: tokens.scanSurface,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(tokens.radius16),
        side: BorderSide(color: tokens.scanBorder, width: tokens.borderWidth),
      ),
      child: InkWell(
        onTap: onTap,
        child: Padding(
          padding: EdgeInsets.symmetric(horizontal: tokens.spacing16, vertical: tokens.spacing12),
          child: Row(
            children: [
              Container(
                width: tokens.scanIconTileSize,
                height: tokens.scanIconTileSize,
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: theme.colorScheme.primary,
                  borderRadius: BorderRadius.circular(tokens.radius10),
                ),
                child: Icon(
                  Icons.qr_code_2,
                  color: theme.colorScheme.onPrimary,
                  size: tokens.scanIconSize,
                ),
              ),
              SizedBox(width: tokens.spacing12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      context.businessText('Scan Guest QR — Check-in'),
                      style: theme.textTheme.titleSmall?.copyWith(
                        color: theme.colorScheme.primary,
                      ),
                    ),
                    Text(
                      context.businessText('Verify ticket before entry'),
                      style: theme.textTheme.bodySmall?.copyWith(
                        color: theme.colorScheme.primary,
                      ),
                    ),
                  ],
                ),
              ),
              Icon(Icons.chevron_right, color: theme.colorScheme.primary),
            ],
          ),
        ),
      ),
    );
  }
}

class _CalendarLegendItem extends StatelessWidget {
  const _CalendarLegendItem({required this.color, required this.label});
  final Color color;
  final String label;

  @override
  Widget build(BuildContext context) {
    final tokens = context.businessTokens;
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: tokens.legendDotSize,
          height: tokens.legendDotSize,
          decoration: BoxDecoration(color: color, shape: BoxShape.circle),
        ),
        SizedBox(width: tokens.spacing4),
      Text(context.businessText(label), style: Theme.of(context).textTheme.bodySmall),
      ],
    );
  }
}

class _SelectedDayCapacity extends StatelessWidget {
  const _SelectedDayCapacity({
    required this.date,
    required this.bookingCount,
    required this.capacity,
    required this.reserved,
    required this.showNoAvailability,
  });
  final DateTime date;
  final int bookingCount;
  final int capacity;
  final int reserved;
  final bool showNoAvailability;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tokens = context.businessTokens;
    final remaining = (capacity - reserved).clamp(0, capacity);
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Row(
          children: [
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    selectedDayLabel(date),
                    style: theme.textTheme.titleSmall,
                  ),
                  Text(
                  '$bookingCount ${context.businessText('bookings')}',
                    style: theme.textTheme.bodySmall,
                  ),
                ],
              ),
            ),
            Flexible(child: Text(
              context.businessText('Guest capacity'),
              style: theme.textTheme.labelMedium?.copyWith(
                color: theme.colorScheme.primary,
              ),
            )),
          ],
        ),
        SizedBox(height: tokens.spacing12),
        ClipRRect(
          borderRadius: BorderRadius.circular(tokens.progressHeight),
          child: LinearProgressIndicator(
            value: capacity == 0
                ? 0
                : (reserved / capacity).clamp(0, 1).toDouble(),
            minHeight: tokens.progressHeight,
            backgroundColor: tokens.capacityTrack,
            valueColor: AlwaysStoppedAnimation<Color>(
              theme.colorScheme.primary,
            ),
            semanticsLabel: '$reserved of $capacity guest spaces reserved',
          ),
        ),
        SizedBox(height: tokens.spacing12),
        Row(
          children: [
            Expanded(
              child: _CapacityStatTile(value: '$capacity', label: 'Capacity'),
            ),
            SizedBox(width: tokens.spacing8),
            Expanded(
              child: _CapacityStatTile(value: '$reserved', label: 'Reserved'),
            ),
            SizedBox(width: tokens.spacing8),
            Expanded(
              child: _CapacityStatTile(
                value: '$remaining',
                label: 'Remaining',
                valueColor: tokens.success,
              ),
            ),
          ],
        ),
        if (showNoAvailability) ...[
          SizedBox(height: tokens.spacing10),
          Text(
            context.businessText('No seatings scheduled for this date.'),
            style: theme.textTheme.bodySmall,
          ),
        ],
      ],
    );
  }
}

class _CapacityStatTile extends StatelessWidget {
  const _CapacityStatTile({
    required this.value,
    required this.label,
    this.valueColor,
  });
  final String value;
  final String label;
  final Color? valueColor;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tokens = context.businessTokens;
    return Container(
      padding: EdgeInsets.symmetric(
        vertical: tokens.statTileVerticalPadding,
        horizontal: tokens.spacing8,
      ),
      decoration: BoxDecoration(
        color: tokens.statTileSurface,
        borderRadius: BorderRadius.circular(tokens.radius12),
      ),
      child: Column(
        children: [
          Text(
            value,
            style: theme.textTheme.titleSmall?.copyWith(
              color: valueColor ?? theme.colorScheme.onSurface,
            ),
          ),
          SizedBox(height: tokens.spacing2),
          Text(context.businessText(label), textAlign: TextAlign.center, style: theme.textTheme.bodySmall),
        ],
      ),
    );
  }
}

class ReservationDetailPage extends StatelessWidget {
  const ReservationDetailPage({
    super.key,
    required this.controller,
    required this.id,
  });
  final BusinessController controller;
  final String id;

  @override
  Widget build(BuildContext context) {
    final reservation = controller.data.reservations
        .where((entry) => entry.id == id)
        .firstOrNull;
    if (reservation == null) {
      return PageBody(
        title: 'Reservation not found',
        subtitle: controller.isSample
            ? 'This sample booking is unavailable.'
            : 'This reservation is no longer available.',
        children: [
          TextButton(
            onPressed: () => context.go('/reservations'),
            child: Text(context.businessText('Back to reservations')),
          ),
        ],
      );
    }

    final r = reservation;
    final theme = Theme.of(context);
    final tokens = context.businessTokens;
    final now = DateTime.now();
    final checked = controller.checkedIn.contains('${controller.businessId}:$id');
    final status = controller.isSample && checked
        ? 'Demo checked in'
        : r.statusLabel;
    final statusColor = switch (status) {
      'Cancelled' => theme.colorScheme.error,
      'Pending' || 'Missed Order' => amber,
      'Completed' || 'Unknown' => muted,
      _ => good,
    };
    final actions = <Widget>[
        if (controller.isSample)
          FilledButton.icon(
            onPressed: () => context.go('/scan?type=reservation'),
            icon: const Icon(Icons.qr_code_scanner),
            label: Text(context.businessText('Preview guest check-in')),
          )
        else ...[
          if (r.status == 'confirmed' && r.endedAt(DateTime.now()))
            FilledButton(
              onPressed: controller.busy ? null : () async {
                final scope = (controller.businessId, controller.selectedBranchId);
                final yes = await showDialog<bool>(
                  context: context,
                  builder: (dialog) => AlertDialog(
                      title: Text(context.businessText('Mark Missed Order?')),
                      content: Text(context.businessText('Confirm that {name} did not attend this seating.').replaceAll('{name}', r.displayName)),
                    actions: [
                      TextButton(onPressed: () => Navigator.pop(dialog), child: Text(context.businessText('Back'))),
                      FilledButton(onPressed: () => Navigator.pop(dialog, true), child: Text(context.businessText('Confirm'))),
                    ],
                  ),
                );
                if (yes != true || !context.mounted ||
                    scope != (controller.businessId, controller.selectedBranchId)) {
                  return;
                }
                final saved = await controller.setReservationStatus(id, 'missed_order');
                if (context.mounted) feedback(context, saved);
              },
                child: Text(context.businessText('Mark Missed Order')),
            ),
          if (r.status == 'confirmed' && !r.endedAt(DateTime.now()))
            FilledButton.icon(
              onPressed: controller.busy
                  ? null
                  : () async {
                      final ok = await controller.setReservationStatus(
                        id,
                        'checked_in',
                      );
                      if (context.mounted) feedback(context, ok);
                    },
              icon: const Icon(Icons.how_to_reg_outlined),
              label: Text(context.businessText('Check in')),
            ),
          if (r.status == 'checked_in')
            FilledButton.icon(
              onPressed: controller.busy
                  ? null
                  : () async {
                      final ok = await controller.setReservationStatus(
                        id,
                        'completed',
                      );
                      if (context.mounted) feedback(context, ok);
                    },
              icon: const Icon(Icons.check_circle_outline),
              label: Text(context.businessText('Mark done')),
            ),
              if (r.status == 'confirmed' && (!r.paid || r.canCancelWithSimulatedRefund) && !r.endedAt(DateTime.now()))
            TextButton.icon(
              style: TextButton.styleFrom(foregroundColor: theme.colorScheme.error),
              icon: const Icon(Icons.event_busy_outlined),
              onPressed: controller.busy
                  ? null
                        : () async {
                            final scope = (controller.businessId, controller.selectedBranchId);
                            final confirmed = await showDialog<bool>(
                              context: context,
                              builder: (dialog) => AlertDialog(
                                title: Text(context.businessText('Cancel reservation')),
                      content: Text(r.paid
                          ? context.businessText('Cancel this reservation and return the full simulated payment to the customer?')
                          : context.businessText('Cancel the reservation for {name}?').replaceAll('{name}', r.displayName)),
                                actions: [
                                  TextButton(onPressed: () => Navigator.pop(dialog, false),
                                    child: Text(context.businessText('Back'))),
                                  FilledButton(onPressed: () => Navigator.pop(dialog, true),
                                    child: Text(context.businessText('Confirm'))),
                                ],
                              ),
                            );
                            if (!context.mounted || confirmed != true || controller.busy ||
                                scope != (controller.businessId, controller.selectedBranchId)) { return; }
                            final current = controller.data.reservations.where((row) => row.id == id).firstOrNull;
                            if (current == null || current.paid != r.paid || (current.paid && !current.canCancelWithSimulatedRefund) || current.status != 'confirmed' ||
                                current.endedAt(DateTime.now()) || current.startsAt != r.startsAt) { return; }
                      final ok = await controller.setReservationStatus(
                        id,
                        'cancelled',
                        fullSimulatedRefund: current.paid,
                      );
                      if (context.mounted) feedback(context, ok);
                    },
              label: Text(context.businessText('Cancel')),
            ),
        ],
    ];
    final inset = MediaQuery.sizeOf(context).width < 360
        ? tokens.spacing14
        : tokens.spacing20;

    return SingleChildScrollView(
      key: PageStorageKey('reservation-detail:$id'),
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      physics: const AlwaysScrollableScrollPhysics(),
      padding: EdgeInsets.fromLTRB(
        inset,
        tokens.spacing10,
        inset,
        tokens.pageBottomPadding,
      ),
      child: Align(
        alignment: Alignment.topCenter,
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 680),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Align(
                alignment: AlignmentDirectional.centerStart,
                child: TextButton.icon(
                  onPressed: () => context.go('/reservations'),
                  icon: const Icon(Icons.arrow_back_rounded, size: 18),
                  label: Text(context.businessText('Back to reservations')),
                  style: TextButton.styleFrom(
                    alignment: AlignmentDirectional.centerStart,
                    foregroundColor: theme.colorScheme.onSurfaceVariant,
                    padding: EdgeInsets.symmetric(horizontal: tokens.spacing4),
                  ),
                ),
              ),
              SizedBox(height: tokens.spacing4),
              Semantics(
                header: true,
                child: Text(
                  context.businessText('Reservation details'),
                  style: theme.textTheme.headlineMedium?.copyWith(
                    fontSize: 25,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
              SizedBox(height: tokens.spacing18),
              _ReservationGuestPanel(
                reservation: r,
                status: status,
                statusColor: statusColor,
                showActivity: !controller.isSample,
                now: now,
              ),
              if (!controller.isSample && (r.paid || r.payment != null)) ...[
                SizedBox(height: tokens.spacing14),
                _ReservationPaymentPanel(reservation: r),
              ],
              if (actions.isNotEmpty) ...[
                SizedBox(height: tokens.spacing18),
                Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    for (var i = 0; i < actions.length; i++) ...[
                      if (i > 0) SizedBox(height: tokens.spacing4),
                      actions[i],
                    ],
                  ],
                ),
              ],
              if (!controller.isSample && r.moves.isNotEmpty) ...[
                SizedBox(height: tokens.spacing14),
                _ReservationSeatingHistory(moves: r.moves),
              ],
              SizedBox(height: tokens.spacing16),
              _ReservationReference(reference: r.id),
            ],
          ),
        ),
      ),
    );
  }
}

class _ReservationGuestPanel extends StatelessWidget {
  const _ReservationGuestPanel({
    required this.reservation,
    required this.status,
    required this.statusColor,
    required this.showActivity,
    required this.now,
  });

  final Reservation reservation;
  final String status;
  final Color statusColor;
  final bool showActivity;
  final DateTime now;

  @override
  Widget build(BuildContext context) {
    final r = reservation;
    final theme = Theme.of(context);
    final colors = theme.colorScheme;
    final tokens = context.businessTokens;
    final tint = Color.alphaBlend(
      colors.primary.withValues(alpha: 0.075),
      colors.surface,
    );
    final arrival = showActivity ? r.arrival(now) : null;
    final checkedAt = showActivity ? r.checkedInAt : null;
    final hasActivity =
        arrival != null || checkedAt != null || (showActivity && r.rescheduled && r.moves.isEmpty);
    final count = context
        .businessText(r.party == 1 ? '{count} guest' : '{count} guests')
        .replaceAll('{count}', '${r.party}');
    final facts = [
      _ReservationFact(
        icon: Icons.calendar_today_outlined,
        label: context.businessText('Booking schedule'),
        value: r.scheduleKnown ? dateLabel(r.date) : r.time,
        secondary: r.scheduleKnown ? r.time : null,
      ),
      _ReservationFact(
        icon: Icons.groups_outlined,
        label: context.businessText('Party size'),
        value: count,
      ),
    ];

    return Panel(
      padding: EdgeInsets.zero,
      child: DecoratedBox(
        decoration: BoxDecoration(
          gradient: LinearGradient(
            begin: AlignmentDirectional.topStart,
            end: AlignmentDirectional.bottomEnd,
            colors: [tint, colors.surface, colors.surface],
            stops: const [0, .72, 1],
          ),
        ),
        child: Padding(
          padding: EdgeInsets.all(tokens.spacing18),
          child: LayoutBuilder(
            builder: (context, constraints) {
              final scale = MediaQuery.textScalerOf(context).scale(1);
              final inlineStatus = constraints.maxWidth >= 390 && scale <= 1.25;
              final inlineFacts = constraints.maxWidth >= 360 && scale <= 1.25;
              final pill = StatusPill(status, color: statusColor);
              return Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    children: [
                      DecoratedBox(
                        decoration: BoxDecoration(
                          color: colors.primary.withValues(alpha: .12),
                          borderRadius: BorderRadius.circular(tokens.radius14),
                        ),
                        child: SizedBox.square(
                          dimension: 48,
                          child: Icon(
                            Icons.person_outline_rounded,
                            color: colors.primary,
                            size: 25,
                          ),
                        ),
                      ),
                      SizedBox(width: tokens.spacing12),
                      Expanded(
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text(
                              context.businessText('Guest'),
                              style: theme.textTheme.labelMedium?.copyWith(
                                color: colors.onSurfaceVariant,
                              ),
                            ),
                            const SizedBox(height: 2),
                            Text(
                              r.displayName,
                              style: theme.textTheme.titleLarge?.copyWith(
                                fontWeight: FontWeight.w700,
                                height: 1.2,
                              ),
                            ),
                          ],
                        ),
                      ),
                      if (inlineStatus) ...[
                        SizedBox(width: tokens.spacing12),
                        Flexible(child: pill),
                      ],
                    ],
                  ),
                  if (!inlineStatus) ...[
                    SizedBox(height: tokens.spacing12),
                    pill,
                  ],
                  SizedBox(height: tokens.spacing16),
                  Divider(height: 1, color: tokens.border),
                  SizedBox(height: tokens.spacing16),
                  if (inlineFacts)
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(child: facts[0]),
                        SizedBox(width: tokens.spacing12),
                        Expanded(child: facts[1]),
                      ],
                    )
                  else
                    Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        facts[0],
                        SizedBox(height: tokens.spacing12),
                        facts[1],
                      ],
                    ),
                  if (hasActivity) ...[
                    SizedBox(height: tokens.spacing14),
                    if (arrival != null)
                      _ReservationDetailNote(
                        icon: Icons.schedule_outlined,
                        text: context.businessText(arrival),
                      ),
                    if (checkedAt != null)
                      _ReservationDetailNote(
                        icon: Icons.check_circle_outline,
                        text: context.businessText('Checked in at {time}').replaceAll(
                          '{time}',
                          MaterialLocalizations.of(context).formatTimeOfDay(
                            TimeOfDay.fromDateTime(lagosClock(checkedAt)),
                          ),
                        ),
                      ),
                    if (showActivity && r.rescheduled && r.moves.isEmpty)
                      _ReservationDetailNote(
                        icon: Icons.event_repeat_outlined,
                        text: context.businessText('Rescheduled'),
                      ),
                  ],
                ],
              );
            },
          ),
        ),
      ),
    );
  }
}

class _ReservationFact extends StatelessWidget {
  const _ReservationFact({
    required this.icon,
    required this.label,
    required this.value,
    this.secondary,
  });

  final IconData icon;
  final String label;
  final String value;
  final String? secondary;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tokens = context.businessTokens;
    final colors = theme.colorScheme;
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        DecoratedBox(
          decoration: BoxDecoration(
            color: tokens.statTileSurface,
            borderRadius: BorderRadius.circular(tokens.radius12),
          ),
          child: SizedBox.square(
            dimension: 36,
            child: Icon(icon, size: 18, color: colors.onSurfaceVariant),
          ),
        ),
        SizedBox(width: tokens.spacing10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                label,
                style: theme.textTheme.labelMedium?.copyWith(
                  color: colors.onSurfaceVariant,
                ),
              ),
              const SizedBox(height: 3),
              Text(
                value,
                style: theme.textTheme.titleSmall?.copyWith(
                  fontWeight: FontWeight.w700,
                ),
              ),
              if (secondary case final detail?)
                Text(detail, style: theme.textTheme.bodySmall),
            ],
          ),
        ),
      ],
    );
  }
}

class _ReservationDetailNote extends StatelessWidget {
  const _ReservationDetailNote({required this.icon, required this.text});

  final IconData icon;
  final String text;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    return Padding(
      padding: const EdgeInsets.only(top: 4),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Icon(icon, size: 16, color: theme.colorScheme.onSurfaceVariant),
          const SizedBox(width: 8),
          Expanded(child: Text(text, style: theme.textTheme.bodySmall)),
        ],
      ),
    );
  }
}

class _ReservationPaymentPanel extends StatelessWidget {
  const _ReservationPaymentPanel({required this.reservation});

  final Reservation reservation;

  @override
  Widget build(BuildContext context) {
    final r = reservation;
    final payment = r.payment;
    final theme = Theme.of(context);
    final tokens = context.businessTokens;
    final paymentLabel = switch (r.status) {
      'missed_order' => 'Payment held · Awaiting customer decision',
      'cancelled' => payment == null
          ? 'Cancelled · Check refund status in Bank and payout'
          : 'Cancelled',
      _ => 'Payment confirmed',
    };
    return Panel(
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Icon(
                Icons.receipt_long_outlined,
                size: 20,
                color: theme.colorScheme.onSurfaceVariant,
              ),
              SizedBox(width: tokens.spacing8),
              Expanded(child: SectionHeading('Payment')),
            ],
          ),
          if (r.paid)
            _ReservationDetailNote(
              icon: r.status == 'cancelled' || r.status == 'missed_order'
                  ? Icons.info_outline_rounded
                  : Icons.verified_outlined,
              text: context.businessText(paymentLabel),
            ),
          if (payment != null) ...[
            SizedBox(height: tokens.spacing12),
            Divider(height: 1, color: tokens.border),
            SizedBox(height: tokens.spacing10),
            _ReservationMoneyRow(
              label: 'Amount paid',
              amount: payment.paid,
              emphasize: true,
            ),
            if (payment.platformPenalty case final amount?)
              _ReservationMoneyRow(label: 'Platform penalty', amount: amount),
            if (payment.businessPenalty case final amount?)
              _ReservationMoneyRow(label: 'Business penalty', amount: amount),
            if (payment.cancellationRefund case final amount?
                when amount != payment.refunded)
              _ReservationMoneyRow(label: 'Cancellation refund', amount: amount),
            if (payment.cancellationRefund != null || payment.refunded > 0)
              _ReservationMoneyRow(label: 'Refunded', amount: payment.refunded),
          ],
        ],
      ),
    );
  }
}

class _ReservationMoneyRow extends StatelessWidget {
  const _ReservationMoneyRow({
    required this.label,
    required this.amount,
    this.emphasize = false,
  });

  final String label;
  final int amount;
  final bool emphasize;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final name = Text(
      context.businessText(label),
      style: theme.textTheme.bodyMedium?.copyWith(
        color: theme.colorScheme.onSurfaceVariant,
      ),
    );
    final value = Text(
      money(amount),
      style: (emphasize ? theme.textTheme.titleLarge : theme.textTheme.titleSmall)
          ?.copyWith(fontWeight: FontWeight.w700),
    );
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 3),
      child: LayoutBuilder(
        builder: (context, constraints) {
          if (constraints.maxWidth < 240 ||
              MediaQuery.textScalerOf(context).scale(1) > 1.4) {
            return Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [name, const SizedBox(height: 2), value],
            );
          }
          return Row(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Expanded(child: name),
              const SizedBox(width: 12),
              Flexible(child: value),
            ],
          );
        },
      ),
    );
  }
}

class _ReservationSeatingHistory extends StatelessWidget {
  const _ReservationSeatingHistory({required this.moves});

  final List<SeatingMove> moves;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tokens = context.businessTokens;
    return Panel(
      padding: EdgeInsets.symmetric(horizontal: tokens.spacing16),
      child: ExpansionTile(
        tilePadding: EdgeInsets.zero,
        leading: Icon(
          Icons.history_rounded,
          color: theme.colorScheme.onSurfaceVariant,
        ),
        title: Text(context.businessText('Rescheduled')),
        children: [
          for (final move in moves)
            ListTile(
              contentPadding: EdgeInsets.zero,
              title: Text(
                '${lagosClock(move.previous).toString().substring(0, 16)} → '
                '${lagosClock(move.next).toString().substring(0, 16)}',
              ),
              subtitle: Text(
                '${context.businessText('Changed')} · '
                '${lagosClock(move.changed).toString().substring(0, 16)}',
              ),
            ),
        ],
      ),
    );
  }
}

class _ReservationReference extends StatelessWidget {
  const _ReservationReference({required this.reference});

  final String reference;

  @override
  Widget build(BuildContext context) {
    final theme = Theme.of(context);
    final tokens = context.businessTokens;
    return Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                context.businessText('Reservation reference'),
                style: theme.textTheme.labelMedium?.copyWith(
                  color: theme.colorScheme.onSurfaceVariant,
                ),
              ),
              SizedBox(height: tokens.spacing4),
              SelectableText(reference, style: theme.textTheme.bodySmall),
            ],
          ),
        ),
        SizedBox(width: tokens.spacing8),
        IconButton(
          tooltip: context.businessText('Copy reference'),
          icon: const Icon(Icons.copy_rounded, size: 18),
          color: theme.colorScheme.onSurfaceVariant,
          onPressed: () async {
            await Clipboard.setData(ClipboardData(text: reference));
            if (!context.mounted) return;
            ScaffoldMessenger.of(context).showSnackBar(
              SnackBar(content: Text(context.businessText('Reference copied'))),
            );
          },
        ),
      ],
    );
  }
}

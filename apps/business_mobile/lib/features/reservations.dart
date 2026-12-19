import '../shared/business_language.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../core/business_controller.dart';
import '../core/models.dart';
import '../shared/business_ui.dart';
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
                context.businessText('Guest details, food orders and actions'),
                style: theme.textTheme.bodySmall,
              ),
              initiallyExpanded: expanded,
              onExpansionChanged: (value) => expanded = value,
              children: selected.isEmpty
                  ? [
                      Padding(
                        padding: EdgeInsets.all(tokens.spacing18),
                        child: Text(context.businessText('No reservations on this date.')),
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
              scrollDirection: Axis.horizontal,
              child: Row(children: [
                for (final label in {'All', 'Confirmed', 'Checked in', 'Missed Order',
                    'Completed', 'Cancelled', ...c.data.reservations.map((r) => r.statusLabel)})
                  Padding(
                    padding: const EdgeInsets.only(right: 8),
                    child: ChoiceChip(
                      showCheckmark: false,
                      label: Text('${context.businessText(label)} ${label == 'All' ? c.data.reservations.length : c.data.reservations.where((r) => r.statusLabel == label).length}'),
                      selected: statusFilter == label,
                      onSelected: (_) => setState(() => statusFilter = label),
                    ),
                  ),
              ]),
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
          if (filtered.isEmpty) emptyState(context.businessText('No reservations match this view.')),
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
            context.businessText('No availability slots are configured for this date.'),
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
    final matches = controller.data.reservations.where((r) => r.id == id);
    if (matches.isEmpty) {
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
    final r = matches.first;
    final checked = controller.checkedIn.contains(
      '${controller.businessId}:$id',
    );
    return PageBody(
      title: 'Reservation details',
      subtitle: r.id,
      children: [
        Panel(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                r.displayName,
                style: Theme.of(context).textTheme.titleLarge,
              ),
              const SizedBox(height: 12),
              Text(r.scheduleKnown ? '${dateLabel(r.date)} · ${r.time}' : r.time),
              Text('${r.party} ${context.businessText('guests')}'),
                if (!controller.isSample) ...[
                  if (r.moves.isNotEmpty)
                ExpansionTile(
                  tilePadding: EdgeInsets.zero,
                  title: Text(context.businessText('Rescheduled')),
                  children: [
                    for (final move in r.moves)
                      ListTile(
                        contentPadding: EdgeInsets.zero,
                        title: Text('${lagosClock(move.previous).toString().substring(0, 16)} → ${lagosClock(move.next).toString().substring(0, 16)}'),
                        subtitle: Text('${context.businessText('Changed')} · ${lagosClock(move.changed).toString().substring(0, 16)}'),
                      ),
                  ],
                )
              else if (r.rescheduled) Text(context.businessText('Rescheduled')),
              if (r.arrival(DateTime.now()) case final arrival?) Text(context.businessText(arrival)),
                  if (r.checkedInAt case final checkedAt?)
                    Text('Checked in at ${MaterialLocalizations.of(context).formatTimeOfDay(TimeOfDay.fromDateTime(lagosClock(checkedAt)))}'),
              if (r.paid) Text(context.businessText(switch (r.status) {
                    'missed_order' => 'Payment held pending rescheduling or cancellation',
                    'cancelled' => r.payment == null ? 'Cancelled · Check refund status in Earnings' : 'Cancelled',
                    _ => 'Payment confirmed',
              })),
                  if (r.payment case final payment?) ...[
                    Text('${context.businessText('Amount paid')}  ${money(payment.paid)}'),
                    if (payment.platformPenalty case final amount?)
                      Text('${context.businessText('Platform penalty')}  ${money(amount)}'),
                    if (payment.businessPenalty case final amount?)
                      Text('${context.businessText('Business penalty')}  ${money(amount)}'),
                    if (payment.cancellationRefund case final expected? when expected != payment.refunded)
                      Text('${context.businessText('Cancellation refund')}  ${money(expected)}'),
                    if (payment.cancellationRefund != null || payment.refunded > 0)
                      Text('${context.businessText('Refunded')}  ${money(payment.refunded)}'),
                  ],
                ],
              const SizedBox(height: 12),
              StatusPill(
                controller.isSample && checked
                    ? 'Demo checked in'
                     : r.statusLabel,
                color: r.status == 'cancelled' || r.status == 'missed_order'
                    ? amber
                    : r.status == 'completed'
                    ? muted
                    : good,
              ),
            ],
          ),
        ),
        if (controller.isSample)
          FilledButton.icon(
            onPressed: () => context.go('/scan?type=reservation'),
            icon: const Icon(Icons.qr_code_scanner),
            label: const Text('Preview guest check-in'),
          )
        else ...[
          if (r.status == 'confirmed' && r.endedAt(DateTime.now()))
            FilledButton(
              onPressed: controller.busy ? null : () async {
                final scope = (controller.businessId, controller.selectedBranchId);
                final yes = await showDialog<bool>(
                  context: context,
                  builder: (dialog) => AlertDialog(
                      title: Text(context.businessText('Record Missed Order?')),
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
                child: Text(context.businessText('Record Missed Order')),
            ),
          if (r.status == 'confirmed' && !r.endedAt(DateTime.now()))
            FilledButton(
              onPressed: controller.busy
                  ? null
                  : () async {
                      final ok = await controller.setReservationStatus(
                        id,
                        'checked_in',
                      );
                      if (context.mounted) feedback(context, ok);
                    },
              child: Text(context.businessText('Check in guest')),
            ),
          if (r.status == 'checked_in')
            FilledButton(
              onPressed: controller.busy
                  ? null
                  : () async {
                      final ok = await controller.setReservationStatus(
                        id,
                        'completed',
                      );
                      if (context.mounted) feedback(context, ok);
                    },
              child: Text(context.businessText('Complete reservation')),
            ),
              if (r.status == 'confirmed' && (!r.paid || r.canCancelWithSimulatedRefund) && !r.endedAt(DateTime.now()))
            OutlinedButton(
              onPressed: controller.busy
                  ? null
                        : () async {
                            final scope = (controller.businessId, controller.selectedBranchId);
                            final confirmed = await showDialog<bool>(
                              context: context,
                              builder: (dialog) => AlertDialog(
                                title: Text(context.businessText('Cancel reservation')),
                      content: Text(r.paid
                          ? 'Cancel this reservation and return the full simulated payment to the customer?'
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
              child: Text(context.businessText('Cancel reservation')),
            ),
        ],
        OutlinedButton(
          onPressed: () => context.go('/reservations'),
          child: Text(context.businessText('Back to reservations')),
        ),
      ],
    );
  }
}


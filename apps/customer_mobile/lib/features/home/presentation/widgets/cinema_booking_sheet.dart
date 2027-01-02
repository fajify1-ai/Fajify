import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';

typedef CinemaBookingSelection = ({DateTime date, String time});

/// Figma cinema date/showtime chooser. These slots are explicitly local
/// demonstration data, not capacity or availability from a ticket provider.
class CinemaBookingSheet extends StatefulWidget {
  const CinemaBookingSheet({
    super.key,
    required this.title,
    this.restaurant = false,
    this.bar = false,
    this.beach = false,
    this.park = false,
    this.club = false,
  });

  final String title;
  final bool restaurant;
  final bool bar;
  final bool beach;
  final bool park;
  final bool club;

  @override
  State<CinemaBookingSheet> createState() => _CinemaBookingSheetState();
}

class _CinemaBookingSheetState extends State<CinemaBookingSheet> {
  static const times = [
    '10:00 AM',
    '12:30 PM',
    '3:00 PM',
    '5:30 PM',
    '8:00 PM',
    '10:30 PM',
  ];
  static const restaurantTimes = {
    'Morning': '7:00am – 12:00pm',
    'Afternoon': '12:00pm – 4:00pm',
    'Evening': '4:00pm – 9:00pm',
    'Night': '9:00pm – close',
  };
  static const barTimes = {
    'Afternoon': '12:00pm – 5:00pm',
    'Evening': '5:00pm – 9:00pm',
    'Night': '9:00pm – close',
  };
  static const clubTimes = {
    'Evening': '6:00pm – 9:00pm',
    'Night': '9:00pm – 12:00am',
    'Late Night': '12:00am – 4:00am',
  };
  static const parkTimes = {
    'Morning': '7:00am – 12:00pm',
    'Afternoon': '12:00pm – 5:00pm',
    'Full Day': '7:00am – 5:00pm',
  };
  static const beachTimes = {
    'Full Day': '9:00am – 6:00pm',
    'Morning': '9:00am – 1:00pm',
    'Afternoon': '1:00pm – 6:00pm',
  };
  static const weekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];
  static const monthNames = [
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

  final _today = DateUtils.dateOnly(DateTime.now());
  late final _lastMonth = DateTime(_today.year, _today.month + 2);
  late final _lastDate = DateTime(
    _lastMonth.year,
    _lastMonth.month,
    _today.day.clamp(1, DateTime(_lastMonth.year, _lastMonth.month + 1, 0).day),
  );
  late DateTime _month = DateTime(_today.year, _today.month);
  DateTime? _selectedDate;
  String? _selectedTime;
  bool _showTimes = false;

  bool get _canPrevious => _month.isAfter(DateTime(_today.year, _today.month));
  bool get _canNext => _month.isBefore(_lastMonth);

  void _moveMonth(int delta) {
    setState(() {
      _month = DateTime(_month.year, _month.month + delta);
      _selectedDate = null;
      _selectedTime = null;
    });
  }

  String get _dateLabel {
    final date = _selectedDate;
    if (date == null) return '';
    const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
    return '${names[date.weekday - 1]}, ${date.day} ${monthNames[date.month - 1].substring(0, 3)} ${date.year}';
  }

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final surface = scheme.surface;
    final muted = Theme.of(context).brightness == Brightness.dark
        ? FajiColors.darkMutedForeground
        : FajiColors.textSecondary;
    final days = DateUtils.getDaysInMonth(_month.year, _month.month);
    final leading = _month.weekday % 7;
    return SafeArea(
      top: false,
      child: ConstrainedBox(
        constraints: BoxConstraints(
          maxHeight: MediaQuery.sizeOf(context).height * .92,
        ),
        child: Material(
          color: surface,
          borderRadius: const BorderRadius.vertical(top: Radius.circular(28)),
          child: SingleChildScrollView(
            padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Center(
                  child: Container(
                    width: 40,
                    height: 4,
                    decoration: BoxDecoration(
                      color: scheme.outline,
                      borderRadius: BorderRadius.circular(99),
                    ),
                  ),
                ),
                const SizedBox(height: 12),
                Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            _showTimes ? 'Pick a Time' : 'Pick a Date',
                            style: const TextStyle(
                              fontFamily: FajiTypography.bodyFamily,
                              fontSize: 18,
                              fontWeight: FontWeight.w800,
                            ),
                          ),
                          Text(
                            widget.title,
                            style: TextStyle(fontSize: 12, color: muted),
                          ),
                        ],
                      ),
                    ),
                    IconButton(
                      tooltip: 'Close booking selection',
                      key: const ValueKey('cinema-sheet-close'),
                      onPressed: () => Navigator.pop(context),
                      icon: const Icon(Icons.close_rounded),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                if (!_showTimes) ...[
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      IconButton(
                        tooltip: 'Previous month',
                        onPressed: _canPrevious ? () => _moveMonth(-1) : null,
                        icon: const Icon(Icons.chevron_left),
                      ),
                      Text(
                        '${monthNames[_month.month - 1]} ${_month.year}',
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                        ),
                      ),
                      IconButton(
                        tooltip: 'Next month',
                        onPressed: _canNext ? () => _moveMonth(1) : null,
                        icon: const Icon(Icons.chevron_right),
                      ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  Row(
                    children: [
                      for (final day in weekdays)
                        Expanded(
                          child: Center(
                            child: Text(
                              day,
                              style: TextStyle(
                                color: muted,
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: 4),
                  GridView.count(
                    crossAxisCount: 7,
                    childAspectRatio: 1.18,
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    children: [
                      for (var n = 0; n < leading; n++) const SizedBox(),
                      for (var day = 1; day <= days; day++)
                        Builder(
                          builder: (context) {
                            final date = DateTime(
                              _month.year,
                              _month.month,
                              day,
                            );
                            final disabled =
                                date.isBefore(_today) ||
                                date.isAfter(_lastDate);
                            final selected = date == _selectedDate;
                            return Semantics(
                              selected: selected,
                              button: true,
                              enabled: !disabled,
                              label:
                                  'Select ${MaterialLocalizations.of(context).formatFullDate(date)}',
                              child: InkWell(
                                key: ValueKey(
                                  'cinema-date-${date.year}-${date.month}-${date.day}',
                                ),
                                customBorder: const CircleBorder(),
                                onTap: disabled
                                    ? null
                                    : () => setState(() {
                                        _selectedDate = date;
                                        _selectedTime = null;
                                      }),
                                child: Center(
                                  child: Container(
                                    width: 38,
                                    height: 38,
                                    alignment: Alignment.center,
                                    decoration: BoxDecoration(
                                      shape: BoxShape.circle,
                                      color: selected
                                          ? FajiColors.primary
                                          : date == _today
                                          ? FajiColors.primary.withValues(
                                              alpha: .1,
                                            )
                                          : null,
                                    ),
                                    child: Text(
                                      '$day',
                                      style: TextStyle(
                                        color: selected
                                            ? Colors.white
                                            : disabled
                                            ? muted.withValues(alpha: .35)
                                            : date == _today
                                            ? FajiColors.primary
                                            : scheme.onSurface,
                                        fontSize: 14,
                                        fontWeight: selected
                                            ? FontWeight.w800
                                            : FontWeight.w600,
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            );
                          },
                        ),
                    ],
                  ),
                ] else ...[
                  TextButton.icon(
                    key: const ValueKey('cinema-back-to-date'),
                    onPressed: () => setState(() => _showTimes = false),
                    icon: const Icon(Icons.chevron_left),
                    label: Text(_dateLabel),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    (widget.restaurant ||
                            widget.bar ||
                            widget.beach ||
                            widget.park ||
                            widget.club)
                        ? 'Choose a time of day'
                        : 'Choose a showtime',
                    style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
                  ),
                  const SizedBox(height: 10),
                  for (final time
                      in (widget.club
                          ? clubTimes.keys
                          : widget.park
                          ? parkTimes.keys
                          : widget.beach
                          ? beachTimes.keys
                          : widget.bar
                          ? barTimes.keys
                          : widget.restaurant
                          ? restaurantTimes.keys
                          : times))
                    Padding(
                      padding: const EdgeInsets.only(bottom: 8),
                      child: Material(
                        color: _selectedTime == time
                            ? FajiColors.primary.withValues(alpha: .08)
                            : surface,
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(12),
                          side: BorderSide(
                            color: _selectedTime == time
                                ? FajiColors.primary
                                : scheme.outline,
                          ),
                        ),
                        child: InkWell(
                          key: ValueKey('cinema-showtime-$time'),
                          onTap: () => setState(() => _selectedTime = time),
                          borderRadius: BorderRadius.circular(12),
                          child: Padding(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 12,
                              vertical: 12,
                            ),
                            child: Row(
                              children: [
                                Icon(
                                  _selectedTime == time
                                      ? Icons.radio_button_checked
                                      : Icons.radio_button_unchecked,
                                  color: _selectedTime == time
                                      ? FajiColors.primary
                                      : muted,
                                  size: 20,
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: Text(
                                    time,
                                    style: const TextStyle(
                                      fontSize: 14,
                                      fontWeight: FontWeight.w700,
                                    ),
                                  ),
                                ),
                                Text(
                                  widget.club
                                      ? clubTimes[time]!
                                      : widget.park
                                      ? parkTimes[time]!
                                      : widget.beach
                                      ? beachTimes[time]!
                                      : widget.bar
                                      ? barTimes[time]!
                                      : widget.restaurant
                                      ? restaurantTimes[time]!
                                      : '~2hr runtime',
                                  style: TextStyle(fontSize: 12, color: muted),
                                ),
                              ],
                            ),
                          ),
                        ),
                      ),
                    ),
                ],
                const SizedBox(height: 14),
                SizedBox(
                  width: double.infinity,
                  height: 52,
                  child: FilledButton(
                    key: const ValueKey('cinema-sheet-continue'),
                    onPressed: !_showTimes
                        ? _selectedDate == null
                              ? null
                              : () => setState(() => _showTimes = true)
                        : _selectedTime == null
                        ? null
                        : () => Navigator.pop(context, (
                            date: _selectedDate!,
                            time: _selectedTime!,
                          )),
                    style: FilledButton.styleFrom(shape: const StadiumBorder()),
                    child: Text(
                      !_showTimes
                          ? _selectedDate == null
                                ? 'Select a date to continue'
                                : 'Continue — $_dateLabel'
                          : _selectedTime == null
                          ? 'Select a time to confirm'
                          : 'Confirm — $_selectedTime',
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }
}

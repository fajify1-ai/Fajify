import 'package:flutter/material.dart';

/// Figma reservation selection screen. Selection is local and read-only until
/// a real booking endpoint is available.
class ReservationScreen extends StatefulWidget {
  const ReservationScreen({
    super.key,
    required this.onBack,
    required this.onContinue,
    this.heading = 'Book Your\nReservation here',
    this.continueLabel = 'Book Reservation- ₦ 40,000  »',
  });

  final VoidCallback onBack;
  final String heading;
  final String continueLabel;
  final ValueChanged<({DateTime date, int day, String time, int guests})>
  onContinue;

  @override
  State<ReservationScreen> createState() => _ReservationScreenState();
}

class _ReservationScreenState extends State<ReservationScreen> {
  static const _red = Color(0xffff4741);
  static const _times = [
    '11:00 AM',
    '11:30 AM',
    '12:00 PM',
    '12:30 PM',
    '01:00 PM',
    '01:30 PM',
    '02:00 PM',
    '02:30 PM',
    '03:00 PM',
    '03:30 PM',
    '04:00 PM',
    '04:30 PM',
    '05:00 PM',
    '05:30 PM',
    '06:00 PM',
    '06:30 PM',
    '07:00 PM',
    '07:30 PM',
    '08:00 PM',
    '08:30 PM',
    '09:00 PM',
    '09:30 PM',
    '10:00 PM',
  ];
  int _guests = 2;
  int _day = 9;
  int _month = 9;
  int _year = 2025;
  String _time = '06:00 PM';

  void _changeMonth(int delta) {
    final next = DateTime(_year, _month + delta, 1);
    setState(() {
      _month = next.month;
      _year = next.year;
      _day = _day.clamp(1, DateTime(_year, _month + 1, 0).day);
    });
  }

  static const _monthNames = [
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

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: const Color(0xfff8f8f8),
    body: SafeArea(
      child: ListView(
        padding: const EdgeInsets.fromLTRB(20, 12, 20, 24),
        children: [
          SizedBox(
            height: 92,
            child: Stack(
              alignment: Alignment.topCenter,
              children: [
                Positioned(
                  left: 0,
                  child: IconButton(
                    onPressed: widget.onBack,
                    style: IconButton.styleFrom(
                      backgroundColor: Colors.white,
                      fixedSize: const Size(48, 48),
                    ),
                    icon: const Icon(Icons.arrow_back),
                  ),
                ),
                Padding(
                  padding: EdgeInsets.only(top: 4),
                  child: Text(
                    widget.heading,
                    textAlign: TextAlign.center,
                    style: TextStyle(
                      fontSize: 26,
                      height: 1.08,
                      fontWeight: FontWeight.w700,
                      letterSpacing: -1,
                    ),
                  ),
                ),
              ],
            ),
          ),
          Row(
            children: [
              for (var i = 0; i < 4; i++) ...[
                Expanded(
                  child: Container(
                    height: 4,
                    color: i < 2 ? _red : Colors.white,
                  ),
                ),
                Container(
                  width: 24,
                  height: 24,
                  alignment: Alignment.center,
                  decoration: BoxDecoration(
                    color: i < 2 ? _red : Colors.white,
                    shape: BoxShape.circle,
                  ),
                  child: Text(
                    i < 2 ? '✓' : '•',
                    style: TextStyle(
                      color: i < 2 ? Colors.white : Colors.transparent,
                      fontSize: 12,
                    ),
                  ),
                ),
              ],
            ],
          ),
          const SizedBox(height: 16),
          const Row(
            children: [
              Expanded(child: Text('Venue', style: TextStyle(fontSize: 12))),
              Expanded(
                child: Text(
                  'Date and\nTime',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 12),
                ),
              ),
              Expanded(
                child: Text(
                  'Check Out',
                  textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 12),
                ),
              ),
              Expanded(
                child: Text(
                  'Booked',
                  textAlign: TextAlign.right,
                  style: TextStyle(fontSize: 12),
                ),
              ),
            ],
          ),
          const SizedBox(height: 24),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Expanded(
                child: Text('Number of guest', style: TextStyle(fontSize: 16)),
              ),
              DropdownButton<int>(
                value: _guests,
                items: [2, 3, 4, 6]
                    .map(
                      (n) =>
                          DropdownMenuItem(value: n, child: Text('$n people')),
                    )
                    .toList(),
                onChanged: (n) => setState(() => _guests = n ?? 2),
              ),
            ],
          ),
          const SizedBox(height: 8),
          const Text(
            'Date',
            style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
          ),
          Container(
            margin: const EdgeInsets.only(top: 10),
            padding: const EdgeInsets.all(16),
            decoration: BoxDecoration(
              color: Colors.white,
              borderRadius: BorderRadius.circular(18),
            ),
            child: Column(
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    IconButton(
                      tooltip: 'Previous month',
                      visualDensity: VisualDensity.compact,
                      constraints: const BoxConstraints.tightFor(
                        width: 36,
                        height: 40,
                      ),
                      onPressed: () => _changeMonth(-1),
                      icon: const Icon(Icons.chevron_left),
                    ),
                    Expanded(
                      child: DropdownButtonHideUnderline(
                        child: DropdownButton<int>(
                          isExpanded: true,
                          value: _month,
                          items: [
                            for (var month = 1; month <= 12; month++)
                              DropdownMenuItem(
                                value: month,
                                child: Text(_monthNames[month - 1]),
                              ),
                          ],
                          onChanged: (month) => setState(() {
                            _month = month ?? _month;
                            _day = _day.clamp(
                              1,
                              DateTime(_year, _month + 1, 0).day,
                            );
                          }),
                        ),
                      ),
                    ),
                    DropdownButtonHideUnderline(
                      child: DropdownButton<int>(
                        value: _year,
                        items: [
                          for (var year = 2024; year <= 2035; year++)
                            DropdownMenuItem(value: year, child: Text('$year')),
                        ],
                        onChanged: (year) => setState(() {
                          _year = year ?? _year;
                          _day = _day.clamp(
                            1,
                            DateTime(_year, _month + 1, 0).day,
                          );
                        }),
                      ),
                    ),
                    IconButton(
                      tooltip: 'Next month',
                      visualDensity: VisualDensity.compact,
                      constraints: const BoxConstraints.tightFor(
                        width: 36,
                        height: 40,
                      ),
                      onPressed: () => _changeMonth(1),
                      icon: const Icon(Icons.chevron_right),
                    ),
                  ],
                ),
                const SizedBox(height: 12),
                const Row(
                  mainAxisAlignment: MainAxisAlignment.spaceAround,
                  children: [
                    Text('Su'),
                    Text('Mo'),
                    Text('Tu'),
                    Text('We'),
                    Text('Th'),
                    Text('Fr'),
                    Text('Sa'),
                  ],
                ),
                const SizedBox(height: 8),
                GridView.builder(
                  shrinkWrap: true,
                  physics: const NeverScrollableScrollPhysics(),
                  itemCount: 42,
                  gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                    crossAxisCount: 7,
                    mainAxisExtent: 42,
                  ),
                  itemBuilder: (context, i) {
                    final offset = DateTime(_year, _month, 1).weekday % 7;
                    final day = i - offset + 1;
                    if (i < offset ||
                        day > DateTime(_year, _month + 1, 0).day) {
                      return const SizedBox.shrink();
                    }
                    return Center(
                      child: InkWell(
                        onTap: () => setState(() => _day = day),
                        child: Container(
                          width: 38,
                          height: 38,
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            color: _day == day ? _red : null,
                            borderRadius: BorderRadius.circular(8),
                          ),
                          child: Text(
                            '$day',
                            style: TextStyle(
                              color: _day == day
                                  ? Colors.white
                                  : const Color(0xff202022),
                              fontSize: 16,
                            ),
                          ),
                        ),
                      ),
                    );
                  },
                ),
              ],
            ),
          ),
          const SizedBox(height: 22),
          const Text(
            'Time',
            style: TextStyle(fontSize: 16, fontWeight: FontWeight.w700),
          ),
          const SizedBox(height: 10),
          GridView.count(
            shrinkWrap: true,
            physics: const NeverScrollableScrollPhysics(),
            crossAxisCount: 3,
            mainAxisSpacing: 10,
            crossAxisSpacing: 18,
            childAspectRatio: 2.3,
            children: [
              for (final time in _times)
                Builder(
                  builder: (_) {
                    final disabled = [
                      '05:00 PM',
                      '07:00 PM',
                      '08:00 PM',
                      '09:00 PM',
                    ].contains(time);
                    return TextButton(
                      onPressed: disabled
                          ? null
                          : () => setState(() => _time = time),
                      style: TextButton.styleFrom(
                        backgroundColor: _time == time ? _red : Colors.white,
                        foregroundColor: _time == time
                            ? Colors.white
                            : disabled
                            ? Colors.black26
                            : const Color(0xff202022),
                        shape: RoundedRectangleBorder(
                          borderRadius: BorderRadius.circular(5),
                        ),
                      ),
                      child: Text(time, style: const TextStyle(fontSize: 13)),
                    );
                  },
                ),
            ],
          ),
          const SizedBox(height: 24),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Expanded(child: Text('Reservation fee for $_guests people')),
              const Text(
                '₦ 40,000',
                style: TextStyle(fontWeight: FontWeight.w800),
              ),
            ],
          ),
          const SizedBox(height: 14),
          FilledButton(
            onPressed: () => widget.onContinue((
              date: DateTime(_year, _month, _day),
              day: _day,
              time: _time,
              guests: _guests,
            )),
            style: FilledButton.styleFrom(
              backgroundColor: _red,
              padding: const EdgeInsets.all(16),
            ),
            child: Text(widget.continueLabel),
          ),
          const SizedBox(height: 8),
          const Text(
            'Preview only · this does not check availability or submit a reservation.',
            textAlign: TextAlign.center,
            style: TextStyle(color: Colors.black54, fontSize: 12),
          ),
        ],
      ),
    ),
  );
}

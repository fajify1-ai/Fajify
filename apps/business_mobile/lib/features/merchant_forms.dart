import '../shared/business_language.dart';
import 'package:flutter/material.dart';
import '../core/business_controller.dart';
import '../core/models.dart';
import '../shared/business_ui.dart';

class _FormCard extends StatelessWidget {
  const _FormCard(this.title, this.children, {this.subtitle});
  final String title;
  final String? subtitle;
  final List<Widget> children;

  @override
  Widget build(BuildContext context) => Panel(
    padding: EdgeInsets.zero,
    child: ExpansionTile(
      key: PageStorageKey(title),
      maintainState: true,
      title: Text(context.businessText(title), style: const TextStyle(fontSize: 16, fontWeight: FontWeight.w500)),
      subtitle: subtitle == null ? null : Text(context.businessText(subtitle!), style: const TextStyle(fontSize: 14)),
      childrenPadding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
      expandedCrossAxisAlignment: CrossAxisAlignment.stretch,
      children: [for (final child in children) Padding(
        padding: const EdgeInsets.only(top: 12), child: child,
      )],
    ),
  );
}

class WalkInForm extends StatefulWidget {
  const WalkInForm({super.key, required this.controller});
  final BusinessController controller;
  @override
  State<WalkInForm> createState() => _WalkInFormState();
}

class _WalkInFormState extends State<WalkInForm> {
  final name = TextEditingController();
  final quantities = <String, int>{};
  String? request;
  String? error;

  bool hasDraft() => mounted && (name.text.trim().isNotEmpty || quantities.isNotEmpty);

  @override
  void initState() {
    super.initState();
    widget.controller.draftChecks.add(hasDraft);
  }

  @override
  void dispose() {
    widget.controller.draftChecks.remove(hasDraft);
    name.dispose();
    super.dispose();
  }

  Future<void> submit() async {
    FocusScope.of(context).unfocus();
    final c = widget.controller;
    request ??= merchantRequestKey();
    final ok = await c.addWalkIn(request!, name.text, Map.of(quantities));
    if (!mounted) return;
    setState(() {
      error = ok ? null : c.error ?? 'Check the selected items and try again.';
      if (ok) {
        name.clear();
        quantities.clear();
        request = null;
        c.orderFilter = 'Active';
      }
    });
    if (ok) feedback(context, true);
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.controller;
    final products = {for (final i in c.data.menu)
      if (i.kind == 'product' && i.active && i.available) i.id: i};
    final selected = products.values.where((i) => quantities.containsKey(i.id)).toList();
    final currency = selected.isEmpty ? null : selected.first.currency;
    final total = selected.fold<int>(0, (sum, i) => sum + i.amount * quantities[i.id]!);
    return _FormCard('Add order manually', [
      TextField(
        controller: name, enabled: !c.busy, maxLength: 100,
        onChanged: (_) => request = null,
        decoration: InputDecoration(labelText: context.businessText('Customer name (optional)'), counterText: ''),
      ),
      if (products.isEmpty) Text(context.businessText('No published products available.')),
      for (final id in quantities.keys)
        Row(children: [
          Expanded(child: Text(products[id]?.name ?? 'Unavailable item')),
          IconButton(
            tooltip: 'Remove one', icon: const Icon(Icons.remove),
            onPressed: c.busy ? null : () => setState(() {
              request = null;
              if (quantities[id] == 1) {
                quantities.remove(id);
              } else {
                quantities[id] = quantities[id]! - 1;
              }
            }),
          ),
          Text('${quantities[id]}'),
          IconButton(
            tooltip: 'Add one', icon: const Icon(Icons.add),
            onPressed: c.busy || quantities[id]! >= 10000 ? null : () => setState(() {
              request = null;
              quantities[id] = quantities[id]! + 1;
            }),
          ),
        ]),
      if (products.isNotEmpty)
        DropdownButton<String>(
          isExpanded: true,
          hint: Text(context.businessText('Add item')),
          items: [for (final p in products.values)
            if (!quantities.containsKey(p.id) && (currency == null || p.currency == currency))
              DropdownMenuItem(value: p.id, child: Text('${p.name} · ${money(p.amount, currency: p.currency)}',
                overflow: TextOverflow.ellipsis)),
          ],
          onChanged: c.busy || quantities.length >= 100 ? null : (id) {
            if (id != null) setState(() { request = null; quantities[id] = 1; });
          },
        ),
      Text('${context.businessText('Order total')}  ${money(total, currency: currency ?? 'NGN')}'),
      if (error != null) Text(context.businessText(error!), style: TextStyle(color: Theme.of(context).colorScheme.error)),
      FilledButton(
        onPressed: c.busy || selected.isEmpty || selected.length != quantities.length ? null : submit,
        child: Text(context.businessText('Add order')),
      ),
    ]);
  }
}

String _price(Object? value) {
  final minor = int.tryParse('$value');
  return minor == null ? '' : (minor / 100).toStringAsFixed(2);
}

class CalendarForm extends StatefulWidget {
  const CalendarForm({super.key, required this.controller});
  final BusinessController controller;
  @override
  State<CalendarForm> createState() => _CalendarFormState();
}

class _CalendarFormState extends State<CalendarForm> {
  final fields = <String, TextEditingController>{};
  final dates = <String, Map<String, dynamic>>{};
  late int start, end;
  String? error;

  late String initial;
  String snapshot() => [start, end, dates, ...fields.values.map((e) => e.text)].toString();
  bool hasDraft() => mounted && snapshot() != initial;

  @override
  void initState() {
    super.initState();
    final item = widget.controller.calendarSettings ?? {};
    start = int.tryParse("${item['reservation_open']}") ?? 720;
    end = int.tryParse("${item['reservation_close']}") ?? 1320;
    final raw = item['special_dates'];
    if (raw is Map) {
      for (final entry in raw.entries) {
        dates[entry.key.toString()] = Map<String, dynamic>.from(entry.value as Map);
      }
    }
    final values = {
      'name': item['name'] ?? 'Table reservation',
      'capacity': item['reservation_capacity'] ?? '',
      'minParty': item['min_party'] ?? 1,
      'maxParty': item['max_party'] ?? '',
      'priceMinor': _price(item['price_minor']),
      'weekendMinor': _price(item['weekend_minor']),
      'duration': item['reservation_minutes'] ?? 90,
      'advanceDays': item['advance_days'] ?? 30,
    };
    values.forEach((key, value) => fields[key] = TextEditingController(text: '$value'));
    initial = snapshot();
    widget.controller.draftChecks.add(hasDraft);
  }

  @override
  void dispose() {
    widget.controller.draftChecks.remove(hasDraft);
    for (final field in fields.values) {
      field.dispose();
    }
    super.dispose();
  }

  Widget field(String key, String label) => TextField(
    controller: fields[key],
    enabled: !widget.controller.busy,
    textInputAction: key == 'advanceDays' ? TextInputAction.done : TextInputAction.next,
    scrollPadding: const EdgeInsets.only(bottom: 96),
    onChanged: (_) {
      if (error != null) setState(() => error = null);
    },
    keyboardType: key == 'name' ? TextInputType.text :
        TextInputType.numberWithOptions(decimal: key.endsWith('Minor')),
    decoration: InputDecoration(labelText: context.businessText(label), filled: true,
      border: OutlineInputBorder(borderRadius: BorderRadius.circular(12))),
  );

  Widget pair(Widget left, Widget right) => LayoutBuilder(builder: (_, box) =>
    box.maxWidth < 335 || MediaQuery.textScalerOf(context).scale(14) > 16 ||
        (BusinessLanguage.of(context)?.code ?? 'en') != 'en'
        ? Column(children: [left, const SizedBox(height: 12), right]) :
      Row(children: [Expanded(child: left), const SizedBox(width: 12), Expanded(child: right)]));

  Widget time(bool opening) {
    final minutes = opening ? start : end;
    final value = TimeOfDay(hour: (minutes ~/ 60) % 24, minute: minutes % 60);
    return InkWell(
      onTap: widget.controller.busy ? null : () async {
        final result = await showTimePicker(context: context, initialTime: value);
        if (!mounted || result == null) return;
        final m = result.hour * 60 + result.minute;
        setState(() {
          if (opening) {
            start = m;
          } else {
            end = m == 0 ? 1440 : m;
          }
        });
      },
      child: InputDecorator(
        decoration: InputDecoration(labelText: context.businessText(opening ? 'First seating' : 'Closing time'),
          suffixIcon: const Icon(Icons.expand_more)),
        child: Text(value.format(context)),
      ),
    );
  }

  Future<void> special() async {
    final today = lagosClock(DateTime.now());
    final day = await showDatePicker(context: context,
      firstDate: DateTime(today.year, today.month, today.day),
      lastDate: DateTime(today.year + 1, today.month, today.day));
    if (day == null || !mounted) return;
    final date = day.toIso8601String().substring(0, 10);
    final prior = dates[date];
    var price = _price(prior?['priceMinor']);
    final result = await showDialog<Map<String, dynamic>>(context: context,
      builder: (dialog) => StatefulBuilder(builder: (_, update) => AlertDialog(
        scrollable: true,
        title: Text(date),
        content: TextFormField(initialValue: price,
          keyboardType: const TextInputType.numberWithOptions(decimal: true),
          decoration: InputDecoration(labelText: context.businessText('Fee per guest (₦)')),
          onChanged: (value) => update(() => price = value)),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialog), child: Text(context.businessText('Cancel'))),
          TextButton(onPressed: () => Navigator.pop(dialog, <String, dynamic>{
            'date': date, 'closed': true,
          }), child: Text(context.businessText('Close all day'))),
          FilledButton(onPressed: parsePrice(price) == null ? null :
            () => Navigator.pop(dialog, <String, dynamic>{
              ...?prior, 'date': date, 'closed': false, 'priceMinor': parsePrice(price),
            }), child: Text(context.businessText('Set fee'))),
        ],
      )));
    if (mounted && result != null) setState(() => dates[date] = result);
  }

  Future<void> save() async {
    FocusScope.of(context).unfocus();
    final c = widget.controller;
    String read(String key) => fields[key]!.text.trim();
    int number(String key) => int.tryParse(read(key)) ?? 0;
    final name = read('name');
    final capacity = number('capacity');
    final minParty = number('minParty');
    final maxParty = number('maxParty');
    final duration = number('duration');
    final days = number('advanceDays');
    final fee = parsePrice(read('priceMinor'));
    final weekend = parsePrice(read('weekendMinor'));
    void invalid(String message) => setState(() => error = message);
    if (name.length < 2 || name.length > 160) {
      invalid('Enter a reservation name of 2–160 characters.');
      return;
    }
    if (capacity < 1 || capacity > 1000000 || minParty < 1 || maxParty < minParty ||
        maxParty > 50 || maxParty > capacity) {
      invalid('Guest limits must be 1–50 and fit the venue capacity.');
      return;
    }
    if (fee == null || (read('weekendMinor').isNotEmpty && weekend == null)) {
      invalid('Enter a positive weekday fee and a valid weekend fee if used.');
      return;
    }
    if (duration < 15 || duration > 720 || start + duration > end) {
      invalid('Choose a seating of 15–720 minutes that fits the opening hours.');
      return;
    }
    if (days < 1 || days > 90) {
      invalid('Choose a booking window of 1–90 days.');
      return;
    }
    final ok = await c.saveCalendar({
      'name': name, 'capacity': capacity, 'minParty': minParty, 'maxParty': maxParty,
      'priceMinor': fee, if (weekend != null) 'weekendMinor': weekend,
      'opensMinute': start, 'closesMinute': end, 'duration': duration,
      'advanceDays': days, 'specialDates': dates.values.toList(),
    });
    if (!mounted) return;
    setState(() => error = ok ? null : c.error ?? 'Could not save changes.');
    if (ok) {
      initial = snapshot();
      feedback(context, true);
    }
  }

  @override
  Widget build(BuildContext context) {
    final busy = widget.controller.busy;
    return _FormCard('Reservation setup', [
      const Divider(),
      Text(context.businessText('Seating & capacity')),
      field('name', 'Reservation name'),
      pair(field('maxParty', 'Guests per seating'), field('minParty', 'Min. guests per booking')),
      field('capacity', 'Venue capacity (guests)'),
      const Divider(),
      Text(context.businessText('Fees per guest')),
      pair(field('priceMinor', 'Weekday (₦)'), field('weekendMinor', 'Weekend (₦)')),
      const Divider(),
      Text(context.businessText('Booking schedule')),
      pair(time(true), time(false)),
      pair(field('duration', 'Minutes per seat'), field('advanceDays', 'Book ahead (days)')),
      for (final date in (dates.keys.toList()..sort()))
        ListTile(contentPadding: EdgeInsets.zero, title: Text(date),
          subtitle: Text(dates[date]!['closed'] == true ? 'Closed' :
            dates[date]!['priceMinor'] == null ? 'Special hours' :
              money(int.parse("${dates[date]!['priceMinor']}"))),
          trailing: IconButton(tooltip: 'Remove date', icon: const Icon(Icons.close),
            onPressed: busy ? null : () => setState(() => dates.remove(date)))),
      TextButton.icon(onPressed: busy ? null : special, icon: const Icon(Icons.add),
        label: Text(context.businessText('Special dates & closures'))),
      if (error != null) Semantics(liveRegion: true, child: Text(context.businessText(error!),
          style: TextStyle(color: Theme.of(context).colorScheme.error))),
      FilledButton(onPressed: busy ? null : save, child: Text(context.businessText('Save changes'))),
    ], subtitle: 'Manage seating, pricing and booking times');
  }
}

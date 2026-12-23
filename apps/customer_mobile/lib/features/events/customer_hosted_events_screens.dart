import 'package:flutter/material.dart';

import '../../core/theme/faji_colors.dart';
import '../auth/presentation/customer_auth_navigation.dart';
import 'customer_hosted_events.dart';

class CustomerHostedEventsScreen extends StatefulWidget {
  const CustomerHostedEventsScreen({required this.controller, super.key});
  final CustomerHostedEventsController controller;

  @override
  State<CustomerHostedEventsScreen> createState() => _CustomerHostedEventsScreenState();
}

class _CustomerHostedEventsScreenState extends State<CustomerHostedEventsScreen> {
  late final String? _owner;

  @override
  void initState() {
    super.initState();
    // Capture the specific owner once; a different account must reopen.
    _owner = widget.controller.subject;
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && widget.controller.subject == _owner) {
        widget.controller.load();
      }
    });
  }

  @override
  Widget build(BuildContext context) {
    final controller = widget.controller;
    return Scaffold(
      backgroundColor: FajiColors.background,
      appBar: AppBar(title: const Text('My Space')),
      body: AnimatedBuilder(
        animation: controller,
        builder: (context, _) {
          if (_owner == null || controller.subject != _owner) {
            return const Center(child: Text('Sign in to open your events.'));
          }
          return RefreshIndicator(
            onRefresh: () => controller.load(),
            child: ListView(
              physics: const AlwaysScrollableScrollPhysics(),
              padding: const EdgeInsets.all(20),
              children: [
                const Text('Your plans and events',
                    style: TextStyle(fontWeight: FontWeight.w800, fontSize: 24)),
                const SizedBox(height: 12),
                Wrap(spacing: 8, runSpacing: 8, children: [
                  ActionChip(label: const Text('Bookings'),
                    onPressed: () => Navigator.of(context).pushNamed(CustomerDestination.bookings)),
                  ActionChip(label: const Text('Orders'),
                    onPressed: () => Navigator.of(context).pushNamed(CustomerDestination.orders)),
                  ActionChip(label: const Text('Wishlist'),
                    onPressed: () => Navigator.of(context).pushNamed(CustomerDestination.wishlist)),
                  ActionChip(label: const Text('Saved plans'),
                    onPressed: () => Navigator.of(context).pushNamed(CustomerDestination.savedPlans)),
                ]),
                const SizedBox(height: 24),
                Row(children: [
                  const Expanded(child: Text('My Events',
                    style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800))),
                  TextButton.icon(
                    onPressed: controller.uncertain || controller.creating || controller.loading
                        ? null : () => Navigator.of(context).push<void>(
                          MaterialPageRoute(builder: (_) => CustomerHostedEventForm(controller: controller)),
                        ),
                    icon: const Icon(Icons.add), label: const Text('New'),
                  ),
                ]),
                if (controller.uncertain) ...[
                  const Text('Check the event list before attempting a new creation.',
                    style: TextStyle(color: FajiColors.primary)),
                  TextButton(
                    onPressed: controller.loading || controller.error != null
                        ? null : controller.acknowledgeReviewed,
                    child: const Text('I reviewed My Events'),
                  ),
                ],
                if (controller.error != null) ...[
                  Text(controller.error!),
                  TextButton(onPressed: () => controller.load(), child: const Text('Retry events')),
                ],
                if (controller.loading && controller.events.isEmpty)
                  const Center(child: CircularProgressIndicator())
                else if (controller.events.isEmpty && controller.error == null)
                  const Text('No events yet. Plan a hangout to get started.')
                else
                  for (final event in controller.events)
                    Card(child: ListTile(
                      title: Text(event.name),
                      subtitle: Text('${event.location} · ${event.isOwner == true ? "Hosted" : event.isOwner == false ? "Joined" : "Event"}'),
                      trailing: const Icon(Icons.chevron_right),
                      onTap: () => Navigator.of(context).push<void>(MaterialPageRoute(
                        builder: (_) => CustomerHostedEventDetail(controller: controller, eventId: event.id),
                      )),
                    )),
                if (controller.nextOffset != null)
                  TextButton(
                    onPressed: controller.loading ? null : () => controller.load(more: true),
                    child: const Text('Load more'),
                  ),
              ],
            ),
          );
        },
      ),
    );
  }
}

class CustomerHostedEventForm extends StatefulWidget {
  const CustomerHostedEventForm({
    required this.controller,
    this.initialDate,
    super.key,
  });
  final CustomerHostedEventsController controller;
  final DateTime? initialDate;

  @override
  State<CustomerHostedEventForm> createState() => _CustomerHostedEventFormState();
}

class _CustomerHostedEventFormState extends State<CustomerHostedEventForm> {
  final _form = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _description = TextEditingController();
  final _location = TextEditingController();
  final _capacity = TextEditingController(text: '2');
  late final String? _owner;
  late DateTime _date = widget.initialDate ?? DateTime.now().add(const Duration(days: 1));
  TimeOfDay _start = const TimeOfDay(hour: 18, minute: 0);
  TimeOfDay _end = const TimeOfDay(hour: 20, minute: 0);
  String? _localError;

  @override
  void initState() {
    super.initState();
    _owner = widget.controller.subject;
  }

  @override
  void dispose() {
    _name.dispose();
    _description.dispose();
    _location.dispose();
    _capacity.dispose();
    super.dispose();
  }

  DateTime _at(TimeOfDay time) =>
      DateTime(_date.year, _date.month, _date.day, time.hour, time.minute);

  Future<void> _pickDate() async {
    final today = DateUtils.dateOnly(DateTime.now());
    final selected = await showDatePicker(
      context: context, initialDate: DateUtils.dateOnly(_date), firstDate: today,
      lastDate: today.add(const Duration(days: 365 * 5)),
    );
    if (selected != null && mounted) setState(() => _date = selected);
  }

  Future<void> _pickTime(bool start) async {
    final selected = await showTimePicker(context: context, initialTime: start ? _start : _end);
    if (selected != null && mounted) {
      setState(() {
        if (start) {
          _start = selected;
        } else {
          _end = selected;
        }
      });
    }
  }

  String? _required(String? value, {int minimum = 1}) =>
      (value?.trim().length ?? 0) < minimum ? 'Required' : null;

  Future<void> _submit() async {
    if (!(_form.currentState?.validate() ?? false)) return;
    final controller = widget.controller;
    if (controller.subject != _owner || _owner == null) return;
    final start = _at(_start), end = _at(_end);
    if (!start.isAfter(DateTime.now()) || !end.isAfter(start)) {
      setState(() => _localError = 'Choose a future start and a later end time.');
      return;
    }
    setState(() => _localError = null);
    final result = await controller.create(CustomerHostedEventDraft(
      name: _name.text, description: _description.text, location: _location.text,
      startsAt: start, endsAt: end, capacity: int.parse(_capacity.text.trim()),
    ));
    if (result != null && mounted && controller.subject == _owner) {
      await showDialog<void>(
        context: context,
        barrierDismissible: false,
        builder: (dialogContext) => AlertDialog(
          title: const Text('Hangout created'),
          content: Text('${result.name} has been created. No venue reservation, payment or ticket was created.'),
          actions: [TextButton(onPressed: () => Navigator.of(dialogContext).pop(), child: const Text('Done'))],
        ),
      );
      if (mounted) Navigator.of(context).pop();
    }
  }

  @override
  Widget build(BuildContext context) {
    final controller = widget.controller;
    return Scaffold(
      backgroundColor: FajiColors.background,
      appBar: AppBar(),
      body: AnimatedBuilder(
        animation: controller,
        builder: (context, _) {
          if (_owner == null || controller.subject != _owner) {
            return const Center(child: Text('Sign in to plan a hangout.'));
          }
          final disabled = controller.creating || controller.uncertain || controller.loading;
          return Form(
            key: _form,
            child: ListView(
              padding: const EdgeInsets.fromLTRB(20, 8, 20, 30),
              children: [
                const Text('Plan a\nHangout', textAlign: TextAlign.center,
                  style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800)),
                const SizedBox(height: 18),
                const Text('Create a private event. This does not reserve a venue or make a payment.',
                  style: TextStyle(color: FajiColors.textSecondary), textAlign: TextAlign.center),
                const SizedBox(height: 22),
                TextFormField(key: const ValueKey('hosted-event-name'), enabled: !disabled, controller: _name,
                  maxLength: 120, decoration: const InputDecoration(labelText: 'Event name'),
                  validator: (v) => _required(v, minimum: 2)),
                TextFormField(key: const ValueKey('hosted-event-description'), enabled: !disabled, controller: _description,
                  minLines: 2, maxLines: 4, maxLength: 2000,
                  decoration: const InputDecoration(labelText: 'Description'), validator: _required),
                TextFormField(key: const ValueKey('hosted-event-location'), enabled: !disabled, controller: _location,
                  maxLength: 300, decoration: const InputDecoration(labelText: 'Location'), validator: _required),
                TextFormField(key: const ValueKey('hosted-event-capacity'), enabled: !disabled, controller: _capacity,
                  keyboardType: TextInputType.number, decoration: const InputDecoration(labelText: 'Maximum guests'),
                  validator: (v) {
                    final value = int.tryParse(v?.trim() ?? '');
                    return value == null || value < 1 || value > 10000
                        ? 'Enter a number from 1 to 10000' : null;
                  }),
                const SizedBox(height: 14),
                ListTile(
                  contentPadding: EdgeInsets.zero,
                  leading: const Icon(Icons.calendar_today_outlined),
                  title: const Text('Date'),
                  subtitle: Text(MaterialLocalizations.of(context).formatFullDate(_date)),
                  onTap: disabled ? null : _pickDate,
                ),
                Row(children: [
                  Expanded(child: OutlinedButton(
                    onPressed: disabled ? null : () => _pickTime(true),
                    child: Text('Start: ${_start.format(context)}'),
                  )),
                  const SizedBox(width: 10),
                  Expanded(child: OutlinedButton(
                    onPressed: disabled ? null : () => _pickTime(false),
                    child: Text('End: ${_end.format(context)}'),
                  )),
                ]),
                if (_localError != null || controller.creationError != null)
                  Padding(padding: const EdgeInsets.only(top: 14), child: Text(
                    _localError ?? controller.creationError!,
                    style: const TextStyle(color: FajiColors.primary),
                  )),
                const SizedBox(height: 24),
                FilledButton(
                  onPressed: disabled ? null : _submit,
                  child: Text(controller.creating ? 'Creating…' : 'Create hangout'),
                ),
                if (controller.uncertain)
                  TextButton(onPressed: () => Navigator.of(context).pop(), child: const Text('Review My Events')),
              ],
            ),
          );
        },
      ),
    );
  }
}

class CustomerHostedEventDetail extends StatefulWidget {
  const CustomerHostedEventDetail({required this.controller, required this.eventId, super.key});
  final CustomerHostedEventsController controller;
  final String eventId;

  @override
  State<CustomerHostedEventDetail> createState() => _CustomerHostedEventDetailState();
}

class _CustomerHostedEventDetailState extends State<CustomerHostedEventDetail> {
  late final String? _owner;
  late Future<CustomerHostedEvent> _detail;

  @override
  void initState() {
    super.initState();
    _owner = widget.controller.subject;
    _detail = widget.controller.repository.detail(widget.eventId);
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Event details')),
    body: AnimatedBuilder(animation: widget.controller, builder: (context, _) {
      if (_owner == null || widget.controller.subject != _owner) {
        return const Center(child: Text('Sign in to view this event.'));
      }
      return FutureBuilder<CustomerHostedEvent>(future: _detail, builder: (context, snapshot) {
        if (snapshot.hasError) {
          return Center(child: TextButton(
            onPressed: () => setState(() => _detail = widget.controller.repository.detail(widget.eventId)),
            child: const Text('Unable to load event. Retry'),
          ));
        }
        final event = snapshot.data;
        if (event == null) return const Center(child: CircularProgressIndicator());
        return ListView(padding: const EdgeInsets.all(20), children: [
          Text(event.name, style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800)),
          const SizedBox(height: 10),
          Text(event.description),
          const SizedBox(height: 15),
          Text('Location: ${event.location}'),
          Text('Starts: ${MaterialLocalizations.of(context).formatMediumDate(event.startsAt.toLocal())} · ${TimeOfDay.fromDateTime(event.startsAt.toLocal()).format(context)}'),
          Text('Ends: ${MaterialLocalizations.of(context).formatMediumDate(event.endsAt.toLocal())} · ${TimeOfDay.fromDateTime(event.endsAt.toLocal()).format(context)}'),
          Text('Maximum guests: ${event.capacity}'),
          const SizedBox(height: 15),
          const Text('This is a hosted hangout, not a venue booking or paid ticket.'),
        ]);
      });
    }),
  );
}

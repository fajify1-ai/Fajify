import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../application/planning_preferences.dart';
import '../../data/repositories/planning_repository.dart';

class CustomerSavedPlansList extends StatefulWidget {
  const CustomerSavedPlansList({
    super.key, required this.repository, required this.subject,
    required this.currentSubject, required this.accountChanges,
    required this.onRecommendations,
  });
  final CustomerPlanningRepository repository;
  final String subject;
  final String? Function() currentSubject;
  final Listenable accountChanges;
  final ValueChanged<String> onRecommendations;

  @override
  State<CustomerSavedPlansList> createState() => _CustomerSavedPlansListState();
}

class _CustomerSavedPlansListState extends State<CustomerSavedPlansList> {
  List<SavedCustomerPlan> _plans = const [];
  int? _nextOffset;
  bool _loading = false, _mutating = false;
  int _generation = 0;
  String? _error;
  bool get _active => mounted && widget.currentSubject() == widget.subject;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load({bool more = false}) async {
    final offset = more ? _nextOffset : 0;
    if (!_active || offset == null || _mutating) return;
    final generation = ++_generation;
    setState(() { _loading = true; _error = null; });
    try {
      final page = await widget.repository.list(offset: offset);
      if (!_active || generation != _generation) return;
      setState(() {
        _plans = <String, SavedCustomerPlan>{
          if (more) for (final plan in _plans) plan.id: plan,
          for (final plan in page.items) plan.id: plan,
        }.values.toList(growable: false);
        _nextOffset = page.nextOffset != null && page.nextOffset! > offset ? page.nextOffset : null;
      });
    } catch (_) {
      if (_active && generation == _generation) {
        setState(() => _error = 'Could not load saved plans. Please retry.');
      }
    } finally {
      if (mounted && generation == _generation) setState(() => _loading = false);
    }
  }

  Future<void> _change(SavedCustomerPlan listed, {required bool archive}) async {
    if (!_active || _mutating || _loading) return;
    setState(() { _mutating = true; _error = null; });
    try {
      // Always load the current server revision before editing or archiving.
      final fresh = await widget.repository.get(listed.id);
      if (!mounted || !_active) return;
      if (fresh.id != listed.id || fresh.status != 'draft') {
        throw StateError('Plan changed. Refresh the list.');
      }
      if (archive) {
        final confirmed = await showDialog<bool>(context: context, builder: (context) =>
          AnimatedBuilder(animation: widget.accountChanges, builder: (context, _) => !_active ? _accountChanged(context) : AlertDialog(title: const Text('Archive this plan?'),
            content: Text(fresh.occasion), actions: [
              TextButton(onPressed: () => Navigator.pop(context, false), child: const Text('Cancel')),
              FilledButton(onPressed: () => Navigator.pop(context, true), child: const Text('Archive')),
            ])));
        if (!_active || confirmed != true) return;
        await widget.repository.archive(fresh.id);
      } else {
        final edited = await showDialog<PlanningPreferences>(
          context: context,
          builder: (_) => AnimatedBuilder(animation: widget.accountChanges,
            builder: (context, _) => _active ? _EditPlanDialog(plan: fresh) : _accountChanged(context)),
        );
        if (!_active || edited == null) return;
        await widget.repository.update(fresh.id, edited, revision: fresh.revision);
      }
      if (!_active) return;
      setState(() { _mutating = false; });
      await _load();
    } catch (_) {
      if (_active) {
        setState(() => _error = 'The change could not be confirmed. Refresh the plan before retrying.');
      }
    } finally {
      if (mounted && _mutating) setState(() => _mutating = false);
    }
  }

  Widget _accountChanged(BuildContext context) => AlertDialog(
    title: const Text('Account changed'),
    actions: [TextButton(onPressed: () => Navigator.pop(context), child: const Text('Close'))],
  );

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(title: const Text('Saved Plans')),
    body: AnimatedBuilder(animation: widget.accountChanges, builder: (context, _) {
      if (!_active) return const Center(child: Text('Sign in to view saved plans.'));
      return RefreshIndicator(onRefresh: () => _load(), child: ListView(
        physics: const AlwaysScrollableScrollPhysics(),
        padding: const EdgeInsets.all(20), children: [
          const Text('Your plans', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 24)),
          const SizedBox(height: 8),
          const Text('Revisit your preferences and find current recommendations.',
            style: TextStyle(color: FajiColors.textSecondary)),
          const SizedBox(height: 16),
          if (_loading && _plans.isEmpty) const Center(child: CircularProgressIndicator()),
          if (!_loading && _plans.isEmpty && _error == null)
            const Center(child: Text('No saved plans yet.')),
          if (_error != null) ...[
            Text(_error!, style: const TextStyle(color: FajiColors.error)),
            TextButton(onPressed: _mutating ? null : () => _load(), child: const Text('Refresh')),
          ],
          for (final plan in _plans)
            Card(
              key: ValueKey('saved-plan-${plan.id}'),
              shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
              child: Padding(padding: const EdgeInsets.all(16), child: Column(
                crossAxisAlignment: CrossAxisAlignment.start, children: [
                  Text(plan.occasion, style: const TextStyle(fontSize: 18, fontWeight: FontWeight.w800)),
                  const SizedBox(height: 6),
                  Text('${plan.status} · ${plan.guests} guests · ${plan.currency} ${_amount(plan.budgetMinor)}'),
                  if (plan.location != null) Text(plan.location!),
                  const SizedBox(height: 4),
                  Text('${_local(plan.startsAfter)} – ${_local(plan.startsBefore)}',
                    style: const TextStyle(color: FajiColors.textSecondary)),
                  if (plan.status == 'draft') Wrap(spacing: 6, children: [
                    TextButton(onPressed: _mutating ? null : () => widget.onRecommendations(plan.id),
                      child: const Text('Recommendations')),
                    TextButton(onPressed: _mutating || _loading ? null : () => _change(plan, archive: false),
                      child: const Text('Edit')),
                    TextButton(onPressed: _mutating || _loading ? null : () => _change(plan, archive: true),
                      child: const Text('Archive')),
                  ]),
                ],
              )),
            ),
          if (_nextOffset != null) OutlinedButton(
            onPressed: _loading || _mutating ? null : () => _load(more: true),
            child: Text(_loading ? 'Loading…' : 'Load more'),
          ),
        ],
      ));
    }),
  );
}

String _local(DateTime date) {
  final d = date.toLocal();
  String two(int n) => n.toString().padLeft(2, '0');
  return '${d.year}-${two(d.month)}-${two(d.day)} ${two(d.hour)}:${two(d.minute)}';
}

String _amount(String raw) {
  final minor = BigInt.tryParse(raw) ?? BigInt.zero;
  return '${minor ~/ BigInt.from(100)}.${(minor % BigInt.from(100)).toString().padLeft(2, '0')}';
}

class _EditPlanDialog extends StatefulWidget {
  const _EditPlanDialog({required this.plan});
  final SavedCustomerPlan plan;
  @override
  State<_EditPlanDialog> createState() => _EditPlanDialogState();
}
class _EditPlanDialogState extends State<_EditPlanDialog> {
  late final TextEditingController _occasion, _guests, _budget;
  late DateTime _from, _to;
  String? _error;
  @override
  void initState() {
    super.initState();
    _occasion = TextEditingController(text: widget.plan.occasion);
    _guests = TextEditingController(text: '${widget.plan.guests}');
    _budget = TextEditingController(text: _amount(widget.plan.budgetMinor));
    _from = widget.plan.startsAfter.toLocal();
    _to = widget.plan.startsBefore.toLocal();
  }
  @override
  void dispose() {
    _occasion.dispose(); _guests.dispose(); _budget.dispose();
    super.dispose();
  }
  Future<void> _pick({required bool start}) async {
    final old = start ? _from : _to;
    final now = DateTime.now();
    final baseline = old.isAfter(now) ? old : now;
    final date = await showDatePicker(context: context, initialDate: baseline,
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: DateTime(baseline.year + 10));
    if (!mounted || date == null) return;
    final time = await showTimePicker(context: context, initialTime: TimeOfDay.fromDateTime(baseline));
    if (!mounted || time == null) return;
    final value = DateTime(date.year, date.month, date.day, time.hour, time.minute);
    setState(() { if (start) { _from = value; } else { _to = value; } });
  }
  void _save() {
    final plan = widget.plan;
    final match = RegExp(r'^(\d{1,17})(?:\.(\d{1,2}))?$').firstMatch(_budget.text.trim());
    final guests = int.tryParse(_guests.text);
    if (match == null || guests == null) {
      setState(() => _error = 'Enter a valid amount and guest count.');
      return;
    }
    final minor = BigInt.parse(match[1]!) * BigInt.from(100) +
      BigInt.parse((match[2] ?? '').padRight(2, '0'));
    final input = PlanningPreferences(
      occasion: _occasion.text.trim(), budgetMinor: minor, currency: plan.currency,
      guests: guests, startsAfter: _from, startsBefore: _to,
      location: plan.location, latitude: plan.latitude, longitude: plan.longitude,
      radiusKm: plan.radiusKm, categories: plan.categories, activityPreferences: plan.attributes,
    );
    try {
      if (minor > BigInt.parse('9223372036854775807')) throw ArgumentError();
      input.validate();
      Navigator.pop(context, input);
    } catch (_) {
      setState(() => _error = 'Use an occasion, 1–50 guests, valid budget and future date range of at most 31 days.');
    }
  }
  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Edit saved plan'),
    content: SingleChildScrollView(child: Column(mainAxisSize: MainAxisSize.min, children: [
      TextField(controller: _occasion, maxLength: 80, decoration: const InputDecoration(labelText: 'Occasion')),
      TextField(controller: _guests, keyboardType: TextInputType.number,
        decoration: const InputDecoration(labelText: 'Guests')),
      TextField(controller: _budget, keyboardType: const TextInputType.numberWithOptions(decimal: true),
        decoration: InputDecoration(labelText: 'Budget (${widget.plan.currency})')),
      ListTile(title: const Text('Start'), subtitle: Text(_local(_from)), onTap: () => _pick(start: true)),
      ListTile(title: const Text('End'), subtitle: Text(_local(_to)), onTap: () => _pick(start: false)),
      if (_error != null) Text(_error!, style: const TextStyle(color: FajiColors.error)),
    ])),
    actions: [
      TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
      FilledButton(onPressed: _save, child: const Text('Save changes')),
    ],
  );
}

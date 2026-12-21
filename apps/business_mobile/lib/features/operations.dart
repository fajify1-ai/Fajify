import '../shared/business_language.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../core/business_api.dart';
import '../core/business_controller.dart';
import '../core/models.dart';
import '../shared/business_ui.dart';
import 'business_location_picker.dart';

class OperationsPage extends StatefulWidget {
  const OperationsPage({super.key, required this.controller, this.section});

  final BusinessController controller;
  final String? section;

  @override
  State<OperationsPage> createState() => _OperationsPageState();
}

class _OperationsPageState extends State<OperationsPage> {
  List<BranchHour> _hours = const [];
  bool _loadingHours = false;
  bool _edited = false;
  bool get _showHours => widget.section == null || widget.section == 'hours';
  bool hasDraft() => mounted && _loadedBranch == widget.controller.selectedBranchId &&
      (_edited || _invalidWeekdays.isNotEmpty);
  final _invalidWeekdays = <int>{};
  String? _loadedBranch;
  String? _requestedBranch;

  @override
  void initState() {
    super.initState();
    widget.controller.draftChecks.add(hasDraft);
    widget.controller.addListener(_controllerChanged);
    _loadHours();
  }

  @override
  void dispose() {
    widget.controller.draftChecks.remove(hasDraft);
    widget.controller.removeListener(_controllerChanged);
    super.dispose();
  }

  void _controllerChanged() {
    final branchId = widget.controller.selectedBranchId;
    if (_showHours && branchId != _requestedBranch && !_loadingHours) _loadHours();
  }

  Future<void> _loadHours() async {
    final branchId = widget.controller.selectedBranchId;
    if (widget.controller.isSample || !_showHours) return;
    setState(() {
      _requestedBranch = branchId;
      _loadedBranch = null;
      _edited = false;
      _hours = const [];
      _invalidWeekdays.clear();
      _loadingHours = branchId != null;
    });
    if (branchId == null) return;
    try {
      final hours = await widget.controller.loadBranchHours();
      if (mounted && widget.controller.selectedBranchId == branchId) {
        setState(() {
          _hours = hours;
          _loadedBranch = branchId;
        });
      }
    } on Exception {
      // The controller exposes the server error in the operations page.
    } finally {
      if (mounted) {
        setState(() => _loadingHours = false);
        _controllerChanged();
      }
    }
  }

  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: widget.controller,
    builder: (context, _) {
      final controller = widget.controller;
      final branch = controller.selectedBranch;
      final section = widget.section;
      if (controller.isSample) {
        return const Scaffold(
          body: SafeArea(
            child: PageBody(
              title: 'Branch operations',
              subtitle: 'Branch settings and availability require a live business workspace.',
              children: [
                _InfoNotice(
                  icon: Icons.info_outline,
                  title: 'Sample mode',
                  message: 'No branch settings or availability are changed in sample mode.',
                ),
              ],
            ),
          ),
        );
      }
      return Scaffold(
        body: SafeArea(
          child: PageBody(
            title: switch (section) {
              'branches' => 'Manage branches',
              'hours' => 'Operating hours',
              'location' => 'Location & contact',
              _ => 'Branch operations',
            },
            subtitle: section == 'branches'
                ? (controller.businessName == branch?.name ? '' : controller.businessName)
                : branch == null
                ? 'Create a branch to configure its operating hours and availability.'
                : section != null ? branch.name
                : 'Manage settings and capacity for ${branch.name}.',
            children: [
              if (section != null)
                Align(
                  alignment: Alignment.centerLeft,
                  child: TextButton.icon(
                    onPressed: () => context.canPop()
                        ? context.pop() : context.go('/profile?section=business'),
                    icon: const Icon(Icons.arrow_back, size: 18),
                    label: Text(context.businessText('Back')),
                  ),
                ),
              if (controller.error != null)
                _InfoNotice(
                  icon: Icons.error_outline,
                  title: 'Request failed',
                  message: controller.error!,
                ),
              if (section == 'branches') ...[
                if (controller.canManageBusiness)
                  OutlinedButton.icon(
                    onPressed: controller.busy || controller.state == LoadState.loading
                        ? null : _createBranch,
                    icon: const Icon(Icons.add_business_outlined),
                    label: Text(context.businessText('Add branch')),
                  ),
                for (final item in controller.branches
                    .where((item) => item.active || controller.canManageBusiness))
                  Panel(
                    padding: EdgeInsets.zero,
                    child: ListTile(
                      leading: const Icon(Icons.storefront_outlined),
                      title: Text(item.name),
                      subtitle: Text(context.businessText(item.active
                          ? item.id == branch?.id ? 'Selected branch' : 'Active'
                          : 'Inactive')),
                      onTap: item.active && !controller.busy
                          ? () => controller.selectBranch(item.id) : null,
                      trailing: controller.canManageBusiness
                          ? IconButton(
                              tooltip: context.businessText('Edit branch settings'),
                              onPressed: controller.busy ? null : () => _editBranch(item),
                              icon: const Icon(Icons.edit_outlined),
                            )
                          : item.id == branch?.id ? const Icon(Icons.check) : null,
                    ),
                  ),
                if (!controller.branches.any((item) => item.active || controller.canManageBusiness))
                  emptyState('No active branch'),
              ] else if (section == 'hours' || section == 'location') ...[
                if (!controller.canManageBusiness)
                  emptyState('Only business owners and managers can change branch settings.')
                else if (branch == null)
                  emptyState('No active branch')
                else if (section == 'hours')
                  _hoursSection(controller)
                else ...[
                  Panel(child: ListTile(
                    contentPadding: EdgeInsets.zero,
                    leading: const Icon(Icons.location_on_outlined),
                    title: Text(branch.name),
                    subtitle: branch.address == null ? null : Text(branch.address!),
                  )),
                  OutlinedButton.icon(
                    onPressed: controller.busy ? null : _changeBranchLocation,
                    icon: const Icon(Icons.edit_location_alt_outlined),
                    label: Text(context.businessText('Change branch location')),
                  ),
                ],
              ] else ...[
              if (branch != null && controller.canManageBusiness)
                OutlinedButton.icon(onPressed: controller.busy ? null : _createBranch,
                  icon: const Icon(Icons.add_business_outlined), label: Text(context.businessText('Add branch'))),
              if (controller.canManageBusiness)
                for (final inactive in controller.branches.where((b) => !b.active))
                  ListTile(title: Text(inactive.name), subtitle: Text(context.businessText('Inactive')),
                    trailing: const Icon(Icons.edit_outlined),
                    onTap: controller.busy ? null : () => _editBranch(inactive)),
              if (branch == null) ...[
                const _InfoNotice(
                  icon: Icons.storefront_outlined,
                  title: 'No active branch',
                  message: 'Create a branch before setting its availability.',
                ),
                if (controller.canManageBusiness)
                  FilledButton.icon(
                    onPressed:
                        controller.busy || controller.state == LoadState.loading
                        ? null
                        : _createBranch,
                    icon: const Icon(Icons.add_business_outlined),
                    label: Text(context.businessText('Create branch')),
                  ),
              ] else ...[
                Card(
                  child: ListTile(
                    leading: const Icon(Icons.storefront_outlined),
                    title: Text(branch.name),
                    subtitle: Text(
                      '${branch.timezone} · ${branch.active ? 'Active' : 'Inactive'}',
                    ),
                    trailing: controller.canManageBusiness
                        ? IconButton(
                            tooltip: 'Edit branch settings',
                            onPressed: controller.busy ? null : () => _editBranch(branch),
                            icon: const Icon(Icons.edit_outlined),
                          )
                        : null,
                  ),
                ),
                const SizedBox(height: 12),
                if (controller.canManageBusiness)
                  OutlinedButton.icon(
                    onPressed: controller.busy ? null : _changeBranchLocation,
                    icon: const Icon(Icons.edit_location_alt_outlined),
                    label: Text(context.businessText('Change branch location')),
                  ),
                _hoursSection(controller),
                const SizedBox(height: 12),
                _availabilitySection(controller),
                if (controller.isBusinessOwner) ...[
                  const SizedBox(height: 16),
                  OutlinedButton.icon(
                    onPressed: () => context.go('/staff'),
                    icon: const Icon(Icons.people_outline),
                    label: Text(context.businessText('Manage staff access')),
                  ),
                ],
              ],
              ],
            ],
          ),
        ),
      );
    },
  );

  Widget _hoursSection(BusinessController controller) {
    final current =
        _loadedBranch != null && _loadedBranch == controller.selectedBranchId;
    return Card(
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Text(
              context.businessText('Operating hours'),
              style: Theme.of(context).textTheme.titleMedium,
            ),
            const SizedBox(height: 8),
            if (_loadingHours)
              const LinearProgressIndicator()
            else if (!current)
              TextButton(
                onPressed: _loadHours,
                child: Text(context.businessText('Retry loading hours')),
              )
            else
              for (var weekday = 0; weekday <= 6; weekday++)
                _weekdayHours(weekday, controller.canManageBusiness),
            if (_invalidWeekdays.isNotEmpty)
              const Padding(
                padding: EdgeInsets.only(top: 8),
                child: Text(
                  'Enter valid 24-hour times and ensure closing is after opening.',
                  style: TextStyle(color: Colors.red),
                ),
              ),
            const SizedBox(height: 8),
            FilledButton(
              onPressed:
                  !current ||
                      !controller.canManageBusiness ||
                      controller.busy ||
                      _loadingHours ||
                      _invalidWeekdays.isNotEmpty
                  ? null
                  : _saveHours,
              child: Text(context.businessText('Save operating hours')),
            ),
          ],
        ),
      ),
    );
  }

  Widget _weekdayHours(int weekday, bool canManage) {
    final intervals = _hours.where((hour) => hour.weekday == weekday).toList();
    final first = intervals.firstOrNull;
    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _HourRow(
          key: ValueKey('$_loadedBranch:$weekday'),
          weekday: weekday,
          hour: first,
          editable: canManage,
          onValidityChanged: (valid) => setState(() {
            if (valid) {
              _invalidWeekdays.remove(weekday);
            } else {
              _invalidWeekdays.add(weekday);
            }
          }),
          onChanged: (hour) => setState(() {
            _edited = true;
            _hours = [
              for (final value in _hours)
                if (!identical(value, first)) value else if (hour != null) hour,
              if (first == null && hour != null) hour,
            ];
          }),
        ),
        for (final interval in intervals.skip(1))
          Text(
            'Also open ${_format(interval.opensMinute)}–${_format(interval.closesMinute)}',
          ),
      ],
    );
  }

  Widget _availabilitySection(BusinessController controller) => Card(
    child: Padding(
      padding: const EdgeInsets.all(16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  'Availability',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
              ),
              IconButton(
                tooltip: 'Add availability',
                onPressed: controller.busy || !controller.canManageBusiness ? null : _createAvailability,
                icon: const Icon(Icons.add_circle_outline),
              ),
            ],
          ),
          if (controller.availabilityRecords.isEmpty)
            Text(context.businessText('No availability slots are configured for this branch.'))
          else
            for (final slot in controller.availabilityRecords)
              SwitchListTile(
                contentPadding: EdgeInsets.zero,
                value: slot.active,
                onChanged:
                    !controller.canManageBusiness || controller.busy || (!slot.active && !controller.canTransact)
                    ? null
                    : (active) async {
                        final saved = await controller.setAvailabilityActive(
                          slot.id,
                          active,
                        );
                        if (!saved && mounted) _showError(controller.error);
                      },
                title: Text(_dateLabel(slot.startsAt)),
                subtitle: Text(
                  '${_timeLabel(slot.startsAt)}–${_timeLabel(slot.endsAt)} · '
                  '${slot.reserved}/${slot.capacity} reserved',
                ),
              ),
        ],
      ),
    ),
  );

  Future<void> _saveHours() async {
    if (_loadingHours ||
        _loadedBranch != widget.controller.selectedBranchId ||
        _loadedBranch == null ||
        _invalidWeekdays.isNotEmpty ||
        !widget.controller.canManageBusiness) {
      return;
    }
    FocusScope.of(context).unfocus();
    final saved = await widget.controller.saveBranchHours(_hours);
    if (mounted && !saved) _showError(widget.controller.error);
    if (mounted && saved) {
      _edited = false;
      ScaffoldMessenger.of(
        context,
      ).showSnackBar(SnackBar(content: Text(context.businessText('Operating hours saved.'))));
    }
  }

  Future<void> _createBranch() async {
    final business = widget.controller.businessId;
    final form = await _branchDialog();
    if (form == null || !mounted || widget.controller.businessId != business) return;
    final saved = await widget.controller.createBranch(form);
    if (mounted) {
      _showError(
        saved
            ? 'Branch location submitted for review.'
            : widget.controller.error,
      );
    }
  }

  Future<void> _editBranch(MerchantBranch branch) async {
    final form = await _branchDialog(branch: branch);
    if (form == null || !mounted) return;
    if (branch.businessId != widget.controller.businessId) return;
    final saved = await widget.controller.updateBranch(form, target: branch.id);
    if (mounted && !saved) _showError(widget.controller.error);
  }

  Future<Map<String, Object?>?> _branchDialog({MerchantBranch? branch}) async {
    final repository = widget.controller.repository;
    if (repository is! BusinessApiRepository) return null;
    return showDialog<Map<String, Object?>>(
      context: context,
      builder: (_) => _BranchDialog(branch: branch, api: repository.api),
    );
  }

  Future<void> _changeBranchLocation() async {
    final repository = widget.controller.repository;
    final branch = widget.controller.selectedBranch;
    if (repository is! BusinessApiRepository || branch == null) return;
    final place = await showDialog<BusinessPlace>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(context.businessText('Change branch location')),
        content: SingleChildScrollView(
          child: BusinessLocationPicker(
            api: repository.api,
            confirmedAddress: branch.address,
            onConfirm: (place) => Navigator.pop(context, place),
          ),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: Text(context.businessText('Cancel')),
          ),
        ],
      ),
    );
    if (!mounted ||
        place == null ||
        branch.id != widget.controller.selectedBranchId) {
      return;
    }
    final saved = await widget.controller.submitBranchLocation(place.toJson());
    if (mounted) {
      _showError(
        saved
            ? 'Location change submitted for review.'
            : widget.controller.error,
      );
    }
  }

  Future<void> _createAvailability() async {
    final catalogue = widget.controller.data.menu
        .where((item) => item.active && item.available)
        .toList();
    if (catalogue.isEmpty) {
      _showError(
        'Publish an active catalogue item before adding availability.',
      );
      return;
    }
    final selected = await showDialog<Map<String, Object?>>(
      context: context,
      builder: (context) => _AvailabilityDialog(catalogue: catalogue),
    );
    if (selected == null || !mounted) return;
    final saved = await widget.controller.createAvailability(selected);
    if (mounted && !saved) _showError(widget.controller.error);
  }

  void _showError(String? message) {
    if (message == null || message.isEmpty) return;
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));
  }
}

class _BranchDialog extends StatefulWidget {
  const _BranchDialog({this.branch, required this.api});

  final MerchantBranch? branch;
  final BusinessApiClient api;

  @override
  State<_BranchDialog> createState() => _BranchDialogState();
}

class _BranchDialogState extends State<_BranchDialog> {
  final _formKey = GlobalKey<FormState>();
  late final _name = TextEditingController(text: widget.branch?.name ?? '');
  late final _timezone = TextEditingController(
    text: widget.branch?.timezone ?? 'Africa/Lagos',
  );
  BusinessPlace? _place;
  bool _locationPending = false;
  late final _email = TextEditingController(
    text: widget.branch?.contactEmail ?? '',
  );
  late bool _active = widget.branch?.active ?? true;

  @override
  void dispose() {
    _name.dispose();
    _timezone.dispose();
    _email.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final branch = widget.branch;
    return AlertDialog(
      title: Text(branch == null ? 'Create branch' : 'Branch settings'),
      content: Form(
        key: _formKey,
        child: SingleChildScrollView(
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              TextFormField(
                controller: _name,
                decoration: const InputDecoration(labelText: 'Branch name'),
                validator: (value) => value == null || value.trim().isEmpty
                    ? 'Enter a branch name.'
                    : null,
              ),
              if (branch == null) ...[
                TextFormField(
                  controller: _timezone,
                  decoration: const InputDecoration(labelText: 'Timezone'),
                  validator: (value) => value == null || value.trim().isEmpty
                      ? 'Enter a timezone.'
                      : null,
                ),
                BusinessLocationPicker(
                  api: widget.api,
                  confirmedAddress: _place?.address,
                  onPending: (pending) =>
                      setState(() => _locationPending = pending),
                  onConfirm: (place) => setState(() => _place = place),
                ),
              ],
              TextFormField(
                controller: _email,
                keyboardType: TextInputType.emailAddress,
                decoration: InputDecoration(
                  labelText: branch == null
                      ? 'Contact email'
                      : 'Contact email (leave blank to keep current)',
                ),
                validator: (value) =>
                    branch == null && (value == null || !value.contains('@'))
                    ? 'Enter a contact email address.'
                    : null,
              ),
              if (branch != null)
                SwitchListTile(
                  contentPadding: EdgeInsets.zero,
                  title: Text(context.businessText('Branch active')),
                  value: _active,
                  onChanged: (value) => setState(() => _active = value),
                ),
            ],
          ),
        ),
      ),
      actions: [
        TextButton(
          onPressed: () => Navigator.pop(context),
          child: Text(context.businessText('Cancel')),
        ),
        FilledButton(
          onPressed: branch == null && (_place == null || _locationPending)
              ? null
              : () {
                  if (!_formKey.currentState!.validate()) return;
                  Navigator.pop(context, {
                    'name': _name.text.trim(),
                    'contactEmail': _email.text.trim().isEmpty
                        ? null
                        : _email.text.trim(),
                    if (branch == null) ...{
                      'timezone': _timezone.text.trim(),
                      ..._place!.toJson(),
                    } else
                      'active': _active,
                  });
                },
          child: Text(branch == null ? 'Create' : 'Save'),
        ),
      ],
    );
  }
}

class _HourRow extends StatefulWidget {
  const _HourRow({
    super.key,
    required this.weekday,
    required this.editable,
    required this.hour,
    required this.onValidityChanged,
    required this.onChanged,
  });

  final int weekday;
  final bool editable;
  final BranchHour? hour;
  final ValueChanged<bool> onValidityChanged;
  final ValueChanged<BranchHour?> onChanged;

  @override
  State<_HourRow> createState() => _HourRowState();
}

class _HourRowState extends State<_HourRow> {
  late final TextEditingController _opens;
  late final TextEditingController _closes;
  bool _closed = false;

  @override
  void initState() {
    super.initState();
    _closed = widget.hour == null;
    _opens = TextEditingController(
      text: _format(widget.hour?.opensMinute ?? 540),
    );
    _closes = TextEditingController(
      text: _format(widget.hour?.closesMinute ?? 1020),
    );
  }

  @override
  void didUpdateWidget(covariant _HourRow oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.hour != widget.hour) {
      _closed = widget.hour == null;
      _opens.text = _format(widget.hour?.opensMinute ?? 540);
      _closes.text = _format(widget.hour?.closesMinute ?? 1020);
    }
  }

  @override
  void dispose() {
    _opens.dispose();
    _closes.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Column(children: [
    Row(children: [

      Expanded(child: Text(context.businessText(_weekdayLabel(widget.weekday)))),
      Checkbox(
        value: !_closed,
        onChanged: !widget.editable
            ? null
            : (open) {
                setState(() => _closed = !(open ?? false));
                _notify();
              },
      ),
      if (_closed) Text(context.businessText('Closed')),
    ]),
    if (!_closed) Row(children: [
        Expanded(
          child: TextField(
            controller: _opens,
            textInputAction: TextInputAction.next,
            scrollPadding: const EdgeInsets.only(bottom: 96),
            readOnly: !widget.editable,
            decoration: InputDecoration(
            labelText: context.businessText('Opens'),
              hintText: '09:00',
              errorText: _minute(_opens.text) == null ? 'Use HH:mm' : null,
            ),
            onChanged: (_) => _notify(),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          child: TextField(
            controller: _closes,
            scrollPadding: const EdgeInsets.only(bottom: 96),
            readOnly: !widget.editable,
            decoration: InputDecoration(
            labelText: context.businessText('Closes'),
              hintText: '17:00',
              errorText: _minute(_closes.text, allowEndOfDay: true) == null
                  ? 'Use HH:mm'
                  : null,
            ),
            onChanged: (_) => _notify(),
          ),
        ),
    ]),
  ]);

  void _notify() {
    final opens = _minute(_opens.text);
    final closes = _minute(_closes.text, allowEndOfDay: true);
    if (_closed) {
      widget.onValidityChanged(true);
      widget.onChanged(null);
    } else {
      final valid = opens != null && closes != null && closes > opens;
      widget.onValidityChanged(valid);
      if (valid) widget.onChanged(BranchHour(widget.weekday, opens, closes));
      setState(() {});
    }
  }
}

class _AvailabilityDialog extends StatefulWidget {
  const _AvailabilityDialog({required this.catalogue});

  final List<MenuItem> catalogue;

  @override
  State<_AvailabilityDialog> createState() => _AvailabilityDialogState();
}

class _AvailabilityDialogState extends State<_AvailabilityDialog> {
  final _formKey = GlobalKey<FormState>();
  final _capacity = TextEditingController(text: '1');
  late String _catalogueId = widget.catalogue.first.id;
  DateTime _startsAt = DateTime.now().add(const Duration(days: 1));
  DateTime _endsAt = DateTime.now().add(const Duration(days: 1, hours: 1));

  @override
  void dispose() {
    _capacity.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: Text(context.businessText('Add availability')),
    content: Form(
      key: _formKey,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          DropdownButtonFormField<String>(
            initialValue: _catalogueId,
            decoration: const InputDecoration(labelText: 'Catalogue item'),
            items: [
              for (final item in widget.catalogue)
                DropdownMenuItem<String>(
                  value: item.id,
                  child: Text(item.name, overflow: TextOverflow.ellipsis),
                ),
            ],
            onChanged: (value) {
              if (value != null) setState(() => _catalogueId = value);
            },
          ),
          TextFormField(
            controller: _capacity,
            keyboardType: TextInputType.number,
            decoration: const InputDecoration(labelText: 'Capacity'),
            validator: (value) {
              final parsed = int.tryParse(value ?? '');
              return parsed == null || parsed <= 0
                  ? 'Enter a positive capacity.'
                  : null;
            },
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(context.businessText('Starts')),
            subtitle: Text(_dateLabel(_startsAt)),
            onTap: () => _pick(true),
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: Text(context.businessText('Ends')),
            subtitle: Text(_dateLabel(_endsAt)),
            onTap: () => _pick(false),
          ),
        ],
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: Text(context.businessText('Cancel')),
      ),
      FilledButton(
        onPressed: () {
          if (!_formKey.currentState!.validate() ||
              !_endsAt.isAfter(_startsAt)) {
            return;
          }
          Navigator.pop(context, {
            'catalogueId': _catalogueId,
            'startsAt': _startsAt.toUtc().toIso8601String(),
            'endsAt': _endsAt.toUtc().toIso8601String(),
            'capacity': int.parse(_capacity.text),
          });
        },
        child: Text(context.businessText('Create')),
      ),
    ],
  );

  Future<void> _pick(bool start) async {
    final current = start ? _startsAt : _endsAt;
    final date = await showDatePicker(
      context: context,
      initialDate: current,
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 365)),
    );
    if (!mounted || date == null) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(current),
    );
    if (!mounted || time == null) return;
    final value = DateTime(
      date.year,
      date.month,
      date.day,
      time.hour,
      time.minute,
    );
    setState(() {
      if (start) {
        _startsAt = value;
        if (!_endsAt.isAfter(value)) {
          _endsAt = value.add(const Duration(hours: 1));
        }
      } else {
        _endsAt = value;
      }
    });
  }
}

String _weekdayLabel(int weekday) => const [
  'Sunday',
  'Monday',
  'Tuesday',
  'Wednesday',
  'Thursday',
  'Friday',
  'Saturday',
][weekday];

int? _minute(String value, {bool allowEndOfDay = false}) {
  if (allowEndOfDay && value.trim() == '24:00') return 1440;
  final match = RegExp(r'^([0-1]\d|2[0-3]):([0-5]\d)$')
      .firstMatch(value.trim());
  if (match == null) return null;
  return int.parse(match[1]!) * 60 + int.parse(match[2]!);
}

String _format(int minutes) =>
    '${(minutes ~/ 60).toString().padLeft(2, '0')}:${(minutes % 60).toString().padLeft(2, '0')}';

String _dateLabel(DateTime value) =>
    '${value.year}-${value.month.toString().padLeft(2, '0')}-${value.day.toString().padLeft(2, '0')} '
    '${_timeLabel(value)}';

String _timeLabel(DateTime value) =>
    '${value.hour.toString().padLeft(2, '0')}:${value.minute.toString().padLeft(2, '0')}';

class _InfoNotice extends StatelessWidget {
  const _InfoNotice({
    required this.icon,
    required this.title,
    required this.message,
  });

  final IconData icon;
  final String title;
  final String message;

  @override
  Widget build(BuildContext context) => Panel(
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Icon(icon),
        const SizedBox(width: 12),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(title, style: Theme.of(context).textTheme.titleSmall),
              const SizedBox(height: 4),
              Text(message),
            ],
          ),
        ),
      ],
    ),
  );
}

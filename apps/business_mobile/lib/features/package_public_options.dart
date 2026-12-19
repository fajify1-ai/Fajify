import 'package:flutter/material.dart';

import '../core/business_api.dart';
import '../core/business_controller.dart';
import '../shared/business_ui.dart';
import 'merchant_inbox.dart';

class PackagePublicOptions extends StatefulWidget {
  const PackagePublicOptions({
    super.key,
    required this.controller,
    required this.itemId,
  });
  final BusinessController controller;
  final String itemId;

  @override
  State<PackagePublicOptions> createState() => _PackagePublicOptionsState();
}

class _PackagePublicOptionsState extends State<PackagePublicOptions> {
  final _form = GlobalKey<FormState>();
  late final _business = widget.controller.businessId;
  late final _branch = widget.controller.selectedBranchId!;
  late final _subject = widget.controller.account?.subject;
  final _min = TextEditingController();
  final _max = TextEditingController();
  final _addons = <String, TextEditingController>{};
  String _pricing = 'per_group';
  String? _status;
  bool _loading = true;
  bool _loaded = false;
  bool _saving = false;

  List<String> get _path => [
    'businesses',
    _business,
    'branches',
    _branch,
    'packages',
    widget.itemId,
    'public-options',
  ];

  bool get _current {
    final c = widget.controller;
    return mounted &&
        c.canManageBusiness &&
        c.businessId == _business &&
        c.selectedBranchId == _branch &&
        c.account?.subject == _subject;
  }

  @override
  void initState() {
    super.initState();
    _load();
  }

  @override
  void dispose() {
    _min.dispose();
    _max.dispose();
    for (final field in _addons.values) {
      field.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _status = null;
    });
    try {
      final data = journeyData(await merchantApi(widget.controller).get(_path));
      if (!_current) return;
      final pricing = data['pricingModel'];
      final min = data['minGuests'];
      final max = data['maxGuests'];
      final rows = data['addOns'];
      if (!['per_group', 'per_guest'].contains(pricing) ||
          min is! int ||
          max is! int ||
          rows is! List ||
          rows.any(
            (row) =>
                row is! Map ||
                row['catalogueId'] is! String ||
                row['maxQuantity'] is! int,
          )) {
        throw const FormatException('Unexpected package options');
      }
      _pricing = pricing as String;
      _min.text = '$min';
      _max.text = '$max';
      for (final row in rows.cast<Map>()) {
        _addons
                .putIfAbsent(
                  row['catalogueId'] as String,
                  TextEditingController.new,
                )
                .text =
            '${row['maxQuantity']}';
      }
      _loaded = true;
    } on Exception {
      if (_current) _status = 'Could not load package options.';
    } finally {
      if (_current) setState(() => _loading = false);
    }
  }

  int? _quantity(String? value) => int.tryParse(value?.trim() ?? '');

  String? _validateQuantity(String? value, int minimum) {
    final n = _quantity(value);
    return n == null || n < minimum || n > 10000
        ? 'Enter $minimum–10,000'
        : null;
  }

  Future<void> _save() async {
    if (!_current || _saving || !_form.currentState!.validate()) return;
    final min = _quantity(_min.text)!;
    final max = _quantity(_max.text)!;
    final addons = [
      for (final entry in _addons.entries)
        if ((_quantity(entry.value.text) ?? 0) > 0)
          {
            'catalogueId': entry.key,
            'maxQuantity': _quantity(entry.value.text)!,
          },
    ];
    if (max < min || addons.length > 20) {
      setState(
        () => _status = max < min
            ? 'Maximum guests must be at least the minimum.'
            : 'Choose up to 20 optional add-ons.',
      );
      return;
    }
    setState(() {
      _saving = true;
      _status = null;
    });
    try {
      await merchantApi(widget.controller).put(_path, {
        'pricingModel': _pricing,
        'minGuests': min,
        'maxGuests': max,
        'addOns': addons,
      });
      if (_current) _status = 'Public package options saved.';
    } on BusinessApiFailure catch (error) {
      if (_current) _status = error.message;
    } on Exception {
      if (_current) _status = 'Could not save package options.';
    } finally {
      if (_current) setState(() => _saving = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final candidates = {
      for (final item in widget.controller.data.menu)
        if (item.id != widget.itemId &&
            item.active &&
            ['product', 'service'].contains(item.kind))
          item.id: item.name,
      for (final id in _addons.keys)
        if (!widget.controller.data.menu.any(
          (item) =>
              item.id == id &&
              item.active &&
              ['product', 'service'].contains(item.kind),
        ))
          id: 'Unavailable add-on',
    };
    Widget field(
      String label,
      TextEditingController controller, {
      int minimum = 1,
    }) => Padding(
      padding: const EdgeInsets.only(top: 10),
      child: TextFormField(
        controller: controller,
        enabled: !_saving,
        keyboardType: TextInputType.number,
        decoration: InputDecoration(labelText: label),
        validator: (value) => _validateQuantity(value, minimum),
      ),
    );
    return Panel(
      child: Form(
        key: _form,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Text('Public package options'),
            if (_loading)
              const LinearProgressIndicator()
            else if (!_loaded)
              OutlinedButton(onPressed: _load, child: const Text('Retry'))
            else ...[
              DropdownButtonFormField<String>(
                initialValue: _pricing,
                decoration: const InputDecoration(labelText: 'Pricing model'),
                items: const [
                  DropdownMenuItem(
                    value: 'per_group',
                    child: Text('Per group'),
                  ),
                  DropdownMenuItem(
                    value: 'per_guest',
                    child: Text('Per guest'),
                  ),
                ],
                onChanged: _saving
                    ? null
                    : (value) => setState(() => _pricing = value!),
              ),
              field('Minimum guests', _min),
              field('Maximum guests', _max),
              const SizedBox(height: 12),
              const Text('Optional add-ons'),
              const Text(
                'Enter zero to exclude an add-on. Add-ons appear in quotes and are separate from paid bookings.',
              ),
              for (final entry in candidates.entries)
                field(
                  entry.value,
                  _addons.putIfAbsent(
                    entry.key,
                    () => TextEditingController(text: '0'),
                  ),
                  minimum: 0,
                ),
              const SizedBox(height: 12),
              FilledButton(
                onPressed: _saving ? null : _save,
                child: Text(_saving ? 'Saving…' : 'Save package options'),
              ),
            ],
            if (_status case final message?)
              Semantics(liveRegion: true, child: Text(message)),
          ],
        ),
      ),
    );
  }
}

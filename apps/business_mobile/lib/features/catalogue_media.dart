import 'package:flutter/material.dart';

import '../core/business_api.dart';
import '../core/business_controller.dart';
import '../shared/business_ui.dart';
import 'merchant_inbox.dart';

class CatalogueMedia extends StatefulWidget {
  const CatalogueMedia({
    super.key,
    required this.controller,
    required this.itemId,
  });
  final BusinessController controller;
  final String itemId;

  @override
  State<CatalogueMedia> createState() => _CatalogueMediaState();
}

class _CatalogueMediaState extends State<CatalogueMedia> {
  final _form = GlobalKey<FormState>();
  late final _business = widget.controller.businessId;
  late final _branch = widget.controller.selectedBranchId!;
  late final _subject = widget.controller.account?.subject;
  final _images = <(TextEditingController, TextEditingController)>[];
  bool _loading = true;
  bool _loaded = false;
  bool _saving = false;
  String? _status;

  List<String> get _branchPath => [
    'businesses',
    _business,
    'branches',
    _branch,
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
    for (final (url, alt) in _images) {
      url.dispose();
      alt.dispose();
    }
    super.dispose();
  }

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _status = null;
    });
    try {
      final data = journeyData(
        await merchantApi(
          widget.controller,
        ).get([..._branchPath, 'catalogue', widget.itemId, 'media']),
      );
      if (!_current) return;
      final items = data['items'];
      if (items is! List ||
          items.any(
            (row) =>
                row is! Map || row['url'] is! String || row['alt'] is! String,
          )) {
        throw const FormatException('Invalid catalogue media');
      }
      _images.addAll(
        items.cast<Map>().map(
          (item) => (
            TextEditingController(text: item['url'] as String),
            TextEditingController(text: item['alt'] as String),
          ),
        ),
      );
      _loaded = true;
    } on Exception {
      if (_current) _status = 'Could not load catalogue media.';
    } finally {
      if (_current) setState(() => _loading = false);
    }
  }

  String? _checkUrl(String? value) {
    final uri = Uri.tryParse(value?.trim() ?? '');
    return uri == null ||
            uri.scheme != 'https' ||
            uri.host.isEmpty ||
            uri.userInfo.isNotEmpty ||
            uri.hasFragment
        ? 'Enter a public HTTPS image URL.'
        : null;
  }

  Future<void> _save() async {
    if (!_current || _saving || !_form.currentState!.validate()) return;
    setState(() {
      _saving = true;
      _status = null;
    });
    try {
      await merchantApi(widget.controller).put(
        [..._branchPath, 'public-media'],
        {
          'catalogueId': widget.itemId,
          'items': [
            for (final (url, alt) in _images)
              {'url': url.text.trim(), 'alt': alt.text.trim()},
          ],
        },
      );
      if (_current) _status = 'Catalogue media saved.';
    } on BusinessApiFailure catch (error) {
      if (_current) _status = error.message;
    } on Exception {
      if (_current) _status = 'Could not save catalogue media.';
    } finally {
      if (_current) setState(() => _saving = false);
    }
  }

  void _remove(int index) {
    final (url, alt) = _images[index];
    setState(() => _images.removeAt(index));
    WidgetsBinding.instance.addPostFrameCallback((_) {
      url.dispose();
      alt.dispose();
    });
  }

  @override
  Widget build(BuildContext context) => Panel(
    child: Form(
      key: _form,
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          const Text('Public catalogue media'),
          if (_loading)
            const LinearProgressIndicator()
          else if (!_loaded)
            OutlinedButton(onPressed: _load, child: const Text('Retry'))
          else ...[
            const Text(
              'Use approved public image hosts. Saving replaces the complete image list.',
            ),
            for (final (index, (url, alt)) in _images.indexed)
              Column(
                key: ObjectKey(url),
                children: [
                  TextFormField(
                    controller: url,
                    enabled: !_saving,
                    maxLength: 2048,
                    keyboardType: TextInputType.url,
                    decoration: const InputDecoration(
                      labelText: 'Public image URL',
                      counterText: '',
                    ),
                    validator: _checkUrl,
                  ),
                  TextFormField(
                    controller: alt,
                    enabled: !_saving,
                    maxLength: 160,
                    decoration: const InputDecoration(
                      labelText: 'Image description',
                      counterText: '',
                    ),
                    validator: (value) => value?.trim().isNotEmpty == true
                        ? null
                        : 'Enter a description.',
                  ),
                  TextButton(
                    onPressed: _saving ? null : () => _remove(index),
                    child: const Text('Remove image'),
                  ),
                ],
              ),
            OutlinedButton(
              onPressed: _saving || _images.length >= 20
                  ? null
                  : () => setState(
                      () => _images.add((
                        TextEditingController(),
                        TextEditingController(),
                      )),
                    ),
              child: const Text('Add image'),
            ),
            FilledButton(
              onPressed: _saving ? null : _save,
              child: const Text('Save public media'),
            ),
          ],
          if (_status case final message?)
            Semantics(liveRegion: true, child: Text(message)),
        ],
      ),
    ),
  );
}

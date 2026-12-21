import '../shared/business_language.dart';
import 'dart:async';
import 'dart:convert';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';

import '../core/business_api.dart';
import '../core/business_controller.dart';
import '../shared/business_ui.dart';
import 'business_location_picker.dart';

const _onboarding = ['business', 'onboarding'];
const _draftPath = [..._onboarding, 'draft', 'current'];
const _kycPath = [..._onboarding, 'account', 'kyc'];
const _categories = {
  'restaurant': 'Restaurant / Bar',
  'hotel': 'Hotel / Resort',
  'venue': 'Event Venue',
  'spa': 'Spa & Wellness',
  'cinema': 'Cinema & Entertainment',
  'retail': 'Retail / Shop',
  'park': 'Park / Outdoor',
  'other': 'Other',
};
const _services = {
  'reservations': 'Table / Seat Reservations',
  'ordering': 'In-venue Ordering',
  'tickets': 'Event Tickets',
  'delivery': 'Delivery & Takeout',
  'transport': 'Customer Transport',
  'loyalty': 'Loyalty & Rewards',
  'packages': 'Curated Date Packages',
  'gifting': 'Gifting & Add-ons',
};
const _scales = {
  'solo': 'Solo / Micro',
  'small': 'Small',
  'medium': 'Medium',
  'enterprise': 'Enterprise',
};
const _documents = {
  'business_registration': 'Corporate Registration (CAC)',
  'business_nin': 'National ID (NIN)',
  'business_passport': 'International Passport',
  'business_drivers_license': "Driver's License",
};
const _steps = [
  'Business type',
  'Services',
  'Business size',
  'Contact details',
  'Business details',
  'Business verification',
  'Branch location',
  'Review your application',
];

class BusinessOnboardingPage extends StatefulWidget {
  const BusinessOnboardingPage({
    super.key,
    required this.controller,
    this.additionalBusiness = false,
    this.correctionId,
  });
  final BusinessController controller;
  final bool additionalBusiness;
  final String? correctionId;

  @override
  State<BusinessOnboardingPage> createState() => _BusinessOnboardingPageState();
}

class _BusinessOnboardingPageState extends State<BusinessOnboardingPage>
    with WidgetsBindingObserver {
  final _picker = ImagePicker();
  final _fields = <String, dynamic>{};
  late final BusinessApiClient _api;
  Future<void> _queue = Future.value();
  Timer? _timer;
  int _revision = 0;
  int _step = 1;
  String _businessName = '';
  String _saved = '';
  bool _locationPending = false;
  bool _manualAddress = false;
  String _kyc = '';
  String? _applicationId;
  String? _error;
  XFile? _document;
  List<XFile> _photos = [];
  bool _loading = true;
  bool _loaded = false;
  bool _busy = false;

  @override
  void initState() {
    super.initState();
    _api = (widget.controller.repository as BusinessApiRepository).api;
    WidgetsBinding.instance.addObserver(this);
    unawaited(_load());
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.inactive && _loaded && _hasKyc && !_busy) {
      unawaited(_saveCurrent());
    }
  }

  @override
  void dispose() {
    _timer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  bool get _hasKyc => _kyc == 'pending' || _kyc == 'verified';
  String _field(String name) => _fields[name]?.toString() ?? '';
  List<String> get _selectedServices =>
      List<String>.from(_fields['services'] as List? ?? []);

  Map<String, dynamic> _map(Object? value) =>
      (value as Map).cast<String, dynamic>();
  Map<String, dynamic> _data(Object? value) => _map(_map(value)['data']);

  List<String> get _activeDraftPath => widget.correctionId == null
      ? _draftPath
      : [..._onboarding, widget.correctionId!, 'correction-draft'];

  Future<void> _load() async {
    setState(() {
      _loading = true;
      _loaded = false;
      _error = null;
    });
    try {
      final values = await Future.wait([
        _api.get(_kycPath),
        if (widget.additionalBusiness && widget.correctionId == null)
          _api.getPage(_activeDraftPath, {'newBusiness': 'true'})
        else
          _api.get(_activeDraftPath),
      ]);
      final draft = _data(values[1]);
      final saved = _map(draft['data']);
      if (!mounted) return;
      _kyc = _data(values[0])['status'] as String;
      _revision = draft['revision'] as int;
      _businessName = saved['businessName'] as String;
      final step = _revision == 0 ? 1 : saved['step'];
      if (step is! int || step < 1 || step > _steps.length) {
        throw const FormatException('Invalid onboarding step.');
      }
      _step = step;
      _fields
        ..clear()
        ..addAll(_map(jsonDecode(saved['fields'] as String? ?? '{}')));
      _manualAddress =
          !_fields.containsKey('latitude') &&
          [
            'bizAddr',
            'city',
            'lga',
            'landmark',
          ].any((key) => _field(key).isNotEmpty);
      _saved = jsonEncode(_draft(_step));
      _loaded = true;
    } catch (error) {
      if (mounted) {
        _error = error is BusinessApiFailure
            ? error.message
            : 'Unable to open your business application. Try again.';
      }
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Map<String, Object> _draft(int step) => {
    'step': step,
    'businessName': _businessName,
    'fields': jsonEncode({'regNum': '', 'landmark': '', ..._fields}),
  };

  Future<void> _save(int step) {
    _timer?.cancel();
    final draft = _draft(step);
    final encoded = jsonEncode(draft);
    final operation = _queue.then((_) async {
      if (encoded == _saved) return;
      final result = _data(
        await _api.put(_activeDraftPath, {...draft, 'revision': _revision}),
      );
      _revision = result['revision'] as int;
      _saved = encoded;
    });
    _queue = operation.catchError((Object _) {});
    return operation;
  }

  Future<void> _saveCurrent() async {
    try {
      await _save(_step);
    } catch (error) {
      if (mounted) {
        setState(
          () => _error = error is BusinessApiFailure
              ? error.message
              : 'Unable to save your business application. Try again.',
        );
      }
    }
  }

  void _changed() {
    _timer?.cancel();
    _timer = Timer(const Duration(milliseconds: 650), _saveCurrent);
  }

  Future<void> _run(Future<void> Function() action) async {
    if (_busy) return;
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      await action();
    } catch (error) {
      if (mounted) {
        setState(
          () => _error = switch (error) {
            BusinessApiFailure(:final message) => message,
            FormatException(:final message, source: null) => message,
            _ => 'Unable to complete this step. Try again.',
          },
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _verifyAccount() => _run(() async {
    final file = await FilePicker.pickFile(
      type: FileType.custom,
      allowedExtensions: const ['jpg', 'jpeg', 'png', 'pdf'],
    );
    if (file == null || !mounted) return;
    final payload = await verificationImage(file.xFile, allowPdf: true);
    if (!mounted) return;
    final result = _data(await _api.post([..._kycPath, 'documents'], payload));
    if (mounted) setState(() => _kyc = result['status'] as String);
  });

  bool _valid(int step) => switch (step) {
    1 => _categories.containsKey(_field('category')),
    2 => _selectedServices.isNotEmpty,
    3 => _scales.containsKey(_field('scale')),
    4 =>
      _field('fullName').trim().length >= 2 &&
          RegExp(
            r'^[^\s@]+@[^\s@]+\.[^\s@]+$',
          ).hasMatch(_field('email').trim()) &&
          RegExp(
            r'^(?:0[1-9]\d{9}|\+234[1-9]\d{9}|\+(?!234)[1-9]\d{7,14})$',
          ).hasMatch(_field('phone').replaceAll(RegExp(r'[\s()-]'), '')),
    5 => _businessName.trim().length >= 2,
    6 =>
      widget.correctionId != null
          ? _document == null || _documents.containsKey(_field('idType'))
          : _documents.containsKey(_field('idType')) &&
                _document != null &&
                _photos.isNotEmpty,
    7 =>
      !_locationPending &&
          _field('bizAddr').trim().isNotEmpty &&
          _field('city').trim().isNotEmpty &&
          _field('lga').trim().isNotEmpty &&
          (_manualAddress ||
              (_fields.containsKey('latitude') &&
                  _fields.containsKey('longitude'))),
    _ => true,
  };

  Future<void> _goToStep(int step) async {
    FocusScope.of(context).unfocus();
    await _save(step);
    if (mounted) setState(() => _step = step);
  }

  Future<void> _submit() => _run(() async {
    for (var step = 1; step < _steps.length; step++) {
      if (!_valid(step)) {
        await _goToStep(step);
        throw const FormatException('Complete this step before submitting.');
      }
    }
    final payloads = await Future.wait([
      if (_document case final document?)
        verificationImage(document, allowPdf: true, type: _field('idType')),
      for (final photo in _photos)
        verificationImage(photo, type: 'business_photo'),
    ]);
    if (_document != null &&
        payloads
            .skip(1)
            .any((photo) => photo['base64'] == payloads.first['base64'])) {
      throw const FormatException(
        'Choose a business photo separate from your verification document.',
      );
    }
    await _save(_step);
    _applicationId ??=
        widget.correctionId ??
        _map(
              await _api.post(_onboarding, {
                'displayName': _businessName.trim(),
                'draftRevision': _revision,
              }),
            )['id']
            as String;
    for (final payload in payloads) {
      await _api.post([
        ..._onboarding,
        _applicationId!,
        'verification-documents',
      ], payload);
    }
    if (widget.correctionId case final application?) {
      final result = await _api.post(
        [..._onboarding, application, 'resubmit'],
        {if (_revision > 0) 'draftRevision': _revision},
      );
      if (result is! Map ||
          result['id'] != application ||
          result['status'] != 'pending') {
        throw const FormatException('Could not confirm resubmission.');
      }
    }
    await widget.controller.refreshWorkspace(preferredBusiness: _applicationId);
    if (mounted && widget.controller.hasBusinessScope) {
      context.go(widget.correctionId == null ? '/dashboard' : '/notifications');
    }
  });

  Widget _choice(String key, String label, Map<String, String> values) =>
      DropdownButtonFormField<String>(
        initialValue: values.containsKey(_field(key)) ? _field(key) : null,
        isExpanded: true,
        decoration: InputDecoration(labelText: context.businessText(label)),
        items: values.entries
            .map(
              (item) =>
                  DropdownMenuItem(value: item.key, child: Text(context.businessText(item.value), overflow: TextOverflow.ellipsis)),
            )
            .toList(),
        onChanged: _busy
            ? null
            : (value) {
                setState(() => _fields[key] = value ?? '');
                _changed();
              },
      );

  Widget _input(String key, String name, {int limit = 120}) => TextFormField(
    key: ValueKey(key),
    initialValue: switch (key) {
      'businessName' => _businessName,
      _ => _field(key),
    },
    decoration: InputDecoration(labelText: context.businessText(name)),
    scrollPadding: const EdgeInsets.only(bottom: 96),
    keyboardType: switch (key) {
      'email' => TextInputType.emailAddress,
      'phone' => TextInputType.phone,
      'bizAddr' => TextInputType.streetAddress,
      _ => TextInputType.text,
    },
    maxLength: limit,
    readOnly: _busy,
    onChanged: (value) {
      switch (key) {
        case 'businessName':
          _businessName = value;
        default:
          _fields[key] = value;
      }
      _changed();
    },
  );

  List<Widget> _stepFields() => switch (_step) {
    1 => [_choice('category', 'Business type', _categories)],
    2 => [
      for (final item in _services.entries)
        CheckboxListTile(
          title: Text(context.businessText(item.value)),
          value: _selectedServices.contains(item.key),
          onChanged: _busy
              ? null
              : (selected) {
                  final next = _selectedServices.toSet();
                  if (selected == true) {
                    next.add(item.key);
                  } else {
                    next.remove(item.key);
                  }
                  setState(() => _fields['services'] = next.toList());
                  _changed();
                },
        ),
    ],
    3 => [_choice('scale', 'Business size', _scales)],
    4 => [
      _input('fullName', 'Full name'),
      _input('email', 'Email address', limit: 254),
      _input('phone', 'Phone number', limit: 30),
    ],
    5 => [
      _input('businessName', 'Business name'),
      _input('regNum', 'Registration number (optional)'),
    ],
    6 => [
      if (widget.correctionId != null)
        const Text(
          'Existing evidence stays on file. Add updated evidence if the review note asks for it.',
        ),
      _choice('idType', 'Document type', _documents),
      OutlinedButton(
        onPressed: _busy
            ? null
            : () => _run(() async {
                final next = await FilePicker.pickFile(
                  type: FileType.custom,
                  allowedExtensions: const ['jpg', 'jpeg', 'png', 'pdf'],
                );
                if (next != null && mounted) {
                  setState(() => _document = next.xFile);
                }
              }),
        child: Text(_document?.name ?? context.businessText('Choose an image or PDF')),
      ),
      OutlinedButton(
        onPressed: _busy
            ? null
            : () => _run(() async {
                final next = await _picker.pickMultiImage(limit: 5);
                if (next.length > 5) {
                  throw const FormatException(
                    'Choose up to five business photos.',
                  );
                }
                if (next.isNotEmpty && mounted) setState(() => _photos = next);
              }),
        child: Text(
          _photos.isEmpty
              ? context.businessText('Choose business photos')
              : '${_photos.length} business photos selected',
        ),
      ),
    ],
    7 => [
      OutlinedButton(
        onPressed: _busy
            ? null
            : () {
                setState(() {
                  _manualAddress = !_manualAddress;
                  _locationPending = false;
                  _fields.remove('latitude');
                  _fields.remove('longitude');
                });
                _changed();
              },
        child: Text(
            context.businessText(_manualAddress ? 'Use location search' : 'Enter address manually'),
        ),
      ),
      if (_manualAddress) ...[
        const Text(
          'You can submit without a map pin. Add a pin later to help customers find you nearby.',
        ),
        _input('bizAddr', 'Business address', limit: 1000),
        _input('city', 'City'),
        _input('lga', 'LGA / Area'),
        _input('landmark', 'Closest landmark (optional)', limit: 300),
      ] else
        BusinessLocationPicker(
          api: _api,
          enabled: !_busy,
          confirmedAddress: _fields.containsKey('latitude')
              ? _field('bizAddr')
              : null,
          onPending: (pending) => setState(() => _locationPending = pending),
          onConfirm: (place) {
            setState(
              () => _fields.addAll({
                'bizAddr': place.address,
                'city': place.city,
                'lga': place.area,
                'landmark': '',
                'latitude': place.latitude,
                'longitude': place.longitude,
              }),
            );
            _changed();
          },
        ),
    ],
    _ => [
      for (final entry in {
            1: context.businessText(_categories[_field('category')] ?? ''),
            2: _selectedServices.map((id) => context.businessText(_services[id] ?? id)).join(', '),
            3: context.businessText(_scales[_field('scale')] ?? ''),
        4: [_field('fullName'), _field('email'), _field('phone')].join(' · '),
        5: [_businessName, _field('bizAddr')].join(' · '),
        6:
            _document?.name ??
            'Select your verification files before submitting',
        7: [_field('city'), _field('lga')].join(' · '),
      }.entries)
        ListTile(
            title: Text(context.businessText(_steps[entry.key - 1])),
          subtitle: Text(entry.value),
          trailing: TextButton(
            onPressed: _busy ? null : () => _run(() => _goToStep(entry.key)),
            child: Text(context.businessText('Edit')),
          ),
        ),
    ],
  };

  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: PageBody(
        title: widget.correctionId == null
            ? 'Set up your business'
            : 'Correct business application',
        subtitle: !_loaded || !_hasKyc
            ? 'Verify your identity to start your business application.'
                : "${context.businessText('Step {step} of 8').replaceAll('{step}', '$_step')} · ${context.businessText(_steps[_step - 1])}",
        children: [
          if (_loading) const LinearProgressIndicator(),
          if (!_loading && !_loaded)
            FilledButton(onPressed: _load, child: Text(context.businessText('Try again'))),
          if (_loaded && !_hasKyc)
            FilledButton(
              onPressed: _busy ? null : _verifyAccount,
              child: Text(context.businessText('Upload government-issued ID')),
            ),
          if (_loaded && _hasKyc) ...[
            LinearProgressIndicator(value: _step / _steps.length),
            Column(
              key: ValueKey(_step),
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: _stepFields(),
            ),
            FilledButton(
              onPressed: _busy
                  ? null
                  : _step == 8
                  ? _submit
                  : () => _run(() async {
                      if (!_valid(_step)) {
                        throw const FormatException(
                          'Complete this step before continuing.',
                        );
                      }
                      await _goToStep(_step + 1);
                    }),
              child: Text(
                  context.businessText(_busy
                    ? 'Please wait…'
                    : _step == 8
                    ? (widget.correctionId == null
                          ? 'Submit application'
                          : 'Resubmit for review')
                      : 'Continue'),
              ),
            ),
            if (_step > 1)
              OutlinedButton(
                onPressed: _busy
                    ? null
                    : () => _run(() => _goToStep(_step - 1)),
                child: Text(context.businessText('Back')),
              ),
          ],
          if (_error != null)
            Text(
              context.businessText(_error!),
              style: TextStyle(color: Theme.of(context).colorScheme.error),
            ),
          if (widget.additionalBusiness || widget.correctionId != null)
            TextButton(
              onPressed: _busy
                  ? null
                  : () => context.go('/profile?section=business'),
              child: Text(context.businessText('Back to business settings')),
            ),
          if (widget.controller.needsBusinessSetup)
            TextButton(
              onPressed: _busy ? null : () => context.go('/notifications'),
              child: Text(context.businessText('Notifications')),
            ),
          TextButton(
            onPressed: _busy
                ? null
                : () => _run(() async {
                    try {
                      if (_loaded && _hasKyc) await _save(_step);
                    } finally {
                      await widget.controller.logout();
                    }
                  }),
            child: Text(context.businessText('Sign out')),
          ),
        ],
      ),
    ),
  );
}

const verificationFileLimit = 5 * 1024 * 1024;

Future<Map<String, String>> verificationImage(
  XFile file, {
  String? type,
  bool allowPdf = false,
  bool video = false,
}) async {
  if (await file.length() > verificationFileLimit) {
    throw const FormatException('Choose a file up to 5 MB.');
  }
  final bytes = await file.readAsBytes();
  if (bytes.length > verificationFileLimit) {
    throw const FormatException('Choose a file up to 5 MB.');
  }
  bool matches(List<int> signature, [int offset = 0]) {
    if (bytes.length < offset + signature.length) return false;
    for (var i = 0; i < signature.length; i++) {
      if (bytes[offset + i] != signature[i]) return false;
    }
    return true;
  }

  final mime = switch (bytes.length) {
    < 8 => null,
    >= 12 when video && matches(const [102, 116, 121, 112], 4) => 'video/mp4',
    _ when video && matches(const [26, 69, 223, 163]) => 'video/webm',
    _ when !video && matches(const [137, 80, 78, 71, 13, 10, 26, 10]) =>
      'image/png',
    _ when !video && matches(const [255, 216, 255]) => 'image/jpeg',
    _ when allowPdf && matches(const [37, 80, 68, 70, 45]) => 'application/pdf',
    _ => null,
  };
  if (mime == null) {
    throw FormatException(
      video
          ? 'Choose an MP4 or WebM video.'
          : allowPdf
          ? 'Choose a JPEG, PNG or PDF file.'
          : 'Choose a JPEG or PNG image.',
    );
  }
  final name = file.name.replaceAll(RegExp(r'[^a-zA-Z0-9_ .()-]'), '_').trim();
  return {
    'name': name.isEmpty
        ? 'Verification file'
        : name.substring(0, name.length.clamp(0, 120)),
    'mime': mime,
    'base64': base64Encode(bytes),
    if (type != null) 'documentType': type,
  };
}

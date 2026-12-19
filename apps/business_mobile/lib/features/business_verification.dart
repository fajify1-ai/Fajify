import 'dart:convert';

import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../core/business_api.dart';
import 'business_onboarding.dart' show verificationFileLimit, verificationImage;

import '../core/business_controller.dart';
import '../shared/business_ui.dart';
import 'merchant_inbox.dart';

class BusinessVerification extends StatefulWidget {
  const BusinessVerification({
    super.key,
    required this.controller,
    required this.back,
  });
  final BusinessController controller;
  final Widget back;

  @override
  State<BusinessVerification> createState() => _BusinessVerificationState();
}

class _BusinessVerificationState extends State<BusinessVerification> {
  late final _business = widget.controller.businessId;
  late Future<(DataRowMap, List<DataRowMap>)> _details = _load();

  late final _subject = widget.controller.account?.subject;
  bool _busy = false;
  String? _message;

  bool get _current =>
      mounted &&
      widget.controller.isBusinessOwner &&
      widget.controller.businessId == _business &&
      widget.controller.account?.subject == _subject;

  Future<void> _upload() async {
    if (!_current || _busy) return;
    const types = {
      'business_registration': 'CAC or registration document',
      'business_nin': 'National ID (NIN)',
      'business_passport': 'Passport',
      'business_drivers_license': 'Driver’s license',
      'business_photo': 'Business photo',
      'business_video': 'Business video',
      'business_document': 'Other business document',
    };
    final type = await showDialog<String>(
      context: context,
      builder: (dialog) => SimpleDialog(
        title: const Text('Choose evidence type'),
        children: [
          for (final entry in types.entries)
            SimpleDialogOption(
              onPressed: () => Navigator.pop(dialog, entry.key),
              child: Text(entry.value),
            ),
        ],
      ),
    );
    if (type == null || !_current || _busy) return;
    await _change(() async {
      final video = type == 'business_video';
      final allowPdf = !video && type != 'business_photo';
      final file = await FilePicker.pickFile(
        type: FileType.custom,
        allowedExtensions: video
            ? const ['mp4', 'webm']
            : ['jpg', 'jpeg', 'png', if (allowPdf) 'pdf'],
      );
      if (file == null || !_current) return null;
      final payload = await verificationImage(
        file.xFile,
        type: type,
        allowPdf: allowPdf,
        video: video,
      );
      if (!_current) return null;
      await merchantApi(widget.controller).post([
        'business',
        'onboarding',
        _business,
        'verification-documents',
      ], payload);
      return 'Evidence uploaded.';
    });
  }

  Future<void> _download(String id) async {
    if (!_current || _busy) return;
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final payload = journeyData(
        await merchantApi(widget.controller).get([
          'business',
          'onboarding',
          _business,
          'verification-documents',
          id,
        ]),
      );
      final encoded = payload['base64'];
      final name = payload['name'];
      final mime = payload['mime'];
      if (!_current) return;
      if (payload['id'] != id ||
          encoded is! String ||
          encoded.length > ((verificationFileLimit + 2) ~/ 3) * 4 ||
          name is! String ||
          mime is! String) {
        throw const FormatException('Invalid document response');
      }
      final bytes = base64Decode(encoded);
      if (bytes.isEmpty || bytes.length > verificationFileLimit) {
        throw const FormatException('Invalid document size');
      }
      var safeName = name.replaceAll(RegExp(r'[^a-zA-Z0-9_. ()-]'), '_');
      safeName = safeName.replaceFirst(RegExp(r'^[. ]+'), '');
      await FilePicker.saveFile(
        fileName: safeName.isEmpty ? 'Verification document' : safeName,
        bytes: bytes,
        mimeType: mime,
      );
    } on Exception {
      if (_current) _message = 'Could not save the verification document.';
    } finally {
      if (_current) setState(() => _busy = false);
    }
  }

  Future<void> _resubmit() async {
    if (!_current || _busy) return;
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Resubmit for review?'),
        content: const Text(
          'This sends the application and evidence currently on file for review.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(dialog, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(dialog, true),
            child: const Text('Resubmit'),
          ),
        ],
      ),
    );
    if (confirmed != true || !_current || _busy) return;
    await _change(() async {
      final result = await merchantApi(widget.controller).post([
        'business',
        'onboarding',
        _business,
        'resubmit',
      ], <String, Object>{});
      if (result is! Map ||
          result['id'] != _business ||
          result['status'] != 'pending') {
        throw const FormatException('Could not confirm resubmission.');
      }
      if (_current) {
        await widget.controller.refreshWorkspace(preferredBusiness: _business);
      }
      return 'Application resubmitted for review.';
    });
  }

  Future<void> _change(Future<String?> Function() action) async {
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final message = await action();
      if (_current && message != null) {
        _message = message;
        _details = _load();
      }
    } on BusinessApiFailure catch (error) {
      if (_current) _message = error.message;
    } on FormatException catch (error) {
      if (_current) _message = error.message;
    } on Exception {
      if (_current) _message = 'Could not update business verification.';
    } finally {
      if (_current) setState(() => _busy = false);
    }
  }

  Future<(DataRowMap, List<DataRowMap>)> _load() async {
    final c = widget.controller;
    final api = merchantApi(c);
    final path = ['business', 'onboarding', _business];
    final values = await Future.wait([
      api.get([...path, 'workspace']),
      if (c.isBusinessOwner) api.get([...path, 'verification-documents']),
    ]);
    final workspace = values.first;
    if (workspace is! DataRowMap || workspace['id'] != _business) {
      throw const FormatException('Unexpected workspace');
    }
    final evidence = values.length > 1
        ? (journeyData(values[1])['items'] as List)
              .whereType<DataRowMap>()
              .toList()
        : <DataRowMap>[];
    return (workspace, evidence);
  }

  @override
  Widget build(BuildContext context) => FutureBuilder(
    future: _details,
    builder: (context, snapshot) {
      final details = snapshot.data;
      final status = details?.$1['status'];
      final reason = details?.$1['review_reason'];
      return PageBody(
        title: 'Business verification',
        subtitle: widget.controller.businessName,
        children: [
          widget.back,
          if (_message case final message?)
            Semantics(liveRegion: true, child: Text(message)),
          if (snapshot.connectionState != ConnectionState.done)
            const LinearProgressIndicator()
          else if (snapshot.hasError) ...[
            const Text('Could not load verification details.'),
            OutlinedButton(
              onPressed: () => setState(() => _details = _load()),
              child: const Text('Retry'),
            ),
          ] else if (details != null) ...[
            Panel(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(switch (status) {
                    'approved' => 'Verified',
                    'pending' => 'Under review',
                    'rejected' => 'Rejected',
                    _ => 'Status unavailable',
                  }),
                  if (reason is String && reason.trim().isNotEmpty) ...[
                    const SizedBox(height: 8),
                    const Text('Review note'),
                    Text(reason),
                  ],
                ],
              ),
            ),
            if (widget.controller.isBusinessOwner) ...[
              const SectionHeading('Business documents and listing media'),
              if (details.$2.isEmpty) const Text('No documents on file.'),
              for (final doc in details.$2)
                ListTile(
                  leading: const Icon(Icons.description_outlined),
                  trailing: doc['id'] is String
                      ? IconButton(
                          tooltip: 'Save document',
                          onPressed: _busy
                              ? null
                              : () => _download(doc['id'] as String),
                          icon: const Icon(Icons.download_outlined),
                        )
                      : null,
                  title: Text('${doc['name'] ?? 'Document'}'),
                  subtitle: Text(
                    '${doc['document_type'] ?? ''}'.replaceAll('_', ' '),
                  ),
                ),
              if (status == 'pending' || status == 'rejected')
                OutlinedButton(
                  onPressed: _busy ? null : _upload,
                  child: const Text('Upload verification file'),
                ),
              if (status == 'rejected' &&
                  widget.controller.businessApproval == 'rejected') ...[
                OutlinedButton(
                  onPressed: _busy
                      ? null
                      : () => context.push(
                          Uri(
                            path: '/business-setup',
                            queryParameters: {'correction': _business},
                          ).toString(),
                        ),
                  child: const Text('Edit application details'),
                ),
                FilledButton(
                  onPressed: _busy ? null : _resubmit,
                  child: const Text('Resubmit for review'),
                ),
              ],
            ],
          ],
        ],
      );
    },
  );
}

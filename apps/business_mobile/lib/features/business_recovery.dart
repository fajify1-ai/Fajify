import 'package:flutter/material.dart';

import '../core/business_controller.dart';
import '../shared/business_ui.dart';
import 'merchant_inbox.dart';

const _path = ['business', 'onboarding'];

class BusinessRecovery extends StatefulWidget {
  const BusinessRecovery({
    super.key,
    required this.controller,
    required this.back,
  });
  final BusinessController controller;
  final Widget back;

  @override
  State<BusinessRecovery> createState() => _BusinessRecoveryState();
}

class _BusinessRecoveryState extends State<BusinessRecovery> {
  BusinessController get _controller => widget.controller;
  late final _subject = _controller.account?.subject;
  late Future<List<DataRowMap>> _entries = _load();
  bool _busy = false;
  String? _message;

  bool get _current =>
      mounted && _subject != null && _controller.account?.subject == _subject;

  Future<List<DataRowMap>> _load() async {
    final response = await merchantApi(
      _controller,
    ).get([..._path, 'portfolio', 'recoverable']);
    if (response is! List) throw const FormatException('Invalid recovery list');
    return response.whereType<DataRowMap>().toList();
  }

  Future<void> _change(String id, String name, {required bool restore}) async {
    if (!_current || _busy) return;
    final action = restore ? 'Restore' : 'Delete';
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final confirmed = await showDialog<bool>(
        context: context,
        builder: (dialog) => AlertDialog(
          title: Text('$action $name?'),
          content: Text(
            restore
                ? 'This returns the business to your portfolio.'
                : 'Customers and staff will lose access immediately. You can restore this business within 30 days.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(dialog, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(dialog, true),
              child: Text(action),
            ),
          ],
        ),
      );
      if (confirmed != true ||
          !_current ||
          (!restore &&
              (!_controller.isBusinessOwner || _controller.businessId != id))) {
        return;
      }
      final response = await merchantApi(_controller).post(
        [..._path, id, restore ? 'restore' : 'delete'],
        {'confirmed': true},
      );
      if (response is! Map || response['id'] != id) {
        throw const FormatException('Business change unconfirmed');
      }
      if (!_current) return;
      await _controller.refreshWorkspace(
        preferredBusiness: restore ? id : null,
      );
      if (_current) {
        _message = restore ? 'Business restored.' : 'Business deleted.';
        _entries = _load();
      }
    } on Exception {
      if (_current) {
        _message = restore
            ? 'Could not restore this business.'
            : 'Could not delete this business.';
        _entries = _load();
      }
    } finally {
      if (_current) setState(() => _busy = false);
    }
  }

  Widget? deadlineLabel(DataRowMap row, MaterialLocalizations labels) {
    final deadline = DateTime.tryParse('${row['dueAt']}')?.toLocal();
    if (deadline == null) return null;
    final date = labels.formatMediumDate(deadline);
    final time = labels.formatTimeOfDay(TimeOfDay.fromDateTime(deadline));
    return Text('Restore by $date $time');
  }

  @override
  Widget build(BuildContext context) => PageBody(
    title: 'Business recovery',
    subtitle: 'Manage access to your businesses',
    children: [
      widget.back,
      if (_message case final message?)
        Semantics(liveRegion: true, child: Text(message)),
      if (_controller.hasBusinessScope && _controller.isBusinessOwner)
        OutlinedButton.icon(
          onPressed: _busy
              ? null
              : () => _change(
                  _controller.businessId,
                  _controller.businessName,
                  restore: false,
                ),
          icon: const Icon(Icons.delete_outline),
          label: Text('Delete ${_controller.businessName}'),
        ),
      const SectionHeading('Businesses you can restore'),
      FutureBuilder<List<DataRowMap>>(
        future: _entries,
        builder: (context, snapshot) {
          if (snapshot.connectionState != ConnectionState.done) {
            return const LinearProgressIndicator();
          }
          if (snapshot.hasError) {
            return OutlinedButton(
              onPressed: _busy
                  ? null
                  : () => setState(() => _entries = _load()),
              child: const Text('Retry loading businesses'),
            );
          }
          final rows = snapshot.data ?? [];
          if (rows.isEmpty) return const Text('No businesses to restore.');
          final localizations = MaterialLocalizations.of(context);
          return Column(
            children: [
              for (final row in rows)
                if (row['id'] case final String id)
                  ListTile(
                    title: Text('${row['name'] ?? 'Business'}'),
                    subtitle: deadlineLabel(row, localizations),
                    trailing: TextButton(
                      onPressed: _busy
                          ? null
                          : () => _change(
                              id,
                              '${row['name'] ?? 'Business'}',
                              restore: true,
                            ),
                      child: const Text('Restore'),
                    ),
                  ),
            ],
          );
        },
      ),
    ],
  );
}

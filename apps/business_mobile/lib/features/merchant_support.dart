import 'package:flutter/material.dart';
import '../core/business_controller.dart';
import '../shared/business_ui.dart';
import 'merchant_inbox.dart';

class MerchantSupport extends StatefulWidget {
  const MerchantSupport({super.key, required this.controller, required this.back});
  final BusinessController controller;
  final Widget back;
  @override
  State<MerchantSupport> createState() => _MerchantSupportState();
}

class _MerchantSupportState extends State<MerchantSupport> {
  final title = TextEditingController();
  final body = TextEditingController();
  final reply = TextEditingController();
  late final business = widget.controller.businessId;
  DataRowMap? ticket;
  List<DataRowMap> rows = [];
  int? next;
  bool busy = false;
  String? error;
  bool get current => mounted && widget.controller.businessId == business &&
      widget.controller.canManageBusiness;
  List<String> get path => ['businesses', business, 'support',
      if (ticket != null) ...[ticket!['id'] as String, 'messages']];

  @override
  void initState() {
    super.initState();
    load();
  }

  @override
  void dispose() {
    title.dispose();
    body.dispose();
    reply.dispose();
    super.dispose();
  }

  Future<void> load({int offset = 0}) async {
    if (!current || busy) return;
    setState(() { busy = true; error = null; });
    try {
      final page = await merchantPage(merchantApi(widget.controller), path, offset);
      if (!current) return;
      rows = [if (offset > 0) ...rows, ...page.$1];
      next = page.$2;
    } catch (_) {
      error = 'Could not load support messages. Refresh to retry.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  void select(DataRowMap? row) {
    if (busy) return;
    ticket = row;
    rows = [];
    next = null;
    reply.clear();
    load();
  }

  Future<void> send() async {
    if (!current || busy) return;
    final creating = ticket == null;
    final message = (creating ? body : reply).text.trim();
    if (message.isEmpty || (creating && title.text.trim().length < 2)) {
      setState(() => error = creating ? 'Enter a subject and message.' : 'Enter a message.');
      return;
    }
    setState(() { busy = true; error = null; });
    try {
      final result = journeyData(await merchantApi(widget.controller).post(path, {
        if (creating) 'title': title.text.trim(), 'message': message,
      }));
      if (!current) return;
      if (creating) {
        if (result['id'] is! String) throw const FormatException();
        title.clear();
        body.clear();
        ticket = result;
      } else {
        reply.clear();
      }
      rows = [];
      next = null;
    } catch (_) {
      if (mounted) {
        setState(() {
        error = 'Message unconfirmed. Refresh before sending again.';
        busy = false;
        });
      }
      return;
    }
    if (!mounted) return;
    busy = false;
    ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Message sent')));
    await load();
  }

  @override
  Widget build(BuildContext context) {
    final selected = ticket;
    return PageBody(title: 'Help & Support',
      subtitle: selected?['title']?.toString() ?? widget.controller.businessName,
      storageKey: 'support-$business-${selected?['id']}', children: [
        if (selected == null) widget.back else
          TextButton.icon(onPressed: busy ? null : () => select(null),
            icon: const Icon(Icons.arrow_back), label: const Text('All requests')),
        if (busy) const LinearProgressIndicator(),
        if (error != null) Text(error!, style: const TextStyle(color: amber)),
        if (selected == null)
          Panel(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            TextField(controller: title, enabled: !busy, maxLength: 160,
              decoration: const InputDecoration(labelText: 'Subject')),
            TextField(controller: body, enabled: !busy, maxLines: 4, maxLength: 4000,
              decoration: const InputDecoration(labelText: 'Message')),
            FilledButton(onPressed: busy ? null : send, child: const Text('Send request')),
          ])),
        OutlinedButton(onPressed: busy ? null : () => load(), child: const Text('Refresh')),
        if (selected == null && !busy && rows.isEmpty && error == null)
          const Text('No support requests yet.'),
        for (final row in rows)
          Panel(padding: EdgeInsets.zero, child: ListTile(
            title: Text('${row[selected == null ? 'title' : 'body']}'),
            subtitle: Text([
              if (selected == null) row['status'],
              if (DateTime.tryParse('${row['created_at']}') case final stamp?)
                stamp.toLocal().toString().substring(0, 16),
            ].whereType<String>().join(' · ')),
            trailing: selected == null ? const Icon(Icons.chevron_right) : null,
            onTap: busy || selected != null ? null : () => select(row),
          )),
        if (next != null)
          TextButton(onPressed: busy ? null : () => load(offset: next!), child: const Text('Load more')),
        if (selected != null && selected['status'] != 'closed') ...[
          TextField(controller: reply, enabled: !busy, maxLength: 4000, maxLines: 3,
            decoration: const InputDecoration(labelText: 'Reply')),
          FilledButton(onPressed: busy ? null : send, child: const Text('Send reply')),
        ],
      ]);
  }
}

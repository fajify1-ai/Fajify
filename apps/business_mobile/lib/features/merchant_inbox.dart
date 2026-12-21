import '../shared/business_language.dart';
import 'dart:async';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';

import '../core/business_api.dart';
import '../core/business_controller.dart';
import '../shared/business_ui.dart';
import '../shared/business_filter_pill.dart';

const inboxPath = ['business', 'onboarding', 'account', 'notifications'];
typedef DataRowMap = Map<String, dynamic>;

DataRowMap journeyData(Object? value) {
  if (value is DataRowMap && value['data'] is DataRowMap) {
    return value['data'] as DataRowMap;
  }
  throw const FormatException('Unexpected response');
}

BusinessApiClient merchantApi(BusinessController controller) =>
    (controller.repository as BusinessApiRepository).api;

Future<(List<DataRowMap>, int?)> merchantPage(
    BusinessApiClient api, List<String> path, int offset, {String? filter}) async {
  final data = journeyData(await api.getPage(path, {
    'limit': '20', 'offset': '$offset', if (filter != null) 'state': filter,
  }));
  final rows = data['items'];
  final next = data['nextOffset'];
  if (rows is! List || rows.any((r) => r is! DataRowMap || r['id'] is! String) ||
      (next != null && (next is! int || next <= offset))) {
    throw const FormatException('Unexpected page');
  }
  return (rows.cast<DataRowMap>(), next as int?);
}

String noticeRoute(String kind) {
  if (kind == 'account_verification') return '/profile?section=identity';
  if (kind == 'business_verification') return '/profile?section=verification';
  if (kind == 'support') return '/profile?section=support';
  if (kind == 'location') return '/operations';
  if (kind == 'ticket_purchase') return '/services';
  if (kind.contains('reservation') || kind.contains('booking')) return '/reservations';
  if (kind.contains('order')) return '/orders';
  if (kind.contains('payment') || kind.contains('payout')) return '/earnings';
  return '/profile?section=business';
}

class MerchantBell extends StatefulWidget {
  const MerchantBell({super.key, required this.controller});
  final BusinessController controller;
  @override
  State<MerchantBell> createState() => _MerchantBellState();
}

class _MerchantBellState extends State<MerchantBell> with WidgetsBindingObserver {
  Timer? timer;
  int? count;
  int generation = 0;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    widget.controller.inboxRevision.addListener(refresh);
    didChangeAppLifecycleState(AppLifecycleState.resumed);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    timer?.cancel();
    if (state == AppLifecycleState.resumed) {
      refresh();
      timer = Timer.periodic(const Duration(seconds: 30), (_) => refresh());
    }
  }

  Future<void> refresh() async {
    final c = widget.controller;
    if (c.repository is! BusinessApiRepository) return;
    final id = ++generation;
    final subject = c.account?.subject;
    try {
      final data = journeyData(await merchantApi(c).get([...inboxPath, 'unread-count']));
      final unread = data['unread'];
      if (mounted && generation == id && subject == c.account?.subject &&
          unread is int && unread >= 0 && unread != count) {
        setState(() => count = unread);
      }
    } on Exception {
      // Keep the last confirmed count during connection failures.
    }
  }

  @override
  void dispose() {
    timer?.cancel();
    widget.controller.inboxRevision.removeListener(refresh);
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => Badge(
    isLabelVisible: (count ?? 0) > 0,
    backgroundColor: brand,
    label: Text((count ?? 0) > 99 ? '99+' : '${count ?? 0}'),
    child: const Icon(Icons.notifications_none),
  );
}

class MerchantInbox extends StatefulWidget {
  const MerchantInbox({super.key, required this.controller});
  final BusinessController controller;
  @override
  State<MerchantInbox> createState() => _MerchantInboxState();
}

class _MerchantInboxState extends State<MerchantInbox> with WidgetsBindingObserver {
  List<DataRowMap> rows = [];
  String filter = 'all';
  int? next;
  int generation = 0;
  bool loading = true;
  bool writing = false;
  String? error;
  Timer? timer;
  BusinessController get c => widget.controller;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    didChangeAppLifecycleState(AppLifecycleState.resumed);
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    timer?.cancel();
    if (state == AppLifecycleState.resumed) {
      if (!writing) load();
      timer = Timer.periodic(const Duration(seconds: 30), (_) {
        if (!writing && !loading && error == null && rows.length <= 20) load(silent: true);
      });
    }
  }

  @override
  void dispose() {
    timer?.cancel();
    WidgetsBinding.instance.removeObserver(this);
    super.dispose();
  }

  Future<void> load({int offset = 0, bool silent = false}) async {
    final id = ++generation;
    if (!silent) setState(() { loading = true; error = null; });
    try {
      final page = await merchantPage(merchantApi(c), inboxPath, offset, filter: filter);
      if (!mounted || id != generation) return;
      final unique = <String, DataRowMap>{
        for (final row in [if (offset > 0) ...rows, ...page.$1]) row['id'] as String: row,
      };
      setState(() {
        rows = unique.values.toList();
        next = page.$2;
        loading = false;
        error = null;
      });
    } on Exception {
      if (!mounted || id != generation) return;
      setState(() { loading = false; error = 'Could not refresh notifications.'; });
    }
  }

  Future<void> review(DataRowMap? row, {bool open = false}) async {
    if (writing || loading) return;
    setState(() { writing = true; error = null; });
    generation++;
    try {
      if (row == null || row['read'] != true) {
        final path = row == null ? [...inboxPath, 'read-all'] :
            [...inboxPath, row['id'] as String, 'read'];
        final result = journeyData(await merchantApi(c).put(path, <String, dynamic>{}));
        if (!mounted) return;
        if (result['read'] != true) throw const FormatException();
        c.inboxRevision.value++;
        await load();
      }
      if (!mounted || !open || row == null) return;
      final business = row['businessId'];
      if (business is String && business != c.businessId) {
        if (c.account?.businessMemberships.contains(business) != true) {
          throw const FormatException();
        }
        await c.selectBusiness(business);
        if (!mounted || c.businessId != business) return;
      }
      if (mounted) context.go(noticeRoute(row['kind'] as String? ?? ''));
    } on Exception {
      if (mounted) setState(() => error = 'Unable to update this notification.');
    } finally {
      if (mounted) setState(() => writing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final busy = writing || loading;
    return RefreshIndicator(
      onRefresh: () async {
        if (!busy) {
          c.inboxRevision.value++;
          await load();
        }
      },
      child: PageBody(title: 'Notifications', subtitle: context.businessText('All businesses'), children: [
        if (c.push case final push?)
          ListenableBuilder(listenable: push, builder: (context, _) =>
            !push.available
                ? (push.failed
                    ? OutlinedButton(
                        onPressed: () {
                          final subject = c.account?.subject;
                          if (subject != null) push.resume(subject);
                        },
                        child: const Text('Retry push notification setup'),
                      )
                    : const SizedBox.shrink())
                : SwitchListTile(
              title: Text(context.businessText('Push notifications')),
              subtitle: push.failed ? Text(context.businessText('Check permissions and retry.')) : null,
              value: push.enabled,
              onChanged: push.busy ? null : (value) => push.change(value),
            )),
        if (c.push case final push?)
          ListenableBuilder(
            listenable: push,
            builder: (context, _) => push.available && push.enabled && !push.busy
                ? TextButton(
                    onPressed: () async {
                      try {
                        final id = await push.testDeviceId();
                        if (id == null || !context.mounted) return;
                        await Clipboard.setData(ClipboardData(text: id));
                        if (!context.mounted) return;
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('Push test device ID copied.')),
                        );
                      } on PlatformException {
                        if (!context.mounted) return;
                        ScaffoldMessenger.of(context).showSnackBar(
                          const SnackBar(content: Text('Could not copy the push test device ID.')),
                        );
                      }
                    },
                    child: const Text('Copy push test device ID'),
                  )
                : const SizedBox.shrink(),
          ),
        Wrap(
          key: const ValueKey('notification-filters'),
          spacing: 8,
          children: [
            for (final state in ['all', 'unread', 'read'])
              BusinessFilterPill(
                key: ValueKey('notification-filter-$state'),
                label: context.businessText(
                  state[0].toUpperCase() + state.substring(1),
                ),
                selected: state == filter,
                onPressed: busy ? null : () {
                  if (filter == state) return;
                  filter = state;
                  rows = [];
                  next = null;
                  load();
                },
              ),
          ],
        ),
        if (rows.any((r) => r['read'] != true))
          Align(alignment: Alignment.centerRight, child: TextButton(
            onPressed: busy ? null : () => review(null),
            child: Text(context.businessText('Mark all as read')))),
        if (busy) const LinearProgressIndicator(),
        if (error != null) ...[
          Text(context.businessText(error!)),
          OutlinedButton(onPressed: busy ? null : () => load(), child: Text(context.businessText('Retry'))),
        ] else if (!busy && rows.isEmpty)
          Panel(child: Text(context.businessText('No notifications in this view.'))),
        for (final row in rows)
          Panel(padding: EdgeInsets.zero, child: ListTile(
            onTap: busy ? null : () => review(row, open: true),
            title: Text('${row['title']}', style: TextStyle(
              fontWeight: row['read'] == true ? FontWeight.w400 : FontWeight.w600)),
            subtitle: Text([
              row['businessName'], row['description'],
              if (DateTime.tryParse('${row['created_at']}') case final stamp?)
                stamp.toLocal().toString().substring(0, 16),
            ].whereType<String>().where((s) => s.isNotEmpty).join('\n')),
            trailing: row['read'] == true ? const Icon(Icons.chevron_right) :
              IconButton(tooltip: context.businessText('Mark as read'), onPressed: busy ? null : () => review(row),
                icon: const Icon(Icons.mark_email_unread_outlined, color: brand)),
          )),
        if (next != null)
          OutlinedButton(onPressed: busy ? null : () => load(offset: next!), child: Text(context.businessText('Load more'))),
      ]),
    );
  }
}

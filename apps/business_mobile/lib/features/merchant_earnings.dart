import '../shared/business_language.dart';
import 'package:flutter/material.dart';
import '../core/business_api.dart';
import '../core/business_controller.dart';
import '../core/models.dart';
import '../shared/business_ui.dart';

class MerchantEarnings extends StatefulWidget {
  const MerchantEarnings({super.key, required this.controller});
  final BusinessController controller;

  @override
  State<MerchantEarnings> createState() => _MerchantEarningsState();
}

class _MerchantEarningsState extends State<MerchantEarnings> {
  final input = TextEditingController();
  late final business = widget.controller.businessId;
  Future<MerchantFunds>? loading;
  bool busy = false;
  int offset = 0;
  String filter = 'All';
  String query = '';
  DateTimeRange? dates;

  void page(BusinessApiRepository repo, int value) {
    setState(() {
      offset = value;
      loading = repo.funds(business, offset: value);
    });
  }

  String rate(Object? bps) {
    final value = int.tryParse('$bps');
    return value == null ? '—' : '${value / 100}%';
  }

  DateTime? transactionDate(Map<String, dynamic> row, bool payout) {
    final value = DateTime.tryParse('${row[payout ? 'createdAt' : 'eligible_at']}');
    return value == null ? null : lagosClock(value);
  }

  Future<void> chooseDates() async {
    final today = DateUtils.dateOnly(lagosClock(DateTime.now()));
    final selected = await showDateRangePicker(
      context: context,
      initialDateRange: dates,
      currentDate: today,
      firstDate: DateTime(2000),
      lastDate: DateTime(today.year + 2),
    );
    if (!mounted || selected == null) return;
    setState(() => dates = selected);
  }

  bool matches(Map<String, dynamic> row, bool payout) {
    if ((filter == 'Payments' && payout) || (filter == 'Withdrawals' && !payout)) return false;
    if (dates case final range?) {
      final date = transactionDate(row, payout);
      if (date == null) return false;
      final day = DateTime(date.year, date.month, date.day);
      if (day.isBefore(range.start) || day.isAfter(range.end)) return false;
    }
    return [row['id'], row['status'], row['resolution'], amount(row[payout ? 'amountMinor' : 'amount_minor'])]
        .whereType<String>().any((s) => s.toLowerCase().contains(query));
  }

  Widget transaction(Map<String, dynamic> row, bool payout) {
    final date = transactionDate(row, payout);
    final resolution = row['resolution']?.toString();
    return Panel(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(payout ? 'Withdrawal' : 'Payment', style: Theme.of(context).textTheme.labelMedium),
      Text("${amount(row[payout ? 'amountMinor' : 'amount_minor'])} · ${row['status']}"),
      SelectableText("${row['id']}", style: Theme.of(context).textTheme.bodySmall),
      if (date != null && resolution != 'missed_order')
        Text("${payout ? 'Submitted' : 'Eligible'} · ${date.toString().substring(0, 16)}"),
      if (payout && row['recoveredMinor'] != null)
        Text("Recovered  ${amount(row['recoveredMinor'])}"),
      if (!payout && resolution == 'missed_order')
        const Text('Missed Order · funds held')
      else if (!payout) ...[
        if (resolution != null) Text(resolution.replaceAll('_', ' ')),
        Text("${resolution == 'cancelled' ? 'Platform penalty' : 'Platform share'}  ${amount(row['commission_minor'])}"),
        Text("${resolution == 'cancelled' ? 'Business penalty' : 'Business share'}  ${amount(row['merchant_minor'])}"),
        if (row['gateway_fee_minor'] != null)
          Text("Gateway fee  ${amount(row['gateway_fee_minor'])}"),
      ],
    ]));
  }
  String? message;
  (int, String)? attempt;

  @override
  void dispose() {
    input.dispose();
    super.dispose();
  }

  Future<void> withdraw(BusinessApiRepository repo, int available) async {
    final amount = parsePrice(input.text);
    if (amount == null || amount > available) {
      setState(() => message = 'Enter a positive amount within your available balance.');
      return;
    }
    final accepted = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: const Text('Confirm simulated withdrawal'),
        content: Text('Withdraw ${money(amount)} from the simulated balance?'),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialog), child: Text(context.businessText('Cancel'))),
          FilledButton(onPressed: () => Navigator.pop(dialog, true), child: Text(context.businessText('Confirm'))),
        ],
      ),
    );
    if (!mounted || busy || accepted != true || !widget.controller.isBusinessOwner ||
        business != widget.controller.businessId) {
      return;
    }
    if (attempt?.$1 != amount) attempt = (amount, merchantRequestKey());
    setState(() { busy = true; message = null; });
    try {
      await repo.simulatedPayout(business, attempt!.$2, amount);
      if (!mounted) return;
      input.clear();
      attempt = null;
      message = 'Simulated withdrawal completed.';
    } on Exception {
      message = 'Withdrawal unconfirmed. Check recent withdrawals before retrying.';
    } finally {
      if (mounted) {
        setState(() { busy = false; offset = 0; loading = repo.funds(business); });
      }
    }
  }

  String amount(Object? value) {
    final minor = int.tryParse('$value');
    return minor == null ? '—' : money(minor);
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.controller;
    final repo = c.repository;
    if (!c.canManageBusiness || repo is! BusinessApiRepository || business != c.businessId) {
      return const PageBody(title: 'Earnings', subtitle: 'Owner or manager access required', children: []);
    }
    return FutureBuilder<MerchantFunds>(
      future: loading ??= repo.funds(business),
      builder: (context, snapshot) {
        final ready = snapshot.connectionState == ConnectionState.done;
        final funds = ready ? snapshot.data : null;
        return PageBody(title: 'Earnings', subtitle: context.businessText('All branches'), children: [
          if (message != null) Text(message!),
          if (!ready) const LinearProgressIndicator(),
          if (snapshot.hasError) Text(context.businessText('Unable to load earnings.')),
          if (funds != null) ...[
            Panel(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text(context.businessText(funds.simulated ? 'Available balance · Simulated' : 'Available balance')),
              Text(money(funds.eligible), style: Theme.of(context).textTheme.headlineSmall),
              if (funds.simulated && c.isBusinessOwner && funds.eligible > 0) ...[
                const SizedBox(height: 12),
                TextField(controller: input, enabled: !busy,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  decoration: InputDecoration(labelText: context.businessText('Withdrawal amount (₦)'))),
                const SizedBox(height: 12),
                FilledButton(onPressed: busy ? null : () => withdraw(repo, funds.eligible),
                  child: Text(context.businessText('Simulate withdrawal'))),
              ],
            ])),
          ],
          if (ready) OutlinedButton(
            onPressed: busy ? null : () => page(repo, offset),
            child: Text(context.businessText('Refresh'))),
          if (funds?.policy case final policy?)
            Panel(child: ExpansionTile(
              key: const PageStorageKey('financial-policy'),
              title: Text(context.businessText('Current financial policy')),
              tilePadding: EdgeInsets.zero,
              expandedCrossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text("Commission  ${policy['fixedCommissionMinor'] == null ? rate(policy['commissionBps']) : amount(policy['fixedCommissionMinor'])}"),
                Text("Cancellation  ${rate(policy['cancellationBps'])}"),
                Text("Missed Order · platform  ${rate(policy['missedPlatformBps'])}"),
                Text("Missed Order · business  ${rate(policy['missedBusinessBps'])}"),
                if (policy['settlementDelayHours'] != null)
                  Text("Settlement delay  ${policy['settlementDelayHours']} h"),
              ],
            )),
          Text(context.businessText('Transaction history')),
          Wrap(spacing: 6, children: [
            for (final type in ['All', 'Payments', 'Withdrawals'])
              ChoiceChip(label: Text(context.businessText(type)), selected: type == filter, showCheckmark: false,
                onSelected: busy ? null : (_) => setState(() => filter = type)),
          ]),
          Wrap(spacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
            OutlinedButton.icon(
              onPressed: busy ? null : chooseDates,
              icon: const Icon(Icons.date_range),
              label: Text(dates != null
                ? '${MaterialLocalizations.of(context).formatShortDate(dates!.start)} – ${MaterialLocalizations.of(context).formatShortDate(dates!.end)}'
                : 'Filter this page by date'),
            ),
            if (dates != null)
              TextButton(
                onPressed: busy ? null : () => setState(() => dates = null),
                child: const Text('Clear dates'),
              ),
          ]),
          TextField(decoration: InputDecoration(labelText: context.businessText('Search this page'), prefixIcon: const Icon(Icons.search)),
            onChanged: (value) => setState(() => query = value.trim().toLowerCase())),
          if (funds != null) ...[
            for (final row in funds.payouts.where((r) => matches(r, true))) transaction(row, true),
            for (final row in funds.payments.where((r) => matches(r, false))) transaction(row, false),
            if (!funds.payments.any((r) => matches(r, false)) && !funds.payouts.any((r) => matches(r, true)))
              Text(context.businessText('No matching transactions on this page.')),
          ],
          Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            IconButton(tooltip: context.businessText('Previous page'), icon: const Icon(Icons.chevron_left),
              onPressed: busy || !ready || offset == 0 ? null : () => page(repo, offset - 20)),
            Text('Page ${offset ~/ 20 + 1}'),
            IconButton(tooltip: context.businessText('Next page'), icon: const Icon(Icons.chevron_right),
              onPressed: busy || funds == null || (funds.payments.length < 20 && funds.payouts.length < 20)
                  ? null : () => page(repo, offset + 20)),
          ]),
        ]);
      },
    );
  }
}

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
  final search = TextEditingController();
  late final business = widget.controller.businessId;
  Future<MerchantFunds>? loading;
  bool busy = false;
  int offset = 0;
  String filter = 'All';
  String query = '';
  DateTimeRange? dates;

  Map<String, String> get filters => {
    if (filter != 'All') 'kind': filter.toLowerCase(),
    if (query.isNotEmpty) 'search': query,
    if (dates case final range?) ...{
      'from': _lagosMidnight(range.start),
      'before': _lagosMidnight(range.end, days: 1),
    },
  };

  String _lagosMidnight(DateTime date, {int days = 0}) =>
      DateTime.utc(date.year, date.month, date.day + days)
          .subtract(const Duration(hours: 1)).toIso8601String();

  void page(BusinessApiRepository repo, int value) {
    setState(() {
      offset = value;
      loading = repo.funds(business, offset: value, filters: filters);
    });
  }

  String rate(Object? bps) {
    final value = int.tryParse('$bps');
    return value == null ? '—' : '${value / 100}%';
  }

  DateTime? transactionDate(Map<String, dynamic> row, bool payout) {
    final value = DateTime.tryParse('${row[payout ? 'createdAt' : 'created_at']}');
    return value == null ? null : lagosClock(value);
  }

  Future<void> chooseDates(BusinessApiRepository repo) async {
    final today = DateUtils.dateOnly(lagosClock(DateTime.now()));
    final selected = await showDateRangePicker(
      context: context,
      initialDateRange: dates,
      currentDate: today,
      firstDate: DateTime(2000),
      lastDate: DateTime(today.year + 2),
    );
    if (!mounted || selected == null) return;
    dates = selected;
    page(repo, 0);
  }

  Widget transaction(Map<String, dynamic> row, bool payout) {
    final date = transactionDate(row, payout);
    final resolution = row['resolution']?.toString();
    final eligibleAt = DateTime.tryParse('${row['eligible_at']}');
    return Panel(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Text(payout ? 'Settlement withdrawal' : 'Customer payment', style: Theme.of(context).textTheme.labelMedium),
      Text("${amount(row[payout ? 'amountMinor' : 'amount_minor'])} · ${row['status']}"),
      SelectableText("${row['id']}", style: Theme.of(context).textTheme.bodySmall),
      if (date != null)
        Text("${payout ? 'Submitted' : 'Created'} · ${date.toString().substring(0, 16)}"),
      if (!payout && eligibleAt != null && resolution != 'missed_order')
        Text('Eligible · ${lagosClock(eligibleAt).toString().substring(0, 16)}'),
      if (payout && row['recoveredMinor'] != null)
        Text("Recovered  ${amount(row['recoveredMinor'])}"),
      if (!payout && resolution == 'missed_order')
        const Text('Missed Order · funds held')
      else if (!payout) ...[
        if (resolution != null) Text(resolution.replaceAll('_', ' ')),
        Text("${resolution == 'cancelled' ? 'Platform penalty' : 'Platform commission'}  ${amount(row['commission_minor'])}"),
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
    search.dispose();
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
        setState(() { busy = false; offset = 0; loading = repo.funds(business, filters: filters); });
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
    if (!c.canTransact) {
      return const PageBody(
        title: 'Earnings',
        subtitle: 'Financial activity is available after business approval.',
        children: [],
      );
    }
    return FutureBuilder<MerchantFunds>(
      future: loading ??= repo.funds(business, filters: filters),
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
              if (funds.payable case final payable?)
                Text('Total payable  ${money(payable)}'),
              if ((funds.recoveryDebt ?? 0) > 0)
                Text('Outstanding recovery  ${money(funds.recoveryDebt!)}'),
              if (funds.canSimulateWithdrawal && c.isBusinessOwner && funds.eligible > 0) ...[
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
                onSelected: busy ? null : (_) { filter = type; page(repo, 0); }),
          ]),
          Wrap(spacing: 8, crossAxisAlignment: WrapCrossAlignment.center, children: [
            OutlinedButton.icon(
              onPressed: busy ? null : () => chooseDates(repo),
              icon: const Icon(Icons.date_range),
              label: Text(dates != null
                ? '${MaterialLocalizations.of(context).formatShortDate(dates!.start)} – ${MaterialLocalizations.of(context).formatShortDate(dates!.end)}'
                : context.businessText('Filter by date')),
            ),
            if (dates != null)
              TextButton(
                onPressed: busy ? null : () { dates = null; page(repo, 0); },
                child: Text(context.businessText('Clear dates')),
              ),
          ]),
          TextField(
            maxLength: 100,
            textInputAction: TextInputAction.search,
            decoration: InputDecoration(
              labelText: context.businessText('Search transactions'),
              prefixIcon: IconButton(
                tooltip: context.businessText('Search transactions'),
                onPressed: busy ? null : () {
                  FocusScope.of(context).unfocus();
                  query = search.text.trim();
                  page(repo, 0);
                },
                icon: const Icon(Icons.search),
              ),
              counterText: '',
              suffixIcon: query.isEmpty ? null : IconButton(
                tooltip: context.businessText('Clear search'),
                onPressed: busy ? null : () { search.clear(); query = ''; page(repo, 0); },
                icon: const Icon(Icons.close),
              ),
            ),
            controller: search,
            enabled: !busy,
            onSubmitted: (value) { query = value.trim(); page(repo, 0); },
          ),
          if (funds != null) ...[
            for (final row in funds.payouts) transaction(row, true),
            for (final row in funds.payments) transaction(row, false),
            if (funds.payments.isEmpty && funds.payouts.isEmpty)
              Text(context.businessText('No matching transactions.')),
          ],
          Row(mainAxisAlignment: MainAxisAlignment.spaceBetween, children: [
            IconButton(tooltip: context.businessText('Previous page'), icon: const Icon(Icons.chevron_left),
              onPressed: busy || !ready || offset == 0 ? null : () => page(repo, offset - 20)),
            Text('Page ${offset ~/ 20 + 1}'),
            IconButton(tooltip: context.businessText('Next page'), icon: const Icon(Icons.chevron_right),
              onPressed: busy || funds == null || !funds.hasMore || offset >= 10000
                  ? null : () => page(repo, offset + 20)),
          ]),
        ]);
      },
    );
  }
}

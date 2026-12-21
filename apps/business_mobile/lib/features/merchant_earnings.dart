import '../shared/business_language.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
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
  Future<MerchantFunds?>? loading;
  bool messageIsError = false;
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

  Future<MerchantFunds?> _read(BusinessApiRepository repo, int value) async {
    try {
      return await repo.funds(business, offset: value, filters: filters);
    } on BusinessApiFailure {
      // Attach before the next build; a fast failed refresh is still rendered.
      return null;
    }
  }

  void page(BusinessApiRepository repo, int value) {
    setState(() {
      offset = value;
      loading = _read(repo, value);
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
    final reason = row['resolution']?.toString();
    final eligibleAt = DateTime.tryParse('${row['eligible_at']}');
    final theme = Theme.of(context);
    final status = switch (row['status'] ?? row['state']) {
      'succeeded' || 'settled' => 'Completed',
      'pending' || 'queued' || 'processing' => 'Pending',
      'failed' => 'Failed',
      'cancelled' => 'Cancelled',
      'refunded' => 'Refunded',
      final String raw when raw.isNotEmpty => raw.replaceAll('_', ' '),
      _ => 'Status unavailable',
    };
    String formatDate(DateTime value) {
      final local = MaterialLocalizations.of(context);
      return '${local.formatMediumDate(value)} · ${local.formatTimeOfDay(TimeOfDay.fromDateTime(value))}';
    }
    Widget detail(String label, Object? value) => _FinanceLine(
      label: context.businessText(label), value: amount(value),
    );
    return Panel(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
      Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
        _FinanceIcon(payout ? Icons.account_balance_outlined : Icons.receipt_long_outlined),
        const SizedBox(width: 10),
        Expanded(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text(context.businessText(payout ? 'Settlement withdrawal' : 'Customer payment'),
            style: theme.textTheme.titleSmall),
          if (date != null) Text(formatDate(date), style: theme.textTheme.bodySmall),
        ])),
      ]),
      const SizedBox(height: 10),
      Wrap(spacing: 10, runSpacing: 6, crossAxisAlignment: WrapCrossAlignment.center, children: [
        Text(amount(row[payout ? 'amountMinor' : 'amount_minor']),
          style: theme.textTheme.titleLarge?.copyWith(fontWeight: FontWeight.w700)),
        StatusPill(status, color: switch (status) {
          'Completed' => good, 'Pending' => amber, 'Failed' => brand, _ => muted,
        }),
      ]),
      const SizedBox(height: 10),
      if (row['id'] case final String reference)
        SelectableText(reference, style: theme.textTheme.bodySmall),
      if (!payout && eligibleAt != null && reason != 'missed_order')
        _FinanceLine(label: context.businessText('Eligible for payout'),
          value: formatDate(lagosClock(eligibleAt))),
      if (payout && row['recoveredMinor'] != null)
        detail('Recovered', row['recoveredMinor']),
      if (!payout && reason == 'missed_order')
        Text(context.businessText('Missed Order · funds held'))
      else if (!payout) ...[
        if (reason != null) Text(context.businessText(reason.replaceAll('_', ' '))),
        detail(reason == 'cancelled' ? 'Platform penalty' : 'Platform commission', row['commission_minor']),
        detail(reason == 'cancelled' ? 'Business penalty' : 'Business share', row['merchant_minor']),
        if (row['gateway_fee_minor'] != null) detail('Gateway fee', row['gateway_fee_minor']),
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
      setState(() {
        message = 'Enter a positive amount within the amount eligible for payout.';
        messageIsError = true;
      });
      return;
    }
    final accepted = await showDialog<bool>(
      context: context,
      builder: (dialog) => AlertDialog(
        title: Text(dialog.businessText('Simulate withdrawal of {amount}?')
          .replaceAll('{amount}', money(amount))),
        content: Text(dialog.businessText(
          'This deducts the amount from your simulated balance. No real money moves.',
        )),
        actions: [
          TextButton(onPressed: () => Navigator.pop(dialog), child: Text(context.businessText('Cancel'))),
          FilledButton(onPressed: () => Navigator.pop(dialog, true),
            child: Text(dialog.businessText('Confirm simulated payout'))),
        ],
      ),
    );
    if (!mounted || busy || accepted != true || !widget.controller.isBusinessOwner ||
        business != widget.controller.businessId) {
      return;
    }
    if (attempt?.$1 != amount) attempt = (amount, merchantRequestKey());
    setState(() { busy = true; message = null; messageIsError = false; });
    try {
      await repo.simulatedPayout(business, attempt!.$2, amount);
      if (!mounted) return;
      input.clear();
      attempt = null;
      message = 'Simulated withdrawal completed.';
    } on Exception {
      message = 'Withdrawal unconfirmed. Check recent withdrawals before retrying.';
      messageIsError = true;
    } finally {
      if (mounted) {
        setState(() { busy = false; offset = 0; loading = _read(repo, 0); });
      }
    }
  }

  String amount(Object? value) {
    final minor = int.tryParse('$value');
    return minor == null ? '—' : money(minor);
  }

  Widget _bankDetails(MerchantFunds? funds, {required bool waiting}) {
    final configured = funds?.settlementEnvironment != null;
    final recipient = funds?.recipientConfigured;
    final status = waiting ? 'Updating…' : funds == null ? 'Status unavailable'
        : funds.simulated ? 'Simulation account'
        : !configured ? 'Live payouts unavailable'
        : recipient == true ? 'Verified recipient ✓'
        : recipient == false ? 'Setup required' : 'Status unavailable';
    return Panel(
      key: const ValueKey('bank-payout-bank-details'),
      child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        _FinanceHeading(Icons.account_balance_outlined, 'Bank details'),
        const SizedBox(height: 12),
        Text(context.businessText('Settlement account'),
          style: Theme.of(context).textTheme.bodySmall),
        const SizedBox(height: 6),
        StatusPill(status, color: funds?.simulated == true ? muted
            : recipient == true ? good : amber),
        if (funds != null && !funds.simulated) ...[
          const SizedBox(height: 6),
          OutlinedButton.icon(
            onPressed: busy ? null : () => context.push('/profile?section=support'),
            icon: const Icon(Icons.headset_mic_outlined),
            label: Text(context.businessText('Help & Support')),
          ),
        ],
      ]),
    );
  }

  Widget _payoutAction(BusinessApiRepository repo, MerchantFunds? funds, {required bool waiting}) {
    final owner = widget.controller.isBusinessOwner;
    final canWithdraw = funds != null && owner && funds.canSimulateWithdrawal && funds.eligible > 0;
    final note = waiting ? null : funds == null ? 'Payout eligibility unavailable.'
        : !owner ? 'Only the owner can withdraw here.'
        : !funds.canSimulateWithdrawal ? 'Live payouts are not available in this app.'
        : funds.eligible <= 0 ? 'No amount is eligible for payout yet.' : null;
    return Panel(
      key: const ValueKey('bank-payout-action'),
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        _FinanceHeading(Icons.outbox_outlined, 'Payout controls'),
        if (funds?.simulated == true) ...[
          const SizedBox(height: 10),
          Text(context.businessText('Simulation only. No bank transfer will be sent.'),
            style: Theme.of(context).textTheme.bodySmall),
        ],
        if (note != null) ...[
          const SizedBox(height: 10),
          Text(context.businessText(note), style: Theme.of(context).textTheme.bodyMedium),
        ],
        if (funds != null && canWithdraw) ...[
          const SizedBox(height: 12),
          TextField(
            controller: input,
            enabled: !busy,
            keyboardType: const TextInputType.numberWithOptions(decimal: true),
            decoration: InputDecoration(labelText: context.businessText('Requested amount (₦)')),
          ),
          const SizedBox(height: 12),
          FilledButton.icon(
            onPressed: busy ? null : () => withdraw(repo, funds.eligible),
            icon: busy ? const SizedBox.square(dimension: 16,
              child: CircularProgressIndicator(strokeWidth: 2)) : const Icon(Icons.arrow_forward),
            label: Text(context.businessText(busy ? 'Updating…' : 'Simulate withdrawal')),
          ),
        ],
        if (message != null) ...[
          const SizedBox(height: 10),
          Semantics(
            liveRegion: true,
            child: Text(
              context.businessText(message!),
              style: messageIsError ? TextStyle(color: Theme.of(context).colorScheme.error) : null,
            ),
          ),
        ],
      ]),
    );
  }

  Widget _filters(BusinessApiRepository repo) => Panel(
    child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
      Wrap(spacing: 6, runSpacing: 4, children: [
        for (final type in ['All', 'Payments', 'Withdrawals'])
          ChoiceChip(
            label: Text(context.businessText(type)),
            selected: type == filter,
            showCheckmark: false,
            onSelected: busy ? null : (_) {
              filter = type;
              page(repo, 0);
            },
          ),
      ]),
      const SizedBox(height: 8),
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
            onPressed: busy ? null : () {
              search.clear();
              query = '';
              page(repo, 0);
            },
            icon: const Icon(Icons.close),
          ),
        ),
        controller: search,
        enabled: !busy,
        onSubmitted: (value) {
          query = value.trim();
          page(repo, 0);
        },
      ),
      const SizedBox(height: 8),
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
            onPressed: busy ? null : () {
              dates = null;
              page(repo, 0);
            },
            child: Text(context.businessText('Clear dates')),
          ),
      ]),
    ]),
  );

  Widget _policy(Map<String, dynamic> policy) => Panel(
    child: ExpansionTile(
      key: const PageStorageKey('financial-policy'),
      title: Text(context.businessText('Current financial policy')),
      tilePadding: EdgeInsets.zero,
      expandedCrossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _FinanceLine(label: context.businessText('Commission'),
          value: policy['fixedCommissionMinor'] == null ? rate(policy['commissionBps'])
            : amount(policy['fixedCommissionMinor'])),
        _FinanceLine(label: context.businessText('Cancellation'), value: rate(policy['cancellationBps'])),
        _FinanceLine(label: context.businessText('Missed Order · platform'),
          value: rate(policy['missedPlatformBps'])),
        _FinanceLine(label: context.businessText('Missed Order · business'),
          value: rate(policy['missedBusinessBps'])),
        if (policy['settlementDelayHours'] != null)
          _FinanceLine(label: context.businessText('Settlement delay'),
            value: '${policy['settlementDelayHours']} h'),
      ],
    ),
  );

  @override
  Widget build(BuildContext context) {
    final c = widget.controller;
    final repo = c.repository;
    if (!c.canManageBusiness || repo is! BusinessApiRepository || business != c.businessId) {
      return const PageBody(title: 'Bank and payout', subtitle: 'Owner or manager access required', children: []);
    }
    if (!c.canTransact) {
      return const PageBody(
        title: 'Bank and payout',
        subtitle: 'Financial balances become available after your business is approved.',
        children: [],
      );
    }
    return FutureBuilder<MerchantFunds?>(
      future: loading ??= _read(repo, offset),
      builder: (context, snapshot) {
        final ready = snapshot.connectionState == ConnectionState.done;
        final funds = ready ? snapshot.data : null;
        final eligible = funds?.settlementEnvironment == null ? null : funds?.eligible;
        final theme = Theme.of(context);
        return PageBody(title: 'Bank and payout', subtitle: 'All branches', children: [
          if (!ready)
            Semantics(liveRegion: true, label: context.businessText('Updating…'),
              child: const LinearProgressIndicator()),
          if (ready && funds == null)
            Panel(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Semantics(liveRegion: true,
                  child: Text(context.businessText('Unable to load Bank and payout.'))),
                TextButton.icon(
                  onPressed: busy ? null : () => page(repo, offset),
                  icon: const Icon(Icons.refresh),
                  label: Text(context.businessText('Retry')),
                ),
              ]),
            ),
          _FinancePair(
            first: _BalanceCard(
              key: const ValueKey('bank-payout-payable'),
              icon: Icons.account_balance_wallet_outlined,
              label: 'Ledger payable',
              value: funds?.payable,
              caption: 'Ledger balance across all branches. This is not the amount eligible for payout.',
              highlighted: true,
            ),
            second: _BalanceCard(
              key: const ValueKey('bank-payout-eligible'),
              icon: Icons.payments_outlined,
              label: 'Eligible for payout',
              value: eligible,
              caption: 'Amount currently eligible under your settlement policy.',
            ),
          ),
          if (funds != null)
            Panel(
              child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                _FinanceLine(label: context.businessText('Recovery debt'),
                  value: amount(funds.recoveryDebt)),
                if ((funds.recoveryDebt ?? 0) > 0)
                  Text(context.businessText('Recovery debt can reduce payout eligibility.'),
                    style: theme.textTheme.bodySmall),
              ]),
            ),
          _FinancePair(first: _bankDetails(funds, waiting: !ready),
            second: _payoutAction(repo, funds, waiting: !ready)),
          if (funds != null)
            Align(
              alignment: AlignmentDirectional.centerStart,
              child: OutlinedButton.icon(
                onPressed: busy ? null : () => page(repo, offset),
                icon: const Icon(Icons.refresh),
                label: Text(context.businessText('Refresh balances')),
              ),
            ),
          if (funds?.policy case final policy?) _policy(policy),
          const SectionHeading('Transaction history'),
          _filters(repo),
          if (funds != null) ...[
            if (funds.payouts.isNotEmpty) ...[
              const SectionHeading('Withdrawals'),
              for (final row in funds.payouts) transaction(row, true),
            ],
            if (funds.payments.isNotEmpty) ...[
              const SectionHeading('Payments'),
              for (final row in funds.payments) transaction(row, false),
            ],
            if (funds.payments.isEmpty && funds.payouts.isEmpty)
              emptyState('No matching transactions on this page.'),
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

class _FinanceIcon extends StatelessWidget {
  const _FinanceIcon(this.icon);
  final IconData icon;

  @override
  Widget build(BuildContext context) {
    final tint = context.businessTokens.statusInk(brand);
    return Container(
      decoration: BoxDecoration(color: tint.withValues(alpha: .10),
        borderRadius: BorderRadius.circular(12)),
      padding: const EdgeInsets.all(9),
      child: Icon(icon, size: 20, color: tint),
    );
  }
}

class _FinanceHeading extends StatelessWidget {
  const _FinanceHeading(this.icon, this.label);
  final IconData icon;
  final String label;

  @override
  Widget build(BuildContext context) => Row(
    children: [
      _FinanceIcon(icon),
      const SizedBox(width: 10),
      Expanded(child: Text(context.businessText(label),
        style: Theme.of(context).textTheme.titleMedium?.copyWith(fontWeight: FontWeight.w700))),
    ],
  );
}

class _BalanceCard extends StatelessWidget {
  const _BalanceCard({super.key, required this.icon, required this.label,
    required this.value, required this.caption, this.highlighted = false});
  final IconData icon;
  final String label;
  final int? value;
  final String caption;
  final bool highlighted;

  @override
  Widget build(BuildContext context) {
    final tokens = context.businessTokens;
    final ink = tokens.statusInk(brand);
    final theme = Theme.of(context);
    return Panel(
      color: highlighted ? Color.alphaBlend(ink.withValues(alpha: .055), tokens.surface) : null,
      borderColor: highlighted ? ink.withValues(alpha: .35) : null,
      child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
        _FinanceHeading(icon, label),
        const SizedBox(height: 12),
        FittedBox(
          fit: BoxFit.scaleDown,
          alignment: AlignmentDirectional.centerStart,
          child: Text(value == null ? '—' : money(value!),
            style: theme.textTheme.headlineMedium?.copyWith(fontWeight: FontWeight.w700)),
        ),
        const SizedBox(height: 6),
        Text(context.businessText(caption), style: theme.textTheme.bodySmall),
      ]),
    );
  }
}

class _FinancePair extends StatelessWidget {
  const _FinancePair({required this.first, required this.second});
  final Widget first;
  final Widget second;

  @override
  Widget build(BuildContext context) => LayoutBuilder(builder: (context, box) {
    final wide = box.maxWidth >= 600 && MediaQuery.textScalerOf(context).scale(16) <= 21;
    return wide
        ? Row(crossAxisAlignment: CrossAxisAlignment.start, children: [
            Expanded(child: first),
            const SizedBox(width: 12),
            Expanded(child: second),
          ])
        : Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
            first,
            const SizedBox(height: 12),
            second,
          ]);
  });
}

class _FinanceLine extends StatelessWidget {
  const _FinanceLine({required this.label, required this.value});
  final String label;
  final String value;

  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 4),
    child: SizedBox(
      width: double.infinity,
      child: Wrap(
        alignment: WrapAlignment.spaceBetween,
        spacing: 12,
        runSpacing: 3,
        children: [
          Text(label, style: Theme.of(context).textTheme.bodySmall),
          Text(value, style: Theme.of(context).textTheme.bodyMedium),
        ],
      ),
    ),
  );
}

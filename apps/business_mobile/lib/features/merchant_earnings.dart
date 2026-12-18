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
          TextButton(onPressed: () => Navigator.pop(dialog), child: const Text('Cancel')),
          FilledButton(onPressed: () => Navigator.pop(dialog, true), child: const Text('Confirm')),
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
        setState(() { busy = false; loading = repo.funds(business); });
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
        return PageBody(title: 'Earnings', subtitle: 'All branches', children: [
          if (message != null) Text(message!),
          if (!ready) const LinearProgressIndicator(),
          if (snapshot.hasError) const Text('Unable to load earnings.'),
          if (funds != null) ...[
            Panel(child: Column(crossAxisAlignment: CrossAxisAlignment.stretch, children: [
              Text(funds.simulated ? 'Available balance · Simulated' : 'Available balance'),
              Text(money(funds.eligible), style: Theme.of(context).textTheme.headlineSmall),
              if (funds.simulated && c.isBusinessOwner && funds.eligible > 0) ...[
                const SizedBox(height: 12),
                TextField(controller: input, enabled: !busy,
                  keyboardType: const TextInputType.numberWithOptions(decimal: true),
                  decoration: const InputDecoration(labelText: 'Withdrawal amount (₦)')),
                const SizedBox(height: 12),
                FilledButton(onPressed: busy ? null : () => withdraw(repo, funds.eligible),
                  child: const Text('Simulate withdrawal')),
              ],
            ])),
          ],
          if (ready) OutlinedButton(
            onPressed: busy ? null : () => setState(() => loading = repo.funds(business)),
            child: const Text('Refresh')),
          if (funds != null) ...[
            const Text('Recent withdrawals'),
            if (funds.payouts.isEmpty) const Text('No withdrawals yet.'),
            for (final row in funds.payouts)
              Panel(child: Text("${amount(row['amountMinor'])} · ${row['status']}\n${row['id']}")),
            const Text('Recent payments'),
            if (funds.payments.isEmpty) const Text('No payments yet.'),
            for (final row in funds.payments)
              Panel(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
                Text("${amount(row['amount_minor'])} · ${row['status']}"),
                Text("${row['id']}", style: Theme.of(context).textTheme.bodySmall),
                if (row['resolution'] == 'missed_order')
                  const Text('Missed Order · funds held')
                else ...[
                  Text("Platform share  ${amount(row['commission_minor'])}"),
                  Text("Business share  ${amount(row['merchant_minor'])}"),
                ],
              ])),
          ],
        ]);
      },
    );
  }
}

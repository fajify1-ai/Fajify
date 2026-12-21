import '../shared/business_language.dart';
import 'package:flutter/material.dart';

import '../core/business_controller.dart';
import '../core/models.dart';
import '../shared/business_ui.dart';
import 'merchant_inbox.dart';

class MerchantReports extends StatefulWidget {
  const MerchantReports({super.key, required this.controller});
  final BusinessController controller;

  @override
  State<MerchantReports> createState() => _MerchantReportsState();
}

class _MerchantReportsState extends State<MerchantReports> {
  Future<DataRowMap>? _report;

  Future<DataRowMap> _load() async => journeyData(
    await merchantApi(
      widget.controller,
    ).get(['businesses', widget.controller.businessId, 'reports']),
  );

  String _fulfilled(DataRowMap row) {
    final amount = int.tryParse('${row['fulfilled_minor']}');
    final currency = row['currency'];
    return amount == null || currency is! String
        ? 'Amount unavailable'
        : money(amount, currency: currency);
  }

  @override
  Widget build(BuildContext context) {
    final c = widget.controller;
    if (c.isSample || !c.canManageBusiness || !c.hasBusinessScope) {
      return const PageBody(
        title: 'Reports',
        subtitle: 'Live reports require owner or manager access.',
        children: [],
      );
    }
    return FutureBuilder<DataRowMap>(
      future: _report ??= _load(),
      builder: (context, snapshot) {
        final data = snapshot.data;
        final orders =
            (data?['orders'] as List?)?.whereType<DataRowMap>() ?? const [];
        final reservations =
            (data?['reservations'] as List?)?.whereType<DataRowMap>() ??
            const [];
        final daily =
            (data?['daily'] as List?)?.whereType<DataRowMap>() ?? const [];
        return PageBody(
          title: 'Reports',
          subtitle: '${context.businessText('All branches')} · ${c.businessName}',
          children: [
            if (snapshot.connectionState != ConnectionState.done)
              const BusinessLoading()
            else if (snapshot.hasError) ...[
              Text(context.businessText('Could not load business reports.')),
              OutlinedButton(
                onPressed: () => setState(() => _report = _load()),
                child: Text(context.businessText('Retry')),
              ),
            ] else ...[
              if (orders.isEmpty && reservations.isEmpty)
                emptyState('No order or reservation activity yet.'),
              for (final row in orders)
                Panel(
                  child: ListTile(
                    title: Text('${row['currency']} order health'),
                    subtitle: Text(
                      '${row['orders']} orders · ${row['cancelled']} cancelled\nFulfilled order value: ${_fulfilled(row)}',
                    ),
                  ),
                ),
              for (final row in reservations)
                Panel(
                  child: ListTile(
                    title: Text('${row['status']}'.replaceAll('_', ' ')),
                    trailing: Text('${row['count']} reservations'),
                  ),
                ),
              SectionHeading(
                'Last ${data?['periodDays'] ?? 30} days · ${data?['timezone'] ?? 'UTC'}',
              ),
              const Text(
                'Fulfilled order value is separate from settled earnings.',
              ),
              if (daily.isEmpty)
                emptyState('No order activity in this period.'),
              for (final row in daily)
                ListTile(
                  title: Text('${row['day']} · ${row['currency']}'),
                  subtitle: Text('${row['orders']} orders'),
                  trailing: Text(_fulfilled(row)),
                ),
            ],
          ],
        );
      },
    );
  }
}

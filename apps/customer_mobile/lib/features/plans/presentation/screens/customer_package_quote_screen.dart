import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../cart/data/cart_models.dart' show formatMinorUnitsBigInt;
import '../../application/plans_controller.dart';
import '../../data/models/package_models.dart';

/// Package details and non-binding server quote. Choosing guests, date or
/// add-ons invalidates the old estimate until a new server quote arrives.
class CustomerPackageQuoteScreen extends StatefulWidget {
  const CustomerPackageQuoteScreen({
    required this.details, required this.selection, super.key,
  });
  final PackageDetails details;
  final PackageSelectionController selection;

  @override
  State<CustomerPackageQuoteScreen> createState() => _CustomerPackageQuoteScreenState();
}

class _CustomerPackageQuoteScreenState extends State<CustomerPackageQuoteScreen> {
  bool get _active => widget.selection.package?.id == widget.details.package.id;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addPostFrameCallback((_) {
      if (mounted && _active) widget.selection.refreshQuote();
    });
  }

  Future<void> _date() async {
    final today = DateUtils.dateOnly(DateTime.now());
    final day = await showDatePicker(
      context: context, initialDate: today.add(const Duration(days: 1)),
      firstDate: today, lastDate: today.add(const Duration(days: 365)),
    );
    if (day == null || !mounted || !_active) return;
    final time = await showTimePicker(context: context,
      initialTime: const TimeOfDay(hour: 18, minute: 0));
    if (time == null || !mounted || !_active) return;
    final selected = DateTime(day.year, day.month, day.day, time.hour, time.minute);
    if (!selected.isAfter(DateTime.now())) {
      ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Choose a future date and time.')));
      return;
    }
    widget.selection.setDate(selected.toUtc());
  }

  @override
  Widget build(BuildContext context) {
    final selection = widget.selection;
    final package = widget.details.package;
    return Scaffold(
      backgroundColor: FajiColors.background,
      appBar: AppBar(title: const Text('Plan details')),
      body: AnimatedBuilder(animation: selection, builder: (context, _) {
        if (!_active) return const Center(child: Text('Plan selection is no longer available.'));
        final loading = selection.state == QuoteLoadState.loading;
        final quote = selection.quote;
        return ListView(padding: const EdgeInsets.all(20), children: [
          Text(package.name, style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w800)),
          Text('${package.businessName} · ${package.branchName}',
            style: const TextStyle(color: FajiColors.textSecondary)),
          if (package.description != null) ...[
            const SizedBox(height: 12), Text(package.description!),
          ],
          const SizedBox(height: 18),
          if (widget.details.components.isNotEmpty)
            Card(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
              const ListTile(title: Text('What’s included')),
              for (final component in widget.details.components)
                ListTile(
                  leading: const Icon(Icons.check_circle_outline, color: FajiColors.primary),
                  title: Text(component.name),
                  trailing: Text('×${component.quantity}'),
                ),
            ])),
          const SizedBox(height: 12),
          Card(child: Column(children: [
            ListTile(
              title: const Text('Number of guests'),
              subtitle: Text('${package.minGuests}–${package.maxGuests} guests'),
              trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                IconButton(tooltip: 'Remove guest',
                  onPressed: selection.guests <= package.minGuests ? null
                      : () => selection.setGuests(selection.guests - 1),
                  icon: const Icon(Icons.remove_circle_outline)),
                Text('${selection.guests}'),
                IconButton(tooltip: 'Add guest',
                  onPressed: selection.guests >= package.maxGuests ? null
                      : () => selection.setGuests(selection.guests + 1),
                  icon: const Icon(Icons.add_circle_outline)),
              ]),
            ),
            ListTile(
              leading: const Icon(Icons.calendar_today_outlined),
              title: const Text('Date and time (optional)'),
              subtitle: Text(selection.startsAt == null ? 'Choose a future date'
                : '${MaterialLocalizations.of(context).formatMediumDate(selection.startsAt!.toLocal())} · ${TimeOfDay.fromDateTime(selection.startsAt!.toLocal()).format(context)}'),
              onTap: _date,
              trailing: selection.startsAt == null ? const Icon(Icons.chevron_right)
                : IconButton(tooltip: 'Clear date', onPressed: () => selection.setDate(null), icon: const Icon(Icons.close)),
            ),
          ])),
          const SizedBox(height: 12),
          if (selection.availableAddons.isNotEmpty)
            Card(child: Column(children: [
              const ListTile(title: Text('Optional add-ons')),
              for (final addon in selection.availableAddons)
                ListTile(
                  title: Text(addon.name),
                  subtitle: Text(formatMinorUnitsBigInt(addon.priceMinor, addon.currency)),
                  trailing: Row(mainAxisSize: MainAxisSize.min, children: [
                    IconButton(tooltip: 'Remove ${addon.name}',
                      onPressed: (selection.selectedAddons[addon.catalogueId] ?? 0) == 0
                        ? null : () => selection.setAddonQuantity(addon.catalogueId, selection.selectedAddons[addon.catalogueId]! - 1),
                      icon: const Icon(Icons.remove_circle_outline)),
                    Text('${selection.selectedAddons[addon.catalogueId] ?? 0}'),
                    IconButton(tooltip: 'Add ${addon.name}',
                      onPressed: (selection.selectedAddons[addon.catalogueId] ?? 0) >= addon.maxQuantity
                        ? null : () => selection.setAddonQuantity(addon.catalogueId, (selection.selectedAddons[addon.catalogueId] ?? 0) + 1),
                      icon: const Icon(Icons.add_circle_outline)),
                  ]),
                ),
            ])),
          const SizedBox(height: 14),
          Card(child: Padding(padding: const EdgeInsets.all(18), child: Column(
            crossAxisAlignment: CrossAxisAlignment.start, children: [
              const Text('Server estimate', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 18)),
              const SizedBox(height: 10),
              if (loading) const LinearProgressIndicator()
              else if (quote != null) ...[
                Text(formatMinorUnitsBigInt(quote.totalMinor, quote.currency),
                  style: const TextStyle(fontSize: 25, fontWeight: FontWeight.w800, color: FajiColors.primary)),
                Text('For ${quote.guests} guests · no capacity held'),
              ] else
                Text(selection.state == QuoteLoadState.error ? 'Estimate unavailable. Try again.' : 'Update the estimate for your current selection.'),
              const SizedBox(height: 10),
              const Text('An estimate is not a confirmed booking. Checkout is not enabled for package quotes.',
                style: TextStyle(color: FajiColors.textSecondary)),
            ],
          ))),
          const SizedBox(height: 12),
          FilledButton(onPressed: loading ? null : selection.refreshQuote,
            child: Text(loading ? 'Getting estimate…' : 'Update estimate')),
        ]);
      }),
    );
  }
}

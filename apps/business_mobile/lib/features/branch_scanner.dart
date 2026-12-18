import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../core/business_controller.dart';
import '../core/models.dart';
import '../shared/business_ui.dart';

final _uuid = RegExp(r'^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$', caseSensitive: false);

(String, String?)? guestProof(String raw, {bool manual = false}) {
  final value = raw.trim();
  const prefix = 'fajify:reservation:';
  if (manual && _uuid.hasMatch(value)) return (value.toLowerCase(), null);
  if (value.startsWith(prefix)) {
    final id = value.substring(prefix.length);
    return _uuid.hasMatch(id) ? (id.toLowerCase(), null) : null;
  }
  final id = value.split('.').first;
  if (!_uuid.hasMatch(id) ||
      !RegExp(r'^[a-f0-9-]{36}\.[a-f0-9]{48}\.[\w-]{1,80}\.[a-f0-9]{64}$').hasMatch(value)) {
    return null;
  }
  return (id, value);
}

(String, String)? orderProof(String raw) {
  final match = RegExp(r'^FAJI-ORDER:1:([a-f0-9-]{36}):([A-F0-9]{16})$').firstMatch(raw.trim());
  return match == null ? null : (match[1]!, match[2]!);
}

Future<void> scanBranch(BuildContext context, BusinessController controller,
    {required bool order}) async {
  final scope = (controller.businessId, controller.selectedBranchId);
  final result = await showDialog<(String, String?)>(
    context: context,
    builder: (_) => _Scanner(order: order, orders: controller.data.orders),
  );
  if (!context.mounted || result == null ||
      scope != (controller.businessId, controller.selectedBranchId)) {
    return;
  }
  final ok = order
      ? await controller.verifyRecipient(result.$1, result.$2!)
      : await controller.admitGuest(result.$1, result.$2);
  if (!context.mounted || scope != (controller.businessId, controller.selectedBranchId)) {
    return;
  }
  ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ok
      ? (order ? 'Order completed' : 'Guest checked in')
      : 'Verification failed. Check the record before retrying.')));
}

class _Scanner extends StatefulWidget {
  const _Scanner({required this.order, required this.orders});
  final bool order;
  final List<MerchantOrder> orders;
  @override
  State<_Scanner> createState() => _ScannerState();
}

class _ScannerState extends State<_Scanner> {
  bool camera = true;
  String? error;
  String? label;
  (String, String?)? proof;

  void capture(String value) {
    if (!mounted || !camera) return;
    setState(() {
      camera = false;
      if (widget.order) {
        final data = orderProof(value);
        final match = widget.orders.where((o) => o.needsProof && !o.paymentBlocked && o.id == data?.$1).firstOrNull;
        if (match == null) {
          error = 'No matching ready order at this branch.';
          return;
        }
        proof = data;
        label = '${match.id} · ${money(match.amount, currency: match.currency)}';
      } else {
        proof = guestProof(value);
        if (proof == null) error = 'Invalid guest ticket.';
      }
    });
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    scrollable: true,
    title: Text(widget.order ? 'Verify order recipient' : 'Guest check-in'),
    content: SizedBox(width: 320, child: Column(mainAxisSize: MainAxisSize.min, children: [
      if (camera)
        AspectRatio(aspectRatio: 1, child: MobileScanner(
          errorBuilder: (_, error) => Center(child: Text(widget.order
              ? 'Camera unavailable. Enter the code on the order.'
              : 'Camera unavailable. Enter the ticket ID.')),
          onDetect: (captureResult) {
            for (final code in captureResult.barcodes) {
              if (code.format == BarcodeFormat.qrCode && code.rawValue != null) {
                capture(code.rawValue!);
                break;
              }
            }
          },
        )),
      if (error != null) Text(error!, style: const TextStyle(color: amber)),
      if (proof != null && label != null) Text(label!),
      if (!widget.order && proof != null && label == null && !manual)
        Text(proof!.$1),
      if (!widget.order && manual)
        TextField(autofocus: true, autocorrect: false, enableSuggestions: false,
          decoration: const InputDecoration(labelText: 'Ticket ID'),
          onChanged: (v) => setState(() => proof = guestProof(v, manual: true))),
      if (!widget.order && !manual && proof == null)
        TextButton(onPressed: () => setState(() {
          manual = true;
          camera = false;
          error = null;
        }), child: const Text('Enter ticket ID')),
      if (!camera)
        TextButton(onPressed: () => setState(() {
          camera = true;
          manual = false;
          proof = null;
          label = null;
          error = null;
        }), child: const Text('Scan again')),
    ])),
    actions: [
      TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
      FilledButton(onPressed: proof == null ? null : () => Navigator.pop(context, proof),
        child: Text(widget.order ? 'Verify and complete' : 'Verify and check in')),
    ],
  );

  bool manual = false;
}

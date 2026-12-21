import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';

import '../core/business_controller.dart';
import '../core/models.dart';
import '../shared/business_language.dart';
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
    builder: (_) => BranchScannerDialog(order: order, orders: controller.data.orders),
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


/// A bounded dialog keeps camera layout independent from the title and controls.
class BranchScannerDialog extends StatefulWidget {
  const BranchScannerDialog({
    super.key,
    required this.order,
    required this.orders,
    this.cameraBuilder,
  });

  final bool order;
  final List<MerchantOrder> orders;
  @visibleForTesting
  final Widget Function(BuildContext, ValueChanged<String>)? cameraBuilder;

  @override
  State<BranchScannerDialog> createState() => _BranchScannerDialogState();
}

class _BranchScannerDialogState extends State<BranchScannerDialog> {
  bool camera = true;
  bool manual = false;
  String? error;
  String? label;
  String? manualOrder;
  String manualCode = '';
  (String, String?)? proof;
  static final _recipientCode = RegExp(r'^[A-F0-9]{16}$');

  List<MerchantOrder> get readyOrders => widget.orders
      .where((order) => order.needsProof && !order.paymentBlocked)
      .toList(growable: false);

  void capture(String value) {
    if (!mounted || !camera) return;
    setState(() {
      camera = false;
      if (widget.order) {
        final data = orderProof(value);
        final match = readyOrders.where((order) => order.id == data?.$1).firstOrNull;
        if (match == null) {
          error = 'No matching ready order at this branch.';
          return;
        }
        proof = data;
        label = '${match.id} · ${orderAmount(match)}';
      } else {
        proof = guestProof(value);
        if (proof == null) error = 'Invalid guest ticket.';
      }
    });
  }

  void changeMode({required bool useCamera}) {
    setState(() {
      camera = useCamera;
      manual = !useCamera;
      proof = null;
      error = null;
      label = null;
      manualOrder = null;
      manualCode = '';
    });
  }

  Widget cameraMessage(String message, IconData icon) {
    final colors = Theme.of(context).colorScheme;
    return ColoredBox(
      color: colors.surfaceContainerHighest,
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(14),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Icon(icon, color: colors.onSurfaceVariant),
              const SizedBox(height: 8),
              Text(
                context.businessText(message),
                textAlign: TextAlign.center,
                style: TextStyle(color: colors.onSurfaceVariant),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget scanner(BuildContext context) {
    return widget.cameraBuilder?.call(context, capture) ??
        MobileScanner(
          placeholderBuilder: (_) => cameraMessage(
            'Starting camera…',
            Icons.qr_code_scanner,
          ),
          errorBuilder: (_, issue) => cameraMessage(
            issue.errorCode == MobileScannerErrorCode.permissionDenied
                ? 'Camera access denied. Allow Camera in device settings, or use manual entry.'
                : 'Camera unavailable. Use manual entry or reopen the scanner.',
            Icons.no_photography_outlined,
          ),
          onDetect: (result) {
            for (final code in result.barcodes) {
              if (code.format == BarcodeFormat.qrCode && code.rawValue != null) {
                capture(code.rawValue!);
                break;
              }
            }
          },
        );
  }

  @override
  Widget build(BuildContext context) {
    final colors = Theme.of(context).colorScheme;
    final eligible = widget.order ? readyOrders : const <MerchantOrder>[];
    final result = widget.order && manual
        ? (eligible.any((order) => order.id == manualOrder) &&
                  _recipientCode.hasMatch(manualCode)
              ? (manualOrder!, manualCode)
              : null)
        : proof;
    String t(String message) => context.businessText(message);

    return Dialog(
      insetPadding: const EdgeInsets.symmetric(horizontal: 16, vertical: 16),
      constraints: const BoxConstraints(maxWidth: 440),
      child: SizedBox(
        width: 440,
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(20),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      t(widget.order ? 'Verify order recipient' : 'Guest check-in'),
                      style: Theme.of(context).textTheme.titleLarge,
                    ),
                  ),
                  IconButton(
                    tooltip: t('Close'),
                    onPressed: () => Navigator.pop(context),
                    icon: const Icon(Icons.close),
                  ),
                ],
              ),
              if (!manual && proof == null)
                OutlinedButton(
                  onPressed: () => changeMode(useCamera: false),
                  child: Text(t(widget.order ? 'Enter recipient code' : 'Enter ticket ID')),
                ),
              if (camera) ...[
                Text(t('Point the camera at the QR code, or enter the code manually.')),
                const SizedBox(height: 12),
                LayoutBuilder(
                  builder: (context, constraints) => SizedBox(
                    height: constraints.maxWidth.clamp(140.0, 250.0).toDouble(),
                    child: ClipRRect(
                      borderRadius: BorderRadius.circular(12),
                      child: scanner(context),
                    ),
                  ),
                ),
              ],
              if (error != null) ...[
                const SizedBox(height: 12),
                Semantics(
                  liveRegion: true,
                  child: Text(t(error!), style: TextStyle(color: colors.error)),
                ),
              ],
              if (proof != null && !manual) ...[
                const SizedBox(height: 12),
                Text(label ?? proof!.$1),
              ],
              if (manual && widget.order) ...[
                const SizedBox(height: 12),
                if (eligible.isEmpty)
                  Text(t('No orders at this branch are ready for recipient verification.'))
                else ...[
                  DropdownButtonFormField<String>(
                    initialValue: manualOrder,
                    isExpanded: true,
                    decoration: InputDecoration(labelText: t('Ready order')),
                    items: [
                      for (final order in eligible)
                        DropdownMenuItem(
                          value: order.id,
                          child: Text(
                            '${order.title} · ${order.id}',
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                    ],
                    onChanged: (value) => setState(() => manualOrder = value),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    autocorrect: false,
                    enableSuggestions: false,
                    textCapitalization: TextCapitalization.characters,
                    decoration: InputDecoration(
                      labelText: t('Recipient code'),
                      helperText: t('Use the 16-character code from the recipient.'),
                      helperMaxLines: 2,
                    ),
                    onChanged: (value) => setState(() {
                      manualCode = value.replaceAll(RegExp(r'\s+'), '').toUpperCase();
                    }),
                  ),
                ],
              ],
              if (manual && !widget.order) ...[
                const SizedBox(height: 12),
                TextField(
                  autocorrect: false,
                  enableSuggestions: false,
                  decoration: InputDecoration(labelText: t('Ticket ID')),
                  onChanged: (value) => setState(() => proof = guestProof(value, manual: true)),
                ),
              ],
              const SizedBox(height: 14),
              if (!camera)
                TextButton(
                  onPressed: () => changeMode(useCamera: true),
                  child: Text(t('Scan again')),
                ),
              FilledButton(
                onPressed: result == null ? null : () => Navigator.pop(context, result),
                child: Text(t(widget.order ? 'Verify and complete' : 'Verify and check in')),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

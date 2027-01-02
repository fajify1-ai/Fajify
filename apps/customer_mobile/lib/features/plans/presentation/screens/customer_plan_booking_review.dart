import 'package:flutter/material.dart';

import '../../../../core/customer_api/customer_api.dart';
import '../../../../core/theme/faji_colors.dart';
import '../../../cart/data/cart_models.dart' show formatMinorUnitsBigInt;
import '../../data/repositories/planning_repository.dart';

/// An explicit review of the exact recommendation. The backend owns the
/// transaction and payment collection is not enabled in this build.
class CustomerPlanBookingReview extends StatefulWidget {
  const CustomerPlanBookingReview({
    required this.selection,
    required this.repository,
    required this.subject,
    required this.currentSubject,
    required this.accountChanges,
    super.key,
  });
  final PlanBookingSelection selection;
  final CustomerPlanningRepository repository;
  final String subject;
  final String? Function() currentSubject;
  final Listenable accountChanges;

  @override
  State<CustomerPlanBookingReview> createState() =>
      _CustomerPlanBookingReviewState();
}

class _CustomerPlanBookingReviewState extends State<CustomerPlanBookingReview> {
  final _name = TextEditingController();
  final _requestKey = createRequestKey();
  String? _submittedName;
  PlanBookingHold? _hold;
  bool _busy = false;
  bool _stale = false;
  bool _accountChanged = false;
  String? _error;

  bool get _active =>
      !_accountChanged && widget.currentSubject() == widget.subject;

  @override
  void initState() {
    super.initState();
    widget.accountChanges.addListener(_accountChange);
  }

  void _accountChange() {
    if (widget.currentSubject() != widget.subject && !_accountChanged) {
      setState(() {
        _accountChanged = true;
        _hold = null;
        _submittedName = null;
        _error = null;
        _name.clear();
      });
    }
  }

  @override
  void dispose() {
    widget.accountChanges.removeListener(_accountChange);
    _name.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    final selection = widget.selection;
    if (!_active || _busy || _stale || _hold != null || !selection.supportsHold) {
      return;
    }
    final name = _submittedName ?? _name.text.trim();
    if (name.isEmpty || name.length > 120) {
      setState(() => _error = 'Enter the guest name.');
      return;
    }
    setState(() {
      _busy = true;
      _error = null;
    });
    try {
      // Before the first write verify revision and exact recommendation. An
      // ambiguous write retry must reuse the same key/input without a fresh
      // availability check: the earlier write may itself have taken capacity.
      if (_submittedName == null) {
        final plan = await widget.repository.get(selection.plan.id);
        if (!mounted || !_active) return;
        if (!selection.matchesPlan(plan)) {
          setState(() => _stale = true);
          return;
        }
        final page = await widget.repository.recommendations(plan.id);
        if (!mounted || !_active) return;
        if (!page.items.any(selection.matchesRecommendation)) {
          setState(() => _stale = true);
          return;
        }
        setState(() => _submittedName = name);
      }
      final hold = await widget.repository.createBookingHold(
        selection,
        guestName: name,
        requestKey: _requestKey,
      );
      if (!mounted || !_active) return;
      setState(() => _hold = hold);
    } on CustomerApiError catch (error) {
      if (!mounted || !_active) return;
      setState(() {
        if (error.kind == CustomerApiErrorKind.conflict ||
            error.kind == CustomerApiErrorKind.validation ||
            error.kind == CustomerApiErrorKind.notFound) {
          _stale = true;
          _error = 'The server could not accept this selection. Return to Saved Plans and refresh.';
        } else {
          _error = _submittedName != null
              ? 'The hold outcome is unknown. Retry the same request, not a new booking.'
              : 'Could not check current availability. Try again.';
        }
      });
    } catch (_) {
      if (mounted && _active) {
        setState(
          () => _error = _submittedName != null
              ? 'The hold outcome is unknown. Retry the same request, not a new booking.'
              : 'Could not check current availability. Try again.',
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final item = widget.selection.item;
    final plan = widget.selection.plan;
    final date = item.startsAt.toLocal();
    final money = formatMinorUnitsBigInt(item.totalMinor, item.currency);
    final hold = _hold;
    return PopScope(
      canPop: !_busy,
      child: Scaffold(
        appBar: AppBar(title: const Text('Review booking')),
        body: !_active
            ? const Center(child: Text('Sign in to review your booking.'))
            : ListView(
                padding: const EdgeInsets.all(20),
                children: [
                  Card(
                    child: Padding(
                      padding: const EdgeInsets.all(18),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            item.name,
                            style: Theme.of(context).textTheme.titleLarge,
                          ),
                          const SizedBox(height: 12),
                          Text(
                            '${MaterialLocalizations.of(context).formatMediumDate(date)} · ${TimeOfDay.fromDateTime(date).format(context)}',
                          ),
                          Text('${plan.guests} guests'),
                          const SizedBox(height: 8),
                          Text(
                            'Quoted total: $money',
                            style: const TextStyle(
                              fontWeight: FontWeight.w800,
                              color: FajiColors.primary,
                            ),
                          ),
                          const Text(
                            'Exact date, time and guest count from your saved plan.',
                          ),
                        ],
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                  if (!widget.selection.supportsHold)
                    const Card(
                      child: ListTile(
                        leading: Icon(Icons.info_outline),
                        title: Text(
                          'Exact booking is not available for this option',
                        ),
                        subtitle: Text(
                          'Your selection is preserved. The current booking service cannot safely submit this exact slot and price. No booking or payment was created.',
                        ),
                      ),
                    )
                  else if (hold == null) ...[
                    const Text(
                      'This creates a temporary server hold only. Payment collection is not enabled in this build. No charge or completed booking will be created.',
                    ),
                    const SizedBox(height: 12),
                    TextField(
                      controller: _name,
                      enabled: !_busy && _submittedName == null && !_stale,
                      maxLength: 120,
                      decoration: const InputDecoration(
                        labelText: 'Guest name',
                      ),
                    ),
                    FilledButton(
                      onPressed: _busy || _stale ? null : _submit,
                      child: Text(
                        _submittedName == null
                            ? 'Request temporary hold'
                            : 'Retry same hold',
                      ),
                    ),
                    if (_stale)
                      const Text(
                        'The saved plan, price or availability has changed. Return to Saved Plans and refresh.',
                      ),
                  ] else ...[
                    Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Text('Server hold status: ${hold.status}'),
                            Text('Hold reference: ${hold.id}'),
                            Text(
                              'Expires: ${MaterialLocalizations.of(context).formatMediumDate(hold.expiresAt.toLocal())} · ${TimeOfDay.fromDateTime(hold.expiresAt.toLocal()).format(context)}',
                            ),
                            const Text(
                              'Payment has not been verified. This is not a completed booking.',
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],
                  if (_busy) const LinearProgressIndicator(),
                  if (_error != null)
                    Text(
                      _error!,
                      style: const TextStyle(color: FajiColors.primary),
                    ),
                ],
              ),
      ),
    );
  }
}

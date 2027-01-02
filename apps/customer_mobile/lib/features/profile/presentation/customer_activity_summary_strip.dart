import 'package:flutter/material.dart';

import '../../../core/theme/faji_colors.dart';
import '../../customer_app_services.dart';
import '../application/customer_activity_summary.dart';

class CustomerActivitySummaryStrip extends StatefulWidget {
  const CustomerActivitySummaryStrip({
    required this.subject,
    this.onBookings,
    this.onEvents,
    this.onReviews,
    super.key,
  });
  final String? subject;
  final VoidCallback? onBookings, onEvents, onReviews;

  @override
  State<CustomerActivitySummaryStrip> createState() =>
      _CustomerActivitySummaryStripState();
}

class _CustomerActivitySummaryStripState
    extends State<CustomerActivitySummaryStrip> {
  CustomerAppServices? _services;
  String? _subject;
  bool _visible = false;
  int _generation = 0;
  final _counts = <CustomerActivityKind, int?>{};
  final _loading = <CustomerActivityKind>{};

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _bind();
  }

  @override
  void didUpdateWidget(CustomerActivitySummaryStrip oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.subject != oldWidget.subject) _bind();
  }

  void _bind() {
    final services = CustomerServicesScope.maybeOf(context);
    final visible = ModalRoute.isCurrentOf(context) ?? true;
    final subject = services?.subject == widget.subject ? widget.subject : null;
    final changed = services != _services || subject != _subject;
    if (changed) {
      ++_generation;
      _counts.clear();
      _loading.clear();
      _services = services;
      _subject = subject;
    }
    if ((changed || (!_visible && visible)) && visible && subject != null) {
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (mounted && _subject == subject) _refresh();
      });
    }
    _visible = visible;
  }

  Future<void> _refresh() async {
    final services = _services;
    final subject = _subject;
    if (services == null || subject == null || services.subject != subject) {
      return;
    }
    final generation = ++_generation;
    setState(() {
      _counts.clear();
      _loading.addAll(CustomerActivityKind.values);
    });
    final repository = CustomerActivitySummaryRepository(
      services.api,
      () => services.subject,
    );
    await Future.wait(
      CustomerActivityKind.values.map((kind) async {
        int? value;
        try {
          value = await repository.count(kind, subject);
        } catch (_) {
          // Unknown is deliberately not converted into zero.
        }
        if (!mounted ||
            generation != _generation ||
            services.subject != subject ||
            widget.subject != subject) {
          return;
        }
        setState(() {
          _counts[kind] = value;
          _loading.remove(kind);
        });
      }),
    );
  }

  @override
  Widget build(BuildContext context) {
    final current =
        _services?.subject == widget.subject && _subject == widget.subject;
    return Container(
      decoration: BoxDecoration(
        color: Theme.of(context).brightness == Brightness.dark
            ? const Color(0xFF2A2A2A)
            : const Color(0xFFF8F8F8),
        borderRadius: BorderRadius.circular(16),
      ),
      child: Column(
        children: [
          Row(
            children: [
              _cell(
                CustomerActivityKind.bookings,
                'Bookings',
                widget.onBookings,
                current,
              ),
              Container(
                width: 1,
                height: 48,
                color: Theme.of(context).dividerColor,
              ),
              _cell(
                CustomerActivityKind.events,
                'Events',
                widget.onEvents,
                current,
              ),
              Container(
                width: 1,
                height: 48,
                color: Theme.of(context).dividerColor,
              ),
              _cell(
                CustomerActivityKind.reviews,
                'Reviews',
                widget.onReviews,
                current,
              ),
            ],
          ),
          if (current && _counts.values.any((value) => value == null))
            TextButton(
              onPressed: _refresh,
              child: const Text('Some totals unavailable. Retry'),
            ),
        ],
      ),
    );
  }

  Widget _cell(
    CustomerActivityKind kind,
    String label,
    VoidCallback? action,
    bool current,
  ) => Expanded(
    child: InkWell(
      onTap: action,
      child: Padding(
        padding: const EdgeInsets.symmetric(vertical: 16, horizontal: 4),
        child: Column(
          children: [
            Text(
              current && _loading.contains(kind)
                  ? '…'
                  : current
                  ? _counts[kind]?.toString() ?? '—'
                  : '—',
              key: ValueKey('profile-count-${kind.name}'),
              style: const TextStyle(
                color: FajiColors.primary,
                fontSize: 24,
                fontWeight: FontWeight.w900,
              ),
            ),
            Text(
              label,
              style: TextStyle(
                fontSize: 11,
                color: Theme.of(context).colorScheme.onSurfaceVariant,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

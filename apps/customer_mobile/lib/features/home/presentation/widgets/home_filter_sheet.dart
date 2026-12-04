import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';

class HomeFilterSheet extends StatefulWidget {
  const HomeFilterSheet({super.key, this.location, required this.onApply});

  final String? location;
  final ValueChanged<String?> onApply;

  @override
  State<HomeFilterSheet> createState() => _HomeFilterSheetState();
}

class _HomeFilterSheetState extends State<HomeFilterSheet> {
  late final TextEditingController _locationController = TextEditingController(
    text: widget.location ?? '',
  );
  bool _applying = false;

  @override
  void dispose() {
    _locationController.dispose();
    super.dispose();
  }

  void _clear() {
    _locationController.clear();
    setState(() {});
  }

  void _apply() {
    if (_applying) return;
    setState(() => _applying = true);
    final literalLocation = _locationController.text.trim();
    widget.onApply(literalLocation.isEmpty ? null : literalLocation);
  }

  @override
  Widget build(BuildContext context) {
    return SafeArea(
      child: Padding(
        padding: EdgeInsets.fromLTRB(
          20,
          18,
          20,
          18 + MediaQuery.viewInsetsOf(context).bottom,
        ),
        child: SingleChildScrollView(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Row(
                children: [
                  Text(
                    'Filter',
                    style: Theme.of(context).textTheme.titleLarge
                        ?.copyWith(fontWeight: FontWeight.w700),
                  ),
                  const Spacer(),
                  TextButton(
                    key: const ValueKey('home-filter-clear'),
                    onPressed: _clear,
                    child: const Text(
                      'Clear all',
                      style: TextStyle(
                        color: FajiColors.primary,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  IconButton(
                    tooltip: 'Close filters',
                    onPressed: () => Navigator.of(context).maybePop(),
                    icon: const Icon(Icons.close_rounded),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              _label('LOCATION'),
              TextField(
                key: const ValueKey('home-filter-location'),
                controller: _locationController,
                textCapitalization: TextCapitalization.words,
                textInputAction: TextInputAction.done,
                maxLength: 120,
                decoration: InputDecoration(
                  hintText: 'Enter a location',
                  prefixIcon: const Icon(Icons.location_on_outlined),
                  counterText: '',
                  filled: true,
                  fillColor: FajiColors.background,
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: const BorderSide(color: FajiColors.border),
                  ),
                  enabledBorder: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(12),
                    borderSide: const BorderSide(color: FajiColors.border),
                  ),
                ),
              ),
              const SizedBox(height: 4),
              const Text(
                'Matches the location text you enter. Multiple locations and map radius are not available.',
                style: TextStyle(
                  color: FajiColors.textSecondary,
                  fontSize: 12,
                  height: 1.35,
                ),
              ),
              const SizedBox(height: 20),
              _label('BUDGET'),
              const _UnavailableFilterNote(
                key: ValueKey('home-filter-budget-unavailable'),
                text: 'Budget filtering is not available yet.',
                icon: Icons.payments_outlined,
              ),
              const SizedBox(height: 18),
              _label('RATING'),
              const _UnavailableFilterNote(
                key: ValueKey('home-filter-rating-unavailable'),
                text: 'Rating filtering is not available yet.',
                icon: Icons.star_outline_rounded,
              ),
              const SizedBox(height: 22),
              SizedBox(
                width: double.infinity,
                height: 52,
                child: FilledButton(
                  key: const ValueKey('home-filter-apply'),
                  onPressed: _applying ? null : _apply,
                  style: FilledButton.styleFrom(
                    backgroundColor: FajiColors.primary,
                    shape: RoundedRectangleBorder(
                      borderRadius: BorderRadius.circular(12),
                    ),
                  ),
                  child: Text(_applying ? 'Applying…' : 'Apply Filters'),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _label(String text) => Padding(
    padding: const EdgeInsets.only(bottom: 9),
    child: Text(
      text,
      style: const TextStyle(
        fontFamily: FajiTypography.bodyFamily,
        color: FajiColors.textSecondary,
        fontSize: 12,
        fontWeight: FontWeight.w800,
        letterSpacing: .7,
      ),
    ),
  );
}

class _UnavailableFilterNote extends StatelessWidget {
  const _UnavailableFilterNote({
    super.key,
    required this.text,
    required this.icon,
  });

  final String text;
  final IconData icon;

  @override
  Widget build(BuildContext context) => Semantics(
    enabled: false,
    label: text,
    child: Container(
      width: double.infinity,
      constraints: const BoxConstraints(minHeight: 48),
      padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
      decoration: BoxDecoration(
        color: FajiColors.background,
        border: Border.all(color: FajiColors.border),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Row(
        children: [
          Icon(icon, color: FajiColors.textSecondary, size: 20),
          const SizedBox(width: 9),
          Expanded(
            child: Text(
              text,
              style: const TextStyle(
                color: FajiColors.textSecondary,
                fontSize: 13,
              ),
            ),
          ),
        ],
      ),
    ),
  );
}

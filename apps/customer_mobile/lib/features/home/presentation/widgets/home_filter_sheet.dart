import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';

@immutable
class HomeDemoFilters {
  const HomeDemoFilters({this.budget, this.minimumRating});

  final String? budget;
  final double? minimumRating;
}

class HomeFilterSheet extends StatefulWidget {
  const HomeFilterSheet({
    super.key,
    this.location,
    this.demoMode = false,
    this.ratingAvailable = false,
    this.demoFilters,
    this.onDemoFiltersApply,
    required this.onApply,
  });

  final String? location;
  final bool demoMode;
  final bool ratingAvailable;
  final HomeDemoFilters? demoFilters;
  final ValueChanged<HomeDemoFilters?>? onDemoFiltersApply;
  final ValueChanged<String?> onApply;

  @override
  State<HomeFilterSheet> createState() => _HomeFilterSheetState();
}

class _HomeFilterSheetState extends State<HomeFilterSheet> {
  late final TextEditingController _locationController = TextEditingController(
    text: widget.location ?? '',
  );
  String? _budget;
  String? _rating;
  bool _applying = false;

  @override
  void initState() {
    super.initState();
    _budget = widget.demoFilters?.budget;
    _rating = widget.demoFilters?.minimumRating == null
        ? 'Any'
        : '${widget.demoFilters!.minimumRating!.toStringAsFixed(1)}+';
  }

  @override
  void dispose() {
    _locationController.dispose();
    super.dispose();
  }

  void _clear() {
    _locationController.clear();
    setState(() {
      _budget = null;
      _rating = 'Any';
    });
  }

  void _apply() {
    if (_applying) return;
    setState(() => _applying = true);
    final literalLocation = _locationController.text.trim();
    widget.onDemoFiltersApply?.call(
      (widget.demoMode || widget.ratingAvailable) &&
              ((widget.demoMode && _budget != null) ||
                  (_rating != null && _rating != 'Any'))
          ? HomeDemoFilters(
              budget: widget.demoMode ? _budget : null,
              minimumRating: _rating == null || _rating == 'Any'
                  ? null
                  : double.tryParse(_rating!.replaceAll('+', '')),
            )
          : null,
    );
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
              const SizedBox(height: 10),
              Wrap(
                spacing: 7,
                runSpacing: 7,
                children: [
                  for (final location in const [
                    'Lekki',
                    'Victoria Island',
                    'Ikeja',
                    'Ikoyi',
                    'Yaba',
                    'Surulere',
                  ])
                    ActionChip(
                      label: Text(location),
                      onPressed: () =>
                          setState(() => _locationController.text = location),
                      shape: const StadiumBorder(),
                      side: const BorderSide(color: FajiColors.border),
                    ),
                ],
              ),
              const SizedBox(height: 20),
              _label('BUDGET'),
              if (widget.demoMode)
                _demoChoices(
                  options: const [
                    'Under ₦10k',
                    '₦10k–₦30k',
                    '₦30k–₦60k',
                    '₦60k–₦100k',
                    '₦100k+',
                  ],
                  selected: _budget,
                  onSelected: (value) =>
                      setState(() => _budget = _budget == value ? null : value),
                )
              else
                const _UnavailableFilterNote(
                  key: ValueKey('home-filter-budget-unavailable'),
                  text: 'Budget filtering is not available yet.',
                  icon: Icons.payments_outlined,
                ),
              const SizedBox(height: 18),
              _label('RATING'),
              if (widget.demoMode || widget.ratingAvailable)
                _demoChoices(
                  options: const ['4.5+', '4.0+', '3.5+', 'Any'],
                  selected: _rating,
                  onSelected: (value) => setState(
                    () => _rating = value == 'Any' || _rating == value
                        ? 'Any'
                        : value,
                  ),
                )
              else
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

  Widget _demoChoices({
    required List<String> options,
    required String? selected,
    required ValueChanged<String> onSelected,
  }) => Wrap(
    spacing: 8,
    runSpacing: 8,
    children: [
      for (final option in options)
        ChoiceChip(
          label: Text(option),
          selected: selected == option,
          onSelected: (_) => onSelected(option),
          selectedColor: FajiColors.primary,
          labelStyle: TextStyle(
            color: selected == option ? Colors.white : FajiColors.textPrimary,
            fontWeight: FontWeight.w600,
          ),
          shape: const StadiumBorder(),
          side: BorderSide(
            color: selected == option ? FajiColors.primary : FajiColors.border,
          ),
          showCheckmark: false,
        ),
    ],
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

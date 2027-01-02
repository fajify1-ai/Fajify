import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';

const homeCategories = [
  'All',
  'Restaurant',
  'Beach',
  'Cinema',
  'Park',
  'Bar',
  'Club',
  'Outdoor',
];

// Exact categories supported by the current public discovery API.
const liveHomeCategories = [
  'All',
  'Products',
  'Services',
  'Packages',
  'Events',
];

class HomeCategoryFilter extends StatelessWidget {
  const HomeCategoryFilter({
    super.key,
    required this.selectedCategory,
    required this.onSelected,
    this.enabledCategories = const {'All'},
    this.categories = homeCategories,
  });

  final String selectedCategory;
  final ValueChanged<String> onSelected;

  /// Presentation labels are venue types, not the API's offering categories.
  final Set<String> enabledCategories;
  final List<String> categories;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      key: const ValueKey('home-category-viewport'),
      height: 44,
      child: ListView.separated(
        key: const ValueKey('home-category-scroll'),
        scrollDirection: Axis.horizontal,
        physics: const BouncingScrollPhysics(),
        // The prototype keeps the category row on the same 20px page grid as
        // the header, search field, and venue cards.
        padding: const EdgeInsets.fromLTRB(20, 0, 20, 4),
        itemCount: categories.length,
        separatorBuilder: (_, index) => const SizedBox(width: 10),
        itemBuilder: (context, index) {
          final category = categories[index];
          final enabled = enabledCategories.contains(category);
          final selected = enabled && category == selectedCategory;
          final chip = Material(
            type: MaterialType.transparency,
            child: InkWell(
              onTap: enabled ? () => onSelected(category) : null,
              borderRadius: BorderRadius.circular(24),
              child: AnimatedContainer(
                duration: MediaQuery.disableAnimationsOf(context)
                    ? Duration.zero
                    : const Duration(milliseconds: 160),
                constraints: const BoxConstraints(minHeight: 40),
                padding: const EdgeInsets.symmetric(horizontal: 16),
                alignment: Alignment.center,
                decoration: BoxDecoration(
                  color: selected ? FajiColors.primary : FajiColors.surface,
                  borderRadius: BorderRadius.circular(24),
                  border: Border.all(
                    color: selected ? FajiColors.primary : Colors.transparent,
                    width: 2,
                  ),
                ),
                child: Text(
                  category,
                  style: TextStyle(
                    fontFamily: FajiTypography.bodyFamily,
                    color: selected
                        ? Colors.white
                        : enabled
                        ? FajiColors.textSecondary
                        : FajiColors.textSecondary.withValues(alpha: .62),
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ),
          );
          return Semantics(
            key: ValueKey('home-category-$category'),
            button: true,
            enabled: enabled,
            selected: selected,
            label: enabled
                ? '$category category'
                : '$category venue filter unavailable',
            child: Tooltip(
              message: enabled
                  ? category
                  : 'Venue type filtering is not available yet',
              child: chip,
            ),
          );
        },
      ),
    );
  }
}

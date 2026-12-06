import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';

class HomeSearchBar extends StatelessWidget {
  const HomeSearchBar({
    super.key,
    required this.controller,
    required this.onChanged,
    required this.onFilter,
    required this.filterActive,
    this.onSubmitted,
  });

  final TextEditingController controller;
  final ValueChanged<String> onChanged;
  final ValueChanged<String>? onSubmitted;
  final VoidCallback onFilter;
  final bool filterActive;

  @override
  Widget build(BuildContext context) {
    return Row(
      children: [
        Expanded(
          child: Container(
            height: 52,
            decoration: BoxDecoration(
              color: FajiColors.surface,
              borderRadius: BorderRadius.circular(28),
              border: Border.all(color: FajiColors.border),
            ),
            child: TextField(
              key: const ValueKey('home-search-field'),
              controller: controller,
              onChanged: onChanged,
              onSubmitted: onSubmitted,
              style: const TextStyle(
                fontFamily: FajiTypography.bodyFamily,
                color: FajiColors.textPrimary,
                fontSize: 15,
              ),
              cursorColor: FajiColors.primary,
              textInputAction: TextInputAction.search,
              keyboardType: TextInputType.text,
              textCapitalization: TextCapitalization.sentences,
              maxLength: 120,
              decoration: InputDecoration(
                hintText: 'Search venues and experiences',
                hintStyle: const TextStyle(
                  fontFamily: FajiTypography.bodyFamily,
                  color: FajiColors.textSecondary,
                  fontSize: 13,
                ),
                prefixIcon: const Icon(
                  Icons.search_rounded,
                  size: 22,
                  color: FajiColors.textSecondary,
                  semanticLabel: 'Search',
                ),
                suffixIcon: ValueListenableBuilder<TextEditingValue>(
                  valueListenable: controller,
                  builder: (context, value, _) => value.text.trim().isEmpty
                      ? const SizedBox.shrink()
                      : IconButton(
                          key: const ValueKey('home-search-clear'),
                          tooltip: 'Clear search',
                          onPressed: () {
                            controller.clear();
                            onChanged('');
                          },
                          icon: const Icon(Icons.close_rounded, size: 19),
                        ),
                ),
                border: InputBorder.none,
                focusedBorder: InputBorder.none,
                counterText: '',
                contentPadding: const EdgeInsets.symmetric(vertical: 15),
              ),
            ),
          ),
        ),
        const SizedBox(width: 10),
        Semantics(
          button: true,
          label: filterActive ? 'Filters, active' : 'Open filters',
          child: Stack(
            children: [
              Material(
                color: FajiColors.surface,
                shape: const CircleBorder(),
                child: InkWell(
                  key: const ValueKey('home-filter-open'),
                  onTap: onFilter,
                  customBorder: const CircleBorder(),
                  child: const SizedBox(
                    width: 52,
                    height: 52,
                    child: Icon(
                      Icons.tune_rounded,
                      size: 22,
                      color: FajiColors.textPrimary,
                    ),
                  ),
                ),
              ),
              if (filterActive)
                Positioned(
                  right: 1,
                  top: 1,
                  child: Container(
                    width: 11,
                    height: 11,
                    decoration: const BoxDecoration(
                      color: FajiColors.primary,
                      shape: BoxShape.circle,
                    ),
                  ),
                ),
            ],
          ),
        ),
      ],
    );
  }
}

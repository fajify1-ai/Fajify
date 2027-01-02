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
    this.focusNode,
  });

  final TextEditingController controller;
  final FocusNode? focusNode;
  final ValueChanged<String> onChanged;
  final ValueChanged<String>? onSubmitted;
  final VoidCallback onFilter;
  final bool filterActive;

  @override
  Widget build(BuildContext context) {
    final scheme = Theme.of(context).colorScheme;
    final muted = Theme.of(context).brightness == Brightness.dark
        ? FajiColors.darkMutedForeground
        : const Color(0xff777777);
    return Row(
      children: [
        Expanded(
          child: Container(
            key: const ValueKey('home-search-field-container'),
            height: 48,
            decoration: BoxDecoration(
              color: scheme.surface,
              borderRadius: BorderRadius.circular(99),
              border: Border.all(color: scheme.outline),
            ),
            child: TextField(
              key: const ValueKey('home-search-field'),
              controller: controller,
              focusNode: focusNode,
              onChanged: onChanged,
              onSubmitted: onSubmitted,
              style: TextStyle(
                fontFamily: FajiTypography.bodyFamily,
                color: scheme.onSurface,
                fontSize: 14,
              ),
              cursorColor: FajiColors.primary,
              textInputAction: TextInputAction.search,
              textAlignVertical: TextAlignVertical.center,
              keyboardType: TextInputType.text,
              textCapitalization: TextCapitalization.sentences,
              maxLength: 120,
              decoration: InputDecoration(
                hintText: 'Search venues, events, movies...',
                filled: false,
                enabledBorder: InputBorder.none,
                disabledBorder: InputBorder.none,
                hintStyle: TextStyle(
                  fontFamily: FajiTypography.bodyFamily,
                  color: muted,
                  fontSize: 14,
                ),
                prefixIcon: Icon(
                  Icons.search_rounded,
                  size: 20,
                  color: muted,
                  semanticLabel: 'Search',
                ),
                prefixIconConstraints: const BoxConstraints(
                  minWidth: 52,
                  maxWidth: 52,
                  minHeight: 48,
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
                isDense: true,
                contentPadding: const EdgeInsets.only(
                  right: 16,
                  top: 12,
                  bottom: 12,
                ),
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
                color: scheme.surface,
                shape: const CircleBorder(),
                child: InkWell(
                  key: const ValueKey('home-filter-open'),
                  onTap: onFilter,
                  customBorder: const CircleBorder(),
                  child: SizedBox(
                    width: 48,
                    height: 48,
                    child: DecoratedBox(
                      decoration: BoxDecoration(
                        shape: BoxShape.circle,
                        border: Border.fromBorderSide(
                          BorderSide(color: scheme.outline),
                        ),
                      ),
                      child: Center(
                        child: Icon(Icons.tune_rounded, size: 19, color: muted),
                      ),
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

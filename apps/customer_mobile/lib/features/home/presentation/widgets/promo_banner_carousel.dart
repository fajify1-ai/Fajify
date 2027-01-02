import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';
import '../../data/models/home_promo.dart';

class PromoBannerCarousel extends StatefulWidget {
  const PromoBannerCarousel({
    super.key,
    required this.items,
    this.onCtaPressed,
    this.autoplay = true,
  });

  final List<HomePromo> items;
  final ValueChanged<HomePromo>? onCtaPressed;
  final bool autoplay;

  @override
  State<PromoBannerCarousel> createState() => _PromoBannerCarouselState();
}

class _PromoBannerCarouselState extends State<PromoBannerCarousel>
    with WidgetsBindingObserver {
  Timer? _autoplayTimer;
  Timer? _transitionTimer;
  int _currentPage = 0;
  double _dragStartX = 0;
  bool _animating = false;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    _syncAutoplay();
  }

  @override
  void didUpdateWidget(covariant PromoBannerCarousel oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (widget.items.length != oldWidget.items.length &&
        _currentPage >= widget.items.length) {
      _currentPage = 0;
    }
    _syncAutoplay();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) => _syncAutoplay();

  void _syncAutoplay() {
    final shouldPlay =
        widget.autoplay &&
        widget.items.length > 1 &&
        TickerMode.valuesOf(context).enabled &&
        !MediaQuery.disableAnimationsOf(context) &&
        WidgetsBinding.instance.lifecycleState == AppLifecycleState.resumed;
    if (!shouldPlay) {
      _autoplayTimer?.cancel();
      _autoplayTimer = null;
      return;
    }
    if (_autoplayTimer != null) return;
    _autoplayTimer = Timer.periodic(const Duration(seconds: 4), (_) {
      if (!mounted || widget.items.length < 2) {
        return;
      }
      _goToPage((_currentPage + 1) % widget.items.length);
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _autoplayTimer?.cancel();
    _transitionTimer?.cancel();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.items.isEmpty) {
      return const SizedBox(key: ValueKey('promo-carousel-empty'), height: 130);
    }
    final renderedPromo = widget.items[_currentPage];
    final textScale = MediaQuery.textScalerOf(context).scale(1);
    final height = (130 * textScale).clamp(130.0, 210.0).toDouble();
    return Semantics(
      label: 'Promotional content, ${widget.items.length} items',
      child: ClipRRect(
        borderRadius: BorderRadius.circular(22),
        child: SizedBox(
          key: const ValueKey('home-promo-viewport'),
          width: double.infinity,
          height: height,
          child: Stack(
            children: [
              GestureDetector(
                key: const ValueKey('promo-carousel-pages'),
                onHorizontalDragStart: (details) =>
                    _dragStartX = details.localPosition.dx,
                onHorizontalDragEnd: (details) {
                  final dx = details.localPosition.dx - _dragStartX;
                  if (dx < -40) {
                    _goToPage((_currentPage + 1) % widget.items.length);
                  } else if (dx > 40) {
                    _goToPage(
                      (_currentPage - 1 + widget.items.length) %
                          widget.items.length,
                    );
                  }
                },
                child: AnimatedOpacity(
                  opacity: _animating ? 0 : 1,
                  duration: const Duration(milliseconds: 320),
                  curve: Curves.ease,
                  child: _PromoSlide(
                    promo: renderedPromo,
                    slideIndex: _currentPage,
                    currentPage: _currentPage,
                    pageCount: widget.items.length,
                    onPageSelected: _selectPage,
                    onTap: widget.onCtaPressed == null
                        ? null
                        : () {
                            HapticFeedback.lightImpact();
                            // Tapping the visible banner wins over a pending
                            // automatic transition. Return to the same banner.
                            _transitionTimer?.cancel();
                            _transitionTimer = null;
                            if (_animating) setState(() => _animating = false);
                            widget.onCtaPressed!(renderedPromo);
                          },
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _selectPage(int page) {
    if (page == _currentPage || page < 0 || page >= widget.items.length) {
      return;
    }
    HapticFeedback.selectionClick();
    _goToPage(page);
  }

  void _goToPage(int page) {
    if (_animating ||
        page == _currentPage ||
        page < 0 ||
        page >= widget.items.length) {
      return;
    }
    if (MediaQuery.disableAnimationsOf(context)) {
      setState(() => _currentPage = page);
    } else {
      setState(() => _animating = true);
      _transitionTimer = Timer(const Duration(milliseconds: 300), () {
        _transitionTimer = null;
        if (!mounted) return;
        setState(() {
          if (page < widget.items.length) _currentPage = page;
          _animating = false;
        });
      });
    }
  }
}

class _PromoSlide extends StatelessWidget {
  const _PromoSlide({
    required this.promo,
    required this.slideIndex,
    required this.currentPage,
    required this.pageCount,
    required this.onPageSelected,
    required this.onTap,
  });

  final HomePromo promo;
  final int slideIndex;
  final int currentPage;
  final int pageCount;
  final ValueChanged<int> onPageSelected;
  final VoidCallback? onTap;

  @override
  Widget build(BuildContext context) {
    return Stack(
      fit: StackFit.expand,
      children: [
        if (promo.imagePath.trim().isEmpty)
          const _PromoImageFallback()
        else
          Image.asset(
            promo.imagePath,
            fit: BoxFit.cover,
            errorBuilder: (_, _, _) => const _PromoImageFallback(),
          ),
        const DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [
                Colors.transparent,
                Color(0x1A000000),
                Color(0xC7000000),
              ],
              stops: [0, .55, 1],
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              Text(
                promo.eyebrow.toUpperCase(),
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontFamily: FajiTypography.bodyFamily,
                  color: Colors.white70,
                  fontSize: 10,
                  fontWeight: FontWeight.w700,
                  letterSpacing: 1,
                ),
              ),
              const SizedBox(height: 4),
              Row(
                crossAxisAlignment: CrossAxisAlignment.end,
                children: [
                  Expanded(
                    child: Text(
                      promo.title,
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontFamily: FajiTypography.headingFamily,
                        color: Colors.white,
                        fontSize: 17,
                        height: 1.2,
                        fontWeight: FontWeight.w800,
                        letterSpacing: -.34,
                      ),
                    ),
                  ),
                  if (promo.ctaText.trim().isNotEmpty) ...[
                    const SizedBox(width: 10),
                    ConstrainedBox(
                      constraints: BoxConstraints(
                        maxWidth:
                            (MediaQuery.sizeOf(context).width
                                    .clamp(0.0, 430.0) -
                                72) *
                            .47,
                      ),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.end,
                        children: [
                          FilledButton(
                            key: ValueKey('promo-cta-${promo.id}'),
                            onPressed: onTap,
                            style: FilledButton.styleFrom(
                              backgroundColor: Color(promo.accentColor),
                              foregroundColor: Colors.white,
                              minimumSize: const Size(48, 29),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 16,
                              ),
                              tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                              shape: const StadiumBorder(),
                            ),
                            child: Text(
                              promo.ctaText,
                              maxLines: 2,
                              overflow: TextOverflow.ellipsis,
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                fontSize: 11,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                          if (pageCount > 1 && slideIndex == currentPage) ...[
                            const SizedBox(height: 6),
                            Semantics(
                              key: const ValueKey('promo-page-indicator'),
                              label: 'Slide ${currentPage + 1} of $pageCount',
                              child: Row(
                                mainAxisSize: MainAxisSize.min,
                                children: List.generate(
                                  pageCount,
                                  (index) => Semantics(
                                    button: true,
                                    selected: index == currentPage,
                                    label: 'Show promotion ${index + 1}',
                                    child: InkWell(
                                      onTap: () => onPageSelected(index),
                                      customBorder: const StadiumBorder(),
                                      child: Padding(
                                        padding: const EdgeInsets.all(4),
                                        child: AnimatedContainer(
                                          duration:
                                              MediaQuery.disableAnimationsOf(
                                                context,
                                              )
                                              ? Duration.zero
                                              : const Duration(
                                                  milliseconds: 300,
                                                ),
                                          width: index == currentPage ? 14 : 4,
                                          height: 4,
                                          decoration: BoxDecoration(
                                            color: index == currentPage
                                                ? Colors.white
                                                : Colors.white54,
                                            borderRadius: BorderRadius.circular(
                                              8,
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ],
                ],
              ),
            ],
          ),
        ),
      ],
    );
  }
}

class _PromoImageFallback extends StatelessWidget {
  const _PromoImageFallback();

  @override
  Widget build(BuildContext context) => const ColoredBox(
    color: FajiColors.secondary,
    child: Center(
      child: Icon(
        Icons.local_offer_outlined,
        color: FajiColors.primary,
        size: 30,
      ),
    ),
  );
}

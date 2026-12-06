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
  final _pageController = PageController();
  Timer? _autoplayTimer;
  int _currentPage = 0;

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
      if (_pageController.hasClients) _pageController.jumpToPage(0);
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
      if (!mounted || !_pageController.hasClients || widget.items.length < 2) {
        return;
      }
      final nextPage = (_currentPage + 1) % widget.items.length;
      _pageController.animateToPage(
        nextPage,
        duration: const Duration(milliseconds: 350),
        curve: Curves.easeOut,
      );
    });
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    _autoplayTimer?.cancel();
    _pageController.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.items.isEmpty) {
      return const SizedBox(key: ValueKey('promo-carousel-empty'), height: 130);
    }
    final textScale = MediaQuery.textScalerOf(context).scale(1);
    final height = (130 * textScale).clamp(130.0, 220.0).toDouble();
    return Semantics(
      label: 'Promotional content, ${widget.items.length} items',
      child: ClipRRect(
        borderRadius: BorderRadius.circular(18),
        child: SizedBox(
          width: double.infinity,
          height: height,
          child: Stack(
            children: [
              PageView.builder(
                key: const ValueKey('promo-carousel-pages'),
                controller: _pageController,
                itemCount: widget.items.length,
                onPageChanged: (page) => setState(() => _currentPage = page),
                itemBuilder: (context, index) => _PromoSlide(
                  promo: widget.items[index],
                  onTap: widget.onCtaPressed == null
                      ? null
                      : () {
                          HapticFeedback.lightImpact();
                          widget.onCtaPressed!(widget.items[index]);
                        },
                ),
              ),
              if (widget.items.length > 1)
                Positioned(
                  left: 0,
                  right: 0,
                  bottom: 10,
                  child: Semantics(
                    key: const ValueKey('promo-page-indicator'),
                    label:
                        'Slide ${_currentPage + 1} of ${widget.items.length}',
                    child: Row(
                      mainAxisAlignment: MainAxisAlignment.center,
                      children: List.generate(
                        widget.items.length,
                        (index) => AnimatedContainer(
                          duration: MediaQuery.disableAnimationsOf(context)
                              ? Duration.zero
                              : const Duration(milliseconds: 180),
                          width: index == _currentPage ? 18 : 7,
                          height: 7,
                          margin: const EdgeInsets.symmetric(horizontal: 3),
                          decoration: BoxDecoration(
                            color: index == _currentPage
                                ? Colors.white
                                : Colors.white54,
                            borderRadius: BorderRadius.circular(8),
                          ),
                        ),
                      ),
                    ),
                  ),
                ),
            ],
          ),
        ),
      ),
    );
  }
}

class _PromoSlide extends StatelessWidget {
  const _PromoSlide({required this.promo, required this.onTap});

  final HomePromo promo;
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
              colors: [Color(0x11000000), Color(0xCC000000)],
            ),
          ),
        ),
        Padding(
          padding: const EdgeInsets.fromLTRB(16, 14, 14, 14),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisAlignment: MainAxisAlignment.end,
            children: [
              Text(
                promo.eyebrow,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(
                  fontFamily: FajiTypography.bodyFamily,
                  color: Colors.white70,
                  fontSize: 11,
                  fontWeight: FontWeight.w700,
                  letterSpacing: .5,
                ),
              ),
              const SizedBox(height: 3),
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
                        fontSize: 19,
                        height: 1.08,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ),
                  if (promo.ctaText.trim().isNotEmpty) ...[
                    const SizedBox(width: 10),
                    ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 120),
                      child: OutlinedButton(
                        onPressed: onTap,
                        style: OutlinedButton.styleFrom(
                          foregroundColor: Colors.white,
                          side: const BorderSide(color: Colors.white70),
                          minimumSize: const Size(48, 44),
                          padding: const EdgeInsets.symmetric(horizontal: 10),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(9),
                          ),
                        ),
                        child: Text(
                          promo.ctaText,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          textAlign: TextAlign.center,
                          style: const TextStyle(fontSize: 11),
                        ),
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

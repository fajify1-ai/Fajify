import 'dart:ui';

import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_tokens.dart';
import '../widgets/faji_brand_lockup.dart';

class SplashScreen extends StatefulWidget {
  const SplashScreen({super.key, required this.onFinish});

  final VoidCallback onFinish;

  @override
  State<SplashScreen> createState() => _SplashScreenState();
}

class _SplashScreenState extends State<SplashScreen>
    with SingleTickerProviderStateMixin {
  late final AnimationController _controller =
      AnimationController(vsync: this, duration: FajiMotion.enter)
        ..addStatusListener((status) {
          if (status == AnimationStatus.completed) _finish();
        });
  bool _started = false;
  bool _finished = false;

  void _finish() {
    if (_finished || !mounted) return;
    _finished = true;
    widget.onFinish();
  }

  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    if (_started) return;
    _started = true;
    if (MediaQuery.disableAnimationsOf(context)) {
      _controller.value = 1;
      WidgetsBinding.instance.addPostFrameCallback((_) => _finish());
    } else {
      _controller.forward();
    }
  }

  @override
  void dispose() {
    _controller.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final size = MediaQuery.sizeOf(context);
    final blobSize = (size.longestSide * .36).clamp(230.0, 380.0);
    return Scaffold(
      backgroundColor: FajiColors.background,
      body: AnimatedBuilder(
        animation: _controller,
        builder: (context, _) {
          final progress = Curves.easeOutCubic.transform(_controller.value);
          return Opacity(
            opacity: lerpDouble(0, 1, progress) ?? 1,
            child: Container(
              width: double.infinity,
              height: double.infinity,
              decoration: const BoxDecoration(
                gradient: LinearGradient(
                  begin: Alignment.topLeft,
                  end: Alignment.bottomRight,
                  colors: [
                    FajiColors.background,
                    FajiColors.surface,
                    FajiColors.secondary,
                  ],
                  stops: [0, .58, 1],
                ),
              ),
              child: Stack(
                clipBehavior: Clip.none,
                children: [
                  _SplashBlob(
                    top: -blobSize * .18,
                    right: -blobSize * .26,
                    size: blobSize,
                    angle: -.48,
                  ),
                  _SplashBlob(
                    bottom: -blobSize * .18,
                    left: -blobSize * .24,
                    size: blobSize,
                    angle: -.42,
                  ),
                  Center(
                    child: SafeArea(
                      child: Transform.translate(
                        offset: Offset(0, lerpDouble(10, 0, progress) ?? 0),
                        child: Transform.scale(
                          scale: lerpDouble(.96, 1, progress) ?? 1,
                          child: const FajiBrandLockup(),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}

class _SplashBlob extends StatelessWidget {
  const _SplashBlob({
    this.top,
    this.bottom,
    this.left,
    this.right,
    required this.size,
    required this.angle,
  });

  final double? top;
  final double? bottom;
  final double? left;
  final double? right;
  final double size;
  final double angle;

  @override
  Widget build(BuildContext context) => Positioned(
    top: top,
    bottom: bottom,
    left: left,
    right: right,
    child: Transform.rotate(
      angle: angle,
      child: Container(
        width: size,
        height: size * .72,
        decoration: BoxDecoration(
          color: FajiColors.portalCorner.withValues(alpha: .28),
          borderRadius: BorderRadius.circular(size),
        ),
      ),
    ),
  );
}

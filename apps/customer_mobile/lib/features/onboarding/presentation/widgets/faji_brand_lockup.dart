import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../core/theme/faji_typography.dart';

/// Native rendering of the Fajify mark and wordmark used by the Make portal.
class FajiBrandLockup extends StatelessWidget {
  const FajiBrandLockup({super.key, this.markSize = 64, this.fontSize = 48});

  final double markSize;
  final double fontSize;

  @override
  Widget build(BuildContext context) => Semantics(
    label: 'Fajify',
    image: true,
    child: ExcludeSemantics(
      child: FittedBox(
        fit: BoxFit.scaleDown,
        child: Row(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.center,
          children: [
            CustomPaint(
              size: Size(markSize * .64, markSize),
              painter: const _FajiMarkPainter(),
            ),
            const SizedBox(width: 7),
            MediaQuery(
              data: MediaQuery.of(context)
                  .copyWith(textScaler: TextScaler.noScaling),
              child: Text(
                'fajify',
                style: TextStyle(
                  color: FajiColors.ink,
                  fontFamily: FajiTypography.headingFamily,
                  fontSize: fontSize,
                  fontWeight: FontWeight.w700,
                  height: 1,
                  letterSpacing: -fontSize * .065,
                ),
              ),
            ),
          ],
        ),
      ),
    ),
  );
}

class _FajiMarkPainter extends CustomPainter {
  const _FajiMarkPainter();

  @override
  void paint(Canvas canvas, Size size) {
    // Exact source vector from Figma Make's 208 x 334 viewBox.
    canvas.save();
    canvas.scale(size.width / 208, size.height / 334);
    final stroke = Paint()
      ..color = FajiColors.primary
      ..style = PaintingStyle.stroke
      ..strokeWidth = 26
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    final mark = Path()
      ..moveTo(26, 232)
      ..lineTo(26, 112)
      ..cubicTo(26, 50, 64, 22, 110, 22)
      ..cubicTo(156, 22, 190, 50, 192, 98)
      ..moveTo(26, 134)
      ..lineTo(112, 134)
      ..moveTo(26, 190)
      ..lineTo(178, 190)
      ..lineTo(178, 252)
      ..cubicTo(178, 296, 150, 318, 116, 318)
      ..cubicTo(92, 318, 78, 304, 74, 282);
    canvas.drawPath(mark, stroke);
    canvas.drawCircle(
      const Offset(26, 292),
      19,
      Paint()..color = FajiColors.primary,
    );
    canvas.restore();
  }

  @override
  bool shouldRepaint(covariant _FajiMarkPainter oldDelegate) => false;
}

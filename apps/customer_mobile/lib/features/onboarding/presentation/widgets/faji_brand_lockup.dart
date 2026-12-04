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
    final stroke = Paint()
      ..color = FajiColors.primary
      ..style = PaintingStyle.stroke
      ..strokeWidth = size.width * .19
      ..strokeCap = StrokeCap.round
      ..strokeJoin = StrokeJoin.round;
    final mark = Path()
      ..moveTo(size.width * .72, size.height * .1)
      ..cubicTo(
        size.width * .35,
        size.height * .05,
        size.width * .12,
        size.height * .31,
        size.width * .28,
        size.height * .88,
      )
      ..moveTo(size.width * .2, size.height * .47)
      ..lineTo(size.width * .72, size.height * .42);
    canvas.drawPath(mark, stroke);
    canvas.drawCircle(
      Offset(size.width * .81, size.height * .18),
      size.width * .09,
      Paint()..color = FajiColors.primary,
    );
  }

  @override
  bool shouldRepaint(covariant _FajiMarkPainter oldDelegate) => false;
}

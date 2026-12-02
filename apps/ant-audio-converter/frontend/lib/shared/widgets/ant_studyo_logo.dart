import 'package:flutter/material.dart';

import '../../core/theme/app_theme.dart';

class AntStudyoLogo extends StatelessWidget {
  const AntStudyoLogo({super.key, this.size = 36});

  final double size;

  @override
  Widget build(BuildContext context) {
    return SizedBox(
      width: size,
      height: size,
      child: CustomPaint(
        painter: _SoundwaveLogoPainter(),
      ),
    );
  }
}

class _SoundwaveLogoPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final rrect = RRect.fromRectAndRadius(rect, Radius.circular(size.width * 0.26));

    final bgPaint = Paint()
      ..shader = const LinearGradient(
        begin: Alignment.topLeft,
        end: Alignment.bottomRight,
        colors: [AppColors.primaryAccent, AppColors.secondaryAccent],
      ).createShader(rect);
    canvas.drawRRect(rrect, bgPaint);

    // Subtle inner dark frame for crisp contrast
    final innerRect = rect.deflate(size.width * 0.08);
    final innerRRect = RRect.fromRectAndRadius(
      innerRect,
      Radius.circular(size.width * 0.2),
    );
    canvas.drawRRect(
      innerRRect,
      Paint()..color = AppColors.darkBackground.withValues(alpha: 0.72),
    );

    // 5-bar symmetric acoustic wave forming a stylized 'A' / soundwave peak
    final barPaint = Paint()
      ..color = Colors.white
      ..strokeCap = StrokeCap.round
      ..strokeWidth = size.width * 0.095;

    final heights = [0.24, 0.44, 0.62, 0.44, 0.24];
    final cx = size.width / 2;
    final cy = size.height / 2;
    final step = size.width * 0.145;

    for (var i = 0; i < heights.length; i++) {
      final offsetIndex = i - 2;
      final x = cx + offsetIndex * step;
      final halfH = (size.height * heights[i]) / 2;
      if (i == 2) {
        barPaint.color = AppColors.secondaryAccent;
      } else {
        barPaint.color = Colors.white;
      }
      canvas.drawLine(Offset(x, cy - halfH), Offset(x, cy + halfH), barPaint);
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}

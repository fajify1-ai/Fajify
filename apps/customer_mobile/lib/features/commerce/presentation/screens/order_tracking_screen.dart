import 'package:flutter/material.dart';

import '../../../auth/presentation/customer_auth_navigation.dart';

/// Static order tracking prototype. It makes no courier/network claim.
class OrderTrackingScreen extends StatelessWidget {
  const OrderTrackingScreen({
    super.key,
    required this.onBack,
    this.onHome,
    this.onMyOrders,
    this.merchantName = "Domino's Pizza",
    this.itemLabel = '2 sample items · demo only',
    this.totalLabel = '₦42,500',
    this.imageAsset,
  });
  final VoidCallback onBack;
  final VoidCallback? onHome;
  final VoidCallback? onMyOrders;
  final String merchantName, itemLabel, totalLabel;
  final String? imageAsset;
  static const _steps = [
    'Order placed',
    'Restaurant confirmed',
    'Preparing your order',
    'Rider on the way',
    'Delivered',
  ];
  static const _red = Color(0xfffa3f38);
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: const Color(0xfff5f5f5),
    appBar: AppBar(
      leading: IconButton(
        onPressed: onBack,
        icon: const Icon(Icons.chevron_left),
      ),
      title: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            'Tracking Your Order',
            style: TextStyle(fontSize: 17, fontWeight: FontWeight.w800),
          ),
          Text(
            merchantName,
            style: TextStyle(fontSize: 11, color: Colors.black54),
          ),
        ],
      ),
    ),
    body: ListView(
      padding: const EdgeInsets.all(16),
      children: [
        Container(
          height: 220,
          decoration: BoxDecoration(
            color: const Color(0xffe4eef0),
            borderRadius: BorderRadius.circular(24),
          ),
          child: Stack(
            children: [
              Positioned.fill(child: CustomPaint(painter: _DemoMapPainter())),
              const Positioned(
                left: 28,
                top: 40,
                child: Icon(Icons.store, color: _red, size: 26),
              ),
              const Positioned(
                right: 36,
                bottom: 38,
                child: Icon(Icons.location_pin, color: Colors.blue, size: 30),
              ),
              const Center(
                child: Icon(Icons.delivery_dining, size: 38, color: _red),
              ),
              const Positioned(
                left: 16,
                bottom: 12,
                child: Text(
                  'Map preview · not live courier data',
                  style: TextStyle(fontSize: 11, color: Colors.black54),
                ),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(24),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                'Order Progress · Demo',
                style: TextStyle(fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 16),
              for (var i = 0; i < _steps.length; i++)
                Row(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Column(
                      children: [
                        Container(
                          width: 34,
                          height: 34,
                          alignment: Alignment.center,
                          decoration: BoxDecoration(
                            color: i == 0 ? _red : const Color(0xfff0f0f0),
                            shape: BoxShape.circle,
                          ),
                          child: Icon(
                            i == 0 ? Icons.check : Icons.circle,
                            size: i == 0 ? 18 : 8,
                            color: i == 0 ? Colors.white : Colors.black26,
                          ),
                        ),
                        if (i < _steps.length - 1)
                          Container(
                            height: 24,
                            width: 2,
                            color: const Color(0xffe8e8e8),
                          ),
                      ],
                    ),
                    const SizedBox(width: 12),
                    Padding(
                      padding: const EdgeInsets.only(top: 8),
                      child: Text(
                        _steps[i],
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: i == 0
                              ? FontWeight.w700
                              : FontWeight.normal,
                          color: i == 0 ? Colors.black87 : Colors.black45,
                        ),
                      ),
                    ),
                  ],
                ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        Container(
          padding: const EdgeInsets.all(16),
          decoration: BoxDecoration(
            color: Colors.white,
            borderRadius: BorderRadius.circular(24),
          ),
          child: Row(
            children: [
              if (imageAsset != null)
                ClipRRect(
                  borderRadius: BorderRadius.circular(10),
                  child: Image.asset(
                    imageAsset!,
                    width: 52,
                    height: 52,
                    fit: BoxFit.cover,
                  ),
                )
              else
                const Icon(Icons.local_pizza, color: _red, size: 38),
              SizedBox(width: 12),
              Expanded(
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      merchantName,
                      style: TextStyle(fontWeight: FontWeight.w700),
                    ),
                    Text(
                      itemLabel,
                      style: TextStyle(color: Colors.black54, fontSize: 11),
                    ),
                  ],
                ),
              ),
              Text(
                totalLabel,
                style: TextStyle(color: _red, fontWeight: FontWeight.w800),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        const Text(
          'The Figma tracking view is shown as a non-live preview. No order or courier is connected.',
          style: TextStyle(color: Colors.black54, fontSize: 12),
        ),
        const SizedBox(height: 12),
        Row(
          children: [
            Expanded(
              child: OutlinedButton(
                key: const ValueKey('order-tracking-home'),
                onPressed:
                    onHome ??
                    () => Navigator.of(context).popUntil(
                      (route) =>
                          route.settings.name == CustomerDestination.home,
                    ),
                child: const Text('Back to Home'),
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: FilledButton(
                key: const ValueKey('order-tracking-my-orders'),
                onPressed:
                    onMyOrders ??
                    () =>
                        Navigator.of(context)
                            .pushNamed<void>(CustomerDestination.myTickets),
                child: const Text('My Orders'),
              ),
            ),
          ],
        ),
      ],
    ),
  );
}

class _DemoMapPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final road = Paint()
      ..color = const Color(0xfff8fbfc)
      ..strokeWidth = 13
      ..strokeCap = StrokeCap.round
      ..style = PaintingStyle.stroke;
    for (final points in [
      [
        Offset(0, size.height * .24),
        Offset(size.width * .35, size.height * .33),
        Offset(size.width * .7, size.height * .22),
        Offset(size.width, size.height * .35),
      ],
      [
        Offset(0, size.height * .72),
        Offset(size.width * .3, size.height * .62),
        Offset(size.width * .58, size.height * .78),
        Offset(size.width, size.height * .64),
      ],
      [
        Offset(size.width * .27, 0),
        Offset(size.width * .4, size.height * .45),
        Offset(size.width * .32, size.height),
      ],
      [
        Offset(size.width * .76, 0),
        Offset(size.width * .65, size.height * .45),
        Offset(size.width * .8, size.height),
      ],
    ]) {
      final path = Path()..moveTo(points.first.dx, points.first.dy);
      for (final p in points.skip(1)) {
        path.lineTo(p.dx, p.dy);
      }
      canvas.drawPath(path, road);
    }
  }

  @override
  bool shouldRepaint(covariant _DemoMapPainter oldDelegate) => false;
}

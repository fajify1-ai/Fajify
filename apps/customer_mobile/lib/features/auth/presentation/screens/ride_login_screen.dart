import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../home/data/development_discovery_placeholders.dart';
import '../customer_auth_navigation.dart';

class RideLoginScreen extends StatelessWidget {
  const RideLoginScreen({super.key});
  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(backgroundColor: FajiColors.background),
    body: Center(
      child: Padding(
        padding: const EdgeInsets.all(28),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'Faji Ride',
              style: TextStyle(fontSize: 28, fontWeight: FontWeight.w800),
            ),
            const SizedBox(height: 8),
            const Text(
              'Get where you are going with Faji.',
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 12),
            const Chip(label: Text('Coming soon')),
            if (DiscoveryDemoConfiguration.development.isEnabled) ...[
              const SizedBox(height: 20),
              const Text(
                'Development previews',
                style: TextStyle(color: FajiColors.textSecondary),
              ),
              TextButton(
                onPressed: () =>
                    Navigator.of(context)
                        .pushNamed(CustomerDestination.transportation),
                child: const Text('Transportation preview'),
              ),
              TextButton(
                onPressed: () =>
                    Navigator.of(context)
                        .pushNamed(CustomerDestination.rideOnboarding),
                child: const Text('Ride onboarding preview'),
              ),
              TextButton(
                onPressed: () =>
                    Navigator.of(context)
                        .pushNamed(CustomerDestination.fajiRide),
                child: const Text('FajiRide dashboard preview'),
              ),
            ],
          ],
        ),
      ),
    ),
  );
}

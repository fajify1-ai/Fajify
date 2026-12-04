import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';

class UserLoginScreen extends StatelessWidget {
  const UserLoginScreen({super.key});
  @override
  Widget build(BuildContext context) => const PlaceholderLoginScreen(
    title: 'User login',
    subtitle: 'Your Faji experience starts here.',
  );
}

class PlaceholderLoginScreen extends StatelessWidget {
  const PlaceholderLoginScreen({
    super.key,
    required this.title,
    required this.subtitle,
    this.badge,
  });
  final String title;
  final String subtitle;
  final String? badge;
  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(backgroundColor: Colors.transparent),
    body: Center(
      child: Padding(
        padding: const EdgeInsets.all(32),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            const Text(
              'faji',
              style: TextStyle(
                color: FajiColors.primary,
                fontSize: 54,
                fontWeight: FontWeight.w900,
              ),
            ),
            const SizedBox(height: 24),
            Text(
              title,
              style: const TextStyle(fontSize: 26, fontWeight: FontWeight.w700),
            ),
            const SizedBox(height: 8),
            Text(
              subtitle,
              style: const TextStyle(color: FajiColors.textSecondary),
            ),
            if (badge != null) ...[
              const SizedBox(height: 16),
              Container(
                padding: const EdgeInsets.symmetric(
                  horizontal: 14,
                  vertical: 8,
                ),
                decoration: BoxDecoration(
                  color: FajiColors.secondary,
                  borderRadius: BorderRadius.circular(999),
                ),
                child: Text(
                  badge!,
                  style: const TextStyle(
                    color: FajiColors.primary,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    ),
  );
}

import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';

class DeferredAuthFeaturesScreen extends StatelessWidget {
  const DeferredAuthFeaturesScreen({
    super.key,
    required this.title,
    required this.message,
  });

  final String title;
  final String message;

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(title: Text(title), backgroundColor: FajiColors.background),
    body: Center(
      child: SingleChildScrollView(
        padding: const EdgeInsets.all(24),
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 440),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Icon(
                Icons.schedule_outlined,
                size: 42,
                color: FajiColors.primary,
              ),
              const SizedBox(height: 16),
              Text(message, textAlign: TextAlign.center),
              const SizedBox(height: 12),
              const Text(
                'This feature is paused during development and will return after backend verification.',
                textAlign: TextAlign.center,
                style: TextStyle(color: FajiColors.textSecondary),
              ),
            ],
          ),
        ),
      ),
    ),
  );
}

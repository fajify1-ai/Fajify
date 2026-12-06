import 'package:flutter/material.dart';

import '../../domain/deferred_auth_features.dart';
import 'deferred_auth_features_screen.dart';

class ForgotPasswordScreen extends StatelessWidget {
  const ForgotPasswordScreen({super.key});

  @override
  Widget build(BuildContext context) {
    if (!DeferredAuthFeatures.enabled) {
      return const DeferredAuthFeaturesScreen(
        title: 'Password recovery',
        message: 'Password recovery is temporarily unavailable while email verification is paused.',
      );
    }
    return Scaffold(
      appBar: AppBar(title: const Text('Password recovery')),
      body: Center(
        child: TextButton(
          onPressed: () => Navigator.of(context).pushNamed('/account-recovery'),
          child: const Text('Continue to account recovery'),
        ),
      ),
    );
  }
}

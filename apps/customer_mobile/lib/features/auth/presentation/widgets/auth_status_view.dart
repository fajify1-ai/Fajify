import 'package:flutter/material.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../domain/auth_session.dart';
import 'auth_error_message.dart';
import 'auth_loading_indicator.dart';

/// Reused by the account sheet and recovery page. Only verified state decides
/// access; an action request never produces an email-sent/success assertion.
class AuthStatusView extends StatelessWidget {
  const AuthStatusView({
    super.key,
    required this.state,
    this.authenticatingMessage,
    this.onRetrySecureLogout,
  });
  final AuthState state;
  final String? authenticatingMessage;
  final VoidCallback? onRetrySecureLogout;

  @override
  Widget build(BuildContext context) {
    final message =
        (state.failure?.code == AuthErrorCode.verificationRequired
            ? 'Your account profile needs attention. Please contact support.'
            : state.failure?.message) ??
        switch (state.status) {
          AuthStatus.verificationRequired =>
            'Your account profile needs attention. Please contact support.',
          AuthStatus.accessDenied => 'This account does not have customer access.',
          AuthStatus.logoutUnconfirmed =>
            'Server-side revocation could not be confirmed. This device will not restore that saved session.',
          AuthStatus.expired =>
            'Your session ended or is no longer valid. Please sign in again.',
          AuthStatus.authenticating =>
            authenticatingMessage ?? 'Continue in the secure account browser.',
          AuthStatus.signingOut => 'Signing out of your account.',
          AuthStatus.authenticated when state.session?.customerAccess != true =>
            'This account does not have customer access.',
          _ => null,
        };
    if (message == null) return const SizedBox.shrink();
    if (state.status == AuthStatus.signingOut) {
      return Padding(
        padding: const EdgeInsets.only(bottom: 16),
        child: Row(
          children: [
            const AuthLoadingIndicator(size: 18, strokeWidth: 2),
            const SizedBox(width: 10),
            Expanded(
              child: Text(message, style: const TextStyle(fontSize: 13)),
            ),
          ],
        ),
      );
    }
    return Padding(
      padding: const EdgeInsets.only(bottom: 16),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          AuthErrorMessage(
            message,
            style: TextStyle(
              color:
                  state.failure != null ||
                      state.status == AuthStatus.expired ||
                      state.status == AuthStatus.verificationRequired
                  ? Theme.of(context).colorScheme.error
                  : Theme.of(context).brightness == Brightness.dark
                  ? FajiColors.darkMutedForeground
                  : FajiColors.textSecondary,
              fontSize: 13,
              height: 1.4,
            ),
          ),
          if (state.failure?.code == AuthErrorCode.storageUnavailable &&
              onRetrySecureLogout != null)
            Align(
              alignment: Alignment.centerLeft,
              child: TextButton.icon(
                onPressed: onRetrySecureLogout,
                icon: const Icon(Icons.refresh, size: 18),
                label: const Text('Retry secure sign-out'),
              ),
            ),
        ],
      ),
    );
  }
}

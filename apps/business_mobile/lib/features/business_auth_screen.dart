import 'package:faji_flutter_core/better_auth.dart';
import 'package:flutter/material.dart';

class BusinessAuthScreen extends StatefulWidget {
  const BusinessAuthScreen({
    super.key,
    required this.client,
    required this.onAuthenticated,
    this.initialMode = 'login',
  });

  final FajiAuthClient client;
  final VoidCallback onAuthenticated;
  final String initialMode;

  @override
  State<BusinessAuthScreen> createState() => _BusinessAuthScreenState();
}

class _BusinessAuthScreenState extends State<BusinessAuthScreen> {
  final _form = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _password = TextEditingController();
  final _confirmation = TextEditingController();
  final _name = TextEditingController();
  final _token = TextEditingController();
  late String _mode = widget.initialMode;
  String _message = '';
  bool _busy = false;
  bool _termsAccepted = false;
  bool _backup = false;
  bool _phoneSent = false;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    _confirmation.dispose();
    _name.dispose();
    _token.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (_busy || !_form.currentState!.validate()) return;
    if (_mode == 'register' && !_termsAccepted) {
      setState(() => _message = 'Accept the Terms & Conditions to register.');
      return;
    }

    setState(() {
      _busy = true;
      _message = '';
    });

    try {
      switch (_mode) {
        case 'mfa':
          await widget.client.verifyMfa(_token.text, backup: _backup);
          break;
        case 'phone-reset':
          if (!_phoneSent) {
            await widget.client.recoverPhone(_email.text);
            if (mounted) {
              setState(() {
                _phoneSent = true;
                _message = 'Enter the verification code sent to your phone.';
              });
            }
            return;
          }
          await widget.client.resetPhone(
            _email.text,
            _token.text,
            _password.text,
          );
          if (mounted) {
            setState(() {
              _mode = 'login';
              _message = 'Password updated. Sign in.';
            });
          }
          return;
        case 'phone':
          if (!_phoneSent) {
            await widget.client.sendPhoneOtp(_email.text);
            if (mounted) {
              setState(() {
                _phoneSent = true;
                _message = 'Enter the verification code sent to your phone.';
              });
            }
            return;
          }
          await widget.client.phoneLogin(_email.text, _token.text);
          break;
        case 'login':
          await widget.client.signIn(_email.text, _password.text);
          break;
        case 'register':
          await widget.client.register(
            _name.text,
            _email.text,
            _password.text,
            profile: const {'termsAccepted': true},
          );
          break;
        case 'recover':
          await widget.client.recover(_email.text);
          if (mounted) {
            setState(
              () => _message =
                  'If the account exists, a recovery email was sent.',
            );
          }
          return;
        case 'reset':
          final uri = Uri.tryParse(_token.text.trim());
          await widget.client.reset(
            uri?.queryParameters['token'] ?? _token.text.trim(),
            _password.text,
          );
          if (mounted) {
            setState(() {
              _message = 'Password updated. Sign in with your new password.';
              _mode = 'login';
              _password.clear();
            });
          }
          return;
      }

      final identity = await widget.client.identity();
      if (identity['accountType'] != 'business') {
        throw const FajiAuthException(
          'This identity is not a Business account. Use the Customer app instead.',
          kind: FajiAuthFailureKind.forbidden,
        );
      }
      if (mounted) widget.onAuthenticated();
    } catch (error) {
      if (error is FajiAuthException && error.mfaRequired && mounted) {
        setState(() {
          _mode = 'mfa';
          _password.clear();
        });
      }
      if (mounted) {
        setState(
          () => _message = error is FajiAuthException
              ? error.message
              : 'Unable to connect. Please retry.',
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  void _setMode(String mode) {
    widget.client.cancelChallenge();
    setState(() {
      _mode = mode;
      _message = '';
      _termsAccepted = false;
      _backup = false;
      _phoneSent = false;
      _password.clear();
      _confirmation.clear();
      _token.clear();
    });
  }

  String _title() => switch (_mode) {
    'login' => 'Business sign in',
    'register' => 'Create a Business account',
    'recover' => 'Recover your account',
    'reset' => 'Reset your password',
    'phone' => 'Phone sign in',
    'phone-reset' => 'Phone password recovery',
    'mfa' => 'Verify your second factor',
    _ => 'Business account',
  };

  Widget _field(
    String label,
    TextEditingController controller, {
    Key? key,
    bool password = false,
    TextInputType? keyboardType,
    String? Function(String?)? validator,
  }) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 8),
    child: TextFormField(
      key: key,
      controller: controller,
      obscureText: password,
      keyboardType: keyboardType,
      autocorrect: !password,
      enableSuggestions: !password,
      decoration: InputDecoration(labelText: label),
      validator:
          validator ??
          (value) => value == null || value.trim().isEmpty ? 'Required' : null,
    ),
  );

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: Text(_title())),
    body: SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(24),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 440),
            child: Form(
              key: _form,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  if (_mode == 'register')
                    _field(
                      'Name',
                      _name,
                      key: const ValueKey('business-auth-name'),
                    ),
                  if (!['reset', 'mfa'].contains(_mode))
                    _field(
                      ['phone', 'phone-reset'].contains(_mode)
                          ? 'Phone number'
                          : 'Email',
                      _email,
                      key: const ValueKey('business-auth-email'),
                      keyboardType: ['phone', 'phone-reset'].contains(_mode)
                          ? TextInputType.phone
                          : TextInputType.emailAddress,
                    ),
                  if (_mode == 'register')
                    CheckboxListTile(
                      key: const ValueKey('business-auth-terms'),
                      value: _termsAccepted,
                      controlAffinity: ListTileControlAffinity.leading,
                      contentPadding: EdgeInsets.zero,
                      title: const Text(
                        'I agree to the Fajify Terms & Conditions and Privacy Policy.',
                      ),
                      onChanged: _busy
                          ? null
                          : (value) =>
                                setState(() => _termsAccepted = value ?? false),
                    ),
                  if (['reset', 'mfa'].contains(_mode) ||
                      ['phone', 'phone-reset'].contains(_mode) && _phoneSent)
                    _field(
                      _mode == 'mfa'
                          ? (_backup ? 'Recovery code' : 'Authenticator code')
                          : _mode == 'phone'
                          ? 'Phone verification code'
                          : 'Recovery link or token',
                      _token,
                      key: const ValueKey('business-auth-token'),
                    ),
                  if (!['recover', 'mfa', 'phone'].contains(_mode) &&
                      (_mode != 'phone-reset' || _phoneSent))
                    _field(
                      'Password',
                      _password,
                      key: const ValueKey('business-auth-password'),
                      password: true,
                      validator: (value) {
                        if (value == null || value.isEmpty) return 'Required';
                        if (_mode != 'login' && value.length < 12) {
                          return 'Use at least 12 characters';
                        }
                        return null;
                      },
                    ),
                  if (_mode == 'register')
                    _field(
                      'Confirm password',
                      _confirmation,
                      key: const ValueKey('business-auth-confirm-password'),
                      password: true,
                      validator: (value) => value != _password.text
                          ? 'Passwords do not match'
                          : null,
                    ),
                  const SizedBox(height: 8),
                  SizedBox(
                    width: double.infinity,
                    child: FilledButton(
                      key: const ValueKey('business-auth-submit'),
                      onPressed: _busy ? null : _submit,
                      child: Text(
                        _busy
                            ? 'Please wait…'
                            : _mode == 'login'
                            ? 'Sign in'
                            : _mode == 'register'
                            ? 'Create Business account'
                            : 'Continue',
                      ),
                    ),
                  ),
                  const SizedBox(height: 8),
                  Semantics(liveRegion: true, child: Text(_message)),
                  if (_mode == 'mfa')
                    TextButton(
                      onPressed: _busy
                          ? null
                          : () => setState(() => _backup = !_backup),
                      child: Text(
                        _backup ? 'Use authenticator' : 'Use recovery code',
                      ),
                    ),
                  Wrap(
                    alignment: WrapAlignment.center,
                    children: [
                      for (final entry in const {
                        'login': 'Sign in',
                        'register': 'Register',
                        'recover': 'Forgot password',
                        'reset': 'Use recovery link',
                        'phone': 'Phone sign-in',
                        'phone-reset': 'Phone password recovery',
                      }.entries)
                        TextButton(
                          onPressed: _busy ? null : () => _setMode(entry.key),
                          child: Text(entry.value),
                        ),
                    ],
                  ),
                ],
              ),
            ),
          ),
        ),
      ),
    ),
  );
}

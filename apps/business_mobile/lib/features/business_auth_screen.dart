import 'package:faji_flutter_core/better_auth.dart';
import 'package:flutter/material.dart';
import '../shared/business_language.dart';
import '../shared/business_ui.dart';

class BusinessAuthScreen extends StatefulWidget {
  const BusinessAuthScreen({
    super.key,
    required this.client,
    required this.onAuthenticated,
    this.onClose,
    this.initialMode = 'login',
  });

  final FajiAuthClient client;
  final VoidCallback onAuthenticated;
  final String initialMode;
  final VoidCallback? onClose;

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
  final Set<TextEditingController> _visiblePasswords = {};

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
    FocusScope.of(context).unfocus();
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
      _visiblePasswords.clear();
      _password.clear();
      _confirmation.clear();
      _token.clear();
    });
  }

  String _title() => switch (_mode) {
    'login' => 'Welcome back',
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
    String? hint,
    bool password = false,
    TextInputType? keyboardType,
    String? Function(String?)? validator,
  }) {
    final visible = _visiblePasswords.contains(controller);
    return Padding(
      padding: const EdgeInsets.only(bottom: 14),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.stretch,
        children: [
          Text(
            context.businessText(label).toUpperCase(),
            style: TextStyle(
              color: context.businessTokens.mutedText,
              fontSize: 11,
              letterSpacing: 0.8,
            ),
          ),
          const SizedBox(height: 7),
          TextFormField(
            key: key,
            controller: controller,
            scrollPadding: const EdgeInsets.only(bottom: 96),
            readOnly: _busy,
            obscureText: password && !visible,
            keyboardType: keyboardType,
            autocorrect: false,
            enableSuggestions: false,
            decoration: InputDecoration(
              hintText: context.businessText(hint ?? label),
              suffixIcon: password
                  ? IconButton(
                      tooltip: context.businessText(visible ? 'Hide password' : 'Show password'),
                      icon: Icon(
                        visible
                            ? Icons.visibility_off_outlined
                            : Icons.visibility_outlined,
                      ),
                      onPressed: () => setState(() {
                        if (visible) {
                          _visiblePasswords.remove(controller);
                        } else {
                          _visiblePasswords.add(controller);
                        }
                      }),
                    )
                  : null,
            ),
            validator:
                validator ??
                (value) =>
                      value == null || value.trim().isEmpty ? context.businessText('Required') : null,
          ),
        ],
      ),
    );
  }

  bool get _accountMode => _mode == 'login' || _mode == 'register';

  Widget _modeTabs() => Container(
    padding: const EdgeInsets.all(4),
    decoration: BoxDecoration(
      color: context.businessTokens.statTileSurface,
      borderRadius: BorderRadius.circular(16),
    ),
    child: Row(
      children: [
        for (final entry in const {
          'login': 'Sign in',
          'register': 'Register',
        }.entries)
          Expanded(
            child: Semantics(
              selected: _mode == entry.key,
              child: TextButton(
                onPressed: _busy || _mode == entry.key
                    ? null
                    : () => _setMode(entry.key),
                style: TextButton.styleFrom(
                  backgroundColor: _mode == entry.key
                      ? context.businessTokens.surface
                      : Colors.transparent,
                  disabledForegroundColor: _mode == entry.key
                      ? context.businessTokens.statusInk(brand)
                      : context.businessTokens.mutedText,
                  foregroundColor: context.businessTokens.mutedText,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(12),
                  ),
                ),
                child: Text(context.businessText(entry.value), textAlign: TextAlign.center),
              ),
            ),
          ),
      ],
    ),
  );

  @override
  Widget build(BuildContext context) => BusinessAuthPanel(
    title: context.businessText(_title()),
    onClose: _busy ? null : widget.onClose,
    child: AutofillGroup(
      child: Form(
        key: _form,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            if (_accountMode) ...[_modeTabs(), const SizedBox(height: 18)],
            if (_mode == 'register')
              _field('Name', _name, key: const ValueKey('business-auth-name')),
            if (!['reset', 'mfa'].contains(_mode))
              _field(
                ['phone', 'phone-reset'].contains(_mode)
                    ? 'Phone number'
                    : 'Email',
                _email,
                hint: ['phone', 'phone-reset'].contains(_mode)
                    ? 'Enter your phone number'
                    : 'Enter your email',
                key: const ValueKey('business-auth-email'),
                keyboardType: ['phone', 'phone-reset'].contains(_mode)
                    ? TextInputType.phone
                    : TextInputType.emailAddress,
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
                hint: 'Your password',
                key: const ValueKey('business-auth-password'),
                password: true,
                validator: (value) {
                if (value == null || value.isEmpty) return context.businessText('Required');
                  if (_mode != 'login' && value.length < 12) {
                  return context.businessText('Use at least 12 characters');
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
                validator: (value) =>
                  value != _password.text ? context.businessText('Passwords do not match') : null,
              ),
            if (_mode == 'register')
              CheckboxListTile(
                key: const ValueKey('business-auth-terms'),
                value: _termsAccepted,
                controlAffinity: ListTileControlAffinity.leading,
                contentPadding: EdgeInsets.zero,
              title: Text(context.businessText(
                  'I agree to the Fajify Terms & Conditions and Privacy Policy.',
              )),
                onChanged: _busy
                    ? null
                    : (value) =>
                          setState(() => _termsAccepted = value ?? false),
              ),
            if (_mode == 'login')
              Align(
                alignment: Alignment.centerRight,
                child: TextButton(
                  onPressed: _busy ? null : () => _setMode('recover'),
                  child: Text(context.businessText('Forgot password?')),
                ),
              ),
            const SizedBox(height: 8),
            SizedBox(
              width: double.infinity,
              child: FilledButton(
                key: const ValueKey('business-auth-submit'),
                onPressed: _busy ? null : _submit,
                child: Text(
                  context.businessText(_busy
                      ? 'Please wait…'
                      : _mode == 'login'
                      ? 'Sign in'
                      : _mode == 'register'
                      ? 'Create Business account'
                      : 'Continue'),
                ),
              ),
            ),
            if (_message.isNotEmpty)
              Padding(
                padding: const EdgeInsets.only(top: 12),
              child: Semantics(liveRegion: true, child: Text(context.businessText(_message))),
              ),
            if (_mode == 'mfa')
              TextButton(
                onPressed: _busy
                    ? null
                    : () => setState(() => _backup = !_backup),
                child: Text(
                context.businessText(_backup ? 'Use authenticator' : 'Use recovery code'),
                ),
              ),
            if (_mode != 'mfa')
              Wrap(
                alignment: WrapAlignment.center,
                children: [
                  for (final entry in {
                    if (!_accountMode) 'login': 'Back to sign in',
                    if (_mode == 'recover') 'reset': 'Use recovery link',
                    if (_mode == 'recover') 'phone-reset': 'Recover by phone',
                    if (_mode == 'login') 'phone': 'Sign in with phone',
                  }.entries)
                    TextButton(
                      onPressed: _busy ? null : () => _setMode(entry.key),
                      child: Text(context.businessText(entry.value)),
                    ),
                ],
              ),
            if (_mode == 'mfa')
              TextButton(
                onPressed: _busy ? null : () => _setMode('login'),
              child: Text(context.businessText('Back to sign in')),
              ),
          ],
        ),
      ),
    ),
  );
}

class BusinessAuthPanel extends StatelessWidget {
  const BusinessAuthPanel({
    super.key,
    required this.title,
    required this.child,
    this.onClose,
  });

  final String title;
  final Widget child;
  final VoidCallback? onClose;

  @override
  Widget build(BuildContext context) {
    final tokens = context.businessTokens;
    final panel = tokens.surface;
    final field = tokens.statTileSurface;
    final base = Theme.of(context);
    final theme = base.copyWith(
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: field,
        errorMaxLines: 4,
        contentPadding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
        hintStyle: TextStyle(color: tokens.mutedText),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide.none,
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(14),
          borderSide: BorderSide(color: tokens.statusInk(brand)),
        ),
      ),
      filledButtonTheme: FilledButtonThemeData(
        style: FilledButton.styleFrom(
          backgroundColor: const Color(0xFFCE2E29),
          foregroundColor: Colors.white,
          minimumSize: const Size.fromHeight(52),
          textStyle: base.textTheme.labelLarge,
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(16),
          ),
        ),
      ),
    );
    return Theme(
      data: theme,
      child: Scaffold(
        backgroundColor: tokens.background,
        body: SafeArea(
          child: LayoutBuilder(
            builder: (context, constraints) {
              return SingleChildScrollView(
                keyboardDismissBehavior:
                    ScrollViewKeyboardDismissBehavior.onDrag,
                child: ConstrainedBox(
                  constraints: BoxConstraints(minHeight: constraints.maxHeight),
                  child: Column(
                    mainAxisAlignment: MainAxisAlignment.end,
                    children: [
                      Padding(
                        padding: const EdgeInsets.symmetric(vertical: 12),
                        child: Image.asset(
                          'scripts/business_launcher_source.webp',
                          width: 76,
                          height: 76,
                          excludeFromSemantics: true,
                        ),
                      ),
                      ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 460),
                        child: SizedBox(
                          width: double.infinity,
                          child: Material(
                            color: panel,
                            borderRadius: const BorderRadius.vertical(
                              top: Radius.circular(30),
                            ),
                            clipBehavior: Clip.antiAlias,
                            child: Padding(
                              padding: const EdgeInsets.fromLTRB(
                                22,
                                12,
                                22,
                                18,
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Center(
                                    child: Container(
                                      width: 36,
                                      height: 4,
                                      decoration: BoxDecoration(
                                    color: tokens.border,
                                        borderRadius: BorderRadius.circular(4),
                                      ),
                                    ),
                                  ),
                                  const SizedBox(height: 16),
                                  Row(
                                    children: [
                                      Expanded(
                                        child: Column(
                                          crossAxisAlignment:
                                              CrossAxisAlignment.start,
                                          children: [
                                          Text(
                                              'FAJIFY BUSINESS',
                                              style: TextStyle(
                                              color: tokens.statusInk(brand),
                                                fontSize: 11,
                                                letterSpacing: 1.2,
                                                fontWeight: FontWeight.w600,
                                              ),
                                            ),
                                            const SizedBox(height: 3),
                                            Text(
                                              title,
                                              style: theme
                                                  .textTheme
                                                  .headlineSmall
                                                  ?.copyWith(
                                                    fontWeight: FontWeight.w600,
                                                    letterSpacing: -0.6,
                                                    fontSize: 25,
                                                  ),
                                            ),
                                          ],
                                        ),
                                      ),
                                      if (onClose != null)
                                        IconButton.filledTonal(
                                      tooltip: context.businessText('Close'),
                                          style: IconButton.styleFrom(
                                            backgroundColor: field,
                                        foregroundColor: tokens.mutedText,
                                          ),
                                          onPressed: onClose,
                                          icon: const Icon(Icons.close),
                                        ),
                                    ],
                                  ),
                                  const SizedBox(height: 14),
                                  child,
                                ],
                              ),
                            ),
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
              );
            },
          ),
        ),
      ),
    );
  }
}

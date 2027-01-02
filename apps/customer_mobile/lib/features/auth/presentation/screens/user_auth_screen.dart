import 'dart:ui';
import 'dart:math' as math;

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/theme/faji_colors.dart';
import '../../../../main.dart';
import '../../domain/auth_repository.dart';
import '../../domain/auth_input.dart';
import '../../domain/auth_session.dart';
import '../widgets/auth_error_message.dart';
import '../widgets/auth_form_layout.dart';
import '../auth_scope.dart';
import '../customer_auth_navigation.dart';
import '../widgets/auth_status_view.dart';
import '../widgets/auth_divider.dart';
import '../widgets/auth_primary_button.dart';
import '../widgets/auth_segmented_control.dart';
import '../widgets/faji_auth_text_field.dart';
import '../widgets/google_auth_button.dart';
import '../widgets/registration_legal_acknowledgement.dart';

class UserAuthScreen extends StatefulWidget {
  const UserAuthScreen({super.key});
  @override
  State<UserAuthScreen> createState() => _UserAuthScreenState();
}

class _UserAuthScreenState extends State<UserAuthScreen>
    with SingleTickerProviderStateMixin {
  bool register = false;
  bool registering = false;
  bool signingIn = false;
  bool mountedIn = false;
  late final AnimationController _entry = AnimationController(
    vsync: this,
    duration: const Duration(milliseconds: 420),
  )..forward();
  final _signInForm = GlobalKey<FormState>();
  final _registerForm = GlobalKey<FormState>();
  final _email = TextEditingController();
  final _signPassword = TextEditingController();
  final _name = TextEditingController();
  final _username = TextEditingController();
  final _regEmail = TextEditingController();
  final _phone = TextEditingController();
  final _dob = TextEditingController();
  final _address = TextEditingController();
  final _regPassword = TextEditingController();
  final _confirmPassword = TextEditingController();
  bool showSignPassword = false;
  bool showRegPassword = false;
  bool showConfirmPassword = false;
  bool terms = false;

  @override
  void dispose() {
    _entry.dispose();
    for (final c in [
      _email,
      _signPassword,
      _name,
      _username,
      _regEmail,
      _phone,
      _dob,
      _address,
      _regPassword,
      _confirmPassword,
    ]) {
      c.dispose();
    }
    super.dispose();
  }

  void _message(String value) => showAuthMessage(
    context,
    value,
    presentation: AuthMessagePresentation.sheet,
  );

  void _close() {
    HapticFeedback.lightImpact();
    Navigator.of(context).pop();
  }

  Future<void> _signIn() async {
    if (signingIn || !(_signInForm.currentState?.validate() ?? false)) return;
    final email = _email.text.trim();
    final auth = AuthScope.of(context);
    setState(() => signingIn = true);
    await auth.signIn(email, _signPassword.text);
    // Authenticator and recovery-code challenges do not use email or SMS.
    // The backend's challenge response is the only trigger for this optional
    // second factor; delivery-dependent account features remain paused.
    if (auth.needsSecondFactor) {
      if (!mounted) {
        auth.cancelSecondFactor();
        return;
      }
      final result = await showDialog<({String code, bool backup})>(
        context: context,
        builder: (_) => const _SecondFactorDialog(),
      );
      if (result != null && mounted) {
        await auth.verifySecondFactor(result.code, backup: result.backup);
      }
      // A dismissed, expired or failed challenge requires a fresh sign-in.
      if (auth.needsSecondFactor) auth.cancelSecondFactor();
    }
    if (!mounted) return;
    _signPassword.clear();
    setState(() => signingIn = false);
    if (auth.canAccessCustomer) {
      continueToCustomerDestination(context, auth);
    }
    // AuthStatusView keeps denied, pending, and failed attempts visible inline.
  }

  Future<void> _registerAccount() async {
    if (registering || !(_registerForm.currentState?.validate() ?? false)) {
      return;
    }
    if (!terms) {
      _message(
        'Please accept the Terms of Service and acknowledge the Privacy Policy.',
      );
      return;
    }
    final auth = AuthScope.of(context);
    setState(() => registering = true);
    await auth.register(
      LegacyRegistration(
        email: AuthInput.normalizeEmail(_regEmail.text),
        password: _regPassword.text,
        fullName: _name.text,
        username: _username.text,
        phone: _phone.text,
        dateOfBirth: _dob.text,
        homeAddress: _address.text,
        termsAccepted: terms,
      ),
    );
    if (!mounted) return;
    if (auth.state.status == AuthStatus.authenticated) {
      _regPassword.clear();
      _confirmPassword.clear();
    }
    setState(() => registering = false);
    if (auth.canAccessCustomer) {
      continueToCustomerDestination(context, auth);
    } else {
      _message(
        auth.state.failure?.message ??
            'Your account is not ready for customer access.',
      );
    }
  }

  @override
  Widget build(BuildContext context) {
    return PopScope(
      canPop: !registering && !signingIn,
      child: Scaffold(
        backgroundColor: Colors.transparent,
        resizeToAvoidBottomInset: true,
        body: GestureDetector(
          behavior: HitTestBehavior.translucent,
          onTap: () => FocusManager.instance.primaryFocus?.unfocus(),
          child: Stack(
            children: [
              Positioned.fill(
                child: BackdropFilter(
                  filter: ImageFilter.blur(sigmaX: 5, sigmaY: 5),
                  child: Container(color: Colors.black.withValues(alpha: .54)),
                ),
              ),
              Align(
                alignment: Alignment.bottomCenter,
                child: AnimatedBuilder(
                  animation: _entry,
                  builder: (context, child) => FractionalTranslation(
                    translation: Offset(
                      0,
                      MediaQuery.disableAnimationsOf(context)
                          ? 0
                          : 1 - Curves.easeOutCubic.transform(_entry.value),
                    ),
                    child: child,
                  ),
                  child: _AuthSheet(
                    register: register,
                    registering: registering,
                    signingIn: signingIn,
                    onClose: _close,
                    onTabChanged: (v) => setState(() => register = v),
                    signInForm: _signInForm,
                    registerForm: _registerForm,
                    signInEmail: _email,
                    signPassword: _signPassword,
                    name: _name,
                    username: _username,
                    regEmail: _regEmail,
                    phone: _phone,
                    dob: _dob,
                    address: _address,
                    regPassword: _regPassword,
                    confirmPassword: _confirmPassword,
                    showSignPassword: showSignPassword,
                    showRegPassword: showRegPassword,
                    showConfirmPassword: showConfirmPassword,
                    terms: terms,
                    onSignPasswordToggle: () =>
                        setState(() => showSignPassword = !showSignPassword),
                    onRegPasswordToggle: () =>
                        setState(() => showRegPassword = !showRegPassword),
                    onConfirmPasswordToggle: () => setState(
                      () => showConfirmPassword = !showConfirmPassword,
                    ),
                    onTermsChanged: (v) => setState(() => terms = v ?? false),
                    onSignIn: _signIn,
                    onRegister: _registerAccount,
                    onPhoneChanged: (_) => setState(() {}),
                    emailValidator: AuthInput.email,
                    passwordValidator: AuthInput.registrationPassword,
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _AuthSheet extends StatelessWidget {
  const _AuthSheet({
    required this.register,
    required this.registering,
    required this.signingIn,
    required this.onClose,
    required this.onTabChanged,
    required this.signInForm,
    required this.registerForm,
    required this.signInEmail,
    required this.signPassword,
    required this.name,
    required this.username,
    required this.regEmail,
    required this.phone,
    required this.dob,
    required this.address,
    required this.regPassword,
    required this.confirmPassword,
    required this.showSignPassword,
    required this.showRegPassword,
    required this.showConfirmPassword,
    required this.onSignPasswordToggle,
    required this.onRegPasswordToggle,
    required this.onConfirmPasswordToggle,
    required this.terms,
    required this.onTermsChanged,
    required this.onSignIn,
    required this.onRegister,
    required this.onPhoneChanged,
    required this.emailValidator,
    required this.passwordValidator,
  });
  final bool register, registering, signingIn;
  final VoidCallback onClose;
  final ValueChanged<bool> onTabChanged;
  final GlobalKey<FormState> signInForm;
  final GlobalKey<FormState> registerForm;
  final TextEditingController signInEmail,
      signPassword,
      name,
      username,
      regEmail,
      phone,
      dob,
      address,
      regPassword,
      confirmPassword;
  final bool showSignPassword, showRegPassword, showConfirmPassword, terms;
  final VoidCallback onSignPasswordToggle,
      onRegPasswordToggle,
      onConfirmPasswordToggle;
  final ValueChanged<bool?> onTermsChanged;
  final VoidCallback onSignIn, onRegister;
  final ValueChanged<String> onPhoneChanged;
  final String? Function(String?) emailValidator, passwordValidator;

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final height = media.size.height;
    // Keep the sheet fixed across both tabs. Register content scrolls inside
    // the available area instead of resizing the anchored sheet.
    final desiredHeight = register
        ? height * .92
        : (height * .57).clamp(540.0, height * .9);
    final panelHeight = math.min(
      desiredHeight,
      math.max(240.0, height - media.viewInsets.bottom),
    );
    return Container(
      height: panelHeight,
      width: double.infinity,
      decoration: const BoxDecoration(
        color: FajiColors.surface,
        borderRadius: BorderRadius.vertical(top: Radius.circular(28)),
      ),
      child: SafeArea(
        top: false,
        child: Column(
          children: [
            const SizedBox(height: 14),
            Container(
              width: 40,
              height: 4,
              decoration: BoxDecoration(
                color: FajiColors.border,
                borderRadius: BorderRadius.circular(5),
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(24, 16, 24, 0),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        const Text(
                          'fajify Account',
                          style: TextStyle(
                            color: FajiColors.primary,
                            fontSize: 11,
                            fontWeight: FontWeight.w800,
                            letterSpacing: 1.1,
                          ),
                        ),
                        const SizedBox(height: 7),
                        Text(
                          register ? 'Create your account' : 'Welcome back',
                          style: const TextStyle(
                            color: FajiColors.textPrimary,
                            fontSize: 21,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                      ],
                    ),
                  ),
                  Semantics(
                    button: true,
                    enabled: !registering && !signingIn,
                    label: 'Close authentication sheet',
                    child: SizedBox(
                      width: 48,
                      height: 48,
                      child: Center(
                        child: Material(
                          color: const Color(0xFFF4F4F4),
                          shape: const CircleBorder(),
                          child: InkWell(
                            onTap: registering || signingIn ? null : onClose,
                            customBorder: const CircleBorder(),
                            child: const SizedBox(
                              width: 32,
                              height: 32,
                              child: Icon(
                                Icons.close,
                                color: FajiColors.textSecondary,
                                size: 19,
                              ),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
            Padding(
              padding: const EdgeInsets.fromLTRB(24, 16, 24, 0),
              child: AuthSegmentedControl(
                registerSelected: register,
                onChanged: onTabChanged,
                enabled: !registering && !signingIn,
              ),
            ),
            Expanded(
              child: ScrollConfiguration(
                behavior: ScrollConfiguration.of(context)
                    .copyWith(scrollbars: false, overscroll: false),
                child: SingleChildScrollView(
                  padding: const EdgeInsets.fromLTRB(24, 16, 24, 28),
                  child: Column(
                    children: [
                      AnimatedSwitcher(
                        duration: const Duration(milliseconds: 260),
                        transitionBuilder: (child, animation) => FadeTransition(
                          opacity: animation,
                          child: SlideTransition(
                            position: Tween<Offset>(
                              begin: const Offset(0, .04),
                              end: Offset.zero,
                            ).animate(animation),
                            child: child,
                          ),
                        ),
                        child: register
                            ? _RegisterFields(
                                key: const ValueKey('register'),
                                form: registerForm,
                                name: name,
                                username: username,
                                email: regEmail,
                                phone: phone,
                                dob: dob,
                                address: address,
                                password: regPassword,
                                confirm: confirmPassword,
                                showPassword: showRegPassword,
                                showConfirm: showConfirmPassword,
                                onPasswordToggle: onRegPasswordToggle,
                                onConfirmToggle: onConfirmPasswordToggle,
                                terms: terms,
                                onTermsChanged: onTermsChanged,
                                onCreate: onRegister,
                                onPhoneChanged: onPhoneChanged,
                                registering: registering,
                                emailValidator: emailValidator,
                                passwordValidator: passwordValidator,
                              )
                            : _SignInFields(
                                key: const ValueKey('signin'),
                                form: signInForm,
                                email: signInEmail,
                                password: signPassword,
                                showPassword: showSignPassword,
                                signingIn: signingIn,
                                onPasswordToggle: onSignPasswordToggle,
                                onForgot: () =>
                                    Navigator.of(context)
                                        .pushNamed(FajiRoutes.forgotPassword),
                                onSubmit: onSignIn,
                              ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SignInFields extends StatelessWidget {
  const _SignInFields({
    super.key,
    required this.form,
    required this.email,
    required this.password,
    required this.showPassword,
    required this.signingIn,
    required this.onPasswordToggle,
    required this.onForgot,
    required this.onSubmit,
  });
  final GlobalKey<FormState> form;
  final TextEditingController email, password;
  final bool showPassword, signingIn;
  final VoidCallback onPasswordToggle, onForgot, onSubmit;
  @override
  Widget build(BuildContext context) => AutofillGroup(
    child: AuthFormLayout(
      formKey: form,
      children: [
        AuthStatusView(
          state: AuthScope.of(context).state,
          authenticatingMessage: signingIn ? 'Signing you in...' : null,
        ),
        _Label('EMAIL ADDRESS'),
        FajiAuthTextField(
          controller: email,
          hint: 'you@email.com',
          keyboardType: TextInputType.emailAddress,
          textInputAction: TextInputAction.next,
          validator: (value) => AuthInput.email(value),
          autofillHints: const [AutofillHints.email],
        ),
        const SizedBox(height: 18),
        _Label('PASSWORD'),
        FajiAuthTextField(
          controller: password,
          hint: 'Your password',
          obscureText: !showPassword,
          keyboardType: TextInputType.visiblePassword,
          textInputAction: TextInputAction.done,
          onFieldSubmitted: (_) => onSubmit(),
          suffixIcon: IconButton(
            tooltip: showPassword ? 'Hide password' : 'Show password',
            onPressed: onPasswordToggle,
            icon: Icon(
              showPassword
                  ? Icons.visibility_outlined
                  : Icons.visibility_off_outlined,
              color: FajiColors.textSecondary,
            ),
          ),
          validator: AuthInput.signInPassword,
          autofillHints: const [AutofillHints.password],
        ),
        Align(
          alignment: Alignment.centerRight,
          child: TextButton(
            onPressed: onForgot,
            child: const Text(
              'Forgot password?',
              style: TextStyle(color: FajiColors.primary, fontSize: 15),
            ),
          ),
        ),
        const SizedBox(height: 2),
        AuthPrimaryButton(label: 'Sign In', onTap: onSubmit, busy: signingIn),
        const SizedBox(height: 16),
        const AuthDivider(),
        const SizedBox(height: 16),
        const GoogleAuthButton(),
      ],
    ),
  );
}

class _RegisterFields extends StatelessWidget {
  const _RegisterFields({
    super.key,
    required this.form,
    required this.name,
    required this.username,
    required this.email,
    required this.phone,
    required this.dob,
    required this.address,
    required this.password,
    required this.confirm,
    required this.showPassword,
    required this.showConfirm,
    required this.terms,
    required this.registering,
    required this.onPasswordToggle,
    required this.onConfirmToggle,
    required this.onTermsChanged,
    required this.onCreate,
    required this.onPhoneChanged,
    required this.emailValidator,
    required this.passwordValidator,
  });
  final GlobalKey<FormState> form;
  final TextEditingController name,
      username,
      email,
      phone,
      dob,
      address,
      password,
      confirm;
  final bool showPassword, showConfirm, terms, registering;
  final VoidCallback onPasswordToggle, onConfirmToggle, onCreate;
  final ValueChanged<String> onPhoneChanged;
  final ValueChanged<bool?> onTermsChanged;
  final String? Function(String?) emailValidator, passwordValidator;
  Widget field(
    String label,
    TextEditingController controller,
    String hint, {
    TextInputType? type,
    TextInputAction? action,
    String? Function(String?)? validator,
    Widget? suffix,
    String? prefix,
    VoidCallback? onTap,
    ValueChanged<String>? onChanged,
    ValueChanged<String>? onFieldSubmitted,
    Iterable<String>? autofillHints,
    bool readOnly = false,
    bool obscureText = false,
  }) => Padding(
    padding: const EdgeInsets.only(bottom: 15),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        _Label(label),
        FajiAuthTextField(
          controller: controller,
          hint: hint,
          keyboardType: type,
          textInputAction: action,
          validator: validator,
          suffixIcon: suffix,
          prefixText: prefix,
          onTap: onTap,
          onChanged: onChanged,
          onFieldSubmitted: onFieldSubmitted,
          autofillHints: autofillHints,
          readOnly: readOnly,
          obscureText: obscureText,
        ),
      ],
    ),
  );
  @override
  Widget build(BuildContext context) => AutofillGroup(
    child: AuthFormLayout(
      formKey: form,
      children: [
        field(
          'FULL NAME',
          name,
          'e.g. Adaeze Okonkwo',
          type: TextInputType.name,
          action: TextInputAction.next,
          validator: (value) => AuthInput.requiredValue(value, 'Full name'),
        ),
        field(
          'USERNAME (OPTIONAL)',
          username,
          'yourhandle',
          type: TextInputType.text,
          action: TextInputAction.next,
          validator: AuthInput.username,
          prefix: '@ ',
          autofillHints: const [AutofillHints.newUsername],
        ),
        field(
          'EMAIL ADDRESS',
          email,
          'you@email.com',
          type: TextInputType.emailAddress,
          action: TextInputAction.next,
          validator: emailValidator,
          autofillHints: const [AutofillHints.email],
        ),
        field(
          'PHONE NUMBER (OPTIONAL)',
          phone,
          phone.text.startsWith('+') || phone.text.startsWith('234')
              ? '+234 801 234 5678 or +44 20 1234 5678'
              : '0801 234 5678',
          type: TextInputType.phone,
          action: TextInputAction.next,
          validator: AuthInput.registrationPhone,
          prefix: phone.text.startsWith('+') || phone.text.startsWith('234')
              ? null
              : '+234  ',
          onChanged: onPhoneChanged,
        ),
        field(
          'DATE OF BIRTH (OPTIONAL)',
          dob,
          'DD/MM/YYYY',
          readOnly: true,
          onTap: () => _pickDate(context),
          suffix: ValueListenableBuilder<TextEditingValue>(
            valueListenable: dob,
            builder: (context, value, _) => Row(
              mainAxisSize: MainAxisSize.min,
              children: [
                if (value.text.isNotEmpty)
                  IconButton(
                    tooltip: 'Clear date of birth',
                    onPressed: dob.clear,
                    icon: const Icon(Icons.close, size: 19),
                  ),
                IconButton(
                  tooltip: 'Choose date of birth',
                  onPressed: () => _pickDate(context),
                  icon: const Icon(Icons.calendar_today_outlined, size: 19),
                ),
              ],
            ),
          ),
          validator: AuthInput.registrationDateOfBirth,
        ),
        field(
          'HOME ADDRESS (OPTIONAL)',
          address,
          'Street, City, State',
          type: TextInputType.streetAddress,
          action: TextInputAction.next,
          validator: AuthInput.registrationAddress,
        ),
        field(
          'PASSWORD',
          password,
          'Min. 12 characters',
          type: TextInputType.visiblePassword,
          action: TextInputAction.next,
          obscureText: !showPassword,
          suffix: IconButton(
            tooltip: showPassword ? 'Hide password' : 'Show password',
            onPressed: onPasswordToggle,
            icon: Icon(
              showPassword
                  ? Icons.visibility_outlined
                  : Icons.visibility_off_outlined,
              color: FajiColors.textSecondary,
            ),
          ),
          validator: passwordValidator,
          autofillHints: const [AutofillHints.newPassword],
        ),
        field(
          'CONFIRM PASSWORD',
          confirm,
          'Re-enter password',
          type: TextInputType.visiblePassword,
          action: TextInputAction.done,
          obscureText: !showConfirm,
          suffix: IconButton(
            tooltip: showConfirm
                ? 'Hide password confirmation'
                : 'Show password confirmation',
            onPressed: onConfirmToggle,
            icon: Icon(
              showConfirm
                  ? Icons.visibility_outlined
                  : Icons.visibility_off_outlined,
              color: FajiColors.textSecondary,
            ),
          ),
          onFieldSubmitted: (_) => onCreate(),
          validator: (v) {
            if (v == null || v.isEmpty) return 'Confirm password is required';
            final e = passwordValidator(v);
            return e ?? (v != password.text ? 'Passwords do not match' : null);
          },
          autofillHints: const [AutofillHints.newPassword],
        ),
        RegistrationLegalAcknowledgement(
          value: terms,
          onChanged: onTermsChanged,
        ),
        const SizedBox(height: 12),
        AuthPrimaryButton(
          label: 'Create Account',
          onTap: onCreate,
          busy: registering,
        ),
      ],
    ),
  );
  Future<void> _pickDate(BuildContext context) async {
    final now = DateTime.now();
    final date = await showDatePicker(
      context: context,
      initialDate: now,
      firstDate: DateTime(1900),
      lastDate: now,
      builder: (context, child) => Theme(
        data: Theme.of(context).copyWith(
          colorScheme: const ColorScheme.light(
            primary: FajiColors.primary,
            surface: FajiColors.surface,
          ),
        ),
        child: child!,
      ),
    );
    if (date != null) {
      dob.text =
          '${date.day.toString().padLeft(2, '0')}/${date.month.toString().padLeft(2, '0')}/${date.year}';
    }
  }
}

class _Label extends StatelessWidget {
  const _Label(this.text);
  final String text;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.only(bottom: 7),
    child: Text(
      text,
      style: const TextStyle(
        color: FajiColors.textSecondary,
        fontSize: 11,
        fontWeight: FontWeight.w400,
        letterSpacing: .2,
      ),
    ),
  );
}

class _SecondFactorDialog extends StatefulWidget {
  const _SecondFactorDialog();
  @override
  State<_SecondFactorDialog> createState() => _SecondFactorDialogState();
}

class _SecondFactorDialogState extends State<_SecondFactorDialog> {
  final input = TextEditingController();
  bool backup = false;
  @override
  void dispose() {
    input.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Second factor'),
    content: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        TextField(
          controller: input,
          autofillHints: const [AutofillHints.oneTimeCode],
          decoration: const InputDecoration(
            labelText: 'Authenticator or recovery code',
          ),
        ),
        CheckboxListTile(
          value: backup,
          onChanged: (v) => setState(() => backup = v ?? false),
          title: const Text('Use recovery code'),
        ),
      ],
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cancel'),
      ),
      TextButton(
        onPressed: () {
          final code = input.text.trim();
          if (code.isNotEmpty) {
            Navigator.pop(context, (code: code, backup: backup));
          }
        },
        child: const Text('Verify'),
      ),
    ],
  );
}

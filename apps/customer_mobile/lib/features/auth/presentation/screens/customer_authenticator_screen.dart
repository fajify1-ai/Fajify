import 'package:flutter/material.dart';

import 'package:faji_flutter_core/better_auth.dart';

import '../../application/auth_controller.dart';
import '../../data/customer_authenticator_repository.dart';
import '../auth_scope.dart';
import 'deferred_auth_features_screen.dart';

class CustomerAuthenticatorScreen extends StatelessWidget {
  const CustomerAuthenticatorScreen({super.key});

  @override
  Widget build(BuildContext context) {
    final auth = AuthScope.maybeOf(context);
    final client = auth?.customerApiAuthClient;
    final subject = auth?.state.session?.subject;
    if (auth == null ||
        !auth.canAccessCustomer ||
        client == null ||
        subject == null) {
      return const DeferredAuthFeaturesScreen(
        title: 'Account security',
        message: 'Multi-factor authentication and phone verification are temporarily paused.',
      );
    }
    return _AuthenticatorPanel(
      key: ValueKey(subject),
      auth: auth,
      client: client,
      subject: subject,
    );
  }
}

class _AuthenticatorPanel extends StatefulWidget {
  const _AuthenticatorPanel({
    super.key,
    required this.auth,
    required this.client,
    required this.subject,
  });
  final AuthController auth;
  final FajiAuthClient client;
  final String subject;
  @override
  State<_AuthenticatorPanel> createState() => _AuthenticatorPanelState();
}

class _AuthenticatorPanelState extends State<_AuthenticatorPanel>
    with WidgetsBindingObserver {
  final _password = TextEditingController(),
      _code = TextEditingController(),
      _backup = TextEditingController();
  bool? _enabled;
  bool _busy = false, _saved = false, _foreground = true, _closed = false;
  String? _setup, _message;
  List<String> _codes = [];
  int _generation = 0;
  CustomerAuthenticatorRepository get _repository =>
      CustomerAuthenticatorRepository(
        widget.client,
        widget.subject,
        () => _active,
      );
  bool get _active =>
      mounted &&
      !_closed &&
      _foreground &&
      widget.auth.canAccessCustomer &&
      widget.auth.state.session?.subject == widget.subject;

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    widget.auth.addListener(_accountChanged);
    WidgetsBinding.instance.addPostFrameCallback((_) => _load());
  }

  void _clear() {
    _setup = null;
    _codes = [];
    _password.clear();
    _code.clear();
    _backup.clear();
    _saved = false;
  }

  void _accountChanged() {
    if (!widget.auth.canAccessCustomer ||
        widget.auth.state.session?.subject != widget.subject) {
      _closed = true;
      _generation++;
      _clear();
      if (mounted) {
        setState(() {
          _enabled = null;
          _busy = false;
        });
      }
    }
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state != AppLifecycleState.resumed) {
      _foreground = false;
      _generation++;
      _clear();
      if (mounted) {
        setState(() {
          _enabled = null;
        });
      }
    } else {
      _foreground = true;
      // Revalidate after the first resumed frame, never inside a paused
      // platform callback.
      WidgetsBinding.instance.addPostFrameCallback((_) {
        if (_active) _load();
      });
    }
  }

  @override
  void dispose() {
    _generation++;
    WidgetsBinding.instance.removeObserver(this);
    widget.auth.removeListener(_accountChanged);
    _password.dispose();
    _code.dispose();
    _backup.dispose();
    _codes = [];
    _setup = null;
    super.dispose();
  }

  void _finish(int operation) {
    if (!mounted || _closed) return;
    setState(() => _busy = false);
    if (_active && operation != _generation) {
      _load();
    }
  }

  Future<void> _load() async {
    if (!_active || _busy) return;
    final generation = ++_generation;
    setState(() {
      _busy = true;
      _message = null;
    });
    try {
      final status = await _repository.status();
      if (_active && generation == _generation) {
        setState(() => _enabled = status);
      }
    } catch (error) {
      if (_active && generation == _generation) {
        setState(() {
          _enabled = null;
          _message =
              'Could not confirm authenticator status. Refresh to retry.';
        });
        if (error is FajiAuthException &&
            error.kind == FajiAuthFailureKind.invalidSession) {
          widget.auth.invalidateSession();
        }
      }
    } finally {
      _finish(generation);
    }
  }

  Future<bool> _confirm(String text) async =>
      await showDialog<bool>(
        context: context,
        builder: (context) => AlertDialog(
          title: Text(text),
          content: const Text(
            'This changes the optional authenticator for your signed-in account. Email and phone delivery remain disabled.',
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(context, false),
              child: const Text('Cancel'),
            ),
            FilledButton(
              onPressed: () => Navigator.pop(context, true),
              child: const Text('Continue'),
            ),
          ],
        ),
      ) ==
      true;

  Future<void> _run(String action) async {
    if (!_active || _busy || _enabled == null) return;
    final password = _password.text,
        code = _code.text.trim(),
        backup = _backup.text.trim();
    if (action != 'verify' && (password.isEmpty || password.length > 128)) {
      setState(() => _message = 'Enter your current password.');
      return;
    }
    if (action == 'verify' &&
        (_setup == null || !_saved || !RegExp(r'^\d{6}$').hasMatch(code))) {
      setState(
        () => _message = 'Save your recovery codes and enter the six-digit authenticator code.',
      );
      return;
    }
    if (_enabled == true &&
        (code.isEmpty == backup.isEmpty ||
            (code.isNotEmpty && !RegExp(r'^\d{6}$').hasMatch(code)) ||
            (backup.isNotEmpty &&
                !RegExp(r'^[A-Za-z0-9_-]{6,128}$').hasMatch(backup)))) {
      setState(
        () => _message =
            'Enter either one valid authenticator code or a recovery code.',
      );
      return;
    }
    final generation = _generation;
    if ((action == 'disable' || action == 'codes') &&
        !await _confirm(
          action == 'disable'
              ? 'Disable authenticator?'
              : 'Replace recovery codes?',
        )) {
      if (_active && generation == _generation) setState(_clear);
      return;
    }
    if (!_active || _busy || generation != _generation) return;
    final operation = ++_generation;
    final repository = CustomerAuthenticatorRepository(
      widget.client,
      widget.subject,
      () => _active && operation == _generation,
    );
    setState(() {
      _busy = true;
      _message = null;
      _password.clear();
      _code.clear();
      _backup.clear();
    });
    try {
      switch (action) {
        case 'enable':
          final provisioning = await repository.enroll(password);
          if (_active && operation == _generation) {
            setState(() {
              _setup = provisioning.setupKey;
              _codes = provisioning.recoveryCodes;
              _saved = false;
              _message = 'Setup started. Save the recovery codes, then verify enrollment.';
            });
          }
        case 'verify':
          await repository.verify(code);
          if (_active && operation == _generation) {
            setState(() {
              _clear();
              _enabled = true;
              _message = 'Authenticator enabled.';
            });
          }
        case 'step-up':
          await repository.reauthenticate(password, code, backup);
          if (_active && operation == _generation) {
            setState(() => _message = 'Reauthentication confirmed.');
          }
        case 'disable':
          await repository.disable(password, code, backup);
          if (_active && operation == _generation) {
            setState(() {
              _clear();
              _enabled = false;
              _message = 'Authenticator disabled.';
            });
          }
        case 'codes':
          final codes = await repository.replaceCodes(password, code, backup);
          if (_active && operation == _generation) {
            setState(() {
              _codes = codes;
              _saved = false;
              _message = 'New recovery codes confirmed. Save them offline.';
            });
          }
      }
      if (_active && operation == _generation) await widget.auth.refresh();
    } catch (error) {
      if (_active && operation == _generation) {
        setState(() {
          _clear();
          _enabled = null;
          _message = error is FajiAuthException
              ? error.message
              : 'Could not confirm the change. Refresh to retry.';
        });
        if (error is FajiAuthException &&
            error.kind == FajiAuthFailureKind.invalidSession) {
          widget.auth.invalidateSession();
        }
      }
    } finally {
      _finish(operation);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(title: const Text('Account security')),
    body: !_active
        ? const Center(child: Text('Sign in to manage account security.'))
        : ListView(
            padding: const EdgeInsets.all(20),
            children: [
              const Text(
                'Authenticator',
                style: TextStyle(fontSize: 20, fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 8),
              const Text(
                'Optional two-step sign-in using an authenticator app. Email and phone verification remain paused.',
              ),
              if (_enabled != null)
                Text(
                  _enabled!
                      ? 'Authenticator enabled'
                      : 'Authenticator not enabled',
                ),
              if (_busy) const LinearProgressIndicator(),
              if (_enabled == null && !_busy)
                TextButton(
                  onPressed: _load,
                  child: const Text('Refresh status'),
                ),
              if (_setup == null && _codes.isEmpty && _enabled != null) ...[
                TextField(
                  controller: _password,
                  enabled: !_busy,
                  obscureText: true,
                  autocorrect: false,
                  enableSuggestions: false,
                  decoration: const InputDecoration(
                    labelText: 'Current password',
                  ),
                ),
                if (_enabled!) ...[
                  TextField(
                    controller: _code,
                    enabled: !_busy,
                    keyboardType: TextInputType.number,
                    decoration: const InputDecoration(
                      labelText: 'Authenticator code',
                    ),
                  ),
                  TextField(
                    controller: _backup,
                    enabled: !_busy,
                    obscureText: true,
                    autocorrect: false,
                    enableSuggestions: false,
                    decoration: const InputDecoration(
                      labelText: 'MFA recovery code',
                    ),
                  ),
                  OutlinedButton(
                    onPressed: _busy ? null : () => _run('step-up'),
                    child: const Text('Reauthenticate'),
                  ),
                  OutlinedButton(
                    onPressed: _busy ? null : () => _run('codes'),
                    child: const Text('Replace recovery codes'),
                  ),
                  OutlinedButton(
                    onPressed: _busy ? null : () => _run('disable'),
                    child: const Text('Disable authenticator'),
                  ),
                ] else
                  FilledButton(
                    onPressed: _busy ? null : () => _run('enable'),
                    child: const Text('Enroll authenticator'),
                  ),
              ],
              if (_setup != null) ...[
                const SizedBox(height: 12),
                const Text(
                  'Enter this setup key in a trusted authenticator. Leaving this app clears the key and codes; use another trusted device if needed.',
                ),
                Text(
                  _setup!,
                  style: const TextStyle(fontWeight: FontWeight.w700),
                ),
              ],
              if (_codes.isNotEmpty) ...[
                const SizedBox(height: 8),
                const Text(
                  'Store the recovery codes offline. Each works once.',
                ),
                for (final code in _codes) Text(code),
                OutlinedButton(
                  onPressed: _busy
                      ? null
                      : () => setState(() {
                          _codes = [];
                          _saved = true;
                        }),
                  child: const Text('I saved my codes'),
                ),
              ],
              if (_setup != null) ...[
                TextField(
                  controller: _code,
                  enabled: !_busy,
                  keyboardType: TextInputType.number,
                  decoration: const InputDecoration(
                    labelText: 'Authenticator code',
                  ),
                ),
                FilledButton(
                  onPressed: _busy || !_saved ? null : () => _run('verify'),
                  child: const Text('Verify enrollment'),
                ),
                TextButton(
                  onPressed: _busy
                      ? null
                      : () {
                          setState(_clear);
                          _load();
                        },
                  child: const Text('Cancel enrollment'),
                ),
              ],
              if (_message != null)
                Semantics(liveRegion: true, child: Text(_message!)),
            ],
          ),
  );
}

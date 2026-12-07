import 'package:faji_flutter_core/security_screen.dart';
import '../core/better_auth_identity_service.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';

import '../core/business_controller.dart';
import '../core/models.dart';
import '../core/services.dart';
import '../shared/business_ui.dart';
import 'business_auth_screen.dart';
import 'dashboard.dart';

class WelcomePage extends StatelessWidget {
  const WelcomePage({super.key, this.onExit});
  final VoidCallback? onExit;
  @override
  Widget build(BuildContext context) => Scaffold(
    body: SafeArea(
      child: Center(
        child: SingleChildScrollView(
          padding: const EdgeInsets.all(28),
          child: ConstrainedBox(
            constraints: const BoxConstraints(maxWidth: 480),
            child: Column(
              children: [
                const Icon(Icons.storefront_outlined, size: 72, color: brand),
                const SizedBox(height: 28),
                const Text(
                  'Faji Business',
                  style: TextStyle(fontSize: 40, fontWeight: FontWeight.w700),
                ),
                const SizedBox(height: 14),
                const Text(
                  'Plan. Book. Enjoy.',
                  style: TextStyle(fontSize: 24),
                ),
                const SizedBox(height: 12),
                const Text(
                  'A calmer way to manage your venue, guests and orders.',
                  textAlign: TextAlign.center,
                  style: TextStyle(color: muted),
                ),
                const SizedBox(height: 50),
                SizedBox(
                  width: double.infinity,
                  child: FilledButton(
                    onPressed: () => context.go('/login'),
                    child: const Text('Continue to Faji Business'),
                  ),
                ),
                if (onExit != null)
                  TextButton(
                    onPressed: onExit,
                    child: const Text('Back to role selection'),
                  ),
                const SizedBox(height: 14),
                const Text(
                  'Secure identity sign-in · sample business workflows',
                  style: TextStyle(color: muted, fontSize: 12),
                ),
              ],
            ),
          ),
        ),
      ),
    ),
  );
}

class LoginPage extends StatelessWidget {
  const LoginPage({super.key, required this.controller, this.onExit});
  final BusinessController controller;
  final VoidCallback? onExit;
  @override
  Widget build(BuildContext context) {
    final identity = controller.identity;
    if (identity is BetterAuthIdentityService) {
      return BusinessAuthScreen(
        client: identity.client,
        onAuthenticated: controller.signIn,
      );
    }
    final demoMode = identity is MockIdentityService;
    return Scaffold(
      body: SafeArea(
        child: PageBody(
          title: 'Welcome to Faji Business',
          subtitle: 'Merchant workspace',
          children: [
            Panel(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  const Icon(Icons.storefront_outlined, color: brand, size: 40),
                  const SizedBox(height: 18),
                  const Text(
                    'Your business, in one place',
                    style: TextStyle(fontSize: 24, fontWeight: FontWeight.w600),
                  ),
                  const SizedBox(height: 12),
                  Text(
                    demoMode
                        ? 'Explore sample business workflows. No live merchant data or account access is used.'
                        : 'Sign in or create a Faji identity with Better Auth. Only backend-confirmed merchant accounts can continue.',
                    style: const TextStyle(color: muted),
                  ),
                ],
              ),
            ),
            if (controller.error != null)
              Text(controller.error!, style: const TextStyle(color: amber)),
            if (demoMode) ...[
              FilledButton(
                key: const ValueKey('enter-demo'),
                onPressed: controller.signingIn ? null : controller.enterDemo,
                child: Text(
                  controller.signingIn
                      ? 'Opening sample…'
                      : 'Enter sample merchant session',
                ),
              ),
              OutlinedButton(
                onPressed: controller.signingIn
                    ? null
                    : () => controller.enterDemo(merchant: false),
                child: const Text('Test account without merchant access'),
              ),
            ] else ...[
              FilledButton(
                onPressed: controller.signingIn ? null : controller.signIn,
                child: Text(
                  controller.signingIn ? 'Connecting…' : 'Sign In with Faji',
                ),
              ),
              OutlinedButton(
                onPressed: controller.signingIn
                    ? null
                    : () => context.go('/register'),
                child: const Text('Register Your Business'),
              ),
              TextButton(
                onPressed: controller.signingIn ? null : controller.signIn,
                child: const Text('Forgot password? Continue to Better Auth'),
              ),
            ],
            TextButton(
              onPressed: () => context.go('/onboarding'),
              child: const Text('Back to introduction'),
            ),
            if (onExit != null)
              TextButton(
                onPressed: onExit,
                child: const Text('Back to role selection'),
              ),
          ],
        ),
      ),
    );
  }
}

class IdentityHandoffPage extends StatelessWidget {
  const IdentityHandoffPage({super.key, required this.controller, this.onExit});

  final BusinessController controller;
  final VoidCallback? onExit;

  @override
  Widget build(BuildContext context) {
    final identity = controller.identity;
    if (identity is BetterAuthIdentityService) {
      return BusinessAuthScreen(
        client: identity.client,
        onAuthenticated: controller.signIn,
        initialMode: 'register',
      );
    }
    final demoMode = identity is MockIdentityService;
    return Scaffold(
      body: SafeArea(
        child: PageBody(
          title: 'Register Your Business',
          subtitle: 'Create or reuse a Faji identity',
          children: [
            const Panel(
              child: Text(
                'Continue to Better Auth to create or sign in to a Faji identity. '
                'Identity registration does not register, approve, or grant access '
                'to a business. Merchant onboarding and approval are handled separately.',
              ),
            ),
            if (demoMode)
              const Text(
                'Identity registration is unavailable in sample mode. Use a configured Better Auth build.',
                style: TextStyle(color: muted),
              )
            else
              FilledButton(
                onPressed: controller.signingIn ? null : controller.signIn,
                child: Text(
                  controller.signingIn
                      ? 'Connecting…'
                      : 'Continue to secure identity',
                ),
              ),
            TextButton(
              onPressed: () => context.go('/login'),
              child: const Text('Back to Sign In'),
            ),
            if (onExit != null)
              TextButton(
                onPressed: onExit,
                child: const Text('Back to role selection'),
              ),
          ],
        ),
      ),
    );
  }
}

class BusinessSetupPage extends StatefulWidget {
  const BusinessSetupPage({super.key, this.registration = false, this.onExit});
  final bool registration;
  final VoidCallback? onExit;
  @override
  State<BusinessSetupPage> createState() => _BusinessSetupPageState();
}

class _BusinessSetupPageState extends State<BusinessSetupPage> {
  final form = GlobalKey<FormState>();
  bool submitted = false;
  @override
  Widget build(BuildContext context) => PageBody(
    title: widget.registration ? 'Register Your Business' : 'Business setup',
    subtitle: 'Preview merchant onboarding',
    children: [
      Form(
        key: form,
        child: Column(
          children: [
            for (final label in [
              'Business name',
              'Contact name',
              'Branch address',
            ]) ...[
              TextFormField(
                decoration: InputDecoration(labelText: label),
                maxLength: 120,
                validator: (v) =>
                    v == null || v.trim().isEmpty ? 'Enter $label' : null,
              ),
              const SizedBox(height: 14),
            ],
            TextFormField(
              decoration: const InputDecoration(labelText: 'Contact email'),
              keyboardType: TextInputType.emailAddress,
              maxLength: 120,
              validator: (v) =>
                  v == null ||
                      !RegExp(r'^[^\s@]+@[^\s@]+\.[^\s@]+$').hasMatch(v.trim())
                  ? 'Enter a valid email address'
                  : null,
            ),
            const SizedBox(height: 14),
            DropdownButtonFormField<String>(
              decoration: const InputDecoration(labelText: 'Business category'),
              items: [
                'Restaurant',
                'Lounge',
                'Event venue',
                'Other',
              ].map((s) => DropdownMenuItem(value: s, child: Text(s))).toList(),
              onChanged: (_) {},
              validator: (v) => v == null ? 'Select a category' : null,
            ),
          ],
        ),
      ),
      OutlinedButton.icon(
        onPressed: () => preview(
          context,
          'Verification documents',
          'Private document uploads and approval will be connected in M3. No file is uploaded in this preview.',
        ),
        icon: const Icon(Icons.description_outlined),
        label: const Text('Document upload preview'),
      ),
      FilledButton(
        onPressed: () {
          if (form.currentState!.validate()) setState(() => submitted = true);
        },
        child: const Text('Preview setup'),
      ),
      if (submitted)
        const Panel(
          child: Text(
            'Sample setup validated locally. No business was registered or approved.',
          ),
        ),
      TextButton(
        onPressed: () =>
            context.go(widget.registration ? '/login' : '/dashboard'),
        child: Text(widget.registration ? 'Sign In' : 'Back to dashboard'),
      ),
      if (widget.registration && widget.onExit != null)
        TextButton(
          onPressed: widget.onExit,
          child: const Text('Back to role selection'),
        ),
    ],
  );
}

class EarningsPage extends StatelessWidget {
  const EarningsPage({
    super.key,
    required this.controller,
    this.withdraw = false,
  });
  final BusinessController controller;
  final bool withdraw;
  @override
  Widget build(BuildContext context) => !controller.isSample
      ? const PageBody(
          title: 'Earnings unavailable',
          subtitle: 'No live payout or settlement API is connected.',
          children: [
            Panel(
              child: Text(
                'The fulfilled-order total is not settlement or withdrawable revenue.',
              ),
            ),
          ],
        )
      : controller.state == LoadState.empty
      ? PageBody(
          title: 'Earnings',
          subtitle: 'Sample financial overview',
          children: [emptyState('No sample financial activity.')],
        )
      : PageBody(
          title: 'Earnings',
          subtitle: 'Sample financial overview · NGN',
          children: [
            const Panel(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Available sample balance',
                    style: TextStyle(color: muted),
                  ),
                  SizedBox(height: 8),
                  Text(
                    '₦320,000',
                    style: TextStyle(fontSize: 32, fontWeight: FontWeight.w600),
                  ),
                  SizedBox(height: 8),
                  Text(
                    'Demonstration amount, not a payable balance.',
                    style: TextStyle(color: muted),
                  ),
                ],
              ),
            ),
            if (withdraw)
              const Text(
                'Withdrawal preview: live payouts arrive with M5 financial integration.',
              ),
            FilledButton(
              onPressed: () => preview(
                context,
                'Withdrawal preview',
                'This sample balance cannot be withdrawn. Verified payments, settlements and payout eligibility will be implemented in Milestone 5.',
              ),
              child: const Text('Preview withdrawal'),
            ),
            const RevenueChart(),
            const SectionHeading('Sample history'),
            const Panel(
              child: ListTile(
                contentPadding: EdgeInsets.zero,
                leading: Icon(Icons.receipt_long_outlined, color: good),
                title: Text('Sample weekly activity'),
                subtitle: Text('Illustration only · 24–30 August 2026'),
                trailing: Text('₦853,000'),
              ),
            ),
            TextButton(
              onPressed: () => context.go('/dashboard'),
              child: const Text('Back to dashboard'),
            ),
          ],
        );
}

class ProfilePage extends StatefulWidget {
  const ProfilePage({super.key, required this.controller});
  final BusinessController controller;
  @override
  State<ProfilePage> createState() => _ProfilePageState();
}

class _ProfilePageState extends State<ProfilePage> {
  final form = GlobalKey<FormState>();
  late final TextEditingController contact;
  @override
  void initState() {
    super.initState();
    contact = TextEditingController(text: widget.controller.profileContact);
  }

  @override
  void dispose() {
    contact.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final controller = widget.controller;
    if (!controller.isSample) {
      return PageBody(
        title: 'Profile & settings',
        subtitle: 'Authenticated business workspace',
        children: [
          if (controller.identity is BetterAuthIdentityService)
            TextButton(
              onPressed: () => Navigator.of(context).push(
                MaterialPageRoute<void>(
                  builder: (_) => FajiSecurityScreen(
                    client: (controller.identity as BetterAuthIdentityService)
                        .client,
                  ),
                ),
              ),
              child: const Text('Account security'),
            ),
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(controller.businessName),
                const SizedBox(height: 8),
                Text(
                  'Membership role: ${controller.membershipRole ?? 'unavailable'}',
                ),
                const SizedBox(height: 8),
                const Text(
                  'Profile editing is not part of the Business API contract.',
                  style: TextStyle(color: muted),
                ),
              ],
            ),
          ),
          TextButton(
            onPressed: controller.logout,
            child: const Text('Log Out'),
          ),
        ],
      );
    }
    return PageBody(
      title: 'Profile & settings',
      subtitle: controller.businessName,
      children: [
        Panel(
          child: Form(
            key: form,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  widget.controller.businessName,
                  style: Theme.of(context).textTheme.titleLarge,
                ),
                const SizedBox(height: 16),
                TextFormField(
                  controller: contact,
                  decoration: const InputDecoration(
                    labelText: 'Sample contact email',
                  ),
                  keyboardType: TextInputType.emailAddress,
                  validator: (v) =>
                      v == null ||
                          !RegExp(
                            r'^[^\s@]+@[^\s@]+\.[^\s@]+$',
                          ).hasMatch(v.trim())
                      ? 'Enter a valid email address'
                      : null,
                ),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: () {
                    if (form.currentState!.validate()) {
                      controller.profileContact = contact.text.trim();
                      feedback(context, true);
                    }
                  },
                  child: const Text('Save local profile preview'),
                ),
              ],
            ),
          ),
        ),
        OutlinedButton(
          onPressed: () => context.go('/business-setup'),
          child: const Text('Business setup preview'),
        ),
        TextButton(onPressed: controller.logout, child: const Text('Log Out')),
      ],
    );
  }
}

class ScanPage extends StatefulWidget {
  const ScanPage({super.key, required this.controller, required this.order});
  final BusinessController controller;
  final bool order;
  @override
  State<ScanPage> createState() => _ScanPageState();
}

class _ScanPageState extends State<ScanPage> {
  final code = TextEditingController();
  String? result;
  @override
  void dispose() {
    code.dispose();
    super.dispose();
  }

  void scan(String value) => setState(
    () => result = widget.controller.scan(
      order: widget.order,
      code: value.trim(),
    ),
  );
  @override
  Widget build(BuildContext context) {
    if (widget.order) {
      return _OrderQrScannerPage(
        controller: widget.controller,
        onClose: () => context.go('/orders'),
      );
    }
    if (!widget.controller.isSample) {
      return PageBody(
        title: 'QR verification unavailable',
        subtitle:
            'This Business API does not expose a QR verification contract.',
        children: [
          const Panel(
            child: Text(
              'No live reservation or order was changed. Use the server-backed '
              'reservation and order status actions instead.',
            ),
          ),
          TextButton(
            onPressed: () =>
                context.go(widget.order ? '/orders' : '/reservations'),
            child: const Text('Back'),
          ),
        ],
      );
    }
    return PageBody(
      title: widget.order ? 'Verify order recipient' : 'Guest check-in',
      subtitle: 'Mock scan preview · no camera access required',
      children: [
        const Panel(
          child: Column(
            children: [
              Icon(Icons.qr_code_scanner, size: 90, color: brand),
              SizedBox(height: 14),
              Text(
                'Enter a sample code or choose a result below. This preview does not redeem tickets or verify payments.',
                textAlign: TextAlign.center,
                style: TextStyle(color: muted),
              ),
            ],
          ),
        ),
        TextField(
          controller: code,
          decoration: InputDecoration(
            labelText: 'Sample code',
            hintText: widget.order ? 'order-1' : 'booking-1',
          ),
          onSubmitted: scan,
        ),
        FilledButton(
          onPressed: () => scan(code.text),
          child: const Text('Check sample code'),
        ),
        Wrap(
          spacing: 8,
          runSpacing: 8,
          children: [
            for (final entry in {
              'Valid': widget.order ? 'order-1' : 'booking-1',
              'Invalid': 'INVALID',
              'Already used': 'USED',
              'Failure': 'FAIL',
            }.entries)
              OutlinedButton(
                onPressed: () => scan(entry.value),
                child: Text(entry.key),
              ),
          ],
        ),
        if (result != null)
          Semantics(liveRegion: true, child: Panel(child: Text(result!))),
        TextButton(
          onPressed: () =>
              context.go(widget.order ? '/orders' : '/reservations'),
          child: const Text('Back'),
        ),
      ],
    );
  }
}

class _OrderQrScannerPage extends StatefulWidget {
  const _OrderQrScannerPage({required this.controller, required this.onClose});
  final BusinessController controller;
  final VoidCallback onClose;

  @override
  State<_OrderQrScannerPage> createState() => _OrderQrScannerPageState();
}

class _OrderQrScannerPageState extends State<_OrderQrScannerPage>
    with SingleTickerProviderStateMixin {
  String? scanResult;
  final recentScans =
      <
        ({
          String code,
          String result,
          String customer,
          String detail,
          String time,
          bool successful,
        })
      >[];
  late final AnimationController _scanAnimation;

  @override
  void initState() {
    super.initState();
    _scanAnimation = AnimationController(
      vsync: this,
      duration: const Duration(milliseconds: 900),
    );
    if (widget.controller.isSample) {
      _scanAnimation.repeat();
      recentScans.addAll(
        widget.controller.data.orders
            .take(3)
            .map(
              (order) => (
                code: order.id,
                result: 'Demo recipient verified locally.',
                customer: 'DEMO · ${order.guest}',
                detail:
                    '${order.title} · ${money(order.amount, currency: order.currency)}',
                time: '${order.minutesAgo}m ago',
                successful: true,
              ),
            ),
      );
    }
  }

  @override
  void dispose() {
    _scanAnimation.dispose();
    super.dispose();
  }

  void _scan(String value) {
    final trimmed = value.trim();
    if (!widget.controller.isSample || trimmed.isEmpty) return;
    final result = widget.controller.scan(order: true, code: trimmed);
    MerchantOrder? order;
    for (final item in widget.controller.data.orders) {
      if (item.id == trimmed) {
        order = item;
        break;
      }
    }
    final successful =
        result.contains('verified') || result.contains('verified locally');
    setState(() {
      scanResult = result;
      recentScans.insert(0, (
        code: trimmed,
        result: successful ? 'Verified successfully' : result,
        customer: order == null ? 'Demo sample scan' : 'DEMO · ${order.guest}',
        detail: order == null
            ? 'Sample order code · $trimmed'
            : '${order.title} · ${order.id}',
        time: 'Just now',
        successful: successful,
      ));
      if (recentScans.length > 3) recentScans.removeLast();
    });
  }

  @override
  Widget build(BuildContext context) {
    final isSample = widget.controller.isSample;
    return Scaffold(
      backgroundColor: const Color(0xFF0B0B0B),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) => CustomScrollView(
            slivers: [
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(18, 5, 18, 0),
                sliver: SliverToBoxAdapter(
                  child: Align(
                    alignment: Alignment.topCenter,
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 520),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          Row(
                            children: [
                              const Expanded(
                                child: Text(
                                  'FAJIFY',
                                  style: TextStyle(
                                    color: muted,
                                    fontSize: 11,
                                    fontWeight: FontWeight.w600,
                                    letterSpacing: 1.5,
                                  ),
                                ),
                              ),
                              IconButton(
                                tooltip: 'Close scanner',
                                onPressed: widget.onClose,
                                style: IconButton.styleFrom(
                                  backgroundColor: const Color(0xFF242424),
                                  fixedSize: const Size(44, 44),
                                ),
                                icon: const Icon(Icons.close, size: 19),
                              ),
                            ],
                          ),
                          const SizedBox(height: 1),
                          const Text(
                            'QR Scanner',
                            style: TextStyle(
                              color: Colors.white,
                              fontSize: 21,
                              fontWeight: FontWeight.w600,
                            ),
                          ),
                          const SizedBox(height: 2),
                          const Text(
                            'Verify an order recipient',
                            style: TextStyle(color: muted, fontSize: 12),
                          ),
                          const SizedBox(height: 13),
                          Center(
                            child: ConstrainedBox(
                              constraints: BoxConstraints(
                                maxWidth: 248,
                                maxHeight: constraints.maxHeight * .34,
                              ),
                              child: AspectRatio(
                                aspectRatio: 1,
                                child: Semantics(
                                  button: isSample,
                                  label: isSample
                                      ? 'Simulate scan using sample order code order-1'
                                      : 'Live scanning is unavailable',
                                  child: Material(
                                    color: const Color(0xFF141414),
                                    clipBehavior: Clip.antiAlias,
                                    shape: RoundedRectangleBorder(
                                      borderRadius: BorderRadius.circular(18),
                                      side: const BorderSide(
                                        color: Color(0xFF292929),
                                      ),
                                    ),
                                    child: InkWell(
                                      key: const ValueKey(
                                        'simulate-order-scan',
                                      ),
                                      onTap: isSample
                                          ? () => _scan('order-1')
                                          : null,
                                      borderRadius: BorderRadius.circular(18),
                                      child: Stack(
                                        children: [
                                          const Positioned.fill(
                                            child: CustomPaint(
                                              painter: _QrScannerCorners(),
                                            ),
                                          ),
                                          if (isSample)
                                            Positioned.fill(
                                              child: AnimatedBuilder(
                                                animation: _scanAnimation,
                                                builder: (context, _) => Align(
                                                  alignment: Alignment(
                                                    0,
                                                    -.8 +
                                                        1.6 *
                                                            _scanAnimation
                                                                .value,
                                                  ),
                                                  child: Padding(
                                                    padding:
                                                        const EdgeInsets.symmetric(
                                                          horizontal: 20,
                                                        ),
                                                    child: Container(
                                                      height: 2,
                                                      decoration: BoxDecoration(
                                                        color: brand,
                                                        boxShadow: [
                                                          BoxShadow(
                                                            color: brand
                                                                .withValues(
                                                                  alpha: .65,
                                                                ),
                                                            blurRadius: 9,
                                                          ),
                                                        ],
                                                      ),
                                                    ),
                                                  ),
                                                ),
                                              ),
                                            ),
                                          Center(
                                            child: Icon(
                                              Icons.qr_code_2,
                                              size: 74,
                                              color: Colors.white.withValues(
                                                alpha: .14,
                                              ),
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ),
                                ),
                              ),
                            ),
                          ),
                          const SizedBox(height: 10),
                          if (isSample) ...[
                            const Text(
                              'Tap to simulate scan',
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                color: Colors.white,
                                fontSize: 14,
                                fontWeight: FontWeight.w700,
                              ),
                            ),
                            const SizedBox(height: 3),
                            const Text(
                              'Tap the scanning frame to try a sample order recipient.',
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                color: muted,
                                fontSize: 11,
                                height: 1.35,
                              ),
                            ),
                          ] else
                            const Text(
                              'Live camera scanning and order-recipient verification are not available.',
                              textAlign: TextAlign.center,
                              style: TextStyle(
                                color: muted,
                                fontSize: 12,
                                height: 1.4,
                              ),
                            ),
                          const SizedBox(height: 11),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 11,
                              vertical: 9,
                            ),
                            decoration: BoxDecoration(
                              color: const Color(0xFF181818),
                              borderRadius: BorderRadius.circular(12),
                            ),
                            child: Row(
                              children: [
                                const Icon(
                                  Icons.search,
                                  color: muted,
                                  size: 15,
                                ),
                                const SizedBox(width: 9),
                                Expanded(
                                  child: Text(
                                    isSample
                                        ? 'Supports order recipient QR codes only.'
                                        : 'Live QR verification is unavailable.',
                                    style: const TextStyle(
                                      color: muted,
                                      fontSize: 10,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 5),
                          Text(
                            isSample
                                ? 'DEMO · Simulated results only; no order or payment is changed.'
                                : 'No order status or payment will be changed.',
                            textAlign: TextAlign.center,
                            style: const TextStyle(color: muted, fontSize: 9),
                          ),
                          if (scanResult != null) ...[
                            const SizedBox(height: 8),
                            Semantics(
                              liveRegion: true,
                              child: Text(
                                scanResult!,
                                textAlign: TextAlign.center,
                                style: const TextStyle(
                                  color: good,
                                  fontSize: 11,
                                  height: 1.35,
                                ),
                              ),
                            ),
                          ],
                        ],
                      ),
                    ),
                  ),
                ),
              ),
              SliverPadding(
                padding: const EdgeInsets.fromLTRB(18, 0, 18, 12),
                sliver: SliverFillRemaining(
                  hasScrollBody: false,
                  child: Align(
                    alignment: Alignment.bottomCenter,
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 520),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          const Spacer(),
                          Text(
                            'RECENT SCANS',
                            style: const TextStyle(
                              color: muted,
                              fontSize: 10,
                              fontWeight: FontWeight.w500,
                              letterSpacing: .4,
                            ),
                          ),
                          const SizedBox(height: 7),
                          if (recentScans.isEmpty)
                            Text(
                              isSample
                                  ? 'No sample scans yet.'
                                  : 'No live scan history is available.',
                              style: const TextStyle(
                                color: muted,
                                fontSize: 11,
                              ),
                            )
                          else
                            for (final scan in recentScans)
                              Container(
                                margin: const EdgeInsets.only(bottom: 5),
                                padding: const EdgeInsets.symmetric(
                                  horizontal: 10,
                                  vertical: 6,
                                ),
                                decoration: BoxDecoration(
                                  color: const Color(0xFF1A1A1A),
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: Row(
                                  children: [
                                    Container(
                                      width: 6,
                                      height: 6,
                                      decoration: BoxDecoration(
                                        color: scan.successful
                                            ? good
                                            : const Color(0xFF7A7A7A),
                                        shape: BoxShape.circle,
                                      ),
                                    ),
                                    const SizedBox(width: 8),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment:
                                            CrossAxisAlignment.start,
                                        children: [
                                          Text(
                                            scan.customer,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                              color: Colors.white,
                                              fontSize: 10,
                                              fontWeight: FontWeight.w600,
                                            ),
                                          ),
                                          const SizedBox(height: 1),
                                          Text(
                                            scan.detail,
                                            maxLines: 1,
                                            overflow: TextOverflow.ellipsis,
                                            style: const TextStyle(
                                              color: muted,
                                              fontSize: 9,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                    const SizedBox(width: 7),
                                    Text(
                                      scan.time,
                                      textAlign: TextAlign.end,
                                      style: const TextStyle(
                                        color: muted,
                                        fontSize: 9,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                        ],
                      ),
                    ),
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

class _QrScannerCorners extends CustomPainter {
  const _QrScannerCorners();

  @override
  void paint(Canvas canvas, Size size) {
    const color = brand;
    const arm = 32.0;
    const inset = 16.0;
    final paint = Paint()
      ..color = color
      ..strokeWidth = 4
      ..strokeCap = StrokeCap.round
      ..style = PaintingStyle.stroke;
    final corners = [
      (Offset(inset, inset), 1.0, 1.0),
      (Offset(size.width - inset, inset), -1.0, 1.0),
      (Offset(inset, size.height - inset), 1.0, -1.0),
      (Offset(size.width - inset, size.height - inset), -1.0, -1.0),
    ];
    for (final (point, x, y) in corners) {
      canvas
        ..drawLine(point, point + Offset(arm * x, 0), paint)
        ..drawLine(point, point + Offset(0, arm * y), paint);
    }
  }

  @override
  bool shouldRepaint(covariant _QrScannerCorners oldDelegate) => false;
}

class NotificationsPage extends StatelessWidget {
  const NotificationsPage({super.key, required this.controller});
  final BusinessController controller;
  @override
  Widget build(BuildContext context) => PageBody(
    title: 'Notifications',
    subtitle: controller.isSample
        ? 'Synthetic messages'
        : 'No live notification API is connected.',
    children: [
      if (!controller.isSample)
        const Panel(
          child: Text('No live notifications are available in this milestone.'),
        )
      else
        Panel(
          child: ListTile(
            contentPadding: EdgeInsets.zero,
            leading: Icon(Icons.notifications_outlined, color: brand),
            title: Text('Welcome to your Business demo'),
            subtitle: Text(
              'Explore your dashboard, bookings and menu. No live notifications are sent.',
            ),
          ),
        ),
    ],
  );
}

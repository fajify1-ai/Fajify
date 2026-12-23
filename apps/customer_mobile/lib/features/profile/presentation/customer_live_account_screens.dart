import 'package:flutter/material.dart';

import '../../../core/theme/faji_colors.dart';
import '../../auth/presentation/customer_auth_navigation.dart';
import '../../customer_app_services.dart';
import '../../events/customer_hosted_events_screens.dart';
import '../../legal/presentation/legal_routes.dart';

/// The prototype layout is retained for preferences; options that lack
/// persistence/permission/provider contracts are explicitly unavailable.
class CustomerLiveSettingsScreen extends StatelessWidget {
  const CustomerLiveSettingsScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(title: const Text('Settings', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w700)), toolbarHeight: 64, titleSpacing: 20),
    body: ListView(padding: const EdgeInsets.all(20), children: [
      const Text('ACCOUNT', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12, color: FajiColors.textSecondary)),
      const SizedBox(height: 10),
      _card([
        ListTile(
          leading: const Icon(Icons.person_outline, color: FajiColors.primary),
          title: const Text('Personal Information'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).pushNamed<void>(CustomerDestination.profile),
        ),
        ListTile(
          leading: const Icon(Icons.security_outlined, color: FajiColors.primary),
          title: const Text('Account Security'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).pushNamed<void>(CustomerDestination.accountSecurity),
        ),
        ListTile(
          leading: const Icon(Icons.support_agent_outlined, color: FajiColors.primary),
          title: const Text('Help & Support'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).pushNamed<void>(CustomerDestination.help),
        ),
      ]),
      const SizedBox(height: 20),
      const Text('NOTIFICATIONS', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12, color: FajiColors.textSecondary)),
      const SizedBox(height: 10),
      _card([
        _disabledSwitch(Icons.notifications_outlined, 'Push notifications'),
        _disabledSwitch(Icons.email_outlined, 'Email updates'),
        _disabledSwitch(Icons.location_on_outlined, 'Location Services'),
      ]),
      const SizedBox(height: 20),
      const Text('PREFERENCES', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12, color: FajiColors.textSecondary)),
      const SizedBox(height: 10),
      _card([
        _fixed(Icons.language, 'Language', 'English'),
        _fixed(Icons.payments_outlined, 'Currency', 'NGN ₦'),
        _fixed(Icons.palette_outlined, 'Theme', 'Light'),
      ]),
      const SizedBox(height: 16),
      const Text('Preference changes are not supported by this app build. No choice here changes account data or device permissions.',
        style: TextStyle(color: FajiColors.textSecondary, fontSize: 12)),
      const SizedBox(height: 20),
      const Text('INFO', style: TextStyle(fontWeight: FontWeight.w700, fontSize: 12, color: FajiColors.textSecondary)),
      const SizedBox(height: 10),
      _card([
        ListTile(
          leading: const Icon(Icons.description_outlined, color: FajiColors.primary),
          title: const Text('Terms & Conditions'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).pushNamed<void>(LegalRoutes.terms),
        ),
        ListTile(
          leading: const Icon(Icons.verified_user_outlined, color: FajiColors.primary),
          title: const Text('Privacy Policy'),
          trailing: const Icon(Icons.chevron_right),
          onTap: () => Navigator.of(context).pushNamed<void>(LegalRoutes.privacy),
        ),
      ]),
    ]),
  );

  static Widget _card(List<Widget> children) => Card(
    shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20),
      side: const BorderSide(color: FajiColors.border)),
    child: Column(children: [
      for (var i = 0; i < children.length; i++) ...[
        if (i != 0) const Divider(height: 1), children[i],
      ],
    ]),
  );

  static Widget _disabledSwitch(IconData icon, String title) => SwitchListTile(
    secondary: Icon(icon, color: FajiColors.primary),
    title: Text(title),
    subtitle: const Text('Not configured'),
    value: false,
    onChanged: null,
  );

  static Widget _fixed(IconData icon, String title, String value) => ListTile(
    leading: Icon(icon, color: FajiColors.primary),
    title: Text(title),
    subtitle: const Text('Change unavailable'),
    trailing: Text(value, style: const TextStyle(color: FajiColors.textSecondary)),
  );
}

/// Uses the supplied Make artwork; generic referral rewards are unavailable
/// until a real referral contract issues an account-specific code.
class CustomerLiveInviteFriendsScreen extends StatelessWidget {
  const CustomerLiveInviteFriendsScreen({super.key});

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(title: const Text('Invite Friends', style: TextStyle(fontSize: 24, fontWeight: FontWeight.w700)), toolbarHeight: 64, titleSpacing: 20),
    body: ListView(padding: const EdgeInsets.fromLTRB(24, 28, 24, 36), children: [
      Center(
        child: SizedBox(width: 200, height: 150, child: Stack(
          alignment: Alignment.center, children: [
            Positioned(left: 16, top: 20, child: Transform.rotate(
              angle: -0.10,
              child: _photo('photo-1529156069898-49953e39b3ac.jpg'),
            )),
            Positioned(right: 16, top: 10, child: Transform.rotate(
              angle: 0.09,
              child: _photo('photo-1543269865-cbf427effbad.jpg'),
            )),
            const Positioned(bottom: 0, child: CircleAvatar(
              radius: 20,
              backgroundColor: FajiColors.primary,
              child: Icon(Icons.favorite, color: Colors.white),
            )),
          ],
        )),
      ),
      const SizedBox(height: 18),
      const Text('Invite Friends,\nEarn Rewards', textAlign: TextAlign.center,
        style: TextStyle(fontSize: 24, fontWeight: FontWeight.w800)),
      const SizedBox(height: 12),
      const Text('Share great experiences with people you care about.',
        textAlign: TextAlign.center, style: TextStyle(color: FajiColors.textSecondary, height: 1.6)),
      const SizedBox(height: 24),
      Card(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18),
          side: const BorderSide(color: FajiColors.border)),
        child: const ListTile(
          title: Text('Your referral code'),
          subtitle: Text('Not issued — referral rewards are not available yet.'),
          trailing: Icon(Icons.lock_outline),
        ),
      ),
      const SizedBox(height: 16),
      const Text('Friends invited and rewards will appear when the referral program is connected.',
        textAlign: TextAlign.center, style: TextStyle(color: FajiColors.textSecondary)),
      if (CustomerServicesScope.maybeOf(context)?.subject != null) ...[
        const SizedBox(height: 24),
        const Text('Event invitations', style: TextStyle(fontWeight: FontWeight.w800, fontSize: 17)),
        const Text('Invite a guest to an event you host, or join an event using a private invitation.'),
        FilledButton(onPressed: () {
          final events = CustomerServicesScope.maybeOf(context)?.hostedEvents;
          if (events?.subject == null) return;
          Navigator.of(context).push<void>(MaterialPageRoute(
            builder: (_) => CustomerHostedEventsScreen(controller: events!)));
        }, child: const Text('My events')),
        OutlinedButton(onPressed: () {
          final events = CustomerServicesScope.maybeOf(context)?.hostedEvents;
          if (events?.subject == null) return;
          Navigator.of(context).push<void>(MaterialPageRoute(
            builder: (_) => CustomerJoinEventScreen(controller: events!)));
        }, child: const Text('Join with invitation')),
      ],
    ]),
  );

  static Widget _photo(String name) => Container(
    width: 90, height: 110,
    padding: const EdgeInsets.all(3),
    decoration: BoxDecoration(
      color: Colors.white, borderRadius: BorderRadius.circular(20),
      boxShadow: const [BoxShadow(color: Color(0x22000000), blurRadius: 16)],
    ),
    child: ClipRRect(
      borderRadius: BorderRadius.circular(17),
      child: Image.asset('assets/home_images/$name', fit: BoxFit.cover,
        errorBuilder: (_, _, _) => const ColoredBox(
          color: FajiColors.secondary, child: Icon(Icons.group_outlined))),
    ),
  );
}

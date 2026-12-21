import '../shared/business_language.dart';
import 'dart:convert';

import 'package:faji_flutter_core/security_screen.dart';
import 'package:file_picker/file_picker.dart';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';

import '../core/better_auth_identity_service.dart';
import '../core/business_controller.dart';
import '../shared/business_ui.dart';
import 'business_onboarding.dart' show verificationImage;
import 'merchant_inbox.dart';
import 'merchant_support.dart';
import 'business_verification.dart';
import 'business_recovery.dart';
import 'business_settings_hub.dart';

const _identityPath = ['business', 'onboarding', 'account', 'kyc'];

class AccountWorkspace extends StatelessWidget {
  const AccountWorkspace({super.key, required this.controller, this.section, this.onThemeChanged});
  final BusinessController controller;
  final String? section;
  final ValueChanged<bool>? onThemeChanged;

  @override
  Widget build(BuildContext context) {
    final language = BusinessLanguage.of(context);
    final tr = context.businessText;
    final c = controller;
    final identity = c.identity;
    final dark = Theme.of(context).brightness == Brightness.dark;
    Widget link(IconData icon, String label, String route) => ListTile(
      leading: Icon(icon, size: 20), title: Text(tr(label)),
      trailing: const Icon(Icons.chevron_right, size: 18),
      onTap: () => context.push(route),
    );
    Widget group(List<Widget> items) => Panel(
      padding: const EdgeInsets.symmetric(vertical: 6), child: Column(children: items));
    Widget back({String fallback = '/profile', String label = 'My account'}) =>
        Align(alignment: Alignment.centerLeft, child: TextButton.icon(
      onPressed: () => context.canPop() ? context.pop() : context.go(fallback),
      icon: const Icon(Icons.arrow_back, size: 18), label: Text(tr(label))));
    Widget settingsBack() => back(fallback: '/profile?section=business', label: 'Business settings');
    final venueSection = const {'venue', 'venue-profile', 'venue-contact', 'venue-gallery'}
        .contains(section);

    if (section == 'support' && c.canManageBusiness) {
      return MerchantSupport(controller: c, back: back());
    }
    if (section == 'personal' || section == 'identity' ||
        (venueSection && c.canManageBusiness && c.selectedBranchId != null)) {
      return _Editor(controller: c, section: section!, back: venueSection ? settingsBack() : back());
    }
    if (section == 'recovery' && c.isBusinessOwner) {
      return _Recovery(controller: c, back: settingsBack());
    }
    if (section == 'business-settings-recovery' && c.isBusinessOwner) {
      return BusinessRecovery(controller: c, back: settingsBack());
    }
    if (section == 'management-recovery') {
      return BusinessRecovery(controller: c,
        back: back(fallback: '/profile?section=management', label: 'Business Management'));
    }
    if (section == 'business-recovery') {
      return BusinessRecovery(controller: c, back: back());
    }
    if (section == 'verification' && c.hasBusinessScope) {
      return BusinessVerification(controller: c, back: settingsBack());
    }
    if (section == 'management') {
      return BusinessManagementPage(controller: c, back: back(label: 'Back', fallback: '/dashboard'));
    }
    if (section == 'business') {
      return BusinessSettingsHub(controller: c, back: back(label: 'Back'));
    }
    return PageBody(title: tr('My account'), subtitle: c.businessName, children: [
      Text(tr('PERSONAL SETTINGS')),
      group([
        link(Icons.person_outline, 'Personal profile', '/profile?section=personal'),
        link(Icons.verified_user_outlined, 'Identity verification', '/profile?section=identity'),
        if (identity is BetterAuthIdentityService)
          ListTile(leading: const Icon(Icons.lock_outline, size: 20),
            title: Text(tr('Account security')), trailing: const Icon(Icons.chevron_right, size: 18),
            onTap: () => Navigator.of(context).push(MaterialPageRoute<void>(
              builder: (_) => FajiSecurityScreen(client: identity.client)))),
        if (c.canManageBusiness) link(Icons.headset_mic_outlined, 'Help & Support', '/profile?section=support'),
      ]),
      group([if (c.hasBusinessScope) link(Icons.settings_outlined, 'Business settings', '/profile?section=business')
        else link(Icons.add_business_outlined, 'Set up your business', '/business-setup'),
        link(Icons.restore_outlined, 'Business recovery', '/profile?section=business-recovery'),
        link(Icons.notifications_none, 'Notifications', '/notifications')]),
      Text(tr('APPEARANCE')),
      Panel(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
        Text(tr('App appearance')),
        const SizedBox(height: 8),
        Wrap(spacing: 8, children: [
          for (final mode in [true, false])
            ChoiceChip(
              showCheckmark: false,
              selectedColor: brand,
              avatar: Icon(
                mode ? Icons.dark_mode_outlined : Icons.light_mode_outlined,
                size: 16,
                color: mode == dark ? const Color(0xFF161616) : null,
              ),
              label: Text(tr(mode ? 'Dark mode' : 'Light mode')),
              labelStyle: mode == dark ? const TextStyle(color: Color(0xFF161616)) : null,
              selected: mode == dark,
              onSelected: onThemeChanged == null ? null : (_) => onThemeChanged!(mode),
            ),
        ]),
      ])),
      group([ListTile(
        leading: const Icon(Icons.language),
        title: Text(tr('Language')),
        subtitle: DropdownButtonHideUnderline(child: DropdownButton<String>(
          isExpanded: true,
          value: language?.code ?? 'en',
          items: [
            for (final entry in BusinessLanguage.names.entries)
              DropdownMenuItem(value: entry.key, child: Text(entry.value)),
          ],
          onChanged: language == null ? null : (code) {
            if (code != null) language.choose(code);
          },
        )),
      )]),
      Center(child: TextButton(onPressed: c.logout, child: Text(tr('Sign out')))),
    ]);
  }
}

class _Editor extends StatefulWidget {
  const _Editor({required this.controller, required this.section, required this.back});
  final BusinessController controller;
  final String section;
  final Widget back;
  @override
  State<_Editor> createState() => _EditorState();
}

class _EditorState extends State<_Editor> {
  final fields = <String, TextEditingController>{};
  DataRowMap? data;
  String? error;
  bool busy = false;
  BusinessController get c => widget.controller;
  late final scope = (c.account?.subject, c.businessId, c.selectedBranchId);
  bool get current => mounted && scope == (c.account?.subject, c.businessId, c.selectedBranchId);
  List<String> get path => ['businesses', scope.$2, 'branches', scope.$3!, 'presentation'];

  bool hasDraft() => current && fields.entries.any((entry) =>
      entry.value.text.trim() != (data?[entry.key]?.toString() ?? '').trim());

  @override
  void initState() {
    super.initState();
    c.draftChecks.add(hasDraft);
    run(load);
  }

  @override
  void dispose() {
    c.draftChecks.remove(hasDraft);
    for (final field in fields.values) {
      field.dispose();
    }
    super.dispose();
  }

  Future<void> run(Future<void> Function() action, {bool save = false}) async {
    if (busy || !current) return;
    if (save) FocusScope.of(context).unfocus();
    setState(() { busy = true; error = null; });
    try {
      await action();
      if (save && current && mounted) feedback(context, true);
    } on FormatException catch (e) {
      error = e.message;
    } catch (_) {
      error = save ? 'Could not save changes. Check the details and retry.' : 'Could not load details.';
    } finally {
      if (mounted) setState(() => busy = false);
    }
  }

  Future<void> load() async {
    switch (widget.section) {
      case 'personal':
        final client = (c.identity as BetterAuthIdentityService).client;
        final session = await client.session();
        if (session?['user'] is! DataRowMap) throw const FormatException('Sign in again to view your profile.');
        data = session!['user'] as DataRowMap;
      case 'identity':
        data = journeyData(await merchantApi(c).get(_identityPath));
      default:
        data = await merchantApi(c).get(path) as DataRowMap;
    }
  }

  String read(String key) => fields[key]?.text.trim() ?? '';
  Widget field(String key, String label, int max, {int lines = 1}) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: TextField(
      controller: fields.putIfAbsent(key, () => TextEditingController(text: data?[key]?.toString() ?? '')),
      enabled: !busy, maxLength: max, maxLines: lines,
      keyboardType: switch (key) {
        'public_phone' => TextInputType.phone,
        'public_email' => TextInputType.emailAddress,
        'established_year' => TextInputType.number,
        _ => lines > 1 ? TextInputType.multiline : TextInputType.text,
      },
      scrollPadding: const EdgeInsets.only(bottom: 96),
      decoration: InputDecoration(labelText: context.businessText(label), counterText: '', filled: true,
        border: OutlineInputBorder(borderRadius: BorderRadius.circular(12))),
    ),
  );

  Future<void> saveName() async {
    final name = read('name');
    if (name.length < 2) throw const FormatException('Enter your full name.');
    final result = await (c.identity as BetterAuthIdentityService).client.request(
      '/api/auth/update-user', method: 'POST', body: {'name': name}, requireCurrentSession: true);
    if (result?['status'] != true) throw const FormatException('Name change was not confirmed.');
    data = {...?data, 'name': name};
  }

  Future<void> uploadId() async {
    final file = await FilePicker.pickFile(
      type: FileType.custom,
      allowedExtensions: const ['jpg', 'jpeg', 'png', 'pdf'],
    );
    if (file == null || !current || !mounted) return;
    final yes = await showDialog<bool>(context: context, builder: (dialog) => AlertDialog(
      title: Text(context.businessText('Submit government ID?')), content: Text(file.name),
      actions: [
        TextButton(onPressed: () => Navigator.pop(dialog), child: Text(context.businessText('Cancel'))),
        FilledButton(onPressed: () => Navigator.pop(dialog, true), child: Text(context.businessText('Submit'))),
      ]));
    if (!current || yes != true) return;
    final body = await verificationImage(file.xFile, allowPdf: true);
    if (!current) return;
    data = journeyData(await merchantApi(c).post([..._identityPath, 'documents'], body));
    await load();
  }

  Future<void> patch(DataRowMap input) async {
    if (!current || !c.canManageBusiness) return;
    data = await merchantApi(c).patch(path, input) as DataRowMap;
  }

  Future<void> profile() async {
    final year = int.tryParse(read('established_year'));
    if (read('established_year').isNotEmpty &&
        (year == null || year < 1000 || year > DateTime.now().year)) {
      throw const FormatException('Enter a valid year.');
    }
    await patch({'section': 'profile', 'value': read('summary'), if (year != null) 'year': year});
  }

  Future<void> contact() async {
    final phone = read('public_phone');
    final email = read('public_email');
    final handle = read('instagram').replaceFirst(RegExp('^@'), '');
    if (phone.isNotEmpty && !RegExp(r'^[+()0-9 -]{7,40}$').hasMatch(phone)) {
      throw const FormatException('Check the public phone number.');
    }
    if (email.isNotEmpty && !RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(email)) {
      throw const FormatException('Check the public email.');
    }
    if (!RegExp(r'^[a-zA-Z0-9_.]{0,30}$').hasMatch(handle)) {
      throw const FormatException('Check the Instagram username.');
    }
    await patch({'section': 'contact', 'value': phone, 'email': email, 'instagram': handle});
  }

  Future<void> photo(String slot, bool remove) async {
    var value = '';
    if (remove) {
      final yes = await showDialog<bool>(context: context, builder: (dialog) => AlertDialog(
        title: Text(context.businessText('Remove this photo?')), actions: [
          TextButton(onPressed: () => Navigator.pop(dialog), child: Text(context.businessText('Cancel'))),
          FilledButton(onPressed: () => Navigator.pop(dialog, true), child: Text(context.businessText('Remove'))),
        ]));
      if (yes != true) return;
    } else {
      final file = await ImagePicker().pickImage(source: ImageSource.gallery,
        maxWidth: 360, maxHeight: 320, imageQuality: 60);
      if (file == null || !current) return;
      if (await file.length() > 32982) throw const FormatException('Choose a smaller JPEG photo.');
      value = 'data:image/jpeg;base64,${base64Encode(await file.readAsBytes())}';
      if (!value.startsWith('data:image/jpeg;base64,/9j/')) {
        throw const FormatException('Choose a JPEG photo.');
      }
    }
    await patch({'section': slot, 'value': value});
  }

  Widget button(String title, Future<void> Function() action) => FilledButton(
    onPressed: busy ? null : () => run(action, save: true), child: Text(context.businessText(title)));

  Widget gallery(String slot, String title) {
    final value = data?['brand_images']?[slot];
    Image? image;
    if (value is String && value.startsWith('data:image/jpeg;base64,')) {
      try {
        image = Image.memory(base64Decode(value.split(',').last), width: 44, height: 44, fit: BoxFit.cover,
          errorBuilder: (_, error, stack) => const Icon(Icons.broken_image_outlined));
      } on FormatException {
        image = null;
      }
    }
    return ListTile(contentPadding: EdgeInsets.zero, leading: image ?? const Icon(Icons.image_outlined),
      title: Text(title), onTap: busy ? null : () => run(() => photo(slot, false)),
      trailing: value == null ? const Icon(Icons.add) : IconButton(tooltip: 'Remove $title',
        onPressed: busy ? null : () => run(() => photo(slot, true)), icon: const Icon(Icons.delete_outline)));
  }

  @override
  Widget build(BuildContext context) {
    final info = data;
    final section = widget.section;
    final venue = section.startsWith('venue');
    final wholeVenue = section == 'venue';
    return PageBody(title: switch (section) {
      'identity' => 'Identity verification',
      'personal' => 'Personal profile',
      'venue-contact' => 'Location & contact',
      'venue-gallery' => 'Photos & Gallery',
      _ => 'Business profile',
    }, subtitle: venue ? (c.selectedBranch?.name ?? c.businessName) : '', children: [
      widget.back,
      if (busy) const LinearProgressIndicator(),
      if (error != null) Semantics(liveRegion: true, child: Text(context.businessText(error!),
          style: TextStyle(color: Theme.of(context).colorScheme.error))),
      if (info == null && !busy)
        OutlinedButton(onPressed: () => run(load), child: Text(context.businessText('Retry'))),
      if (info != null && section == 'personal') ...[
        Text(info['email']?.toString() ?? ''),
        field('name', 'Full name', 100),
        button('Save changes', saveName),
      ],
      if (info != null && section == 'identity') ...[
        Panel(child: Text('Status · ${info['status']}')),
        if (info['rejection_reason'] != null) Text(info['rejection_reason'].toString()),
        if (info['documents'] is List)
          for (final document in info['documents'] as List)
            ListTile(leading: const Icon(Icons.description_outlined), title: Text('${document['name']}')),
        if (['unverified', 'rejected'].contains(info['status']))
          FilledButton(onPressed: busy ? null : () => run(uploadId), child: Text(context.businessText('Upload government ID'))),
        OutlinedButton(onPressed: busy ? null : () => run(load), child: Text(context.businessText('Refresh'))),
      ],
      if (info != null && venue && (wholeVenue || section == 'venue-contact')) ...[
        Panel(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
          Text('${info['display_name'] ?? c.businessName}'),
          Text('${info['address'] ?? ''}'),
          Text(info['verified'] == true ? 'Verified location' : 'Location verification pending'),
        ])),
      ],
      if (info != null && venue && (wholeVenue || section == 'venue-profile')) ...[
        if (!wholeVenue)
          Panel(child: Column(crossAxisAlignment: CrossAxisAlignment.start, children: [
            for (final row in <(String, Object?)>[
              ('Business name', info['display_name'] ?? c.businessName),
              ('Category', info['category']),
              ('Registration number', info['registration']),
              ('Registration contact', info['contact_name']),
            ]) ...[
              Text(context.businessText(row.$1), style: Theme.of(context).textTheme.labelLarge),
              Text(row.$2?.toString() ?? context.businessText('Not supplied')),
              const SizedBox(height: 8),
            ],
          ])),
        field('summary', 'Business description', 2000, lines: 4),
        field('established_year', 'Year established', 4),
        button('Save profile', profile),
      ],
      if (info != null && venue && (wholeVenue || section == 'venue-contact')) ...[
        field('public_phone', 'Public phone', 40),
        field('public_email', 'Public email', 254),
        field('instagram', 'Instagram', 31),
        button('Save contact', contact),
        if (!wholeVenue)
          OutlinedButton.icon(
            onPressed: busy || c.busy ? null : () async {
              if (!await c.checkDraft(() => confirmDiscard(context)) || !current || !context.mounted) {
                return;
              }
              for (final entry in fields.entries) {
                entry.value.text = info[entry.key]?.toString() ?? '';
              }
              context.push('/operations?section=location');
            },
            icon: const Icon(Icons.edit_location_alt_outlined),
            label: Text(context.businessText('Change branch location')),
          ),
      ],
      if (info != null && venue && (wholeVenue || section == 'venue-gallery')) ...[
        Panel(child: Column(children: [
          gallery('cover', 'Cover'), gallery('logo', 'Logo'),
          for (var i = 1; i <= 6; i++) gallery('photo$i', 'Photo $i'),
        ])),
      ],
    ]);
  }
}

class _Recovery extends StatefulWidget {
  const _Recovery({required this.controller, required this.back});
  final BusinessController controller;
  final Widget back;
  @override
  State<_Recovery> createState() => _RecoveryState();
}

class _RecoveryState extends State<_Recovery> {
  BusinessController get c => widget.controller;
  late final business = c.businessId;
  late Future<List<DataRowMap>> deleted = fetch();

  Future<List<DataRowMap>> fetch() async {
    final data = await merchantApi(c).get(['businesses', business, 'deleted-branches']);
    if (data is! List || data.any((item) => item is! DataRowMap)) {
      throw const FormatException();
    }
    return data.cast<DataRowMap>();
  }

  Future<void> confirm(String id, String name, bool restore) async {
    final action = restore ? 'Restore' : 'Delete';
    final yes = await showDialog<bool>(context: context, builder: (dialog) => AlertDialog(
      title: Text('$action $name?'),
      content: Text(restore
        ? 'Staff access must be granted again. The branch may need location approval.'
        : 'Customers and staff will lose access immediately. You can restore this branch for 30 days.'),
      actions: [
        TextButton(onPressed: () => Navigator.pop(dialog), child: Text(context.businessText('Cancel'))),
        FilledButton(onPressed: () => Navigator.pop(dialog, true), child: Text(action)),
      ],
    ));
    if (!mounted || yes != true || business != c.businessId || !c.isBusinessOwner) return;
    final ok = await c.changeBranchArchive(id, restore: restore);
    if (!mounted || business != c.businessId) return;
    setState(() => deleted = fetch());
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(ok
      ? (restore ? 'Branch restored' : 'Branch deleted')
      : c.error ?? 'Could not confirm the branch change.')));
  }

  @override
  Widget build(BuildContext context) => PageBody(
    title: 'Branch management', subtitle: c.businessName, children: [
      widget.back,
      for (final branch in c.branches)
        Panel(padding: EdgeInsets.zero, child: ListTile(
          title: Text(branch.name),
          subtitle: branch.isDefault ? Text(context.businessText('Default branch')) : null,
          trailing: branch.isDefault || c.branches.length == 1 ? null :
            IconButton(tooltip: 'Delete branch', icon: const Icon(Icons.delete_outline),
              onPressed: c.busy ? null : () => confirm(branch.id, branch.name, false)),
        )),
      Text(context.businessText('Recently deleted')),
      FutureBuilder<List<DataRowMap>>(future: deleted, builder: (context, snapshot) {
        if (snapshot.hasError) {
          return OutlinedButton(onPressed: () => setState(() => deleted = fetch()),
            child: Text(context.businessText('Retry')));
        }
        if (!snapshot.hasData) return const LinearProgressIndicator();
        if (snapshot.data!.isEmpty) return const Text('No branches to restore.');
        return Column(children: [for (final row in snapshot.data!)
          ListTile(title: Text('${row['name']}'),
            subtitle: Text("Restore by ${DateTime.tryParse('${row['restore_until']}')?.toLocal().toString().substring(0, 16) ?? '—'}"),
            trailing: IconButton(tooltip: 'Restore branch', icon: const Icon(Icons.restore),
              onPressed: c.busy ? null : () => confirm(row['id'], row['name'], true))),
        ]);
      }),
    ]);
}

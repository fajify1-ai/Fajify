import 'dart:typed_data';

import 'package:flutter/material.dart';

import '../../../core/theme/faji_colors.dart';
import '../application/customer_avatar_store.dart';

/// Account-bound avatar shared by Profile and Home. Initials are the real
/// signed-in name; no sample person's photo is shown for a real account.
class CustomerAvatar extends StatefulWidget {
  const CustomerAvatar({
    super.key,
    required this.subject,
    this.displayName,
    this.size = 72,
    this.borderWidth = 3,
    this.showStatus = false,
  });
  final String? subject;
  final String? displayName;
  final double size;
  final double borderWidth;
  final bool showStatus;

  @override
  State<CustomerAvatar> createState() => _CustomerAvatarState();
}

class _CustomerAvatarState extends State<CustomerAvatar> {
  Uint8List? _photo;
  int _revision = 0;

  @override
  void initState() {
    super.initState();
    CustomerAvatarStore.instance.addListener(_refresh);
    _refresh();
  }

  @override
  void didUpdateWidget(covariant CustomerAvatar oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.subject != widget.subject) {
      _photo = null;
      _refresh();
    }
  }

  Future<void> _refresh() async {
    final generation = ++_revision;
    final subject = widget.subject;
    final photo = subject == null
        ? null
        : await CustomerAvatarStore.instance.load(subject);
    if (mounted && generation == _revision && subject == widget.subject) {
      setState(() => _photo = photo);
    }
  }

  @override
  void dispose() {
    CustomerAvatarStore.instance.removeListener(_refresh);
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    final initials = (widget.displayName ?? '')
        .trim()
        .split(RegExp(r'\s+'))
        .where((part) => part.isNotEmpty)
        .take(2)
        .map((part) => part.characters.first.toUpperCase())
        .join();
    final dark = Theme.of(context).brightness == Brightness.dark;
    final fallback = Center(
      child: initials.isEmpty
          ? Icon(
              Icons.person_outline,
              color: FajiColors.primary,
              size: widget.size * .46,
            )
          : Text(
              initials,
              style: TextStyle(
                color: FajiColors.primary,
                fontWeight: FontWeight.w800,
                fontSize: widget.size * .29,
              ),
            ),
    );
    return Semantics(
      label: _photo != null ? 'Profile photo' : 'Profile avatar placeholder',
      image: true,
      child: Stack(
        clipBehavior: Clip.none,
        children: [
          Container(
            width: widget.size,
            height: widget.size,
            decoration: BoxDecoration(
              shape: BoxShape.circle,
              color: dark ? FajiColors.darkSecondary : FajiColors.secondary,
              border: Border.all(
                color: FajiColors.primary,
                width: widget.borderWidth,
              ),
            ),
            child: ClipOval(
              child: _photo == null
                  ? fallback
                  : Image.memory(
                      _photo!,
                      fit: BoxFit.cover,
                      gaplessPlayback: false,
                      errorBuilder: (_, _, _) => fallback,
                    ),
            ),
          ),
          if (widget.showStatus && widget.subject != null)
            Positioned(
              bottom: 0,
              right: 0,
              child: Container(
                width: 18,
                height: 18,
                decoration: BoxDecoration(
                  shape: BoxShape.circle,
                  color: const Color(0xFF22C55E),
                  border: Border.all(
                    color: Theme.of(context).colorScheme.surface,
                    width: 2,
                  ),
                ),
              ),
            ),
        ],
      ),
    );
  }
}

import 'dart:convert';
import 'dart:ui' as ui;

import 'package:flutter/foundation.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Optional device-local profile picture, keyed by the verified account subject.
/// No profile-photo upload API is available. The original file is never uploaded.
class CustomerAvatarStore extends ChangeNotifier {
  CustomerAvatarStore._();
  static final instance = CustomerAvatarStore._();
  static const maxInputBytes = 8 * 1024 * 1024;
  static const maxStoredBytes = 1024 * 1024;

  String _key(String subject) =>
      'fajify.customer.avatar.${base64Url.encode(utf8.encode(subject))}';

  Future<Uint8List?> load(String subject) async {
    if (subject.trim().isEmpty) return null;
    try {
      final prefs = await SharedPreferences.getInstance();
      final raw = prefs.getString(_key(subject));
      if (raw == null) return null;
      final bytes = base64Decode(raw);
      return bytes.length <= maxStoredBytes ? bytes : null;
    } catch (_) {
      return null;
    }
  }

  /// The caller must bind [currentSubject] to the live authenticated session.
  Future<bool> save(
    String subject,
    Uint8List input, {
    required String? Function() currentSubject,
  }) async {
    if (subject.isEmpty ||
        input.isEmpty ||
        input.length > maxInputBytes ||
        currentSubject() != subject) {
      return false;
    }
    ui.Codec? codec;
    ui.Image? image;
    try {
      // Decode and downsample the user-selected photo before persisting.
      codec = await ui.instantiateImageCodec(
        input,
        targetWidth: 256,
        targetHeight: 256,
        allowUpscaling: false,
      );
      final frame = await codec.getNextFrame();
      image = frame.image;
      final data = await image.toByteData(format: ui.ImageByteFormat.png);
      if (data == null ||
          data.lengthInBytes > maxStoredBytes ||
          currentSubject() != subject) {
        return false;
      }
      final prefs = await SharedPreferences.getInstance();
      if (currentSubject() != subject) return false;
      final ok = await prefs.setString(
        _key(subject),
        base64Encode(data.buffer.asUint8List()),
      );
      if (ok) notifyListeners();
      return ok && currentSubject() == subject;
    } catch (_) {
      return false;
    } finally {
      image?.dispose();
      codec?.dispose();
    }
  }

  Future<bool> remove(
    String subject, {
    required String? Function() currentSubject,
  }) async {
    if (subject.isEmpty || currentSubject() != subject) return false;
    try {
      final prefs = await SharedPreferences.getInstance();
      if (currentSubject() != subject) return false;
      final ok = await prefs.remove(_key(subject));
      if (ok) notifyListeners();
      return ok && currentSubject() == subject;
    } catch (_) {
      return false;
    }
  }

  /// A confirmed backend name edit refreshes subscribers, including Home.
  void notifyProfileChanged() => notifyListeners();
}

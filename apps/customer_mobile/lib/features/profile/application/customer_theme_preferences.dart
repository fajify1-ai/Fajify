import 'package:flutter/material.dart';
import 'package:shared_preferences/shared_preferences.dart';

/// Device appearance is a UI preference (not a server account change).
class CustomerThemePreferences extends ValueNotifier<ThemeMode> {
  CustomerThemePreferences._() : super(ThemeMode.light);
  static final instance = CustomerThemePreferences._();
  static const _key = 'fajify.customer.theme.v1';
  bool _changed = false;
  Future<void> load() async {
    try {
      final prefs = await SharedPreferences.getInstance();
      final stored = prefs.getString(_key);
      if (!_changed && stored != null) {
        value = ThemeMode.values.firstWhere(
          (mode) => mode.name == stored,
          orElse: () => ThemeMode.light,
        );
      }
    } catch (_) {}
  }

  Future<void> select(ThemeMode mode) async {
    _changed = true;
    value = mode;
    try {
      final prefs = await SharedPreferences.getInstance();
      await prefs.setString(_key, mode.name);
    } catch (_) {}
  }
}

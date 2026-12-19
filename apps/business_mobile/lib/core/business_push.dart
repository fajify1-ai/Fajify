import 'dart:async';
import 'package:flutter/foundation.dart';
import 'package:flutter/services.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'business_api.dart';

class BusinessPush extends ChangeNotifier {
  BusinessPush(this.api);
  final BusinessApiClient api;
  static const _channel = MethodChannel('fajify/business_push');
  static const _key = 'merchant_push_owner';
  static const _storage = FlutterSecureStorage();
  static const _path = ['business','onboarding','account','notifications','device'];
  String? _subject;
  bool available = false;
  bool enabled = false;
  bool busy = false;
  bool failed = false;
  int _generation = 0;
  bool _disposed = false;

  void _emit() {
    if (!_disposed) notifyListeners();
  }

  Future<void> resume(String subject) async {
    if (_disposed || busy) return;
    final generation = ++_generation;
    _subject = subject;
    try {
      var id = await _channel.invokeMethod<String>('current');
      if (_generation != generation) return;
      if (id != null) {
        final owner = await _storage.read(key: _key);
        if (_generation != generation) return;
        if (subject != owner) {
          await _channel.invokeMethod<String>('disable');
          id = null;
        }
      }
      final response = await api.get(_path);
      if (_generation != generation) return;
      if (response is! Map) throw const FormatException();
      final data = response['data'];
      if (data is! Map || data['enabled'] != true) {
        available = false;
        enabled = false;
        failed = false;
        _emit();
        return;
      }
      final config = data['android'];
      final ready = config is Map
          ? await _channel.invokeMethod<bool>('configure', {
              for (final field in ['appId','projectId','senderId','apiKey']) field: config[field],
            })
          : await _channel.invokeMethod<bool>('available');
      if (_generation != generation) return;
      available = ready == true;
      enabled = available && id != null;
      failed = !available;
      _emit();
      if (!enabled) return;
      await change(true, refresh: true);
    } on MissingPluginException {
      // Push is available through the Business Android integration.
    } on Exception {
      if (_generation == generation) {
        failed = true;
        _emit();
      }
    }
  }

  Future<String?> testDeviceId() async {
    if (!enabled || busy) return null;
    return _channel.invokeMethod<String>('current');
  }

  Future<void> change(bool value, {bool refresh = false}) async {
    final subject = _subject;
    if (subject == null || busy || _disposed) return;
    final generation = ++_generation;
    busy = true;
    failed = false;
    _emit();
    try {
      if (!value) {
        await _disable();
        return;
      }
      final device = await _channel.invokeMapMethod<String,String>(refresh ? 'refresh' : 'enable');
      if (generation != _generation) return;
      if (device?['token'] == null || device?['installation'] == null) throw const FormatException();
      final result = await api.put(_path, {...?device, 'enabled':true});
      if (generation != _generation) return;
      if (result is! Map || result['data'] is! Map || result['data']['enabled'] != true) {
        throw const FormatException();
      }
      await _storage.write(key: _key, value: subject);
      if (generation != _generation) return;
      final committed = await _channel.invokeMethod<bool>('commit', {'installation':device!['installation']});
      if (committed != true) throw const FormatException();
      if (generation == _generation) enabled = true;
    } on Exception {
      if (generation == _generation) failed = true;
    } finally {
      if (generation == _generation) {
        busy = false;
        _emit();
      }
    }
  }

  Future<void> _disable() async {
    final id = await _channel.invokeMethod<String>('disable');
    enabled = false;
    await _storage.delete(key: _key);
    if (id != null) {
      await api.put(_path, {'installation':id,'enabled':false}).timeout(const Duration(seconds: 3));
    }
  }

  Future<void> signOut() async {
    _generation++;
    _subject = null;
    enabled = false;
    available = false;
    busy = false;
    failed = false;
    _emit();
    try {
      await _disable();
    } on Exception {
      // Device opt-out is applied before remote cleanup. Offline leases expire.
    }
  }

  @override
  void dispose() {
    _generation++;
    _disposed = true;
    super.dispose();
  }
}

import 'package:flutter/foundation.dart';

/// Typed parameters shared by the approved venue and offering discovery query.
/// Only literal `q` and `location` are currently exposed by Home UI.
@immutable
class HomeDiscoveryQuery {
  const HomeDiscoveryQuery({this.q, this.location});

  final String? q;
  final String? location;

  Map<String, String> toQueryParameters() => {
    if (q != null && q!.isNotEmpty) 'q': q!,
    if (location != null && location!.isNotEmpty) 'location': location!,
  };

  static String? normalize(String? value) {
    final normalized = value?.replaceAll(RegExp(r'\s+'), ' ').trim();
    if (normalized == null || normalized.isEmpty) return null;
    final bounded = normalized.runes.length > 120
        ? String.fromCharCodes(normalized.runes.take(120)).trimRight()
        : normalized;
    return bounded.isEmpty ? null : bounded;
  }
}

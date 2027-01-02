import 'package:flutter/foundation.dart';

import 'discovery_presentations.dart';

/// Typed parameters shared by the approved venue and offering discovery query.
/// Category uses the server-approved offering kinds, never display labels.
@immutable
class HomeDiscoveryQuery {
  const HomeDiscoveryQuery({this.q, this.location, this.category});

  final String? q;
  final String? location;
  final OfferingKind? category;

  Map<String, String> toQueryParameters() => {
    if (q != null && q!.isNotEmpty) 'q': q!,
    if (location != null && location!.isNotEmpty) 'location': location!,
    if (category != null) 'category': offeringKindApiValue(category!),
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

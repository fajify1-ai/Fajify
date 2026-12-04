class CustomerProfile {
  const CustomerProfile({
    required this.displayName,
    required this.createdAt,
    this.email,
  });

  /// Sourced from the authenticated Customer profile API.
  final String displayName;
  final DateTime createdAt;

  /// Better Auth identity metadata, not a Customer profile API field.
  final String? email;
}

abstract interface class CustomerProfileRepository {
  Future<CustomerProfile> load({required String expectedSubject});

  Future<CustomerProfile> updateDisplayName({
    required String expectedSubject,
    required String displayName,
  });
}

String? validateCustomerDisplayName(String value) {
  final trimmed = value.trim();
  if (trimmed.isEmpty) return 'Enter your display name.';
  if (trimmed.runes.length > 120) {
    return 'Display name must be 120 characters or fewer.';
  }
  return null;
}

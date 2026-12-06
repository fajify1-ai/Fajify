/// Shared client-side input checks, not identity-provider password policy.
abstract final class AuthInput {
  static String normalizeEmail(String value) => value.trim().toLowerCase();

  static String? requiredValue(String? value, String label) =>
      value == null || value.trim().isEmpty ? '$label is required' : null;

  static String? email(String? value) {
    final required = requiredValue(value, 'Email');
    if (required != null) return required;
    return RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$').hasMatch(value!.trim())
        ? null
        : 'Enter a valid email';
  }

  // Sign-in must not impose a new-account password policy on existing users.
  static String? signInPassword(String? value) =>
      value == null || value.isEmpty ? 'Password is required' : null;

  static String? registrationPassword(String? value) {
    if (value == null || value.isEmpty) return 'Password is required';
    return value.length < 12 ? 'Use at least 12 characters' : null;
  }

  /// Profile values are optional in the registration API, but validated when
  /// the customer supplies them.
  static String? username(String? value) {
    final username = value?.trim() ?? '';
    if (username.isEmpty) return null;
    return RegExp(r'^[a-zA-Z0-9_.-]{3,40}$').hasMatch(username)
        ? null
        : 'Use 3–40 letters, numbers, periods, hyphens or underscores.';
  }

  static String? normalizeRegistrationPhone(String? value) {
    final input = value?.trim() ?? '';
    if (input.isEmpty) return null;
    if (!RegExp(r'^\+?[0-9\s().-]+$').hasMatch(input)) return null;

    final compact = input.replaceAll(RegExp(r'[\s().-]'), '');
    final normalized = compact.startsWith('+')
        ? compact
        : compact.startsWith('234')
        ? '+$compact'
        : compact.startsWith('0')
        ? '+234${compact.substring(1)}'
        : '+234$compact';
    return RegExp(r'^\+[1-9][0-9]{6,14}$').hasMatch(normalized)
        ? normalized
        : null;
  }

  static String? registrationPhone(String? value) {
    final input = value?.trim() ?? '';
    if (input.isEmpty) return null;
    return normalizeRegistrationPhone(input) == null
        ? 'Enter a valid local or international phone number.'
        : null;
  }

  /// The registration form displays dates as DD/MM/YYYY. The API accepts an
  /// ISO calendar date and its contract has no age restriction.
  static String? normalizeRegistrationDate(String? value) {
    final input = value?.trim() ?? '';
    if (input.isEmpty) return null;
    final match = RegExp(r'^(\d{2})/(\d{2})/(\d{4})$').firstMatch(input);
    if (match == null) return null;
    final day = int.parse(match[1]!);
    final month = int.parse(match[2]!);
    final year = int.parse(match[3]!);
    final date = DateTime.utc(year, month, day);
    if (date.year != year || date.month != month || date.day != day) {
      return null;
    }
    return '${year.toString().padLeft(4, '0')}-${month.toString().padLeft(2, '0')}-${day.toString().padLeft(2, '0')}';
  }

  static String? registrationDateOfBirth(String? value, {DateTime? today}) {
    final input = value?.trim() ?? '';
    if (input.isEmpty) return null;
    final isoDate = normalizeRegistrationDate(input);
    if (isoDate == null) return 'Choose a valid date of birth.';
    final date = DateTime.parse(isoDate);
    final now = today ?? DateTime.now();
    if (date.isAfter(DateTime(now.year, now.month, now.day))) {
      return 'Date of birth cannot be in the future.';
    }
    return null;
  }

  static String? registrationAddress(String? value) {
    final address = value?.trim() ?? '';
    if (address.isEmpty) return null;
    return address.length >= 3 && address.length <= 500
        ? null
        : 'Address must be between 3 and 500 characters.';
  }
}

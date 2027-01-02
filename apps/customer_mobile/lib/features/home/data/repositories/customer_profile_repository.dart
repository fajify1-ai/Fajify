import '../../../../core/data/service_unavailable.dart';
import '../../../auth/application/auth_controller.dart';

/// Presentation model only; not a speculative customer API response schema.
class CustomerProfile {
  const CustomerProfile({required this.fullName, this.photoUrl});
  final String fullName;
  final String? photoUrl;
}

abstract interface class CustomerProfileRepository {
  Future<CustomerProfile> loadCurrentProfile();
}

class AuthenticatedCustomerProfileRepository
    implements CustomerProfileRepository {
  const AuthenticatedCustomerProfileRepository(this.auth);
  final AuthController auth;
  @override
  Future<CustomerProfile> loadCurrentProfile() async {
    final subject = auth.state.session?.subject;
    final source = auth.customerProfileRepository;
    if (!auth.canAccessCustomer || subject == null) {
      throw const ServiceUnavailable('Profile');
    }
    if (source != null) {
      try {
        final profile = await source.load(expectedSubject: subject);
        if (!auth.canAccessCustomer || auth.state.session?.subject != subject) {
          throw const ServiceUnavailable('Profile');
        }
        if (profile.displayName.trim().isNotEmpty) {
          return CustomerProfile(fullName: profile.displayName.trim());
        }
      } catch (_) {
        // Identity name remains a safe fallback when the profile endpoint is unavailable.
        if (!auth.canAccessCustomer || auth.state.session?.subject != subject) {
          rethrow;
        }
      }
    }
    return CustomerProfile(fullName: await auth.loadCustomerDisplayName());
  }
}

class UnavailableCustomerProfileRepository
    implements CustomerProfileRepository {
  const UnavailableCustomerProfileRepository();
  @override
  Future<CustomerProfile> loadCurrentProfile() async =>
      throw const ServiceUnavailable('Profile');
}

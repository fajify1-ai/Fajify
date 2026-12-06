import 'package:flutter/material.dart';

import '../../../main.dart';
import '../application/auth_controller.dart';
import '../domain/auth_session.dart';
import '../../home/data/models/discovery_presentations.dart';

/// Supported static Customer destinations. Venue details use a separate fixed
/// route plus [CustomerVenueDestination] validation below.
abstract final class CustomerDestination {
  static const home = FajiRoutes.userHome;
  static const wishlist = '/customer/wishlist';
  static const bookings = '/customer/bookings';
  static const profile = '/customer/profile';
  static const planForMe = '/customer/plan-for-me';
  static const browsePlans = '/customer/browse-plans';
  static const accountSecurity = '/account-security';
  static const venueDetail = '/customer/venue-detail';
  static const offeringDetail = '/customer/offering-detail';

  static const allowed = <String>{
    home,
    wishlist,
    bookings,
    profile,
    planForMe,
    browsePlans,
    accountSecurity,
  };

  static String? validate(Object? candidate) =>
      candidate is String && allowed.contains(candidate) ? candidate : null;

  static bool validateArguments(String? route, Object? arguments) =>
      route == venueDetail
      ? arguments is CustomerVenueDestination && arguments.isValid
      : route == offeringDetail
      ? arguments is CustomerOfferingDestination && arguments.isValid
      : allowed.contains(route) && arguments == null;
}

/// A fixed internal destination carrying validated discovery identifiers.
/// Venue id is a branch id; businessId remains separate for future context.
@immutable
class CustomerVenueDestination {
  const CustomerVenueDestination({
    required this.venueId,
    required this.businessId,
    this.isPlaceholder = false,
  });

  final String venueId;
  final String businessId;
  final bool isPlaceholder;

  bool get isValid => isPlaceholder
      ? _isDemoId(venueId, 'demo-venue-') &&
            _isDemoId(businessId, 'demo-business-')
      : _isUuid(venueId) && _isUuid(businessId);

  static bool _isUuid(String value) => RegExp(
    r'^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[1-8][0-9a-fA-F]{3}-[89abAB][0-9a-fA-F]{3}-[0-9a-fA-F]{12}$',
  ).hasMatch(value);

  static bool _isDemoId(String value, String prefix) =>
      value.startsWith(prefix) &&
      RegExp(r'^[a-z0-9-]+$').hasMatch(value) &&
      value.length > prefix.length;

  factory CustomerVenueDestination.fromSelection(
    DiscoverySelection selection, {
    bool isPlaceholder = false,
  }) => CustomerVenueDestination(
    venueId: selection.id,
    businessId: selection.businessId,
    isPlaceholder: isPlaceholder,
  );
}

/// Typed, protected destination for one published catalogue offering.
/// `branchId` and `businessId` remain distinct from the offering identifier.
@immutable
class CustomerOfferingDestination {
  const CustomerOfferingDestination({
    required this.offeringId,
    required this.businessId,
    required this.branchId,
    required this.type,
    this.isPlaceholder = false,
    this.eventAvailabilityResourceId,
  });

  final String offeringId;
  final String businessId;
  final String branchId;
  final DiscoverySelectionType type;
  final bool isPlaceholder;

  /// The approved event availability route currently consumes the catalogue
  /// UUID. Keep the endpoint resource explicit instead of conflating it with
  /// business or branch identifiers.
  final String? eventAvailabilityResourceId;

  bool get isValid {
    final identifiersValid = isPlaceholder
        ? _demo(offeringId, 'demo-offering-') &&
              _demo(businessId, 'demo-business-') &&
              _demo(branchId, 'demo-venue-')
        : CustomerVenueDestination._isUuid(offeringId) &&
              CustomerVenueDestination._isUuid(businessId) &&
              CustomerVenueDestination._isUuid(branchId);
    if (!identifiersValid) return false;
    if (type == DiscoverySelectionType.venue) return false;
    if (type == DiscoverySelectionType.event) {
      return eventAvailabilityResourceId == offeringId;
    }
    return eventAvailabilityResourceId == null;
  }

  static bool _demo(String value, String prefix) =>
      value.startsWith(prefix) &&
      RegExp(r'^[a-z0-9-]+$').hasMatch(value) &&
      value.length > prefix.length;

  factory CustomerOfferingDestination.fromSelection(
    DiscoverySelection selection, {
    required bool isPlaceholder,
  }) => CustomerOfferingDestination(
    offeringId: selection.id,
    businessId: selection.businessId,
    branchId: selection.branchId ?? '',
    type: selection.type,
    isPlaceholder: isPlaceholder,
    eventAvailabilityResourceId: selection.type == DiscoverySelectionType.event
        ? selection.id
        : null,
  );
}

/// Opens a protected destination only after current Customer access is
/// established. Route arguments are intentionally unsupported and discarded.
bool openCustomerDestination(
  BuildContext context,
  AuthController controller,
  Object? destination, {
  bool replace = false,
}) {
  if (!context.mounted) return false;
  if (ModalRoute.of(context)?.isCurrent == false) return false;
  final route = CustomerDestination.validate(destination);
  if (route == null) return false;
  final hasSession =
      controller.canAccessCustomer ||
      controller.state.status == AuthStatus.authenticated;
  final navigator = Navigator.of(context);
  final routeName = hasSession ? route : FajiRoutes.userLogin;
  final arguments = hasSession ? null : route;
  if (replace) {
    navigator.pushReplacementNamed(routeName, arguments: arguments);
  } else {
    navigator.pushNamed(routeName, arguments: arguments);
  }
  return true;
}

bool openCustomerVenueDestination(
  BuildContext context,
  AuthController controller,
  CustomerVenueDestination destination,
) {
  if (!context.mounted ||
      ModalRoute.of(context)?.isCurrent == false ||
      !destination.isValid) {
    return false;
  }
  final navigator = Navigator.of(context);
  final hasSession =
      controller.canAccessCustomer ||
      controller.state.status == AuthStatus.authenticated;
  navigator.pushNamed(
    hasSession ? CustomerDestination.venueDetail : FajiRoutes.userLogin,
    arguments: destination,
  );
  return true;
}

bool openCustomerOfferingDestination(
  BuildContext context,
  AuthController controller,
  CustomerOfferingDestination destination,
) {
  if (!context.mounted ||
      ModalRoute.of(context)?.isCurrent == false ||
      !destination.isValid) {
    return false;
  }
  final navigator = Navigator.of(context);
  final hasSession =
      controller.canAccessCustomer ||
      controller.state.status == AuthStatus.authenticated;
  navigator.pushNamed(
    hasSession ? CustomerDestination.offeringDetail : FajiRoutes.userLogin,
    arguments: destination,
  );
  return true;
}

/// Called after Better Auth has returned a backend-confirmed Customer session.
/// Only static allowlisted routes or a validated typed venue destination are
/// restored. Invalid or absent intent safely falls back home.
bool continueToCustomerDestination(
  BuildContext context,
  AuthController controller,
) {
  if (!context.mounted || !controller.canAccessCustomer) return false;
  if (ModalRoute.of(context)?.isCurrent != true) return false;
  final intended = ModalRoute.of(context)?.settings.arguments;
  if (intended is CustomerOfferingDestination && intended.isValid) {
    Navigator.of(context).pushNamedAndRemoveUntil(
      CustomerDestination.offeringDetail,
      (_) => false,
      arguments: intended,
    );
    return true;
  }
  if (intended is CustomerVenueDestination && intended.isValid) {
    Navigator.of(context).pushNamedAndRemoveUntil(
      CustomerDestination.venueDetail,
      (_) => false,
      arguments: intended,
    );
    return true;
  }
  final route =
      CustomerDestination.validate(intended) ?? CustomerDestination.home;
  Navigator.of(context).pushNamedAndRemoveUntil(route, (_) => false);
  return true;
}

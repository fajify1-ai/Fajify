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
  static const selectionHandoff = '/customer/selection-handoff';
  static const reservation = '/customer/reservation-preview';
  static const cart = '/customer/reservation-cart-preview';
  static const globalCart = '/customer/global-cart-preview';
  static const deliveryCart = '/customer/delivery-cart-preview';
  static const checkout = '/customer/checkout-preview';
  static const confirmation = '/customer/confirmation-preview';
  static const myTickets = '/customer/my-tickets';
  static const orders = '/customer/orders';
  static const savedPlans = '/customer/saved-plans';
  static const orderTracking = '/customer/order-tracking-preview';
  static const notifications = '/customer/notifications';
  static const offers = '/customer/offers';
  static const inviteFriends = '/customer/invite-friends';
  static const help = '/customer/help';
  static const settings = '/customer/settings';
  static const transportation = '/customer/transportation-preview';
  static const rideOnboarding = '/customer/ride-onboarding-preview';
  static const fajiRide = '/customer/fajiride-preview';

  static const allowed = <String>{
    home,
    wishlist,
    bookings,
    profile,
    planForMe,
    browsePlans,
    accountSecurity,
    reservation,
    cart,
    globalCart,
    deliveryCart,
    checkout,
    confirmation,
    myTickets,
    orders,
    savedPlans,
    orderTracking,
    notifications,
    offers,
    inviteFriends,
    help,
    settings,
    transportation,
    rideOnboarding,
    fajiRide,
  };

  static const commerce = <String>{
    reservation,
    cart,
    globalCart,
    deliveryCart,
    checkout,
    confirmation,
    myTickets,
    orders,
    savedPlans,
    orderTracking,
  };

  static String? validate(Object? candidate) =>
      candidate is String && allowed.contains(candidate) ? candidate : null;

  static bool validateArguments(String? route, Object? arguments) =>
      route == venueDetail
      ? arguments is CustomerVenueDestination && arguments.isValid
      : route == offeringDetail
      ? arguments is CustomerOfferingDestination && arguments.isValid
      : route == selectionHandoff
      ? arguments is CustomerSelectionHandoff && arguments.isValid
      : route == orderTracking
      ? arguments == null ||
          (arguments is CustomerOrderTrackingDestination && arguments.isValid)
      : route == checkout
      ? (arguments is CustomerLiveCheckoutDestination && arguments.isValid) ||
          CustomerCheckoutPreviewArguments.tryParse(arguments) != null
      : allowed.contains(route) && arguments == null;
}

/// A real order identifier, never a demo price or simulated tracking state.
@immutable
class CustomerOrderTrackingDestination {
  const CustomerOrderTrackingDestination({required this.orderId});
  final String orderId;
  bool get isValid => CustomerVenueDestination._isUuid(orderId);
}

/// Checkout reads live branch cart quotes; no client-supplied total.
@immutable
class CustomerLiveCheckoutDestination {
  const CustomerLiveCheckoutDestination({required this.branchId});
  final String branchId;
  bool get isValid => CustomerVenueDestination._isUuid(branchId);
}

/// Local preview parameters only. These prices and selections must never
/// be used to authorize or confirm a live backend payment.
@immutable
class CustomerCheckoutPreviewArguments {
  const CustomerCheckoutPreviewArguments({
    required this.totalNaira,
    this.bookingDate,
    this.bookingTime,
    this.guests,
  });

  final int totalNaira;
  final DateTime? bookingDate;
  final String? bookingTime;
  final int? guests;

  bool get isValid =>
      totalNaira >= 0 &&
      (bookingTime == null ||
          (bookingTime!.trim().isNotEmpty && bookingTime!.length <= 32)) &&
      (guests == null || (guests! >= 1 && guests! <= 20));

  static CustomerCheckoutPreviewArguments? tryParse(Object? value) {
    final parsed = switch (value) {
      CustomerCheckoutPreviewArguments args => args,
      int amount => CustomerCheckoutPreviewArguments(totalNaira: amount),
      _ => null,
    };
    return parsed != null && parsed.isValid ? parsed : null;
  }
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
    this.eventId,
  });

  final String offeringId;
  final String businessId;
  final String branchId;
  final DiscoverySelectionType type;
  final bool isPlaceholder;

  /// Separate event resource id, if the API supplied it. The current detail
  /// contract omits it, so it must never be inferred from [offeringId].
  final String? eventId;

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
    if (type != DiscoverySelectionType.event && eventId != null) return false;
    if (eventId == null) return true;
    return isPlaceholder
        ? _demo(eventId!, 'demo-event-')
        : CustomerVenueDestination._isUuid(eventId!);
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
  );
}

enum CustomerSelectionAction {
  venueReservation,
  productOrder,
  serviceReservation,
  eventTicket,
  packagePlanning,
}

/// Protected non-transactional handoff. It preserves the selected identifiers
/// and supported price/time data; it never submits or reserves them.
@immutable
class CustomerSelectionHandoff {
  const CustomerSelectionHandoff({
    required this.action,
    required this.businessId,
    required this.branchId,
    required this.venueName,
    this.offeringId,
    this.offeringName,
    this.offeringType,
    this.eventId,
    this.eventStartsAtRaw,
    this.eventEndsAtRaw,
    this.slotId,
    this.remainingCapacity,
    this.startsAtRaw,
    this.endsAtRaw,
    this.priceMinor,
    this.currency,
    this.isPlaceholder = false,
  });

  final CustomerSelectionAction action;
  final String businessId;
  final String branchId;
  final String venueName;
  final String? offeringId;
  final String? offeringName;
  final DiscoverySelectionType? offeringType;
  final String? eventId;
  final String? eventStartsAtRaw;
  final String? eventEndsAtRaw;
  final String? slotId;
  final int? remainingCapacity;
  final String? startsAtRaw;
  final String? endsAtRaw;
  final String? priceMinor;
  final String? currency;
  final bool isPlaceholder;

  bool get isValid {
    final identifiersValid = isPlaceholder
        ? CustomerVenueDestination._isDemoId(branchId, 'demo-venue-') &&
              CustomerVenueDestination._isDemoId(
                businessId,
                'demo-business-',
              ) &&
              (offeringId == null ||
                  CustomerOfferingDestination._demo(
                    offeringId!,
                    'demo-offering-',
                  )) &&
              (eventId == null ||
                  CustomerOfferingDestination._demo(eventId!, 'demo-event-')) &&
              (slotId == null ||
                  CustomerOfferingDestination._demo(
                    slotId!,
                    'demo-availability-',
                  ))
        : CustomerVenueDestination._isUuid(branchId) &&
              CustomerVenueDestination._isUuid(businessId) &&
              (offeringId == null ||
                  CustomerVenueDestination._isUuid(offeringId!)) &&
              (eventId == null || CustomerVenueDestination._isUuid(eventId!)) &&
              (slotId == null || CustomerVenueDestination._isUuid(slotId!));
    if (!identifiersValid || venueName.trim().isEmpty) return false;
    if (remainingCapacity != null &&
        (remainingCapacity! < 1 ||
            (slotId == null &&
                !(action == CustomerSelectionAction.eventTicket &&
                    offeringId != null && eventId == offeringId)))) {
      return false;
    }
    final hasInterval = startsAtRaw != null || endsAtRaw != null;
    if (hasInterval &&
        (slotId == null || startsAtRaw == null || endsAtRaw == null)) {
      return false;
    }
    if ((eventStartsAtRaw == null) != (eventEndsAtRaw == null)) return false;
    if ((priceMinor == null) != (currency == null)) return false;
    if (priceMinor != null && !RegExp(r'^\d+$').hasMatch(priceMinor!)) {
      return false;
    }
    if (currency != null && !RegExp(r'^[A-Z]{3}$').hasMatch(currency!)) {
      return false;
    }
    return switch (action) {
      CustomerSelectionAction.venueReservation =>
        offeringId == null && offeringType == null && eventId == null,
      CustomerSelectionAction.productOrder =>
        offeringId != null && offeringType == DiscoverySelectionType.product,
      CustomerSelectionAction.serviceReservation =>
        offeringId != null && offeringType == DiscoverySelectionType.service,
      CustomerSelectionAction.eventTicket =>
        offeringId != null && offeringType == DiscoverySelectionType.event,
      CustomerSelectionAction.packagePlanning =>
        offeringId != null && offeringType == DiscoverySelectionType.package,
    };
  }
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

bool openCustomerSelectionHandoff(
  BuildContext context,
  AuthController controller,
  CustomerSelectionHandoff handoff,
) {
  if (!context.mounted ||
      ModalRoute.of(context)?.isCurrent == false ||
      !handoff.isValid) {
    return false;
  }
  final hasSession =
      controller.canAccessCustomer ||
      controller.state.status == AuthStatus.authenticated;
  Navigator.of(context).pushNamed(
    hasSession ? CustomerDestination.selectionHandoff : FajiRoutes.userLogin,
    arguments: handoff,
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
  if (intended is CustomerSelectionHandoff && intended.isValid) {
    Navigator.of(context).pushNamedAndRemoveUntil(
      CustomerDestination.selectionHandoff,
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

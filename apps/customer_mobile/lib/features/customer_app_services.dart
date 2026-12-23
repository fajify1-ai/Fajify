import 'dart:async';

import 'package:faji_flutter_core/better_auth.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter/widgets.dart';

import '../core/customer_api/customer_api.dart';
import 'bookings/application/reservation_controller.dart';
import 'bookings/data/repositories/customer_reservation_repository.dart';
import 'home/data/repositories/home_business_repository.dart';
import 'cart/application/cart_controller.dart';
import 'cart/data/cart_repository.dart';
import 'cart/data/customer_api_transport.dart' as cart_api;
import 'orders/application/orders_controller.dart';
import 'orders/data/orders_repository.dart';
import 'payments/application/payment_controller.dart';
import 'payments/data/customer_payments_repository.dart';
import 'plans/application/plans_controller.dart';
import 'plans/data/repositories/package_discovery_repository.dart';
import 'plans/data/repositories/planning_repository.dart';
import 'notifications/application/customer_notifications_controller.dart';
import 'notifications/data/repositories/customer_notifications_repository.dart';
import 'offers/application/customer_promotions_controller.dart';
import 'events/customer_hosted_events.dart';
import 'offers/data/repositories/customer_promotions_repository.dart';
import 'support/application/customer_support_controller.dart';
import 'support/data/repositories/customer_support_repository.dart';
import 'tickets/data/customer_tickets_repository.dart';
import 'wishlist/data/repositories/wishlist_repository.dart';

/// One application-lifetime composition over the Customer Better Auth client.
/// Account changes invalidate every account-scoped controller before loading.
class CustomerAppServices {
  CustomerAppServices({
    required FajiAuthClient auth,
    required String apiBaseUrl,
    VoidCallback? onSessionExpired,
  }) : _discovery = HomeBusinessRepository(baseUrl: apiBaseUrl) {
    api = CustomerApiClient(
      authClient: auth,
      accountIdentity: () async => _subject,
      onSessionExpired: () {
        switchAccount(null);
        onSessionExpired?.call();
      },
    );
    final commerceTransport = _CustomerApiCartBridge(api, () => _subject);
    reservation = ReservationController(
      ApiCustomerReservationRepository(
        transport: FajiAuthReservationTransport(auth),
        discovery: _discovery,
      ),
    );
    cart = CartController(ApiCustomerCartRepository(commerceTransport));
    orders = OrdersController(ApiCustomerOrdersRepository(commerceTransport));
    payments = PaymentController(
      CustomerPaymentsRepository(
        request: api.request,
        accountIdentity: () async => _subject,
      ),
    );
    notifications = CustomerNotificationsController(
      CustomerNotificationsRepository(api),
    );
    promotions = CustomerPromotionsController(
      CustomerPromotionsRepository(api),
    );
    support = CustomerSupportController(CustomerSupportRepository(api));
    hostedEvents = CustomerHostedEventsController(
      CustomerHostedEventsRepository(api),
    );
    wishlist = WishlistRepository.instance;
    tickets = CustomerTicketsRepository(
      request: api.request,
      accountIdentity: () async => _subject,
    );
    packages = HttpPackageDiscoveryRepository(
      baseUrl: apiBaseUrl,
      debugMode: kDebugMode,
    );
    browsePlans = BrowsePlansController(packages);
    packageSelection = PackageSelectionController(packages);
    planning = CustomerPlanningRepository(api);
  }

  final HomeBusinessRepository _discovery;
  late final CustomerApiClient api;
  late final ReservationController reservation;
  late final CartController cart;
  late final OrdersController orders;
  late final PaymentController payments;
  late final CustomerNotificationsController notifications;
  late final CustomerPromotionsController promotions;
  late final CustomerSupportController support;
  late final CustomerHostedEventsController hostedEvents;
  late final WishlistRepository wishlist;
  late final CustomerTicketsRepository tickets;
  late final PackageDiscoveryRepository packages;
  late final BrowsePlansController browsePlans;
  late final PackageSelectionController packageSelection;
  late final CustomerPlanningRepository planning;
  String? _subject;
  String? get subject => _subject;

  void switchAccount(String? subject) {
    if (_subject == subject) return;
    _subject = subject;
    reservation.setAccount(subject);
    if (subject != null) unawaited(reservation.refreshHistory());
    cart.clearAccount();
    payments.clearAccount();
    if (subject == null) {
      orders.clearAccount();
    } else {
      unawaited(cart.load(subject));
      unawaited(orders.loadHistory(subject));
    }
    notifications.switchAccount(subject);
    promotions.switchAccount(subject);
    support.switchAccount(subject);
    hostedEvents.switchAccount(subject);
    browsePlans.clearForAccountSwitch();
    packageSelection.clearForAccountSwitch();
    if (subject == null) {
      wishlist.clearAccount();
    } else {
      wishlist.bind(api: api, subject: subject);
      unawaited(wishlist.loadForCurrentUser());
      unawaited(notifications.load());
      unawaited(notifications.refreshUnread());
      unawaited(promotions.load());
      unawaited(support.loadCases());
    }
  }

  void dispose() {
    reservation.dispose();
    cart.dispose();
    orders.dispose();
    payments.dispose();
    notifications.dispose();
    promotions.dispose();
    support.dispose();
    hostedEvents.dispose();
    browsePlans.dispose();
    packageSelection.dispose();
  }
}

class CustomerServicesScope extends InheritedWidget {
  const CustomerServicesScope({
    required this.services,
    required super.child,
    super.key,
  });
  final CustomerAppServices? services;
  static CustomerAppServices? maybeOf(BuildContext context) => context
      .dependOnInheritedWidgetOfExactType<CustomerServicesScope>()
      ?.services;
  @override
  bool updateShouldNotify(CustomerServicesScope oldWidget) =>
      services != oldWidget.services;
}

class _CustomerApiCartBridge implements cart_api.CustomerApiTransport {
  _CustomerApiCartBridge(this.api, this.currentSubject);
  final AuthenticatedCustomerTransport api;
  final String? Function() currentSubject;
  @override
  Future<Map<String, dynamic>> send({
    required String expectedSubject,
    required String method,
    required String path,
    Map<String, dynamic>? body,
  }) async {
    final uri = Uri.parse(path);
    if (expectedSubject != currentSubject()) {
      throw const cart_api.CustomerApiException(
        cart_api.CustomerApiFailureKind.unauthenticated,
        'The signed-in account changed.',
      );
    }
    final segments = uri.pathSegments.where((s) => s.isNotEmpty).toList();
    final apiIndex = segments.indexOf('v1');
    if (apiIndex < 0) throw const FormatException('Invalid Customer API path.');
    final result = await api.request<Map<String, dynamic>>(
      method,
      segments.sublist(apiIndex + 1),
      queryParameters: uri.queryParameters,
      body: body,
      decode: (json) {
        if (json is Map<String, dynamic>) return json;
        if (json is Map) return json.cast<String, dynamic>();
        throw const FormatException('Invalid Customer API response.');
      },
    );
    if (expectedSubject != currentSubject()) {
      throw const cart_api.CustomerApiException(
        cart_api.CustomerApiFailureKind.unauthenticated,
        'The signed-in account changed.',
      );
    }
    return result;
  }
}

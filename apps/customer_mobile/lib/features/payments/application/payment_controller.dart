import 'package:flutter/foundation.dart';

import '../data/customer_payments_repository.dart';
import '../data/payment_models.dart';

enum PaymentLoadPhase { idle, loading, pending, failed, verifiedSuccess }

/// UI independent state holder. It treats the backend payment read as the
/// authority and never transitions to success from a local checkout action.
class PaymentController extends ChangeNotifier {
  PaymentController(this._repository);
  final CustomerPaymentsRepository _repository;

  PaymentLoadPhase phase = PaymentLoadPhase.idle;
  PaymentStatusView? payment;
  Object? error;
  int _generation = 0;

  Future<PreparedPaymentIntent> prepareOrderPayment({
    required String orderId,
    required String requestKey,
  }) =>
      _repository.prepareOrderPayment(orderId: orderId, requestKey: requestKey);
  Future<OrderPaymentLink> orderPaymentState(String orderId) =>
      _repository.orderPaymentState(orderId);
  Future<PaymentStatusView> paymentStatus(String id) =>
      _repository.paymentStatus(id);
  Future<CustomerReceipt> receipt(String id) => _repository.receipt(id);
  Future<CustomerPage<CustomerRefund>> refunds({
    int limit = 20,
    int offset = 0,
  }) => _repository.listRefunds(limit: limit, offset: offset);

  /// Removes any account's payment status before a different session is used.
  void clearAccount() {
    _generation++;
    phase = PaymentLoadPhase.idle;
    payment = null;
    error = null;
    notifyListeners();
  }

  Future<PaymentStatusView?> refresh(String paymentIntentId) async {
    final generation = ++_generation;
    phase = PaymentLoadPhase.loading;
    payment = null;
    error = null;
    notifyListeners();
    try {
      final result = await _repository.paymentStatus(paymentIntentId);
      if (generation != _generation) return null;
      payment = result;
      phase = switch (result.customerState) {
        CustomerPaymentState.pending ||
        CustomerPaymentState.cancelled => PaymentLoadPhase.pending,
        CustomerPaymentState.failed => PaymentLoadPhase.failed,
        CustomerPaymentState.verifiedSuccess => PaymentLoadPhase.pending,
      };
      return result;
    } catch (exception) {
      if (generation != _generation) return null;
      error = exception;
      phase = PaymentLoadPhase.failed;
      rethrow;
    } finally {
      if (generation == _generation) notifyListeners();
    }
  }
}

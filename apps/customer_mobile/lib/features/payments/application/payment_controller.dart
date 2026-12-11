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

  Future<PaymentStatusView?> refresh(String paymentIntentId) async {
    phase = PaymentLoadPhase.loading;
    error = null;
    notifyListeners();
    try {
      final result = await _repository.paymentStatus(paymentIntentId);
      payment = result;
      phase = switch (result.customerState) {
        CustomerPaymentState.pending ||
        CustomerPaymentState.cancelled => PaymentLoadPhase.pending,
        CustomerPaymentState.failed => PaymentLoadPhase.failed,
        CustomerPaymentState.verifiedSuccess =>
          PaymentLoadPhase.verifiedSuccess,
      };
      return result;
    } catch (exception) {
      error = exception;
      phase = PaymentLoadPhase.failed;
      rethrow;
    } finally {
      notifyListeners();
    }
  }
}

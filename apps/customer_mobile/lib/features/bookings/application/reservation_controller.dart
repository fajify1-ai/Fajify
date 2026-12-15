import 'package:flutter/foundation.dart';

import '../data/models/customer_reservation.dart';
import '../data/repositories/customer_reservation_repository.dart';

enum ReservationLoadState { idle, loading, loaded, empty, failed }

enum ReservationOperationState { idle, pending, succeeded, failed }

/// Presentation independent booking state. The separate UI worktree can bind
/// to these states without changing the API or ownership rules.
class ReservationController extends ChangeNotifier {
  ReservationController(this.repository);
  final CustomerReservationRepository repository;

  String? _subject;
  int _revision = 0;
  ReservationLoadState availabilityState = ReservationLoadState.idle;
  ReservationLoadState historyState = ReservationLoadState.idle;
  ReservationOperationState createState = ReservationOperationState.idle;
  ReservationOperationState cancellationState = ReservationOperationState.idle;
  List<ReservationAvailability> availability = const [];
  List<ReservationRecord> reservations = const [];
  ReservationRecord? selectedReservation;
  ReservationRecord? createdReservation;
  String? availabilityError;
  String? historyError;
  String? operationError;
  int? availabilityNextOffset;
  int? historyNextOffset;

  void setAccount(String? subject) {
    if (_subject == subject) return;
    final old = _subject;
    if (old != null) repository.clearAccount(old);
    _subject = subject;
    _revision++;
    availabilityState = ReservationLoadState.idle;
    historyState = ReservationLoadState.idle;
    createState = ReservationOperationState.idle;
    cancellationState = ReservationOperationState.idle;
    availability = const [];
    reservations = const [];
    selectedReservation = null;
    createdReservation = null;
    availabilityError = historyError = operationError = null;
    availabilityNextOffset = historyNextOffset = null;
    notifyListeners();
  }

  Future<void> refreshAvailability(String offeringId) async {
    final revision = _revision;
    availabilityState = ReservationLoadState.loading;
    availabilityError = null;
    notifyListeners();
    try {
      final page = await repository.availability(offeringId);
      if (revision != _revision) return;
      availability = page.items;
      availabilityNextOffset = page.nextOffset;
      availabilityState = availability.isEmpty
          ? ReservationLoadState.empty
          : ReservationLoadState.loaded;
    } catch (error) {
      if (revision != _revision) return;
      availabilityState = ReservationLoadState.failed;
      availabilityError = error.toString();
    }
    notifyListeners();
  }

  Future<void> refreshHistory() async {
    final subject = _requireSubject();
    final revision = _revision;
    historyState = ReservationLoadState.loading;
    historyError = null;
    notifyListeners();
    try {
      final page = await repository.history(subject: subject);
      if (revision != _revision) return;
      final byId = <String, ReservationRecord>{
        for (final item in reservations) item.id: item,
      };
      for (final item in page.items) {
        byId[item.id] = item;
      }
      reservations = byId.values.toList(growable: false);
      historyNextOffset = page.nextOffset;
      historyState = reservations.isEmpty
          ? ReservationLoadState.empty
          : ReservationLoadState.loaded;
    } catch (error) {
      if (revision != _revision) return;
      historyState = ReservationLoadState.failed;
      historyError = error.toString();
    }
    notifyListeners();
  }

  Future<void> loadMoreHistory() async {
    final subject = _requireSubject();
    final offset = historyNextOffset;
    if (offset == null || historyState == ReservationLoadState.loading) return;
    final revision = _revision;
    historyState = ReservationLoadState.loading;
    historyError = null;
    notifyListeners();
    try {
      final page = await repository.history(subject: subject, offset: offset);
      if (revision != _revision) return;
      final byId = <String, ReservationRecord>{
        for (final item in reservations) item.id: item,
      };
      for (final item in page.items) {
        byId.putIfAbsent(item.id, () => item);
      }
      reservations = byId.values.toList(growable: false);
      historyNextOffset = page.nextOffset;
      historyState = reservations.isEmpty
          ? ReservationLoadState.empty
          : ReservationLoadState.loaded;
    } catch (error) {
      if (revision != _revision) return;
      historyState = ReservationLoadState.failed;
      historyError = error.toString();
    }
    notifyListeners();
  }

  Future<ReservationRecord> create(ReservationRequest request) async {
    final subject = _requireSubject();
    final revision = _revision;
    createState = ReservationOperationState.pending;
    operationError = null;
    createdReservation = null;
    notifyListeners();
    try {
      final record = await repository.create(
        subject: subject,
        request: request,
      );
      if (revision != _revision) {
        throw const ReservationFailure(
          'The account changed while submitting. Check reservation history before retrying.',
          code: 'STALE_ACCOUNT',
          ambiguous: true,
        );
      }
      createdReservation = record;
      createState = ReservationOperationState.succeeded;
      notifyListeners();
      return record;
    } catch (error) {
      if (revision == _revision) {
        createState = ReservationOperationState.failed;
        operationError = error.toString();
        notifyListeners();
      }
      rethrow;
    }
  }

  Future<ReservationRecord> loadDetail(String id) async {
    final revision = _revision;
    final record = await repository.detail(subject: _requireSubject(), id: id);
    if (revision != _revision) {
      throw const ReservationFailure(
        'The account changed while loading this reservation.',
        code: 'STALE_ACCOUNT',
      );
    }
    selectedReservation = record;
    notifyListeners();
    return record;
  }

  Future<CancellationResult> cancel(String id) async {
    final revision = _revision;
    cancellationState = ReservationOperationState.pending;
    operationError = null;
    notifyListeners();
    try {
      final result = await repository.cancel(
        subject: _requireSubject(),
        id: id,
      );
      if (revision != _revision) {
        throw const ReservationFailure(
          'The account changed while cancelling.',
          code: 'STALE_ACCOUNT',
        );
      }
      selectedReservation = result.reservation;
      reservations = [
        for (final item in reservations)
          if (item.id != id) item,
        result.reservation,
      ];
      cancellationState = ReservationOperationState.succeeded;
      notifyListeners();
      return result;
    } catch (error) {
      if (revision == _revision) {
        cancellationState = ReservationOperationState.failed;
        operationError = error.toString();
        notifyListeners();
      }
      rethrow;
    }
  }

  String _requireSubject() {
    final subject = _subject;
    if (subject == null || subject.isEmpty) {
      throw const ReservationFailure(
        'Sign in to access reservations.',
        code: 'AUTH_REQUIRED',
      );
    }
    return subject;
  }
}

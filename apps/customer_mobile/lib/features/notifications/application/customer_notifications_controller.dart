import 'package:flutter/foundation.dart';

import '../../../core/customer_api/customer_api.dart';
import '../data/models/customer_notification.dart';
import '../data/repositories/customer_notifications_repository.dart';

class CustomerNotificationsController extends ChangeNotifier {
  CustomerNotificationsController(this.repository);
  final CustomerNotificationsRepository repository;
  final List<CustomerNotification> notifications = [];
  final List<CustomerSupportNotice> supportNotices = [];
  String? subject;
  int _generation = 0;
  int _unreadGeneration = 0;
  int? nextOffset;
  int? supportNextOffset;
  bool loading = false;
  bool writing = false;
  int? unread;
  String? error;
  CustomerNotificationFilter filter = CustomerNotificationFilter.all;
  bool hasReceivedLiveNotifications = false;
  bool hasLoaded = false;

  void switchAccount(String? newSubject) {
    if (subject == newSubject) return;
    subject = newSubject;
    _generation++;
    _unreadGeneration++;
    notifications.clear();
    supportNotices.clear();
    nextOffset = null;
    supportNextOffset = null;
    unread = null;
    filter = CustomerNotificationFilter.all;
    hasReceivedLiveNotifications = false;
    hasLoaded = false;
    error = null;
    loading = false;
    writing = false;
    notifyListeners();
  }

  Future<void> setFilter(CustomerNotificationFilter value) async {
    if (value == filter || loading || writing || subject == null) return;
    filter = value;
    notifications.clear();
    nextOffset = null;
    await load();
  }

  Future<void> load({bool more = false}) async {
    final owner = subject;
    if (owner == null || loading || writing) return;
    final offset = more ? (nextOffset ?? 0) : 0;
    final generation = _generation;
    loading = true;
    error = null;
    notifyListeners();
    try {
      final page = await repository.list(offset: offset, filter: filter);
      if (!_active(owner, generation)) return;
      if (!more) notifications.clear();
      final ids = notifications.map((item) => item.id).toSet();
      notifications.addAll(page.items.where((item) => ids.add(item.id)));
      nextOffset = page.nextOffset;
      hasLoaded = true;
      if (page.items.isNotEmpty) hasReceivedLiveNotifications = true;
    } catch (e) {
      if (_active(owner, generation)) error = _error(e);
    } finally {
      if (_active(owner, generation)) {
        loading = false;
        notifyListeners();
      }
    }
  }

  Future<void> loadSupportNotices({bool more = false}) async {
    final owner = subject;
    if (owner == null || loading) return;
    final offset = more ? (supportNextOffset ?? 0) : 0;
    final generation = _generation;
    loading = true;
    error = null;
    notifyListeners();
    try {
      final page = await repository.supportNotices(offset: offset);
      if (!_active(owner, generation)) return;
      if (!more) supportNotices.clear();
      final ids = supportNotices.map((x) => x.id).toSet();
      supportNotices.addAll(page.items.where((x) => ids.add(x.id)));
      supportNextOffset = page.nextOffset;
    } catch (e) {
      if (_active(owner, generation)) error = _error(e);
    } finally {
      if (_active(owner, generation)) {
        loading = false;
        notifyListeners();
      }
    }
  }

  Future<void> refreshUnread() async {
    final owner = subject;
    if (owner == null || writing) return;
    final generation = _generation;
    final unreadGeneration = ++_unreadGeneration;
    try {
      final value = await repository.unreadCount();
      if (_active(owner, generation) && unreadGeneration == _unreadGeneration) {
        unread = value;
        if (value > 0) hasReceivedLiveNotifications = true;
        notifyListeners();
      }
    } catch (e) {
      if (_active(owner, generation) && unreadGeneration == _unreadGeneration) {
        error = _error(e);
        notifyListeners();
      }
    }
  }

  Future<void> markRead(String id) async {
    final owner = subject;
    if (owner == null || writing || loading) return;
    final generation = _generation;
    _unreadGeneration++;
    writing = true;
    error = null;
    notifyListeners();
    try {
      final result = await repository.markRead(id);
      if (!_active(owner, generation)) return;
      final i = notifications.indexWhere((item) => item.id == id);
      final wasUnread = i >= 0 && notifications[i].readAt == null;
      if (i >= 0) notifications[i] = result;
      if (wasUnread && result.readAt != null && unread != null) {
        unread = unread! > 0 ? unread! - 1 : 0;
      }
      // Marking a filtered row read changes server pagination boundaries.
      // Reload the filtered page after successful mutation instead of skipping
      // the next row. Preserve the ordinary unfiltered flow without extra reads.
      if (result.readAt != null &&
          filter == CustomerNotificationFilter.unread) {
        // Remove the confirmed read item immediately even if refresh fails.
        notifications.removeWhere((item) => item.id == id);
        nextOffset = null;
        final page = await repository.list(filter: filter);
        if (!_active(owner, generation)) return;
        notifications
          ..clear()
          ..addAll(page.items);
        nextOffset = page.nextOffset;
      }
    } catch (e) {
      if (_active(owner, generation)) error = _error(e);
    } finally {
      if (_active(owner, generation)) {
        writing = false;
        notifyListeners();
      }
    }
  }

  /// Uses the server bulk operation and reloads authoritative read timestamps.
  /// No notification is optimistically marked read on a failed request.
  Future<void> markAllRead() async {
    final owner = subject;
    if (owner == null || writing || loading) return;
    final generation = _generation;
    _unreadGeneration++;
    writing = true;
    error = null;
    notifyListeners();
    try {
      final count = await repository.markAllRead();
      if (!_active(owner, generation)) return;
      unread = count;
      final page = await repository.list(filter: filter);
      if (!_active(owner, generation)) return;
      final currentUnread = await repository.unreadCount();
      if (!_active(owner, generation)) return;
      notifications
        ..clear()
        ..addAll(page.items);
      nextOffset = page.nextOffset;
      unread = currentUnread;
    } catch (e) {
      if (_active(owner, generation)) error = _error(e);
    } finally {
      if (_active(owner, generation)) {
        writing = false;
        notifyListeners();
      }
    }
  }

  Future<void> markSupportNoticeRead(String id) async {
    final owner = subject;
    if (owner == null || writing) return;
    final generation = _generation;
    writing = true;
    error = null;
    notifyListeners();
    try {
      final result = await repository.markSupportNoticeRead(id);
      if (!_active(owner, generation)) return;
      final i = supportNotices.indexWhere((item) => item.id == id);
      if (i >= 0) supportNotices[i] = result;
    } catch (e) {
      if (_active(owner, generation)) error = _error(e);
    } finally {
      if (_active(owner, generation)) {
        writing = false;
        notifyListeners();
      }
    }
  }

  bool _active(String owner, int generation) =>
      subject == owner && _generation == generation;
  String _error(Object error) => error is CustomerApiError
      ? error.message
      : 'Unable to load notifications.';
}

import 'package:flutter/foundation.dart';

import 'customer_activity_repository.dart';

class ActivitySection {
  List<ActivityEntry> items = const [];
  int? next;
  bool loading = false, loaded = false, failed = false;
}

class CustomerActivityController extends ChangeNotifier {
  CustomerActivityController(this.repository, this.currentSubject);
  final CustomerActivityRepository repository;
  final String? Function() currentSubject;
  final sections = {
    for (final kind in ActivityKind.values) kind: ActivitySection(),
  };
  String? subject;
  int _epoch = 0;
  bool _disposed = false;

  bool active(String owner) =>
      !_disposed && subject == owner && currentSubject() == owner;

  void bind(String? owner) {
    if (subject == owner) return;
    subject = owner;
    _epoch++;
    for (final kind in ActivityKind.values) {
      sections[kind] = ActivitySection();
    }
    notifyListeners();
  }

  Future<void> refresh() =>
      Future.wait(ActivityKind.values.map((kind) => load(kind)));

  Future<void> load(ActivityKind kind, {bool more = false}) async {
    final owner = subject, epoch = _epoch, section = sections[kind]!;
    if (owner == null ||
        !active(owner) ||
        section.loading ||
        (more && section.next == null)) {
      return;
    }
    final offset = more ? section.next! : 0;
    section.loading = true;
    section.failed = false;
    notifyListeners();
    try {
      final page = await repository.page(kind, offset);
      if (!active(owner) || epoch != _epoch) return;
      section.items = [
        ...{
          if (more)
            for (final item in section.items) item.key: item,
          for (final item in page.items) item.key: item,
        }.values,
      ];
      section.next = page.nextOffset;
      section.loaded = true;
    } catch (_) {
      if (active(owner) && epoch == _epoch) section.failed = true;
    } finally {
      if (active(owner) && epoch == _epoch) {
        section.loading = false;
        notifyListeners();
      }
    }
  }

  Future<ActivityDetail?> detail(
    ActivityKind kind,
    String id,
    String owner,
  ) async {
    if (!active(owner)) return null;
    final epoch = _epoch;
    final result = await repository.detail(
      kind,
      id,
      active: () => active(owner) && epoch == _epoch,
    );
    return active(owner) && epoch == _epoch ? result : null;
  }

  @override
  void dispose() {
    _disposed = true;
    _epoch++;
    super.dispose();
  }
}

import 'package:flutter/foundation.dart';

import '../../../core/customer_api/customer_api.dart';
import '../data/models/customer_support.dart';
import '../data/repositories/customer_support_repository.dart';

class CustomerSupportController extends ChangeNotifier {
  CustomerSupportController(this.repository);
  final CustomerSupportRepository repository;
  final List<CustomerSupportCase> cases = [];
  final Map<String, List<CustomerSupportMessage>> conversations = {};
  String? subject;
  int _generation = 0;
  int? nextOffset;
  final Map<String, int?> messageOffsets = {};
  bool loading = false;
  bool writing = false;
  String? error;
  void switchAccount(String? value) {
    if (subject == value) return;
    subject = value;
    _generation++;
    cases.clear();
    conversations.clear();
    messageOffsets.clear();
    nextOffset = null;
    loading = false;
    writing = false;
    error = null;
    notifyListeners();
  }

  Future<CustomerSupportCase?> loadCaseDetail(String id) async {
    final owner = subject;
    if (owner == null) return null;
    final generation = _generation;
    try {
      final result = await repository.detail(id);
      if (!_active(owner, generation)) return null;
      final index = cases.indexWhere((item) => item.id == id);
      if (index < 0) {
        cases.insert(0, result);
      } else {
        cases[index] = result;
      }
      notifyListeners();
      return result;
    } catch (e) {
      if (_active(owner, generation)) {
        error = _error(e);
        notifyListeners();
      }
      return null;
    }
  }

  Future<void> loadCases({bool more = false}) async {
    final owner = subject;
    if (owner == null || loading) return;
    final generation = _generation;
    final offset = more ? (nextOffset ?? 0) : 0;
    loading = true;
    error = null;
    notifyListeners();
    try {
      final page = await repository.cases(offset: offset);
      if (!_active(owner, generation)) return;
      if (!more) cases.clear();
      final ids = cases.map((x) => x.id).toSet();
      cases.addAll(page.items.where((x) => ids.add(x.id)));
      nextOffset = page.nextOffset;
    } catch (e) {
      if (_active(owner, generation)) error = _error(e);
    } finally {
      if (_active(owner, generation)) {
        loading = false;
        notifyListeners();
      }
    }
  }

  Future<void> loadConversation(String caseId, {bool more = false}) async {
    final owner = subject;
    if (owner == null || loading) return;
    final generation = _generation;
    final current = conversations.putIfAbsent(caseId, () => []);
    final offset = more ? (messageOffsets[caseId] ?? 0) : 0;
    loading = true;
    error = null;
    notifyListeners();
    try {
      final page = await repository.messages(caseId, offset: offset);
      if (!_active(owner, generation)) return;
      if (!more) current.clear();
      final ids = current.map((x) => x.id).toSet();
      current.addAll(page.items.where((x) => ids.add(x.id)));
      messageOffsets[caseId] = page.nextOffset;
    } catch (e) {
      if (_active(owner, generation)) error = _error(e);
    } finally {
      if (_active(owner, generation)) {
        loading = false;
        notifyListeners();
      }
    }
  }

  Future<CustomerSupportCase?> create({
    required String requestKey,
    required SupportCategory category,
    String? resourceId,
    required String subjectText,
    required String message,
  }) async {
    if (subject == null || writing) return null;
    final owner = subject!;
    final generation = _generation;
    writing = true;
    error = null;
    notifyListeners();
    try {
      final result = await repository.create(
        requestKey: requestKey,
        category: category,
        resourceId: resourceId,
        subject: subjectText,
        message: message,
      );
      if (!_active(owner, generation)) return null;
      cases.insert(0, result);
      return result;
    } catch (e) {
      if (_active(owner, generation)) error = _error(e);
      return null;
    } finally {
      if (_active(owner, generation)) {
        writing = false;
        notifyListeners();
      }
    }
  }

  Future<void> reply(
    String caseId, {
    required String requestKey,
    required String message,
  }) async {
    if (subject == null || writing) return;
    final owner = subject!;
    final generation = _generation;
    writing = true;
    error = null;
    notifyListeners();
    try {
      final result = await repository.reply(
        caseId,
        requestKey: requestKey,
        message: message,
      );
      if (!_active(owner, generation)) return;
      (conversations[caseId] ??= []).add(result);
    } catch (e) {
      if (_active(owner, generation)) error = _error(e);
    } finally {
      if (_active(owner, generation)) {
        writing = false;
        notifyListeners();
      }
    }
  }

  Future<void> close(String caseId) async {
    if (subject == null || writing) return;
    final owner = subject!;
    final generation = _generation;
    writing = true;
    error = null;
    notifyListeners();
    try {
      final result = await repository.close(caseId);
      if (!_active(owner, generation)) return;
      final index = cases.indexWhere((item) => item.id == caseId);
      if (index >= 0) cases[index] = result;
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
  String _error(Object error) =>
      error is CustomerApiError ? error.message : 'Unable to load support.';
}

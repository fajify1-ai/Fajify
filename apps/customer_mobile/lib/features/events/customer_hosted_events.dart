import 'package:flutter/foundation.dart';

import '../../core/customer_api/customer_api.dart';

/// Customer-hosted hangouts are distinct from merchant catalogue events,
/// reservations, and payment-backed tickets.
class CustomerHostedEvent {
  const CustomerHostedEvent({
    required this.id,
    required this.name,
    required this.description,
    required this.location,
    required this.startsAt,
    required this.endsAt,
    required this.capacity,
    this.isOwner,
  });

  final String id, name, description, location;
  final DateTime startsAt, endsAt;
  final int capacity;
  final bool? isOwner;

  factory CustomerHostedEvent.fromJson(Object? value) {
    if (value is! Map) throw const FormatException('Expected event.');
    String string(String key) {
      final item = value[key];
      if (item is! String || item.trim().isEmpty) {
        throw FormatException('Invalid $key.');
      }
      return item;
    }

    final id = string('id');
    final capacity = value['capacity'];
    final owner = value['is_owner'];
    final start = parseApiDateTime(value['starts_at']);
    final end = parseApiDateTime(value['ends_at']);
    if (!isUuid(id) ||
        capacity is! int || capacity < 1 || capacity > 10000 ||
        (owner != null && owner is! bool) ||
        !end.isAfter(start)) {
      throw const FormatException('Invalid event response.');
    }
    return CustomerHostedEvent(
      id: id, name: string('name'), description: string('description'),
      location: string('location'), startsAt: start, endsAt: end,
      capacity: capacity, isOwner: owner as bool?,
    );
  }
}

class CustomerHostedEventDraft {
  const CustomerHostedEventDraft({
    required this.name,
    required this.description,
    required this.location,
    required this.startsAt,
    required this.endsAt,
    required this.capacity,
  });

  final String name, description, location;
  final DateTime startsAt, endsAt;
  final int capacity;

  Map<String, dynamic> toJson({DateTime? now}) {
    final title = name.trim(), details = description.trim(), place = location.trim();
    if (title.length < 2 || title.length > 120 ||
        details.isEmpty || details.length > 2000 ||
        place.isEmpty || place.length > 300 ||
        capacity < 1 || capacity > 10000 ||
        !startsAt.isAfter(now ?? DateTime.now()) || !endsAt.isAfter(startsAt)) {
      throw ArgumentError('Choose a future event with valid details and capacity.');
    }
    return {
      'name': title, 'description': details, 'location': place,
      'startsAt': startsAt.toUtc().toIso8601String(),
      'endsAt': endsAt.toUtc().toIso8601String(),
      'capacity': capacity,
    };
  }
}

/// The one-use invitation grants attendance only and is never a ticket.
class CustomerEventInvitation {
  const CustomerEventInvitation({required this.token, required this.expiresAt});
  final String token;
  final DateTime expiresAt;
  factory CustomerEventInvitation.fromJson(Object? value) {
    if (value is! Map || value['id'] is! String ||
        !isUuid(value['id'] as String) ||
        value['token'] is! String ||
        !RegExp(r'^[a-f0-9]{64}$').hasMatch(value['token'] as String) ||
        value['delivery'] != 'share_link' ||
        value['grants'] != 'event_attendance_only') {
      throw const FormatException('Invalid attendance invitation.');
    }
    return CustomerEventInvitation(token: value['token'] as String,
      expiresAt: parseApiDateTime(value['expires_at']));
  }

  // The public unified app owns these two exact origins. Never send private
  // invitation tokens to an arbitrary hostname supplied by a pasted link.
  static const _origins = {'https://preview.fajify.com', 'https://fajify.com'};
  String? get shareLink {
    const origin = String.fromEnvironment('FAJI_WEB_ORIGIN',
      defaultValue: 'https://preview.fajify.com');
    if (!_origins.contains(origin)) return null;
    return '$origin/customer#inviteFriends/$token';
  }

  static String? parseToken(String input) {
    final value = input.trim();
    final valid = RegExp(r'^[a-f0-9]{64}$');
    if (valid.hasMatch(value)) return value;
    final uri = Uri.tryParse(value);
    if (uri == null || !uri.hasAuthority || uri.userInfo.isNotEmpty ||
        !_origins.contains('https://${uri.authority}') ||
        uri.scheme != 'https' || uri.path != '/customer' || uri.hasQuery ||
        !uri.fragment.startsWith('inviteFriends/')) {
      return null;
    }
    final token = uri.fragment.substring('inviteFriends/'.length);
    return valid.hasMatch(token) ? token : null;
  }
}

class CustomerHostedEventsRepository {
  const CustomerHostedEventsRepository(this.api);
  final AuthenticatedCustomerTransport api;

  Future<CustomerPage<CustomerHostedEvent>> list({int offset = 0}) =>
      api.request(
        'GET', ['customer', 'events'],
        queryParameters: {'limit': '20', 'offset': '$offset'},
        decode: (json) => decodeCustomerPage(
          json, CustomerHostedEvent.fromJson,
          requestedOffset: offset, idOf: (item) => item.id,
        ),
      );

  Future<CustomerHostedEvent> detail(String id) {
    if (!isUuid(id)) throw ArgumentError('Invalid event identifier.');
    return api.request(
      'GET', ['customer', 'events', id], decode: CustomerHostedEvent.fromJson,
    );
  }

  Future<CustomerHostedEvent> create(CustomerHostedEventDraft draft) =>
      api.request(
        'POST', ['customer', 'events'],
        body: draft.toJson(), decode: CustomerHostedEvent.fromJson,
      );
  Future<CustomerEventInvitation> invite(String id) {
    if (!isUuid(id)) throw ArgumentError('Invalid event identifier.');
    return api.request('POST', ['customer', 'events', id, 'invitations'],
      body: const {}, decode: CustomerEventInvitation.fromJson);
  }

  Future<CustomerHostedEvent> previewInvitation(String token) {
    if (CustomerEventInvitation.parseToken(token) != token) {
      throw ArgumentError('Invalid invitation token.');
    }
    return api.request('POST', ['customer', 'invitations', 'preview'],
      body: {'token': token}, decode: CustomerHostedEvent.fromJson);
  }

  Future<String> acceptInvitation(String token) {
    if (CustomerEventInvitation.parseToken(token) != token) {
      throw ArgumentError('Invalid invitation token.');
    }
    return api.request('POST', ['customer', 'invitations', 'acceptance'],
      body: {'token': token}, decode: (value) {
        if (value is! Map || value['eventId'] is! String ||
            !isUuid(value['eventId'] as String) || value['status'] != 'accepted' ||
            value['bookingCreated'] != false) {
          throw const FormatException('Invalid invitation acceptance.');
        }
        return value['eventId'] as String;
      });
  }

}

class CustomerHostedEventsController extends ChangeNotifier {
  CustomerHostedEventsController(this.repository);

  final CustomerHostedEventsRepository repository;
  String? subject;
  int _generation = 0;
  List<CustomerHostedEvent> events = const [];
  int? nextOffset;
  bool loading = false;
  bool creating = false;
  bool uncertain = false;
  String? error, creationError;

  void switchAccount(String? value) {
    if (subject == value) return;
    subject = value;
    _generation++;
    events = const [];
    nextOffset = null;
    loading = creating = uncertain = false;
    error = creationError = null;
    notifyListeners();
  }

  bool _current(String owner, int generation) =>
      subject == owner && _generation == generation;

  Future<void> load({bool more = false}) async {
    final owner = subject;
    final offset = more ? nextOffset : 0;
    if (owner == null || loading || offset == null) return;
    final generation = _generation;
    loading = true;
    error = null;
    notifyListeners();
    try {
      final page = await repository.list(offset: offset);
      if (!_current(owner, generation)) return;
      final combined = <String, CustomerHostedEvent>{
        if (more) for (final event in events) event.id: event,
        for (final event in page.items) event.id: event,
      };
      events = combined.values.toList(growable: false);
      nextOffset = page.nextOffset;
    } catch (e) {
      if (_current(owner, generation)) {
        error = e is CustomerApiError ? e.message : 'Unable to load your events.';
      }
    } finally {
      if (_current(owner, generation)) {
        loading = false;
        notifyListeners();
      }
    }
  }

  Future<CustomerHostedEvent?> create(CustomerHostedEventDraft draft) async {
    final owner = subject;
    if (owner == null || creating || uncertain || loading) return null;
    // Fail local validation before making any request.
    try {
      draft.toJson();
    } on ArgumentError {
      creationError = 'Choose a future time and complete the event details.';
      notifyListeners();
      return null;
    }
    final generation = _generation;
    creating = true;
    creationError = null;
    notifyListeners();
    try {
      final event = await repository.create(draft);
      if (!_current(owner, generation)) return null;
      // Read the owner-scoped server list rather than treating the returned
      // creation as a booking or inventing invitation/ticket status.
      await load();
      return _current(owner, generation) ? event : null;
    } catch (e) {
      if (!_current(owner, generation)) return null;
      if (e is CustomerApiError && e.kind == CustomerApiErrorKind.validation) {
        creationError = e.message;
      } else {
        // POST has no documented idempotency key. Do not replay a potentially
        // successful request. Review the current list first.
        uncertain = true;
        creationError = 'Event creation was not confirmed. Check My Events before submitting again.';
        await load();
      }
      return null;
    } finally {
      if (_current(owner, generation)) {
        creating = false;
        notifyListeners();
      }
    }
  }

  @override
  void dispose() {
    _generation++;
    subject = null;
    super.dispose();
  }

  void acknowledgeReviewed() {
    if (uncertain && !loading && error == null) {
      uncertain = false;
      creationError = null;
      notifyListeners();
    }
  }
}

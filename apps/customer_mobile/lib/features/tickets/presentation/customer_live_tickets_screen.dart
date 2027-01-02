import 'package:flutter/material.dart';
import 'package:qr_flutter/qr_flutter.dart';

import 'ticket_visuals.dart';

import '../../auth/presentation/customer_auth_navigation.dart';
import '../data/customer_ticket.dart';
import '../data/customer_tickets_repository.dart';

class CustomerLiveTicketsScreen extends StatefulWidget {
  const CustomerLiveTicketsScreen({
    required this.repository,
    required this.subject,
    required this.currentSubject,
    required this.accountChanges,
    this.emptyReviewFallback,
    super.key,
  });
  final CustomerTicketsRepository repository;
  final String subject;
  final String? Function() currentSubject;
  final Listenable accountChanges;
  final Widget? emptyReviewFallback;

  @override
  State<CustomerLiveTicketsScreen> createState() =>
      _CustomerLiveTicketsScreenState();
}

class _CustomerLiveTicketsScreenState extends State<CustomerLiveTicketsScreen> {
  List<CustomerTicket> _tickets = const [];
  final Map<String, int> _offsets = {};
  int? _nextOffset;
  bool _loading = true;
  String? _error;
  int _generation = 0;
  String _tab = 'Upcoming';
  List<CustomerTicket> get _visible => _tickets
      .where(
        (ticket) => switch (_tab) {
          'Completed' =>
            ticket.status == 'redeemed' ||
                (ticket.status == 'issued' && ticket.eventHasEndedByClock),
          'Cancelled' => ticket.status == 'revoked',
          _ => ticket.status == 'issued' && !ticket.eventHasEndedByClock,
        },
      )
      .toList(growable: false);
  bool _accountInvalidated = false;
  bool get _active => !_accountInvalidated && widget.currentSubject() == widget.subject;

  @override
  void initState() {
    super.initState();
    widget.accountChanges.addListener(_accountChanged);
    _load();
  }

  void _accountChanged() {
    if (!_accountInvalidated && widget.currentSubject() != widget.subject) {
      setState(() {
        _accountInvalidated = true;
        _generation++;
        _tickets = const [];
        _offsets.clear();
        _nextOffset = null;
      });
    }
  }

  @override
  void dispose() {
    widget.accountChanges.removeListener(_accountChanged);
    super.dispose();
  }

  Future<void> _load({bool more = false}) async {
    final offset = more ? _nextOffset : 0;
    if (!_active || offset == null) return;
    final generation = ++_generation;
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      final page = await widget.repository.list(offset: offset);
      if (!mounted || !_active || generation != _generation) return;
      setState(() {
        final combined = <String, CustomerTicket>{
          if (more)
            for (final ticket in _tickets) ticket.id: ticket,
          for (final ticket in page.items) ticket.id: ticket,
        };
        if (!more) _offsets.clear();
        for (final ticket in page.items) {
          _offsets[ticket.id] = offset;
        }
        _tickets = combined.values.toList(growable: false);
        _nextOffset = page.nextOffset;
      });
    } catch (_) {
      if (mounted && _active && generation == _generation) {
        setState(() => _error = 'Tickets could not be loaded. Please retry.');
      }
    } finally {
      if (mounted && generation == _generation) {
        setState(() => _loading = false);
      }
    }
  }

  String _status(CustomerTicket ticket) => ticket.status == 'revoked'
      ? 'Cancelled'
      : ticket.status == 'redeemed' || ticket.eventHasEndedByClock
      ? 'Completed'
      : 'Upcoming';
  @override
  Widget build(BuildContext context) => AnimatedBuilder(
    animation: widget.accountChanges,
    builder: (context, _) {
      if (!_active) {
        return const Scaffold(
          body: Center(child: Text('Sign in to view your tickets.')),
        );
      }
      if (!_loading && _tickets.isEmpty && widget.emptyReviewFallback != null) {
        return widget.emptyReviewFallback!;
      }
      return Scaffold(
        backgroundColor: ticketBg(context),
        appBar: ticketListHeader(
          context,
          ticketTabs.indexOf(_tab).clamp(0, 3).toInt(),
          (i) {
            if (i == 1) {
              Navigator.of(context).pushNamed<void>(CustomerDestination.orders);
            } else {
              setState(() => _tab = ticketTabs[i]);
            }
          },
        ),
        bottomNavigationBar: const TicketBottomNav(),
        body: RefreshIndicator(
          onRefresh: () => _load(),
          child: ListView(
            physics: const AlwaysScrollableScrollPhysics(),
            padding: const EdgeInsets.fromLTRB(16, 14, 16, 18),
            children: [
              if (_loading && _tickets.isEmpty)
                const Center(child: CircularProgressIndicator())
              else if (_tickets.isEmpty && _error == null)
                const TicketEmpty(title: 'No server-issued tickets yet.')
              else if (!_loading && _visible.isEmpty)
                TicketEmpty(title: 'No $_tab tickets in the loaded results.'),
              if (_error != null) ...[
                Text(_error!),
                TextButton(
                  onPressed: () => _load(),
                  child: const Text('Retry'),
                ),
              ],
              for (final t in _visible)
                TicketListTile(
                  key: ValueKey('issued-ticket-${t.id}'),
                  title: 'Ticket ${t.id.substring(0, 8)}',
                  venue: 'Event ${t.eventId.substring(0, 8)}',
                  date:
                      '${MaterialLocalizations.of(context).formatMediumDate(t.startsAt.toLocal())} · ${TimeOfDay.fromDateTime(t.startsAt.toLocal()).format(context)}',
                  status: _status(t),
                  amount: 'Price not supplied',
                  action: _status(t) == 'Upcoming'
                      ? 'View ticket'
                      : 'View receipt',
                  onOpen: () => Navigator.of(context).push<void>(
                    MaterialPageRoute(
                      builder: (_) => CustomerIssuedTicketDetailScreen(
                        repository: widget.repository,
                        subject: widget.subject,
                        currentSubject: widget.currentSubject,
                        accountChanges: widget.accountChanges,
                        ticketId: t.id,
                        offset: _offsets[t.id] ?? 0,
                      ),
                    ),
                  ),
                ),
              if (_nextOffset != null)
                TextButton(
                  onPressed: _loading ? null : () => _load(more: true),
                  child: const Text('Load more'),
                ),
              const TicketHelpCard(),
            ],
          ),
        ),
      );
    },
  );
}

class CustomerIssuedTicketDetailScreen extends StatefulWidget {
  const CustomerIssuedTicketDetailScreen({
    required this.repository,
    required this.subject,
    required this.currentSubject,
    required this.accountChanges,
    required this.ticketId,
    required this.offset,
    super.key,
  });
  final CustomerTicketsRepository repository;
  final String subject, ticketId;
  final int offset;
  final String? Function() currentSubject;
  final Listenable accountChanges;

  @override
  State<CustomerIssuedTicketDetailScreen> createState() =>
      _CustomerIssuedTicketDetailScreenState();
}

class _CustomerIssuedTicketDetailScreenState
    extends State<CustomerIssuedTicketDetailScreen> {
  CustomerTicket? _ticket;
  bool _loading = true;
  String? _error;
  int _generation = 0;
  bool _accountInvalidated = false;
  bool get _active => !_accountInvalidated && widget.currentSubject() == widget.subject;

  @override
  void initState() {
    super.initState();
    widget.accountChanges.addListener(_accountChanged);
    _load();
  }

  void _accountChanged() {
    if (!_accountInvalidated && widget.currentSubject() != widget.subject) {
      setState(() {
        _accountInvalidated = true;
        _generation++;
        _ticket = null;
      });
    }
  }

  @override
  void dispose() {
    widget.accountChanges.removeListener(_accountChanged);
    super.dispose();
  }

  Future<void> _load() async {
    if (!_active) return;
    final generation = ++_generation;
    // Remove the previously displayed credential until the server revalidates it.
    setState(() {
      _loading = true;
      _ticket = null;
      _error = null;
    });
    try {
      final page = await widget.repository.list(offset: widget.offset);
      if (!mounted || !_active || generation != _generation) return;
      final ticket = page.items
          .where((item) => item.id == widget.ticketId)
          .firstOrNull;
      setState(() {
        _ticket = ticket;
        if (ticket == null) _error = 'Ticket is not in the refreshed list. Return to My Tickets and reload.';
      });
    } catch (_) {
      if (mounted && _active && generation == _generation) {
        setState(
          () => _error = 'Unable to verify this ticket. Refresh to retry.',
        );
      }
    } finally {
      if (mounted && generation == _generation) {
        setState(() => _loading = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: ticketBg(context),
    appBar: AppBar(
      title: const Text('My Tickets'),
      actions: [
        IconButton(
          tooltip: 'Refresh ticket',
          onPressed: _loading ? null : _load,
          icon: const Icon(Icons.refresh),
        ),
      ],
    ),
    body: AnimatedBuilder(
      animation: widget.accountChanges,
      builder: (context, _) {
        if (!_active) {
          return const Center(child: Text('Sign in to view this ticket.'));
        }
        if (_loading) return const Center(child: CircularProgressIndicator());
        final ticket = _ticket;
        if (ticket == null) {
          return Center(
            child: Padding(
              padding: const EdgeInsets.all(20),
              child: TextButton(
                onPressed: _load,
                child: Text(_error ?? 'Ticket unavailable.'),
              ),
            ),
          );
        }
        return CustomerIssuedTicketCard(ticket: ticket);
      },
    ),
  );
}

/// QR rendering is entirely local. The only encoded value is the opaque
/// server-issued credential, and only while the server reports "issued".
class CustomerIssuedTicketCard extends StatefulWidget {
  const CustomerIssuedTicketCard({required this.ticket, super.key});
  final CustomerTicket ticket;
  @override
  State<CustomerIssuedTicketCard> createState() =>
      _CustomerIssuedTicketCardState();
}

class _CustomerIssuedTicketCardState extends State<CustomerIssuedTicketCard> {
  bool receipt = false;
  Widget _row(BuildContext context, String label, String value) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 6),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Expanded(
          flex: 2,
          child: Text(
            label,
            style: TextStyle(
              color: ticketMuted(context),
              fontSize: 13,
              fontWeight: FontWeight.w600,
            ),
          ),
        ),
        const SizedBox(width: 8),
        Expanded(
          flex: 3,
          child: Text(
            value,
            textAlign: TextAlign.end,
            style: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
          ),
        ),
      ],
    ),
  );
  @override
  Widget build(BuildContext context) {
    final t = widget.ticket;
    final credential = t.status == 'issued' && !t.eventHasEndedByClock ? t.backendIssuedCredential : null;
    final date = t.startsAt.toLocal();
    final status = t.status == 'revoked'
        ? 'Cancelled'
        : t.status == 'redeemed' || t.eventHasEndedByClock
        ? 'Completed'
        : 'Upcoming';
    return ListView(
      padding: const EdgeInsets.all(20),
      children: [
        ticketDocumentTabs(
          context,
          receipt,
          (value) => setState(() => receipt = value),
        ),
        const SizedBox(height: 16),
        Container(
          clipBehavior: Clip.antiAlias,
          decoration: BoxDecoration(
            color: ticketSurface(context),
            borderRadius: BorderRadius.circular(24),
            border: Border.all(color: ticketBorder(context)),
          ),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              ticketDocumentBand(
                context,
                receipt ? 'Ticket summary' : 'Booking ticket',
              ),
              if (!receipt)
                Container(
                  height: 130,
                  padding: const EdgeInsets.all(20),
                  decoration: const BoxDecoration(
                    gradient: LinearGradient(
                      colors: [Color(0xff39221c), Color(0xff17100d)],
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisAlignment: MainAxisAlignment.end,
                    children: [
                      const Icon(
                        Icons.confirmation_number_outlined,
                        color: Colors.white,
                        size: 28,
                      ),
                      const Spacer(),
                      Text(
                        'Ticket ${t.id.substring(0, 8)}',
                        style: const TextStyle(
                          fontSize: 20,
                          color: Colors.white,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                      Text(
                        'Event ${t.eventId.substring(0, 8)}',
                        style: const TextStyle(
                          fontSize: 13,
                          color: Colors.white70,
                        ),
                      ),
                    ],
                  ),
                ),
              if (!receipt) const TicketPerforation(),
              Padding(
                padding: const EdgeInsets.all(20),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    if (receipt)
                      Text(
                        'Ticket ${t.id.substring(0, 8)}',
                        style: const TextStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.w900,
                        ),
                      ),
                    _row(
                      context,
                      'Date & Time',
                      '${MaterialLocalizations.of(context).formatFullDate(date)} · ${TimeOfDay.fromDateTime(date).format(context)}',
                    ),
                    _row(context, 'Reference', t.id),
                    _row(context, 'Event reference', t.eventId.substring(0, 8)),
                    _row(context, 'Type', 'EVENT'),
                    _row(context, 'Status', status),
                    Text('Server status: ${t.status}'),
                    if (receipt) ...[
                      const Divider(),
                      _row(
                        context,
                        'Recorded total',
                        'Not supplied by the server',
                      ),
                      Text(
                        'In-app ticket summary only, not independent proof of payment.',
                        style: TextStyle(
                          fontSize: 12,
                          color: ticketMuted(context),
                        ),
                      ),
                    ],
                  ],
                ),
              ),
              if (!receipt) ...[
                const TicketPerforation(),
                Padding(
                  padding: const EdgeInsets.all(20),
                  child: Column(
                    children: [
                      if (credential != null && credential.isNotEmpty)
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: Colors.white,
                            borderRadius: BorderRadius.circular(16),
                            border: Border.all(
                              color: const Color(0xffffdedb),
                              width: 3,
                            ),
                          ),
                          child: ServerIssuedQr(credential: credential),
                        )
                      else
                        const Text('No active server-issued QR credential.'),
                      const SizedBox(height: 10),
                      if (t.eventHasEndedByClock)
                        const Text(
                          'The listed event time has ended; entry status is determined by the server.',
                        ),
                      const Text(
                        'Show only to authorized venue staff. Server verification is required for entry.',
                        textAlign: TextAlign.center,
                        style: TextStyle(fontSize: 12),
                      ),
                    ],
                  ),
                ),
              ],
            ],
          ),
        ),
        const SizedBox(height: 16),
        OutlinedButton(
          onPressed: () => Navigator.maybePop(context),
          child: const Text('Close'),
        ),
      ],
    );
  }
}

class ServerIssuedQr extends StatelessWidget {
  const ServerIssuedQr({required this.credential, super.key});
  final String credential;
  @override
  Widget build(BuildContext context) => QrImageView(
    key: const ValueKey('server-issued-ticket-qr'),
    data: credential,
    version: QrVersions.auto,
    size: 200,
    backgroundColor: Colors.white,
    semanticsLabel: 'Server-issued event ticket QR code',
    errorStateBuilder: (_, _) =>
        const Text('Unable to render the server QR. Refresh the ticket.'),
  );
}

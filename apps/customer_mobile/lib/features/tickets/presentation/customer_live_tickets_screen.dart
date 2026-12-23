import 'package:flutter/material.dart';
import 'package:qr_flutter/qr_flutter.dart';

import '../../../core/theme/faji_colors.dart';
import '../../auth/presentation/customer_auth_navigation.dart';
import '../data/customer_ticket.dart';
import '../data/customer_tickets_repository.dart';

class CustomerLiveTicketsScreen extends StatefulWidget {
  const CustomerLiveTicketsScreen({
    required this.repository, required this.subject,
    required this.currentSubject, required this.accountChanges, super.key,
  });
  final CustomerTicketsRepository repository;
  final String subject;
  final String? Function() currentSubject;
  final Listenable accountChanges;

  @override
  State<CustomerLiveTicketsScreen> createState() => _CustomerLiveTicketsScreenState();
}

class _CustomerLiveTicketsScreenState extends State<CustomerLiveTicketsScreen> {
  List<CustomerTicket> _tickets = const [];
  final Map<String, int> _offsets = {};
  int? _nextOffset;
  bool _loading = true;
  String? _error;
  int _generation = 0;
  String _tab = 'Upcoming';
  List<CustomerTicket> get _visible => _tickets.where((ticket) => switch (_tab) {
    'Completed' => ticket.status == 'redeemed' ||
        (ticket.status == 'issued' && ticket.eventHasEndedByClock),
    'Cancelled' => ticket.status == 'revoked',
    _ => ticket.status == 'issued' && !ticket.eventHasEndedByClock,
  }).toList(growable: false);
  bool get _active => widget.currentSubject() == widget.subject;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load({bool more = false}) async {
    final offset = more ? _nextOffset : 0;
    if (!_active || offset == null) return;
    final generation = ++_generation;
    setState(() { _loading = true; _error = null; });
    try {
      final page = await widget.repository.list(offset: offset);
      if (!mounted || !_active || generation != _generation) return;
      setState(() {
        final combined = <String, CustomerTicket>{
          if (more) for (final ticket in _tickets) ticket.id: ticket,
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
      if (mounted && generation == _generation) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(title: const Text('My Tickets', style: TextStyle(fontSize: 22, fontWeight: FontWeight.w700)), toolbarHeight: 64, titleSpacing: 20, backgroundColor: FajiColors.surface),
    body: AnimatedBuilder(animation: widget.accountChanges, builder: (context, _) {
      if (!_active) return const Center(child: Text('Sign in to view your tickets.'));
      return RefreshIndicator(
        onRefresh: () => _load(),
        child: ListView(
          physics: const AlwaysScrollableScrollPhysics(),
          padding: const EdgeInsets.all(20),
          children: [
            const Text('Your server-issued event tickets',
              style: TextStyle(fontSize: 14, color: FajiColors.textSecondary)),
            const SizedBox(height: 12),
            Material(
              color: FajiColors.surface,
              child: Row(children: [
                for (final tab in ['Upcoming', 'Orders', 'Completed', 'Cancelled'])
                  Expanded(child: Semantics(
                    selected: _tab == tab,
                    button: true,
                    child: InkWell(
                      onTap: () {
                        if (tab == 'Orders') {
                          Navigator.of(context).pushNamed<void>(CustomerDestination.orders);
                        } else {
                          setState(() => _tab = tab);
                        }
                      },
                      child: Container(
                        alignment: Alignment.center,
                        constraints: const BoxConstraints(minHeight: 48),
                        padding: const EdgeInsets.symmetric(horizontal: 2, vertical: 10),
                        decoration: BoxDecoration(border: Border(bottom: BorderSide(
                          color: _tab == tab ? FajiColors.primary : Colors.transparent, width: 2.5,
                        ))),
                        child: Text(tab, textAlign: TextAlign.center,
                          style: TextStyle(fontSize: 11, fontWeight: FontWeight.w700,
                            color: _tab == tab ? FajiColors.primary : FajiColors.textSecondary)),
                      ),
                    ),
                  )),
              ]),
            ),
            const SizedBox(height: 14),
            if (_loading && _tickets.isEmpty)
              const Center(child: CircularProgressIndicator())
            else if (_tickets.isEmpty && _error == null)
              const Padding(
                padding: EdgeInsets.symmetric(vertical: 60),
                child: Center(child: Text('No server-issued tickets yet.')),
              ),
            if (!_loading && _tickets.isNotEmpty && _visible.isEmpty)
              Text('No ${_tab.toLowerCase()} tickets in the loaded results.'),
            if (_error != null) ...[
              Text(_error!),
              TextButton(onPressed: () => _load(), child: const Text('Retry')),
            ],
            for (final ticket in _visible)
              Card(
                key: ValueKey('issued-ticket-${ticket.id}'),
                margin: const EdgeInsets.only(bottom: 14),
                shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
                child: ListTile(
                  contentPadding: const EdgeInsets.all(16),
                  leading: Container(
                    width: 48, height: 48,
                    decoration: BoxDecoration(color: FajiColors.secondary, borderRadius: BorderRadius.circular(12)),
                    child: const Icon(Icons.confirmation_number_outlined, color: FajiColors.primary),
                  ),
                  title: Text('Ticket ${ticket.id.substring(0, 8)}',
                    style: const TextStyle(fontWeight: FontWeight.w800)),
                  subtitle: Text('${ticket.status == 'issued' && ticket.eventHasEndedByClock ? "Event ended · not redeemed" : ticket.status} · ${MaterialLocalizations.of(context).formatMediumDate(ticket.startsAt.toLocal())}'),
                  trailing: const Icon(Icons.chevron_right),
                  onTap: () => Navigator.of(context).push<void>(MaterialPageRoute(
                    builder: (_) => CustomerIssuedTicketDetailScreen(
                      repository: widget.repository, subject: widget.subject,
                      currentSubject: widget.currentSubject, accountChanges: widget.accountChanges,
                      ticketId: ticket.id, offset: _offsets[ticket.id] ?? 0,
                    ),
                  )),
                ),
              ),
            if (_nextOffset != null)
              TextButton(onPressed: _loading ? null : () => _load(more: true),
                child: const Text('Load more')),
          ],
        ),
      );
    }),
  );
}

class CustomerIssuedTicketDetailScreen extends StatefulWidget {
  const CustomerIssuedTicketDetailScreen({
    required this.repository, required this.subject,
    required this.currentSubject, required this.accountChanges,
    required this.ticketId, required this.offset, super.key,
  });
  final CustomerTicketsRepository repository;
  final String subject, ticketId;
  final int offset;
  final String? Function() currentSubject;
  final Listenable accountChanges;

  @override
  State<CustomerIssuedTicketDetailScreen> createState() => _CustomerIssuedTicketDetailScreenState();
}

class _CustomerIssuedTicketDetailScreenState extends State<CustomerIssuedTicketDetailScreen> {
  CustomerTicket? _ticket;
  bool _loading = true;
  String? _error;
  int _generation = 0;
  bool get _active => widget.currentSubject() == widget.subject;

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    if (!_active) return;
    final generation = ++_generation;
    // Remove the previously displayed credential until the server revalidates it.
    setState(() { _loading = true; _ticket = null; _error = null; });
    try {
      final page = await widget.repository.list(offset: widget.offset);
      if (!mounted || !_active || generation != _generation) return;
      final ticket = page.items.where((item) => item.id == widget.ticketId).firstOrNull;
      setState(() {
        _ticket = ticket;
        if (ticket == null) _error = 'Ticket is not in the refreshed list. Return to My Tickets and reload.';
      });
    } catch (_) {
      if (mounted && _active && generation == _generation) {
        setState(() => _error = 'Unable to verify this ticket. Refresh to retry.');
      }
    } finally {
      if (mounted && generation == _generation) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    backgroundColor: FajiColors.background,
    appBar: AppBar(title: const Text('Event Ticket'), actions: [
      IconButton(tooltip: 'Refresh ticket', onPressed: _loading ? null : _load, icon: const Icon(Icons.refresh)),
    ]),
    body: AnimatedBuilder(animation: widget.accountChanges, builder: (context, _) {
      if (!_active) return const Center(child: Text('Sign in to view this ticket.'));
      if (_loading) return const Center(child: CircularProgressIndicator());
      final ticket = _ticket;
      if (ticket == null) {
        return Center(child: Padding(
          padding: const EdgeInsets.all(20),
          child: TextButton(onPressed: _load, child: Text(_error ?? 'Ticket unavailable.')),
        ));
      }
      return CustomerIssuedTicketCard(ticket: ticket);
    }),
  );
}

/// QR rendering is entirely local. The only encoded value is the opaque
/// server-issued credential, and only while the server reports "issued".
class CustomerIssuedTicketCard extends StatelessWidget {
  const CustomerIssuedTicketCard({required this.ticket, super.key});
  final CustomerTicket ticket;

  @override
  Widget build(BuildContext context) {
    final credential = ticket.status == 'issued' ? ticket.backendIssuedCredential : null;
    final date = ticket.startsAt.toLocal();
    return ListView(padding: const EdgeInsets.all(20), children: [
      Card(
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(20)),
        child: Padding(padding: const EdgeInsets.all(22), child: Column(children: [
          const Text('FAJIFY EVENT TICKET',
            style: TextStyle(color: FajiColors.primary, fontWeight: FontWeight.w800)),
          const SizedBox(height: 14),
          Text('Ticket ${ticket.id.substring(0, 8)}',
            style: const TextStyle(fontSize: 24, fontWeight: FontWeight.w800)),
          const SizedBox(height: 8),
          Text('Server status: ${ticket.status}'),
          const SizedBox(height: 20),
          if (credential != null && credential.isNotEmpty)
            ServerIssuedQr(credential: credential)
          else
            const Text('No active server-issued QR credential.'),
          const SizedBox(height: 20),
          Text(MaterialLocalizations.of(context).formatFullDate(date)),
          Text(TimeOfDay.fromDateTime(date).format(context)),
          Text('Event reference: ${ticket.eventId.substring(0, 8)}',
            style: const TextStyle(color: FajiColors.textSecondary)),
          if (ticket.eventHasEndedByClock)
            const Text('The listed event time has ended; entry status is determined by the server.'),
          const SizedBox(height: 14),
          const Text('Show only to authorized venue staff. Server verification is required for entry.',
            textAlign: TextAlign.center, style: TextStyle(color: FajiColors.textSecondary)),
        ])),
      ),
    ]);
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
    errorStateBuilder: (_, _) => const Text('Unable to render the server QR. Refresh the ticket.'),
  );
}

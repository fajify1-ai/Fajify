import 'package:flutter/material.dart';

import '../../../auth/presentation/customer_auth_navigation.dart';

/// Customer ticket/activity destination. The demo item is never redeemable.
class MyTicketsScreen extends StatefulWidget {
  const MyTicketsScreen({
    super.key,
    required this.onBack,
    required this.onTrack,
    this.onHelp,
  });
  final VoidCallback onBack;
  final VoidCallback onTrack;
  final VoidCallback? onHelp;
  @override
  State<MyTicketsScreen> createState() => _MyTicketsScreenState();
}

class _MyTicketsScreenState extends State<MyTicketsScreen> {
  static const _tabs = ['Upcoming', 'Completed', 'Cancelled', 'Orders'];
  int _tab = 0;
  bool _viewingTicket = false;
  bool _viewingOrder = false;
  static const _red = Color(0xfffa3f38);
  @override
  Widget build(BuildContext context) {
    if (_viewingTicket) return _ticketDetails(context);
    if (_viewingOrder) return _orderDetails(context);
    return Scaffold(
      backgroundColor: const Color(0xfff8f8f8),
      appBar: AppBar(
        leading: IconButton(
          onPressed: widget.onBack,
          icon: const Icon(Icons.chevron_left),
        ),
        title: const Text(
          'My Tickets',
          style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
        ),
      ),
      body: Column(
        children: [
          SingleChildScrollView(
            scrollDirection: Axis.horizontal,
            child: Row(
              children: [
                for (var i = 0; i < _tabs.length; i++)
                  Padding(
                    padding: const EdgeInsets.symmetric(horizontal: 5),
                    child: ChoiceChip(
                      key: ValueKey('my-tickets-tab-${_tabs[i]}'),
                      label: Text(_tabs[i]),
                      selected: _tab == i,
                      selectedColor: const Color(0xffffe8e8),
                      onSelected: (_) => setState(() => _tab = i),
                    ),
                  ),
              ],
            ),
          ),
          Expanded(
            child: _tab == 3
                ? ListView(
                    padding: const EdgeInsets.all(16),
                    children: [_orderCard()],
                  )
                : ListView(
                    padding: const EdgeInsets.all(16),
                    children: [_ticketCard()],
                  ),
          ),
          Padding(
            padding: const EdgeInsets.fromLTRB(16, 0, 16, 16),
            child: TextButton(
              key: const ValueKey('my-tickets-help'),
              onPressed:
                  widget.onHelp ??
                  () =>
                      Navigator.of(context).pushNamed(CustomerDestination.help),
              child: const Text('Need help with a ticket or order?'),
            ),
          ),
        ],
      ),
    );
  }

  Widget _ticketDetails(BuildContext context) => Scaffold(
    key: const ValueKey('demo-ticket-detail'),
    backgroundColor: const Color(0xfff8f8f8),
    appBar: AppBar(
      leadingWidth: 120,
      leading: TextButton.icon(
        key: const ValueKey('demo-ticket-detail-back'),
        onPressed: () => setState(() => _viewingTicket = false),
        icon: const Icon(Icons.arrow_back),
        label: const Text('My Tickets'),
      ),
      title: const Text('Ticket preview'),
    ),
    body: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        _ticketCard(),
        const SizedBox(height: 12),
        const Text(
          'DEMONSTRATION ONLY · NOT REDEEMABLE',
          textAlign: TextAlign.center,
          style: TextStyle(color: _red, fontWeight: FontWeight.w900),
        ),
        const SizedBox(height: 12),
        OutlinedButton(
          key: const ValueKey('demo-ticket-detail-directions'),
          onPressed: () => setState(() => _viewingTicket = false),
          child: const Text('~12 min drive · Close preview'),
        ),
        FilledButton(
          key: const ValueKey('demo-ticket-detail-close'),
          onPressed: () => setState(() => _viewingTicket = false),
          child: const Text('Close'),
        ),
      ],
    ),
  );

  Widget _orderDetails(BuildContext context) => Scaffold(
    key: const ValueKey('demo-order-detail'),
    backgroundColor: const Color(0xfff8f8f8),
    appBar: AppBar(
      leadingWidth: 88,
      leading: TextButton(
        key: const ValueKey('demo-order-detail-back'),
        onPressed: () => setState(() => _viewingOrder = false),
        child: const Text('Back'),
      ),
      title: const Text('Order preview'),
    ),
    body: ListView(
      padding: const EdgeInsets.all(20),
      children: [
        _orderCard(),
        const SizedBox(height: 12),
        const Text('DEMO ONLY · NO ORDER WAS PLACED'),
        const SizedBox(height: 12),
        FilledButton(
          key: const ValueKey('demo-order-detail-close'),
          onPressed: () => setState(() => _viewingOrder = false),
          child: const Text('Close order preview'),
        ),
      ],
    ),
  );
  Widget _ticketCard() => InkWell(
    key: const ValueKey('my-tickets-open-demo-ticket'),
    onTap: () => setState(() => _viewingTicket = true),
    child: Container(
      decoration: BoxDecoration(
        color: Colors.white,
        borderRadius: BorderRadius.circular(22),
        boxShadow: const [BoxShadow(color: Color(0x14000000), blurRadius: 16)],
      ),
      clipBehavior: Clip.antiAlias,
      child: Column(
        children: [
          Stack(
            alignment: Alignment.bottomLeft,
            children: [
              Image.asset(
                'assets/home_images/photo-1559339352-11d035aa65de.jpg',
                height: 170,
                width: double.infinity,
                fit: BoxFit.cover,
              ),
              Container(
                height: 80,
                decoration: const BoxDecoration(
                  gradient: LinearGradient(
                    begin: Alignment.topCenter,
                    end: Alignment.bottomCenter,
                    colors: [Colors.transparent, Colors.black87],
                  ),
                ),
              ),
              const Positioned(
                left: 16,
                bottom: 12,
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      'Shiro Restaurant',
                      style: TextStyle(
                        color: Colors.white,
                        fontWeight: FontWeight.w800,
                        fontSize: 20,
                      ),
                    ),
                    Text(
                      'Reservation preview · Lagos',
                      style: TextStyle(color: Colors.white70, fontSize: 12),
                    ),
                  ],
                ),
              ),
            ],
          ),
          const Divider(height: 1),
          Padding(
            padding: EdgeInsets.all(16),
            child: Column(
              children: [
                _ticketRow('Date & Time', 'Sep 9 · 6:00 PM'),
                _ticketRow('Venue', 'Shiro Restaurant'),
                _ticketRow('Amount', '₦40,000 preview'),
                _ticketRow('Status', 'DEMO PREVIEW'),
              ],
            ),
          ),
          const Padding(
            padding: EdgeInsets.only(bottom: 18),
            child: Column(
              children: [
                Icon(Icons.qr_code_2, size: 100, color: Colors.black26),
                Text(
                  'Not a redeemable ticket',
                  style: TextStyle(
                    color: _red,
                    fontSize: 12,
                    fontWeight: FontWeight.w700,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    ),
  );
  Widget _orderCard() => Container(
    padding: const EdgeInsets.all(16),
    decoration: BoxDecoration(
      color: Colors.white,
      borderRadius: BorderRadius.circular(20),
      border: Border.all(color: const Color(0x000ffeee)),
    ),
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        InkWell(
          key: const ValueKey('my-tickets-open-demo-order'),
          onTap: () => setState(() => _viewingOrder = true),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              ClipRRect(
                borderRadius: BorderRadius.circular(14),
                child: Image.asset(
                  'assets/home_images/photo-1513104890138-7c749659a591.jpg',
                  height: 140,
                  width: double.infinity,
                  fit: BoxFit.cover,
                ),
              ),
              const SizedBox(height: 12),
              const Text(
                "Domino's Pizza · Sample order",
                style: TextStyle(fontWeight: FontWeight.w800),
              ),
              const Text(
                'Demo only · no order was placed',
                style: TextStyle(color: Colors.black54, fontSize: 12),
              ),
            ],
          ),
        ),
        const SizedBox(height: 12),
        FilledButton(
          onPressed: widget.onTrack,
          style: FilledButton.styleFrom(backgroundColor: _red),
          child: const Text('View tracking preview'),
        ),
      ],
    ),
  );
  static Widget _ticketRow(String label, String value) => Padding(
    padding: const EdgeInsets.only(bottom: 12),
    child: Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Expanded(
          child: Text(label, style: const TextStyle(color: Colors.black54)),
        ),
        Expanded(
          child: Text(
            value,
            textAlign: TextAlign.right,
            style: const TextStyle(fontWeight: FontWeight.w700),
          ),
        ),
      ],
    ),
  );
}

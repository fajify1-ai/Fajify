import 'package:flutter/material.dart';

import '../../auth/presentation/customer_auth_navigation.dart';
import '../../onboarding/presentation/widgets/faji_brand_lockup.dart';

const ticketRed = Color(0xfffa3f38);
const ticketTabs = ['Upcoming', 'Orders', 'Completed', 'Cancelled'];
bool ticketDark(BuildContext context) =>
    Theme.of(context).brightness == Brightness.dark;
Color ticketBg(BuildContext context) =>
    ticketDark(context) ? const Color(0xff0f0f0f) : const Color(0xfff8f8f8);
Color ticketSurface(BuildContext context) =>
    ticketDark(context) ? const Color(0xff1c1c1c) : Colors.white;
Color ticketBorder(BuildContext context) =>
    ticketDark(context) ? const Color(0xff2a2a2a) : const Color(0xffe8e8e8);
Color ticketInk(BuildContext context) =>
    ticketDark(context) ? const Color(0xfff0f0f0) : const Color(0xff1f1f1f);
Color ticketMuted(BuildContext context) =>
    ticketDark(context) ? const Color(0xffaaaaaa) : const Color(0xff777477);

class TicketStatusChip extends StatelessWidget {
  const TicketStatusChip(this.status, {super.key});
  final String status;
  @override
  Widget build(BuildContext context) {
    final dark = ticketDark(context);
    final (bg, fg) = switch (status.toLowerCase()) {
      'upcoming' || 'delivered' || 'issued' => (
        dark ? const Color(0xff0a2a14) : const Color(0xfff0fdf4),
        dark ? const Color(0xff4ade80) : const Color(0xff147d3b),
      ),
      'cancelled' || 'revoked' => (
        dark ? const Color(0xff2a0a0a) : const Color(0xfffef2f2),
        dark ? const Color(0xfffca5a5) : const Color(0xffb91c1c),
      ),
      'in transit' || 'preview' => (
        dark ? const Color(0xff302010) : const Color(0xfffff7ed),
        dark ? const Color(0xfffcd34d) : const Color(0xffb45309),
      ),
      _ => (
        dark ? const Color(0xff2a2a2a) : const Color(0xfff3f3f3),
        ticketMuted(context),
      ),
    };
    return Container(
      padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 3),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(30),
      ),
      child: Text(
        status,
        style: TextStyle(color: fg, fontSize: 10, fontWeight: FontWeight.w700),
      ),
    );
  }
}

class TicketTabsBar extends StatelessWidget {
  const TicketTabsBar({
    required this.current,
    required this.onSelect,
    super.key,
  });
  final int current;
  final ValueChanged<int> onSelect;
  @override
  Widget build(BuildContext context) => Row(
    children: [
      for (final (i, name) in ticketTabs.indexed)
        Expanded(
          child: Semantics(
            button: true,
            selected: current == i,
            child: InkWell(
              onTap: () => onSelect(i),
              child: Container(
                padding: const EdgeInsets.symmetric(
                  vertical: 13,
                  horizontal: 2,
                ),
                decoration: BoxDecoration(
                  border: Border(
                    bottom: BorderSide(
                      width: 2.5,
                      color: current == i ? ticketRed : Colors.transparent,
                    ),
                  ),
                ),
                child: Text(
                  name,
                  textAlign: TextAlign.center,
                  style: TextStyle(
                    fontWeight: FontWeight.w700,
                    fontSize: 11,
                    color: current == i ? ticketRed : ticketMuted(context),
                  ),
                ),
              ),
            ),
          ),
        ),
    ],
  );
}

PreferredSizeWidget ticketListHeader(
  BuildContext context,
  int selected,
  ValueChanged<int> select,
) => AppBar(
  automaticallyImplyLeading: false,
  backgroundColor: ticketSurface(context),
  surfaceTintColor: Colors.transparent,
  elevation: 0,
  titleSpacing: 20,
  title: Row(
    children: [
      Expanded(
        child: Text(
          'My Tickets',
          style: TextStyle(
            fontSize: 22,
            fontWeight: FontWeight.w900,
            color: ticketInk(context),
          ),
        ),
      ),
      SizedBox(
        width: 65,
        height: 28,
        child: ticketDark(context)
            ? const ColorFiltered(
                colorFilter: ColorFilter.mode(Colors.white, BlendMode.srcIn),
                child: FajiBrandLockup(markSize: 23, fontSize: 17),
              )
            : const FajiBrandLockup(markSize: 23, fontSize: 17),
      ),
    ],
  ),
  leading: Navigator.canPop(context)
      ? IconButton(
          onPressed: () => Navigator.maybePop(context),
          tooltip: 'Back',
          icon: const Icon(Icons.arrow_back),
        )
      : null,
  bottom: PreferredSize(
    preferredSize: const Size.fromHeight(45),
    child: Padding(
      padding: const EdgeInsets.symmetric(horizontal: 20),
      child: TicketTabsBar(current: selected, onSelect: select),
    ),
  ),
);

class TicketListTile extends StatelessWidget {
  const TicketListTile({
    required this.title,
    required this.venue,
    required this.date,
    required this.status,
    required this.amount,
    required this.action,
    required this.onOpen,
    this.imageAsset,
    this.icon = Icons.confirmation_number_outlined,
    this.onCancel,
    this.itemsPreview = const [],
    super.key,
  });
  final String title, venue, date, status, amount, action;
  final String? imageAsset;
  final IconData icon;
  final VoidCallback onOpen;
  final VoidCallback? onCancel;
  final List<String> itemsPreview;
  @override
  Widget build(BuildContext context) {
    final image = imageAsset;
    return Container(
      margin: const EdgeInsets.only(bottom: 12),
      decoration: BoxDecoration(
        color: ticketSurface(context),
        borderRadius: BorderRadius.circular(18),
        border: Border.all(color: ticketBorder(context)),
      ),
      clipBehavior: Clip.antiAlias,
      child: IntrinsicHeight(
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SizedBox(
              width: 88,
              child: image != null
                  ? Image.asset(
                      image,
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) => _fallback(context),
                    )
                  : _fallback(context),
            ),
            Expanded(
              child: Padding(
                padding: const EdgeInsets.all(12),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Expanded(
                          child: Text(
                            title,
                            style: TextStyle(
                              fontSize: 14,
                              fontWeight: FontWeight.w800,
                              color: ticketInk(context),
                            ),
                            maxLines: 2,
                            overflow: TextOverflow.ellipsis,
                          ),
                        ),
                        const SizedBox(width: 5),
                        TicketStatusChip(status),
                      ],
                    ),
                    if (venue.isNotEmpty)
                      Text(
                        venue,
                        maxLines: 2,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: ticketMuted(context),
                          fontSize: 11,
                        ),
                      ),
                    Text(
                      date,
                      style: TextStyle(
                        color: ticketMuted(context),
                        fontSize: 11,
                      ),
                      maxLines: 2,
                      overflow: TextOverflow.ellipsis,
                    ),
                    for (final item in itemsPreview.take(2))
                      Text(
                        item,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: TextStyle(
                          color: ticketMuted(context),
                          fontSize: 11,
                        ),
                      ),
                    if (itemsPreview.length > 2)
                      Text(
                        '+ ${itemsPreview.length - 2} more',
                        style: TextStyle(
                          color: ticketMuted(context),
                          fontSize: 10,
                        ),
                      ),
                    const SizedBox(height: 6),
                    Wrap(
                      spacing: 3,
                      runSpacing: 2,
                      alignment: WrapAlignment.spaceBetween,
                      crossAxisAlignment: WrapCrossAlignment.center,
                      children: [
                        Text(
                          amount,
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w900,
                            color: ticketRed,
                          ),
                        ),
                        TextButton(
                          style: TextButton.styleFrom(
                            backgroundColor: ticketDark(context)
                                ? const Color(0xff2a1010)
                                : const Color(0xfffff0f0),
                            foregroundColor: ticketDark(context)
                                ? const Color(0xffffc2be)
                                : const Color(0xff922c27),
                            minimumSize: const Size(0, 44),
                            padding: const EdgeInsets.symmetric(horizontal: 8),
                            textStyle: const TextStyle(
                              fontFamily: 'Montserrat',
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                          onPressed: onOpen,
                          child: Text(
                            action,
                            style: const TextStyle(
                              fontFamily: 'Montserrat',
                              fontSize: 11,
                              fontWeight: FontWeight.w700,
                            ),
                          ),
                        ),
                        if (onCancel != null)
                          TextButton(
                            onPressed: onCancel,
                            style: TextButton.styleFrom(
                              minimumSize: const Size(0, 44),
                              padding: const EdgeInsets.symmetric(
                                horizontal: 5,
                              ),
                              foregroundColor: ticketMuted(context),
                              textStyle: const TextStyle(
                                fontFamily: 'Montserrat',
                                fontSize: 10,
                              ),
                            ),
                            child: const Text(
                              'Cancel',
                              style: TextStyle(
                                fontFamily: 'Montserrat',
                                fontSize: 10,
                              ),
                            ),
                          ),
                      ],
                    ),
                  ],
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }

  Widget _fallback(BuildContext context) => ColoredBox(
    color: ticketDark(context)
        ? const Color(0xff302020)
        : const Color(0xffffe9e8),
    child: Center(child: Icon(icon, size: 30, color: ticketRed)),
  );
}

class TicketHelpCard extends StatelessWidget {
  const TicketHelpCard({super.key});
  @override
  Widget build(BuildContext context) => Container(
    margin: const EdgeInsets.only(top: 8),
    padding: const EdgeInsets.all(14),
    decoration: BoxDecoration(
      borderRadius: BorderRadius.circular(14),
      color: ticketDark(context)
          ? const Color(0xff2a1515)
          : const Color(0xfffff2f1),
      border: Border.all(
        color: ticketDark(context)
            ? const Color(0xff4a2020)
            : const Color(0xfff3d5c8),
      ),
    ),
    child: Row(
      children: [
        const Expanded(
          child: Text(
            'Need help with a ticket or order?',
            style: TextStyle(fontSize: 12),
          ),
        ),
        const SizedBox(width: 8),
        FilledButton(
          onPressed: () =>
              Navigator.of(context).pushNamed(CustomerDestination.help),
          style: FilledButton.styleFrom(
            backgroundColor: ticketRed,
            foregroundColor: Colors.white,
            padding: const EdgeInsets.symmetric(horizontal: 12),
            minimumSize: const Size(0, 44),
          ),
          child: const Text(
            'Get Help',
            style: TextStyle(fontSize: 12, fontWeight: FontWeight.w700),
          ),
        ),
      ],
    ),
  );
}

class TicketEmpty extends StatelessWidget {
  const TicketEmpty({required this.title, super.key});
  final String title;
  @override
  Widget build(BuildContext context) => Center(
    child: Padding(
      padding: const EdgeInsets.symmetric(vertical: 54, horizontal: 12),
      child: Column(
        children: [
          const Icon(
            Icons.confirmation_number_outlined,
            color: ticketRed,
            size: 36,
          ),
          const SizedBox(height: 10),
          Text(
            title,
            style: TextStyle(
              fontSize: 15,
              fontWeight: FontWeight.w800,
              color: ticketInk(context),
            ),
          ),
          const SizedBox(height: 5),
          Text(
            'Your bookings and orders will appear here',
            textAlign: TextAlign.center,
            style: TextStyle(fontSize: 13, color: ticketMuted(context)),
          ),
        ],
      ),
    ),
  );
}

class TicketBottomNav extends StatelessWidget {
  const TicketBottomNav({super.key});
  @override
  Widget build(BuildContext context) => SafeArea(
    top: false,
    child: Center(
      heightFactor: 1,
      child: Container(
        constraints: const BoxConstraints(maxWidth: 380),
        margin: const EdgeInsets.fromLTRB(24, 6, 24, 16),
        padding: const EdgeInsets.symmetric(horizontal: 6, vertical: 8),
        decoration: BoxDecoration(
          color: ticketSurface(context),
          borderRadius: BorderRadius.circular(30),
          boxShadow: [
            BoxShadow(
              color: Colors.black.withValues(alpha: .12),
              blurRadius: 20,
              offset: const Offset(0, 7),
            ),
          ],
          border: Border.all(color: ticketBorder(context)),
        ),
        child: Row(
          children: [
            for (final (label, icon, route) in const [
              ('Home', Icons.home_outlined, CustomerDestination.home),
              ('Wishlist', Icons.favorite_border, CustomerDestination.wishlist),
              (
                'Bookings',
                Icons.confirmation_number_outlined,
                CustomerDestination.myTickets,
              ),
              ('Profile', Icons.person_outline, CustomerDestination.profile),
            ])
              Expanded(
                child: InkWell(
                  borderRadius: BorderRadius.circular(16),
                  onTap: route == CustomerDestination.myTickets
                      ? null
                      : () => Navigator.of(context).pushNamed(route),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Icon(
                        icon,
                        size: 24,
                        color: route == CustomerDestination.myTickets
                            ? ticketRed
                            : ticketMuted(context),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        label,
                        style: TextStyle(
                          fontSize: 10,
                          color: route == CustomerDestination.myTickets
                              ? ticketRed
                              : ticketMuted(context),
                          fontWeight: route == CustomerDestination.myTickets
                              ? FontWeight.w700
                              : FontWeight.w400,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
          ],
        ),
      ),
    ),
  );
}

Widget ticketDocumentBand(BuildContext context, String label) => ColoredBox(
  color: ticketRed,
  child: Padding(
    padding: const EdgeInsets.symmetric(horizontal: 20, vertical: 14),
    child: Row(
      children: [
        const SizedBox(
          width: 76,
          height: 26,
          child: ColorFiltered(
            colorFilter: ColorFilter.mode(Colors.white, BlendMode.srcIn),
            child: FajiBrandLockup(markSize: 25, fontSize: 20),
          ),
        ),
        const Spacer(),
        Container(
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 5),
          decoration: BoxDecoration(
            color: const Color(0xff231918),
            borderRadius: BorderRadius.circular(20),
          ),
          child: Text(
            label,
            style: const TextStyle(
              fontSize: 12,
              fontWeight: FontWeight.w700,
              color: Colors.white,
            ),
          ),
        ),
      ],
    ),
  ),
);

class TicketPerforation extends StatelessWidget {
  const TicketPerforation({super.key});
  @override
  Widget build(BuildContext context) => SizedBox(
    height: 12,
    child: CustomPaint(
      painter: _TicketPerforationPainter(
        ticketBorder(context),
        ticketBg(context),
      ),
      size: Size.infinite,
    ),
  );
}

class _TicketPerforationPainter extends CustomPainter {
  _TicketPerforationPainter(this.line, this.background);
  final Color line, background;
  @override
  void paint(Canvas canvas, Size size) {
    final p = Paint()
      ..color = line
      ..strokeWidth = 1.5;
    for (double x = 0; x < size.width; x += 10) {
      canvas.drawLine(
        Offset(x, size.height / 2),
        Offset(x + 5, size.height / 2),
        p,
      );
    }
    canvas.drawCircle(
      Offset(0, size.height / 2),
      9,
      Paint()..color = background,
    );
    canvas.drawCircle(
      Offset(size.width, size.height / 2),
      9,
      Paint()..color = background,
    );
  }

  @override
  bool shouldRepaint(covariant _TicketPerforationPainter oldDelegate) =>
      oldDelegate.line != line || oldDelegate.background != background;
}

Widget ticketDocumentTabs(
  BuildContext context,
  bool receipt,
  ValueChanged<bool> onChange,
) => Container(
  padding: const EdgeInsets.all(4),
  decoration: BoxDecoration(
    border: Border.all(color: ticketBorder(context)),
    borderRadius: BorderRadius.circular(16),
  ),
  child: Row(
    children: [
      for (final (name, value) in const [('Ticket', false), ('Receipt', true)])
        Expanded(
          child: InkWell(
            onTap: () => onChange(value),
            borderRadius: BorderRadius.circular(12),
            child: Container(
              height: 44,
              alignment: Alignment.center,
              decoration: BoxDecoration(
                color: value == receipt
                    ? ticketSurface(context)
                    : Colors.transparent,
                borderRadius: BorderRadius.circular(12),
                border: Border(
                  bottom: BorderSide(
                    color: value == receipt ? ticketRed : Colors.transparent,
                    width: 2,
                  ),
                ),
              ),
              child: Text(
                name,
                style: TextStyle(
                  fontWeight: FontWeight.w700,
                  color: ticketInk(context),
                ),
              ),
            ),
          ),
        ),
    ],
  ),
);

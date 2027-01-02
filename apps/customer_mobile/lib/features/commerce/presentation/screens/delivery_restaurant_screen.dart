import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter/services.dart';

import '../../../../core/theme/faji_typography.dart';
import '../../../auth/presentation/customer_auth_navigation.dart';
import '../../../home/data/development_discovery_placeholders.dart';
import '../../data/customer_demo_commerce_state.dart';
import '../../../wishlist/data/repositories/wishlist_repository.dart';
import '../../../wishlist/data/models/wishlist_item.dart';

class DeliveryRestaurantScreen extends StatefulWidget {
  const DeliveryRestaurantScreen({
    required this.destination,
    this.demoConfiguration = DiscoveryDemoConfiguration.development,
    required this.onOpenCart,
    super.key,
  });

  final CustomerVenueDestination destination;
  final DiscoveryDemoConfiguration demoConfiguration;
  final VoidCallback onOpenCart;

  @override
  State<DeliveryRestaurantScreen> createState() =>
      _DeliveryRestaurantScreenState();
}

class _DeliveryRestaurantScreenState extends State<DeliveryRestaurantScreen> {
  static const _red = Color(0xfffa3f38);
  static const _hero =
      'assets/home_images/photo-1513104890138-7c749659a591.jpg';
  String _category = 'All';
  String _search = '';
  bool _searchOpen = false;
  WishlistItem get _wishlistItem => WishlistItem(
    id: 'venue_${widget.destination.venueId}',
    sourceId: widget.destination.venueId,
    sourceType: WishlistSourceType.venue,
    businessId: widget.destination.businessId,
    title: 'Domino’s Pizza',
    imageUrl: _hero,
    category: 'Restaurant',
    location: 'Lagos',
    price: null,
    rating: 4.8,
    isPlaceholder: true,
    createdAt: DateTime.now(),
  );

  @override
  Widget build(BuildContext context) {
    if (!widget.destination.isValid ||
        !widget.destination.isPlaceholder ||
        !widget.demoConfiguration.isEnabled) {
      return const _DeliveryUnavailableScreen();
    }
    final state = CustomerDemoCommerceState.instance;
    final visible = CustomerDemoDeliveryMenu.items
        .where((item) {
          final categoryMatches =
              _category == 'All' || item.category == _category;
          final queryMatches =
              _search.trim().isEmpty ||
              item.name.toLowerCase().contains(_search.toLowerCase().trim());
          return categoryMatches && queryMatches;
        })
        .toList(growable: false);

    return Scaffold(
      backgroundColor: const Color(0xfff8f8f8),
      body: AnimatedBuilder(
        animation: state,
        builder: (context, _) => Stack(
          children: [
            Positioned.fill(
              child: SingleChildScrollView(
                padding: const EdgeInsets.only(bottom: 126),
                child: Center(
                  child: ConstrainedBox(
                    constraints: const BoxConstraints(maxWidth: 430),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.stretch,
                      children: [
                        AnimatedBuilder(
                          animation: WishlistRepository.instance,
                          builder: (context, _) => _DeliveryHero(
                            image: _hero,
                            saved: WishlistRepository.instance.isSaved(
                              widget.destination.venueId,
                            ),
                            onBack: () => Navigator.of(context).maybePop(),
                            onSaved: () => WishlistRepository.instance.toggle(
                              _wishlistItem,
                            ),
                            onSearch: () =>
                                setState(() => _searchOpen = !_searchOpen),
                            onShare: () => _showShareSheet(context),
                          ),
                        ),
                        Transform.translate(
                          offset: const Offset(0, -24),
                          child: ClipRRect(
                            borderRadius: const BorderRadius.vertical(
                              top: Radius.circular(28),
                            ),
                            child: Container(
                              decoration: const BoxDecoration(
                                color: Colors.white,
                                borderRadius: BorderRadius.vertical(
                                  top: Radius.circular(28),
                                ),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.stretch,
                                children: [
                                  Padding(
                                    padding: const EdgeInsets.fromLTRB(
                                      20,
                                      20,
                                      20,
                                      0,
                                    ),
                                    child: Text(
                                      "Domino's Pizza (Surulere)",
                                      style: const TextStyle(
                                        fontFamily:
                                            FajiTypography.headingFamily,
                                        color: Color(0xff1a1a1a),
                                        fontSize: 20,
                                        fontWeight: FontWeight.w900,
                                      ),
                                    ),
                                  ),
                                  const Padding(
                                    padding: EdgeInsets.fromLTRB(16, 4, 16, 14),
                                    child: Wrap(
                                      spacing: 6,
                                      runSpacing: 2,
                                      children: [
                                        Icon(
                                          Icons.verified_rounded,
                                          size: 14,
                                          color: _red,
                                        ),
                                        SizedBox(width: 5),
                                        Text(
                                          'Verified',
                                          style: TextStyle(
                                            color: _red,
                                            fontSize: 13,
                                            fontWeight: FontWeight.w600,
                                          ),
                                        ),
                                        SizedBox(width: 8),
                                        Text(
                                          '|',
                                          style: TextStyle(
                                            color: Color(0xffbbbbbb),
                                          ),
                                        ),
                                        SizedBox(width: 8),
                                        Text(
                                          'Open till 09:00 pm',
                                          style: TextStyle(
                                            color: Color(0xff888888),
                                            fontSize: 13,
                                          ),
                                        ),
                                      ],
                                    ),
                                  ),
                                  const Padding(
                                    padding: EdgeInsets.symmetric(
                                      horizontal: 20,
                                    ),
                                    child: _DeliveryStats(),
                                  ),
                                  Padding(
                                    padding: const EdgeInsets.fromLTRB(
                                      20,
                                      14,
                                      20,
                                      14,
                                    ),
                                    child: _ViewCartCard(
                                      count: state.itemCount,
                                      onTap: widget.onOpenCart,
                                    ),
                                  ),
                                  Padding(
                                    padding: const EdgeInsets.fromLTRB(
                                      20,
                                      0,
                                      20,
                                      18,
                                    ),
                                    child: _WeekendOffer(
                                      onTap: () {
                                        state.activateDeliveryOffer();
                                        widget.onOpenCart();
                                      },
                                    ),
                                  ),
                                  SizedBox(
                                    height: 48,
                                    child: ListView.separated(
                                      padding: const EdgeInsets.symmetric(
                                        horizontal: 20,
                                      ),
                                      scrollDirection: Axis.horizontal,
                                      itemCount: CustomerDemoDeliveryMenu
                                          .categories
                                          .length,
                                      separatorBuilder: (_, _) =>
                                          const SizedBox(width: 8),
                                      itemBuilder: (context, index) {
                                        final category =
                                            CustomerDemoDeliveryMenu
                                                .categories[index];
                                        final selected = category == _category;
                                        return ChoiceChip(
                                          key: ValueKey(
                                            'delivery-category-$category',
                                          ),
                                          label: Text(category),
                                          selected: selected,
                                          onSelected: (_) => setState(
                                            () => _category = category,
                                          ),
                                          selectedColor: _red,
                                          backgroundColor: Colors.white,
                                          side: BorderSide(
                                            color: selected
                                                ? _red
                                                : const Color(0xffeeeeee),
                                          ),
                                          labelStyle: TextStyle(
                                            color: selected
                                                ? Colors.white
                                                : const Color(0xff1a1a1a),
                                            fontSize: 13,
                                            fontWeight: FontWeight.w700,
                                          ),
                                          showCheckmark: false,
                                        );
                                      },
                                    ),
                                  ),
                                  const Divider(
                                    height: 1,
                                    color: Color(0xffeeeeee),
                                  ),
                                  if (_searchOpen)
                                    Padding(
                                      padding: const EdgeInsets.fromLTRB(
                                        20,
                                        12,
                                        20,
                                        0,
                                      ),
                                      child: TextField(
                                        key: const ValueKey(
                                          'delivery-menu-search',
                                        ),
                                        onChanged: (value) =>
                                            setState(() => _search = value),
                                        decoration: InputDecoration(
                                          hintText: 'Search the menu',
                                          prefixIcon: const Icon(Icons.search),
                                          suffixIcon: IconButton(
                                            onPressed: () => setState(() {
                                              _searchOpen = false;
                                              _search = '';
                                            }),
                                            icon: const Icon(Icons.close),
                                          ),
                                          border: OutlineInputBorder(
                                            borderRadius: BorderRadius.circular(
                                              16,
                                            ),
                                          ),
                                        ),
                                      ),
                                    ),
                                  Padding(
                                    padding: const EdgeInsets.fromLTRB(
                                      20,
                                      6,
                                      20,
                                      18,
                                    ),
                                    child: Column(
                                      children: [
                                        for (
                                          var i = 0;
                                          i < visible.length;
                                          i++
                                        ) ...[
                                          AnimatedBuilder(
                                            animation:
                                                WishlistRepository.instance,
                                            builder: (context, _) =>
                                                _MenuItemRow(
                                                  item: visible[i],
                                                  quantity: state.quantityFor(
                                                    visible[i].id,
                                                  ),
                                                  saved: WishlistRepository
                                                      .instance
                                                      .isSaved(visible[i].id),
                                                  onAdd: () => state.increment(
                                                    visible[i].id,
                                                  ),
                                                  onDecrease: () => state
                                                      .decrement(visible[i].id),
                                                  onToggleSaved: () =>
                                                      _toggleMenuSaved(
                                                        visible[i],
                                                      ),
                                                ),
                                          ),
                                          if (i < visible.length - 1)
                                            const Divider(
                                              height: 1,
                                              color: Color(0xffeeeeee),
                                            ),
                                        ],
                                        if (visible.isEmpty)
                                          const Padding(
                                            padding: EdgeInsets.all(32),
                                            child: Text(
                                              'No menu items match.',
                                              style: TextStyle(
                                                color: Color(0xff888888),
                                              ),
                                            ),
                                          ),
                                      ],
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
            ),
            if (state.itemCount > 0)
              Positioned(
                left: 0,
                right: 0,
                bottom: 0,
                child: _DeliveryStickyCart(
                  count: state.itemCount,
                  total: state.subtotalNaira,
                  onTap: widget.onOpenCart,
                ),
              ),
          ],
        ),
      ),
    );
  }

  void _showShareSheet(BuildContext context) {
    showModalBottomSheet<void>(
      context: context,
      showDragHandle: true,
      builder: (context) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.fromLTRB(20, 8, 20, 28),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              const Text(
                "Share Domino's Pizza",
                style: TextStyle(fontSize: 18, fontWeight: FontWeight.w800),
              ),
              const SizedBox(height: 8),
              const Text(
                'Share this restaurant with friends.',
                style: TextStyle(color: Color(0xff777777)),
              ),
              const SizedBox(height: 16),
              FilledButton.icon(
                onPressed: () async {
                  await Clipboard.setData(
                    const ClipboardData(
                      text: "Domino's Pizza (Surulere) · Lagos · Fajify design preview",
                    ),
                  );
                  if (!context.mounted) return;
                  Navigator.pop(context);
                },
                icon: const Icon(Icons.link),
                label: const Text('Copy restaurant details'),
              ),
            ],
          ),
        ),
      ),
    );
  }

  void _toggleMenuSaved(CustomerDemoMenuItem item) {
    unawaited(
      WishlistRepository.instance.toggle(
        WishlistItem(
          id: 'menu_${item.id}',
          sourceId: item.id,
          sourceType: WishlistSourceType.menuItem,
          businessId: widget.destination.businessId,
          branchId: widget.destination.venueId,
          title: item.name,
          imageUrl: item.imageAsset,
          category: item.category,
          location: 'Lagos',
          price: item.priceNaira,
          rating: double.tryParse(item.rating),
          isPlaceholder: true,
          createdAt: DateTime.now(),
        ),
      ),
    );
  }
}

class _DeliveryHero extends StatelessWidget {
  const _DeliveryHero({
    required this.image,
    required this.saved,
    required this.onBack,
    required this.onSaved,
    required this.onSearch,
    required this.onShare,
  });
  final String image;
  final bool saved;
  final VoidCallback onBack;
  final VoidCallback onSaved;
  final VoidCallback onSearch;
  final VoidCallback onShare;

  @override
  Widget build(BuildContext context) => SizedBox(
    height: 260,
    child: Stack(
      fit: StackFit.expand,
      children: [
        Image.asset(
          image,
          fit: BoxFit.cover,
          errorBuilder: (_, _, _) => const ColoredBox(color: Color(0xff32221d)),
        ),
        const DecoratedBox(
          decoration: BoxDecoration(
            gradient: LinearGradient(
              begin: Alignment.topCenter,
              end: Alignment.bottomCenter,
              colors: [Color(0x4d000000), Color(0x00000000), Color(0xb3000000)],
            ),
          ),
        ),
        Positioned(
          top: MediaQuery.paddingOf(context).top + 8,
          left: 20,
          right: 20,
          child: Row(
            children: [
              _HeroCircleButton(
                icon: Icons.arrow_back,
                tooltip: 'Back',
                onPressed: onBack,
              ),
              const Spacer(),
              _HeroCircleButton(
                icon: saved ? Icons.favorite : Icons.favorite_border,
                tooltip: saved ? 'Remove from wishlist' : 'Save restaurant',
                onPressed: onSaved,
                iconColor: saved
                    ? _DeliveryRestaurantScreenState._red
                    : Colors.white,
              ),
              const SizedBox(width: 8),
              _HeroCircleButton(
                icon: Icons.search,
                tooltip: 'Search menu',
                onPressed: onSearch,
              ),
              const SizedBox(width: 8),
              TextButton.icon(
                onPressed: onShare,
                style: TextButton.styleFrom(
                  backgroundColor: Colors.white.withValues(alpha: .22),
                  foregroundColor: Colors.white,
                  padding: const EdgeInsets.symmetric(horizontal: 12),
                ),
                icon: const Icon(Icons.share_outlined, size: 16),
                label: const Text('Share'),
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class _HeroCircleButton extends StatelessWidget {
  const _HeroCircleButton({
    required this.icon,
    required this.tooltip,
    required this.onPressed,
    this.iconColor = Colors.white,
  });
  final IconData icon;
  final String tooltip;
  final VoidCallback onPressed;
  final Color iconColor;
  @override
  Widget build(BuildContext context) => Material(
    color: Colors.white.withValues(alpha: .22),
    shape: const CircleBorder(),
    child: IconButton(
      tooltip: tooltip,
      onPressed: onPressed,
      icon: Icon(icon, color: iconColor, size: 20),
      constraints: const BoxConstraints.tightFor(width: 40, height: 40),
      padding: EdgeInsets.zero,
    ),
  );
}

class _DeliveryStats extends StatelessWidget {
  const _DeliveryStats();
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
    decoration: BoxDecoration(
      border: Border.all(color: const Color(0xffeeeeee)),
      borderRadius: BorderRadius.circular(16),
    ),
    child: const Row(
      children: [
        Expanded(
          child: _StatValue(
            icon: Icons.star_rounded,
            value: '4.8',
            caption: '(1.8k Reviews)',
            iconColor: Color(0xffffc107),
          ),
        ),
        _StatDivider(),
        Expanded(
          child: _StatValue(
            icon: Icons.schedule,
            value: '30-45min',
            caption: 'Preparation time',
          ),
        ),
        _StatDivider(),
        Expanded(
          child: _StatValue(
            icon: Icons.delivery_dining,
            value: '₦500',
            caption: 'Delivery',
          ),
        ),
      ],
    ),
  );
}

class _StatDivider extends StatelessWidget {
  const _StatDivider();
  @override
  Widget build(BuildContext context) => Container(
    width: 1,
    height: 32,
    color: const Color(0xffeeeeee),
    margin: const EdgeInsets.symmetric(horizontal: 7),
  );
}

class _StatValue extends StatelessWidget {
  const _StatValue({
    required this.icon,
    required this.value,
    required this.caption,
    this.iconColor = const Color(0xff888888),
  });
  final IconData icon;
  final String value;
  final String caption;
  final Color iconColor;
  @override
  Widget build(BuildContext context) => Column(
    children: [
      Row(
        mainAxisAlignment: MainAxisAlignment.center,
        children: [
          Icon(icon, size: 14, color: iconColor),
          const SizedBox(width: 3),
          Flexible(
            child: Text(
              value,
              maxLines: 1,
              overflow: TextOverflow.ellipsis,
              style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w800),
            ),
          ),
        ],
      ),
      const SizedBox(height: 3),
      Text(
        caption,
        maxLines: 1,
        overflow: TextOverflow.ellipsis,
        style: const TextStyle(color: Color(0xff888888), fontSize: 9),
      ),
    ],
  );
}

class _ViewCartCard extends StatelessWidget {
  const _ViewCartCard({required this.count, required this.onTap});
  final int count;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Material(
    color: _DeliveryRestaurantScreenState._red,
    borderRadius: BorderRadius.circular(16),
    child: InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(16),
      child: Padding(
        padding: const EdgeInsets.all(16),
        child: Row(
          children: [
            Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(
                color: Colors.white.withValues(alpha: .25),
                borderRadius: BorderRadius.circular(10),
              ),
              child: const Icon(
                Icons.shopping_bag_outlined,
                color: Colors.white,
              ),
            ),
            const SizedBox(width: 12),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'View Cart${count == 0 ? '' : ' ($count)'}',
                    style: const TextStyle(
                      color: Colors.white,
                      fontSize: 15,
                      fontWeight: FontWeight.w900,
                    ),
                  ),
                  const Text(
                    'Review your items and place your order',
                    style: TextStyle(color: Colors.white70, fontSize: 11),
                  ),
                ],
              ),
            ),
            const Icon(Icons.chevron_right, color: Colors.white),
          ],
        ),
      ),
    ),
  );
}

class _WeekendOffer extends StatelessWidget {
  const _WeekendOffer({required this.onTap});
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Container(
    padding: const EdgeInsets.all(12),
    decoration: BoxDecoration(
      color: const Color(0xfffff5f5),
      border: Border.all(color: const Color(0xffffd6d4)),
      borderRadius: BorderRadius.circular(14),
    ),
    child: Row(
      children: [
        Container(
          width: 36,
          height: 36,
          decoration: BoxDecoration(
            color: const Color(0xffffebe8),
            borderRadius: BorderRadius.circular(10),
          ),
          child: const Icon(
            Icons.redeem_outlined,
            color: Color(0xfffa3f38),
            size: 19,
          ),
        ),
        const SizedBox(width: 10),
        const Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                'Weekend Special',
                style: TextStyle(fontSize: 13, fontWeight: FontWeight.w800),
              ),
              Text(
                'Spend ₦15,000 and get FREE delivery',
                style: TextStyle(fontSize: 10, color: Color(0xff777777)),
              ),
            ],
          ),
        ),
        TextButton(
          onPressed: onTap,
          child: const Text(
            'Order Now',
            style: TextStyle(
              color: Color(0xfffa3f38),
              fontSize: 11,
              fontWeight: FontWeight.w800,
            ),
          ),
        ),
      ],
    ),
  );
}

class _MenuItemRow extends StatelessWidget {
  const _MenuItemRow({
    required this.item,
    required this.quantity,
    required this.saved,
    required this.onAdd,
    required this.onDecrease,
    required this.onToggleSaved,
  });
  final CustomerDemoMenuItem item;
  final int quantity;
  final bool saved;
  final VoidCallback onAdd;
  final VoidCallback onDecrease;
  final VoidCallback onToggleSaved;
  @override
  Widget build(BuildContext context) => Padding(
    padding: const EdgeInsets.symmetric(vertical: 14),
    child: Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        ClipRRect(
          borderRadius: BorderRadius.circular(14),
          child: SizedBox(
            width: 100,
            height: 80,
            child: item.imageAsset.isEmpty
                ? const ColoredBox(
                    color: Color(0xfff1ece9),
                    child: Icon(
                      Icons.bakery_dining_outlined,
                      color: Color(0xffaaaaaa),
                    ),
                  )
                : Image.asset(
                    item.imageAsset,
                    fit: BoxFit.cover,
                    errorBuilder: (_, _, _) => const ColoredBox(
                      color: Color(0xfff1ece9),
                      child: Icon(Icons.restaurant, color: Color(0xffaaaaaa)),
                    ),
                  ),
          ),
        ),
        const SizedBox(width: 14),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      item.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 13,
                        fontWeight: FontWeight.w900,
                      ),
                    ),
                  ),
                  IconButton(
                    key: ValueKey('delivery-menu-save-${item.id}'),
                    tooltip: saved
                        ? 'Remove saved menu item'
                        : 'Save menu item',
                    onPressed: onToggleSaved,
                    visualDensity: VisualDensity.compact,
                    constraints: const BoxConstraints.tightFor(
                      width: 32,
                      height: 32,
                    ),
                    padding: EdgeInsets.zero,
                    icon: Icon(
                      saved ? Icons.favorite : Icons.favorite_border,
                      color: saved
                          ? _DeliveryRestaurantScreenState._red
                          : const Color(0xff999999),
                      size: 18,
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 2),
              Text(
                item.description,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: const TextStyle(color: Color(0xff888888), fontSize: 11),
              ),
              const SizedBox(height: 3),
              Text(
                '✦ ${item.tag}',
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: TextStyle(
                  color: Color(item.tagColor),
                  fontSize: 10,
                  fontWeight: FontWeight.w700,
                ),
              ),
              const SizedBox(height: 6),
              Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          _money(item.priceNaira),
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w900,
                          ),
                        ),
                        Text(
                          '★ ${item.rating} (${item.reviewCount} Reviews)',
                          style: const TextStyle(
                            color: Color(0xff888888),
                            fontSize: 9,
                          ),
                        ),
                      ],
                    ),
                  ),
                  if (quantity == 0)
                    SizedBox(
                      width: 36,
                      height: 36,
                      child: OutlinedButton(
                        key: ValueKey('delivery-add-${item.id}'),
                        onPressed: onAdd,
                        style: OutlinedButton.styleFrom(
                          padding: EdgeInsets.zero,
                          side: const BorderSide(
                            color: Color(0xfffa3f38),
                            width: 2,
                          ),
                          shape: RoundedRectangleBorder(
                            borderRadius: BorderRadius.circular(9),
                          ),
                        ),
                        child: const Icon(
                          Icons.add,
                          color: Color(0xfffa3f38),
                          size: 18,
                        ),
                      ),
                    )
                  else
                    Container(
                      decoration: BoxDecoration(
                        border: Border.all(
                          color: const Color(0xfffa3f38),
                          width: 2,
                        ),
                        borderRadius: BorderRadius.circular(9),
                      ),
                      child: Row(
                        mainAxisSize: MainAxisSize.min,
                        children: [
                          IconButton(
                            key: ValueKey('delivery-dec-${item.id}'),
                            onPressed: onDecrease,
                            icon: const Icon(
                              Icons.remove,
                              color: Color(0xfffa3f38),
                              size: 16,
                            ),
                            constraints: const BoxConstraints.tightFor(
                              width: 28,
                              height: 32,
                            ),
                            padding: EdgeInsets.zero,
                          ),
                          SizedBox(
                            width: 20,
                            child: Text(
                              '$quantity',
                              textAlign: TextAlign.center,
                              style: const TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w800,
                              ),
                            ),
                          ),
                          IconButton(
                            key: ValueKey('delivery-inc-${item.id}'),
                            onPressed: onAdd,
                            icon: const Icon(
                              Icons.add,
                              color: Color(0xfffa3f38),
                              size: 16,
                            ),
                            constraints: const BoxConstraints.tightFor(
                              width: 28,
                              height: 32,
                            ),
                            padding: EdgeInsets.zero,
                          ),
                        ],
                      ),
                    ),
                ],
              ),
            ],
          ),
        ),
      ],
    ),
  );
}

class _DeliveryStickyCart extends StatelessWidget {
  const _DeliveryStickyCart({
    required this.count,
    required this.total,
    required this.onTap,
  });
  final int count;
  final int total;
  final VoidCallback onTap;
  @override
  Widget build(BuildContext context) => Container(
    constraints: const BoxConstraints(maxWidth: 430),
    padding: EdgeInsets.fromLTRB(
      20,
      12,
      20,
      12 + MediaQuery.paddingOf(context).bottom,
    ),
    decoration: const BoxDecoration(
      color: Colors.white,
      border: Border(top: BorderSide(color: Color(0xffeeeeee))),
    ),
    child: Row(
      children: [
        Stack(
          clipBehavior: Clip.none,
          children: [
            const Icon(
              Icons.shopping_bag_outlined,
              color: Color(0xfffa3f38),
              size: 27,
            ),
            Positioned(
              right: -5,
              top: -5,
              child: CircleAvatar(
                radius: 8,
                backgroundColor: const Color(0xfffa3f38),
                child: Text(
                  '$count',
                  style: const TextStyle(
                    color: Colors.white,
                    fontSize: 8,
                    fontWeight: FontWeight.w900,
                  ),
                ),
              ),
            ),
          ],
        ),
        const SizedBox(width: 10),
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(
                '$count items',
                style: const TextStyle(color: Color(0xff888888), fontSize: 10),
              ),
              Text(
                _money(total),
                style: const TextStyle(
                  fontSize: 14,
                  fontWeight: FontWeight.w900,
                ),
              ),
            ],
          ),
        ),
        FilledButton.icon(
          onPressed: onTap,
          style: FilledButton.styleFrom(
            backgroundColor: const Color(0xfffa3f38),
            padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 12),
            shape: const StadiumBorder(),
          ),
          icon: const Icon(Icons.shopping_bag_outlined, size: 16),
          label: const Text(
            'View Cart',
            style: TextStyle(fontWeight: FontWeight.w900),
          ),
        ),
      ],
    ),
  );
}

class _DeliveryUnavailableScreen extends StatelessWidget {
  const _DeliveryUnavailableScreen();
  @override
  Widget build(BuildContext context) => const Scaffold(
    body: Center(
      child: Padding(
        padding: EdgeInsets.all(24),
        child: Text(
          'This delivery menu is not available in the current app flow.',
          textAlign: TextAlign.center,
        ),
      ),
    ),
  );
}

String _money(int amount) =>
    '₦${amount.toString().replaceAllMapped(RegExp(r'\B(?=(\d{3})+(?!\d))'), (_) => ',')}';

import 'package:flutter/material.dart';

import '../../../core/theme/faji_colors.dart';
import '../../customer_app_services.dart';
import '../../auth/presentation/auth_scope.dart';

/// Account-owned review history from the existing Customer API. No fixture
/// reviews are generated or substituted for a failed live request.
class CustomerReviewsScreen extends StatefulWidget {
  const CustomerReviewsScreen({super.key});
  @override
  State<CustomerReviewsScreen> createState() => _CustomerReviewsScreenState();
}

class _CustomerReviewsScreenState extends State<CustomerReviewsScreen> {
  CustomerAppServices? _services;
  String? _subject;
  String? _openingSubject;
  int _generation = 0;
  List<Map<String, dynamic>> _reviews = [];
  int? _next;
  bool _loading = false;
  bool _failed = false;
  @override
  void didChangeDependencies() {
    super.didChangeDependencies();
    final services = CustomerServicesScope.maybeOf(context);
    final auth = context
        .dependOnInheritedWidgetOfExactType<AuthScope>()
        ?.notifier;
    final activeSubject = auth?.canAccessCustomer == true
        ? auth?.state.session?.subject
        : null;
    _openingSubject ??= activeSubject;
    if (activeSubject == null ||
        activeSubject != _openingSubject ||
        services?.subject != activeSubject) {
      ++_generation;
      _subject = null;
      _reviews = [];
      _loading = false;
      return;
    }
    if (services == _services && services?.subject == _subject) return;
    _services = services;
    _subject = services?.subject;
    _reviews = [];
    _next = null;
    _load();
  }

  Future<void> _load({bool more = false}) async {
    final subject = _subject;
    final services = _services;
    if (subject == null || services == null) return;
    final generation = ++_generation;
    setState(() {
      _loading = true;
      _failed = false;
    });
    try {
      final page = await services.api.get<Map<String, dynamic>>(
        ['customer', 'reviews'],
        queryParameters: {'limit': '20', 'offset': '${more ? _next ?? 0 : 0}'},
        decode: (value) => Map<String, dynamic>.from(value as Map),
      );
      if (!mounted ||
          generation != _generation ||
          services.subject != subject) {
        return;
      }
      final rows = (page['items'] as List)
          .whereType<Map>()
          .map((row) => Map<String, dynamic>.from(row))
          .toList();
      setState(() {
        _reviews = more ? [..._reviews, ...rows] : rows;
        _next = page['nextOffset'] as int?;
      });
    } catch (_) {
      if (mounted && generation == _generation && services.subject == subject) {
        setState(() => _failed = true);
      }
    } finally {
      if (mounted && generation == _generation && services.subject == subject) {
        setState(() => _loading = false);
      }
    }
  }

  @override
  Widget build(BuildContext context) => Scaffold(
    appBar: AppBar(
      title: const Text(
        'My Reviews',
        style: TextStyle(fontWeight: FontWeight.w800),
      ),
    ),
    body: _subject == null || _services?.subject != _subject
        ? const Center(child: Text('Sign in to view your reviews.'))
        : RefreshIndicator(
            onRefresh: () => _load(),
            child: ListView(
              padding: const EdgeInsets.all(20),
              children: [
                if (_loading && _reviews.isEmpty)
                  const Center(child: CircularProgressIndicator()),
                if (_failed) ...[
                  const Text('Could not load your reviews. Please retry.'),
                  TextButton(
                    onPressed: () => _load(),
                    child: const Text('Retry'),
                  ),
                ],
                if (!_loading && !_failed && _reviews.isEmpty)
                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: 60),
                    child: Column(
                      children: [
                        Icon(
                          Icons.rate_review_outlined,
                          color: FajiColors.primary,
                          size: 48,
                        ),
                        SizedBox(height: 14),
                        Text(
                          'No reviews yet',
                          style: TextStyle(
                            fontSize: 19,
                            fontWeight: FontWeight.w800,
                          ),
                        ),
                        SizedBox(height: 8),
                        Text(
                          'Reviews from your completed bookings and orders appear here.',
                          textAlign: TextAlign.center,
                        ),
                      ],
                    ),
                  ),
                for (final review in _reviews)
                  Padding(
                    padding: const EdgeInsets.only(bottom: 12),
                    child: Card(
                      child: Padding(
                        padding: const EdgeInsets.all(16),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.start,
                          children: [
                            Row(
                              children: [
                                const Icon(
                                  Icons.star_rounded,
                                  color: Color(0xFFFFC107),
                                ),
                                Text(
                                  '${review['rating'] ?? '—'} / 5',
                                  style: const TextStyle(
                                    fontWeight: FontWeight.w800,
                                  ),
                                ),
                                const Spacer(),
                                Text(
                                  review['withdrawn'] == true
                                      ? 'Withdrawn'
                                      : review['moderationStatus'] == 'hidden'
                                      ? 'Hidden'
                                      : 'Published',
                                ),
                              ],
                            ),
                            const SizedBox(height: 10),
                            Text(
                              review['body'] is String
                                  ? review['body'] as String
                                  : '',
                            ),
                            if (review['createdAt'] is String)
                              Text(
                                (review['createdAt'] as String)
                                    .split('T')
                                    .first,
                                style: const TextStyle(fontSize: 12),
                              ),
                          ],
                        ),
                      ),
                    ),
                  ),
                if (_next != null)
                  TextButton(
                    onPressed: _loading ? null : () => _load(more: true),
                    child: const Text('Load more'),
                  ),
              ],
            ),
          ),
  );
}

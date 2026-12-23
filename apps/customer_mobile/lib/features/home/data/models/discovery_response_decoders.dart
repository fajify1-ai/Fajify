import 'discovery_presentations.dart';

class DiscoveryResponseFormatException implements Exception {
  const DiscoveryResponseFormatException(this.path, this.expected);
  final String path;
  final String expected;

  @override
  String toString() => 'Invalid discovery response at $path ($expected).';
}

DiscoveryPage<T> decodeDiscoveryPage<T>(
  Object? value,
  T Function(Map<String, Object?>) decodeItem,
) {
  final json = _object(value, r'$');
  final items = _array(_required(json, 'items', r'$'), r'$.items')
      .asMap()
      .entries
      .map(
        (entry) => decodeItem(_object(entry.value, r'$.items[${entry.key}]')),
      )
      .toList(growable: false);
  final next = _required(json, 'nextOffset', r'$');
  if (next != null && (next is! int || next < 0)) {
    throw const DiscoveryResponseFormatException(
      r'$.nextOffset',
      'nullable non-negative integer',
    );
  }
  return DiscoveryPage(items: items, nextOffset: next as int?);
}

List<DiscoveryCategory> decodeCategories(Object? value) {
  final json = _object(value, r'$');
  return _array(_required(json, 'items', r'$'), r'$.items')
      .asMap()
      .entries
      .map((entry) {
        final path = r'$.items[${entry.key}]';
        final row = _object(entry.value, path);
        final id = _string(_required(row, 'id', path), '$path.id');
        final kind = offeringKindFromApi(id);
        if (kind == null) {
          throw DiscoveryResponseFormatException(
            '$path.id',
            'supported offering category',
          );
        }
        return DiscoveryCategory(
          id: kind,
          name: _string(_required(row, 'name', path), '$path.name'),
        );
      })
      .toList(growable: false);
}

VenueSummary decodeVenueSummary(
  Map<String, Object?> json, {
  Uri Function(String venueId)? resolveVenueCover,
}) {
  const path = r'$venue';
  final id = _string(_required(json, 'id', path), '$path.id');
  return VenueSummary(
    id: id,
    businessId: _string(
      _required(json, 'businessId', path),
      '$path.businessId',
    ),
    businessName: _string(
      _required(json, 'businessName', path),
      '$path.businessName',
    ),
    name: _string(_required(json, 'name', path), '$path.name'),
    address: _nullableString(_required(json, 'address', path), '$path.address'),
    timezone: _string(_required(json, 'timezone', path), '$path.timezone'),
    summary: _string(_required(json, 'summary', path), '$path.summary'),
    city: _string(_required(json, 'city', path), '$path.city'),
    publicPhone: _nullableString(
      _required(json, 'publicPhone', path),
      '$path.publicPhone',
    ),
    latitude: _nullableNumber(
      _required(json, 'latitude', path),
      '$path.latitude',
    ),
    longitude: _nullableNumber(
      _required(json, 'longitude', path),
      '$path.longitude',
    ),
    distanceKm: _nullableNumber(
      _required(json, 'distanceKm', path),
      '$path.distanceKm',
    ),
    rating: _string(_required(json, 'rating', path), '$path.rating'),
    reviewCount: _integer(
      _required(json, 'reviewCount', path),
      '$path.reviewCount',
    ),
    cover: _venueCover(json['cover'], id, resolveVenueCover),
  );
}

// The current backend returns either a venue-specific same-origin path or an
// approved public HTTPS URL. Invalid optional media must not hide the venue.
DiscoveryMedia? _venueCover(
  Object? value,
  String venueId,
  Uri Function(String venueId)? resolveVenueCover,
) {
  if (value is! Map || value['url'] is! String || value['alt'] is! String) {
    return null;
  }
  final url = value['url'] as String;
  final Uri? uri;
  if (url == '/api/v1/discovery/venues/$venueId/cover' &&
      RegExp(r'^[a-zA-Z0-9-]+$').hasMatch(venueId)) {
    uri = resolveVenueCover?.call(venueId);
  } else {
    uri = Uri.tryParse(url);
  }
  if (uri == null ||
      uri.scheme != 'https' ||
      uri.host.isEmpty ||
      uri.userInfo.isNotEmpty ||
      uri.hasFragment) {
    return null;
  }
  return DiscoveryMedia(
    id: 'venue-cover-$venueId',
    url: uri.toString(),
    alt: value['alt'] as String,
    position: 0,
  );
}

VenueDetail decodeVenueDetail(
  Object? value, {
  Uri Function(String venueId)? resolveVenueCover,
}) {
  final json = _object(value, r'$');
  final summary = decodeVenueSummary(json, resolveVenueCover: resolveVenueCover);
  final media = _array(_required(json, 'media', r'$'), r'$.media')
      .asMap()
      .entries
      .map(
        (entry) => _media(
          _object(entry.value, r'$.media[${entry.key}]'),
          r'$.media[${entry.key}]',
        ),
      )
      .toList(growable: false);
  final hours = _array(_required(json, 'hours', r'$'), r'$.hours')
      .asMap()
      .entries
      .map((entry) {
        final path = r'$.hours[${entry.key}]';
        final row = _object(entry.value, path);
        return VenueHours(
          weekday: _integer(_required(row, 'weekday', path), '$path.weekday'),
          opensMinute: _integer(
            _required(row, 'opensMinute', path),
            '$path.opensMinute',
          ),
          closesMinute: _integer(
            _required(row, 'closesMinute', path),
            '$path.closesMinute',
          ),
        );
      })
      .toList(growable: false);
  return VenueDetail(
    id: summary.id,
    businessId: summary.businessId,
    businessName: summary.businessName,
    name: summary.name,
    address: summary.address,
    timezone: summary.timezone,
    summary: summary.summary,
    city: summary.city,
    publicPhone: summary.publicPhone,
    latitude: summary.latitude,
    longitude: summary.longitude,
    distanceKm: summary.distanceKm,
    rating: summary.rating,
    reviewCount: summary.reviewCount,
    cover: summary.cover,
    media: media,
    hours: hours,
  );
}

VenueReview decodeVenueReview(Map<String, Object?> json) {
  const path = r'$review';
  return VenueReview(
    id: _string(_required(json, 'id', path), '$path.id'),
    rating: _integer(_required(json, 'rating', path), '$path.rating'),
    body: _string(_required(json, 'body', path), '$path.body'),
    createdAt: _dateTimeString(
      _required(json, 'createdAt', path),
      '$path.createdAt',
    ),
    author: _string(_required(json, 'author', path), '$path.author'),
  );
}

OfferingSummary decodeOfferingSummary(Map<String, Object?> json) {
  const path = r'$offering';
  final category = _string(_required(json, 'category', path), '$path.category');
  final kind = offeringKindFromApi(category);
  if (kind == null) {
    throw const DiscoveryResponseFormatException(
      '$path.category',
      'supported offering category',
    );
  }
  return OfferingSummary(
    id: _string(_required(json, 'id', path), '$path.id'),
    businessId: _string(
      _required(json, 'businessId', path),
      '$path.businessId',
    ),
    branchId: _string(_required(json, 'branchId', path), '$path.branchId'),
    businessName: _string(
      _required(json, 'businessName', path),
      '$path.businessName',
    ),
    branchName: _string(
      _required(json, 'branchName', path),
      '$path.branchName',
    ),
    address: _nullableString(_required(json, 'address', path), '$path.address'),
    name: _string(_required(json, 'name', path), '$path.name'),
    description: _nullableString(
      _required(json, 'description', path),
      '$path.description',
    ),
    kind: kind,
    priceMinor: _string(
      _required(json, 'priceMinor', path),
      '$path.priceMinor',
    ),
    currency: _string(_required(json, 'currency', path), '$path.currency'),
  );
}

OfferingDetail decodeOfferingDetail(Object? value) {
  final json = _object(value, r'$');
  final summary = decodeOfferingSummary(json);
  EventOfferingDetails? event;
  final rawEvent = _required(json, 'event', r'$');
  if (rawEvent != null) {
    final row = _object(rawEvent, r'$.event');
    final startsAt = _dateTimeString(
      _required(row, 'startsAt', r'$.event'),
      r'$.event.startsAt',
    );
    final endsAt = _dateTimeString(
      _required(row, 'endsAt', r'$.event'),
      r'$.event.endsAt',
    );
    event = EventOfferingDetails(
      startsAt: DateTime.parse(startsAt),
      endsAt: DateTime.parse(endsAt),
      maxGuests: _integer(
        _required(row, 'maxGuests', r'$.event'),
        r'$.event.maxGuests',
      ),
      startsAtRaw: startsAt,
      endsAtRaw: endsAt,
    );
  }
  PackageOfferingDetails? packageDetails;
  final rawPackage = _required(json, 'package', r'$');
  if (rawPackage != null) {
    packageDetails = _package(_object(rawPackage, r'$.package'));
  }
  final media = _array(_required(json, 'media', r'$'), r'$.media')
      .asMap()
      .entries
      .map(
        (entry) => _media(
          _object(entry.value, r'$.media[${entry.key}]'),
          r'$.media[${entry.key}]',
        ),
      )
      .toList(growable: false);
  return OfferingDetail(
    id: summary.id,
    businessId: summary.businessId,
    branchId: summary.branchId,
    businessName: summary.businessName,
    branchName: summary.branchName,
    address: summary.address,
    name: summary.name,
    description: summary.description,
    kind: summary.kind,
    priceMinor: summary.priceMinor,
    currency: summary.currency,
    media: media,
    event: event,
    package: packageDetails,
    customerReservationEnabled: _boolean(
      _required(json, 'customerReservationEnabled', r'$'),
      r'$.customerReservationEnabled',
    ),
    customerOrderEnabled: _boolean(
      _required(json, 'customerOrderEnabled', r'$'),
      r'$.customerOrderEnabled',
    ),
  );
}

OfferingAvailability decodeOfferingAvailability(Map<String, Object?> json) {
  const path = r'$slot';
  final startsAt = _dateTimeString(
    _required(json, 'startsAt', path),
    '$path.startsAt',
  );
  final endsAt = _dateTimeString(
    _required(json, 'endsAt', path),
    '$path.endsAt',
  );
  return OfferingAvailability(
    id: _string(_required(json, 'id', path), '$path.id'),
    catalogueId: _string(
      _required(json, 'catalogueId', path),
      '$path.catalogueId',
    ),
    startsAt: DateTime.parse(startsAt),
    endsAt: DateTime.parse(endsAt),
    startsAtRaw: startsAt,
    endsAtRaw: endsAt,
    remaining: _integer(_required(json, 'remaining', path), '$path.remaining'),
  );
}

EventAvailability decodeEventAvailability(Object? value) {
  final envelope = _object(value, r'$');
  final json = _object(_required(envelope, 'data', r'$'), r'$.data');
  final startsAt = _dateTimeString(
    _required(json, 'startsAt', r'$.data'),
    r'$.data.startsAt',
  );
  final endsAt = _dateTimeString(
    _required(json, 'endsAt', r'$.data'),
    r'$.data.endsAt',
  );
  return EventAvailability(
    capacity: _integer(
      _required(json, 'capacity', r'$.data'),
      r'$.data.capacity',
    ),
    issued: _integer(_required(json, 'issued', r'$.data'), r'$.data.issued'),
    held: _integer(_required(json, 'held', r'$.data'), r'$.data.held'),
    remaining: _integer(
      _required(json, 'remaining', r'$.data'),
      r'$.data.remaining',
    ),
    startsAt: DateTime.parse(startsAt),
    endsAt: DateTime.parse(endsAt),
    startsAtRaw: startsAt,
    endsAtRaw: endsAt,
  );
}

PackageOfferingDetails _package(Map<String, Object?> json) {
  final model = _string(
    _required(json, 'pricingModel', r'$.package'),
    r'$.package.pricingModel',
  );
  final pricingModel = switch (model) {
    'per_group' => PackagePricingModel.perGroup,
    'per_guest' => PackagePricingModel.perGuest,
    _ => throw const DiscoveryResponseFormatException(
      r'$.package.pricingModel',
      'supported pricing model',
    ),
  };
  final components =
      _array(
            _required(json, 'components', r'$.package'),
            r'$.package.components',
          )
          .asMap()
          .entries
          .map((entry) {
            final path = r'$.package.components[${entry.key}]';
            final row = _object(entry.value, path);
            return PackageComponent(
              catalogueId: _string(
                _required(row, 'catalogueId', path),
                '$path.catalogueId',
              ),
              name: _string(_required(row, 'name', path), '$path.name'),
              category: _string(
                _required(row, 'category', path),
                '$path.category',
              ),
              quantity: _integer(
                _required(row, 'quantity', path),
                '$path.quantity',
              ),
            );
          })
          .toList(growable: false);
  final addOns =
      _array(_required(json, 'addOns', r'$.package'), r'$.package.addOns')
          .asMap()
          .entries
          .map((entry) {
            final path = r'$.package.addOns[${entry.key}]';
            final row = _object(entry.value, path);
            return PackageAddon(
              catalogueId: _string(
                _required(row, 'catalogueId', path),
                '$path.catalogueId',
              ),
              name: _string(_required(row, 'name', path), '$path.name'),
              category: _string(
                _required(row, 'category', path),
                '$path.category',
              ),
              maxQuantity: _integer(
                _required(row, 'maxQuantity', path),
                '$path.maxQuantity',
              ),
              priceMinor: _string(
                _required(row, 'priceMinor', path),
                '$path.priceMinor',
              ),
              currency: _string(
                _required(row, 'currency', path),
                '$path.currency',
              ),
            );
          })
          .toList(growable: false);
  return PackageOfferingDetails(
    pricingModel: pricingModel,
    minGuests: _integer(
      _required(json, 'minGuests', r'$.package'),
      r'$.package.minGuests',
    ),
    maxGuests: _integer(
      _required(json, 'maxGuests', r'$.package'),
      r'$.package.maxGuests',
    ),
    components: components,
    addOns: addOns,
  );
}

DiscoveryMedia _media(Map<String, Object?> json, String path) => DiscoveryMedia(
  id: _string(_required(json, 'id', path), '$path.id'),
  url: _string(_required(json, 'url', path), '$path.url'),
  alt: _string(_required(json, 'alt', path), '$path.alt'),
  position: _integer(_required(json, 'position', path), '$path.position'),
);

Object? _required(Map<String, Object?> json, String key, String path) {
  if (!json.containsKey(key)) {
    throw DiscoveryResponseFormatException('$path.$key', 'required field');
  }
  return json[key];
}

Map<String, Object?> _object(Object? value, String path) {
  if (value is! Map) throw DiscoveryResponseFormatException(path, 'object');
  return value.map((key, value) {
    if (key is! String) {
      throw DiscoveryResponseFormatException(path, 'string-keyed object');
    }
    return MapEntry(key, value);
  });
}

List<Object?> _array(Object? value, String path) {
  if (value is! List) throw DiscoveryResponseFormatException(path, 'array');
  return value.cast<Object?>();
}

String _string(Object? value, String path) {
  if (value is! String) throw DiscoveryResponseFormatException(path, 'string');
  return value;
}

String? _nullableString(Object? value, String path) =>
    value == null ? null : _string(value, path);

double? _nullableNumber(Object? value, String path) {
  if (value == null) return null;
  if (value is! num || !value.isFinite) {
    throw DiscoveryResponseFormatException(path, 'finite nullable number');
  }
  return value.toDouble();
}

int _integer(Object? value, String path) {
  if (value is! int) throw DiscoveryResponseFormatException(path, 'integer');
  return value;
}

bool _boolean(Object? value, String path) {
  if (value is! bool) throw DiscoveryResponseFormatException(path, 'boolean');
  return value;
}

String _dateTimeString(Object? value, String path) {
  final text = _string(value, path);
  if (DateTime.tryParse(text) == null) {
    throw DiscoveryResponseFormatException(path, 'ISO date-time');
  }
  return text;
}

import 'package:flutter/material.dart';
import 'package:geolocator/geolocator.dart';
import 'package:google_maps_flutter/google_maps_flutter.dart';

import '../core/business_api.dart';
import '../shared/business_ui.dart';

class BusinessPlace {
  const BusinessPlace(
    this.address,
    this.city,
    this.area,
    this.latitude,
    this.longitude,
  );

  final String address;
  final String city;
  final String area;
  final num latitude;
  final num longitude;

  static BusinessPlace? parse(Object? value) {
    if (value is! Map) return null;
    final address = value['address'],
        city = value['city'],
        area = value['area'];
    final latitude = value['latitude'], longitude = value['longitude'];
    if (address is! String ||
        address.trim().isEmpty ||
        city is! String ||
        city.trim().isEmpty ||
        area is! String ||
        area.trim().isEmpty ||
        latitude is! num ||
        !latitude.isFinite ||
        latitude.abs() > 90 ||
        longitude is! num ||
        !longitude.isFinite ||
        longitude.abs() > 180) {
      return null;
    }
    return BusinessPlace(address, city, area, latitude, longitude);
  }

  Map<String, Object> toJson() => {
    'address': address,
    'city': city,
    'area': area,
    'landmark': '',
    'latitude': latitude,
    'longitude': longitude,
  };
}

class BusinessLocationPicker extends StatefulWidget {
  const BusinessLocationPicker({
    super.key,
    required this.api,
    required this.onConfirm,
    this.onPending,
    this.confirmedAddress,
    this.enabled = true,
  });

  final BusinessApiClient api;
  final ValueChanged<BusinessPlace> onConfirm;
  final ValueChanged<bool>? onPending;
  final String? confirmedAddress;
  final bool enabled;

  @override
  State<BusinessLocationPicker> createState() => _BusinessLocationPickerState();
}

class _BusinessLocationPickerState extends State<BusinessLocationPicker> {
  static const _mapsEnabled = bool.fromEnvironment('FAJI_NATIVE_MAP_ENABLED');
  String _query = '';
  String? _message;
  BusinessPlace? _selected;
  List<BusinessPlace> _results = [];
  bool _busy = false;

  Future<List<BusinessPlace>> _lookup(Map<String, Object> input) async {
    final result = await widget.api.post([
      'business',
      'onboarding',
      'location-search',
    ], input);
    if (result is! List) {
      throw const FormatException('Location search is unavailable.');
    }
    return result.map(BusinessPlace.parse).whereType<BusinessPlace>().toList();
  }

  Future<void> _find(Future<void> Function() action) async {
    if (_busy || !widget.enabled) return;
    setState(() {
      _busy = true;
      _message = null;
      _results = [];
    });
    try {
      await action();
    } on FormatException catch (error) {
      if (mounted) setState(() => _message = error.message);
    } catch (_) {
      if (mounted) {
        setState(
          () => _message =
              'The address lookup is unavailable. Try again or search nearby.',
        );
      }
    } finally {
      if (mounted) setState(() => _busy = false);
    }
  }

  Future<void> _search() => _find(() async {
    final results = await _lookup({'query': _query.trim()});
    if (!mounted) return;
    setState(() {
      _results = results;
      if (results.isEmpty) {
        _message = 'No address found. Try a business name, street or landmark.';
      }
    });
  });

  Future<void> _locate() => _find(() async {
    var permission = await Geolocator.checkPermission();
    if (permission == LocationPermission.denied) {
      permission = await Geolocator.requestPermission();
    }
    if (permission != LocationPermission.whileInUse &&
        permission != LocationPermission.always) {
      throw const FormatException(
        'Location access is unavailable. Search for your business instead.',
      );
    }
    final position = await Geolocator.getCurrentPosition(
      locationSettings: const LocationSettings(
        accuracy: LocationAccuracy.high,
        timeLimit: Duration(seconds: 12),
      ),
    );
    await _resolve(
      LatLng(position.latitude, position.longitude),
      approximate: position.accuracy > 100,
    );
  });

  Future<void> _resolve(LatLng point, {bool approximate = false}) async {
    final matches = await _lookup({
      'latitude': point.latitude,
      'longitude': point.longitude,
    });
    if (!mounted) return;
    if (matches.isEmpty) {
      setState(
        () => _message =
            'No address found at this pin. Try another point or search nearby.',
      );
      return;
    }
    final address = matches.first;
    _select(
      BusinessPlace(
        address.address,
        address.city,
        address.area,
        point.latitude,
        point.longitude,
      ),
    );
    if (approximate) {
      setState(
        () => _message =
            'Your device location is approximate. Check the address before confirming.',
      );
    }
  }

  void _select(BusinessPlace place) {
    setState(() {
      _selected = place;
      _results = [];
      _message = null;
    });
    widget.onPending?.call(true);
  }

  Future<void> _openMap() async {
    final selected = _selected;
    final point = await showDialog<LatLng>(
      context: context,
      builder: (_) => _BusinessPinDialog(
        initial: selected == null
            ? null
            : LatLng(
                selected.latitude.toDouble(),
                selected.longitude.toDouble(),
              ),
      ),
    );
    if (!mounted || point == null) return;
    await _find(() => _resolve(point));
  }

  @override
  Widget build(BuildContext context) => Panel(
    child: Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        Text(
          'Are you at your business location?',
          style: Theme.of(context).textTheme.titleMedium,
        ),
        const SizedBox(height: 8),
        const Text(
          'Use your current location if you’re there, or search for the venue.',
        ),
        const SizedBox(height: 12),
        FilledButton.icon(
          onPressed: _busy || !widget.enabled ? null : _locate,
          icon: const Icon(Icons.my_location),
          label: const Text('Use my current location'),
        ),
        if (_mapsEnabled)
          OutlinedButton.icon(
            onPressed: _busy || !widget.enabled ? null : _openMap,
            icon: const Icon(Icons.map_outlined),
            label: const Text('Open interactive map'),
          ),
        const SizedBox(height: 12),
        TextField(
          decoration: const InputDecoration(
            labelText: 'Find my business',
            hintText: 'Business name, address or landmark',
          ),
          textInputAction: TextInputAction.search,
          maxLength: 160,
          enabled: !_busy && widget.enabled,
          onChanged: (value) => setState(() {
            _query = value;
            _results = [];
          }),
          onSubmitted: (_) {
            if (_query.trim().length >= 3) _search();
          },
        ),
        OutlinedButton(
          onPressed: _busy || !widget.enabled || _query.trim().length < 3
              ? null
              : _search,
          child: const Text('Search'),
        ),
        if (_busy) const LinearProgressIndicator(),
        if (_message != null)
          Semantics(liveRegion: true, child: Text(_message!)),
        for (final place in _results)
          ListTile(
            leading: const Icon(Icons.location_on_outlined),
            title: Text(place.address),
            onTap: () => _select(place),
          ),
        if (_selected != null || (widget.confirmedAddress?.isNotEmpty ?? false))
          ListTile(
            leading: const Icon(Icons.place_outlined),
            title: Text(
              _selected == null ? 'Confirmed address' : 'Selected address',
            ),
            subtitle: Text(_selected?.address ?? widget.confirmedAddress!),
          ),
        if (_selected != null)
          FilledButton(
            onPressed: _busy || !widget.enabled
                ? null
                : () {
                    final place = _selected!;
                    setState(() => _selected = null);
                    widget.onPending?.call(false);
                    widget.onConfirm(place);
                  },
            child: const Text('Confirm business location'),
          ),
      ],
    ),
  );
}

class _BusinessPinDialog extends StatefulWidget {
  const _BusinessPinDialog({this.initial});
  final LatLng? initial;

  @override
  State<_BusinessPinDialog> createState() => _BusinessPinDialogState();
}

class _BusinessPinDialogState extends State<_BusinessPinDialog> {
  late LatLng? _pin = widget.initial;

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Place the business pin'),
    content: SizedBox(
      width: 480,
      height: 320,
      child: GoogleMap(
        initialCameraPosition: CameraPosition(
          target: widget.initial ?? const LatLng(9.08, 8.68),
          zoom: widget.initial == null ? 6 : 15,
        ),
        myLocationButtonEnabled: false,
        mapToolbarEnabled: false,
        onTap: (point) => setState(() => _pin = point),
        markers: {
          if (_pin != null)
            Marker(
              markerId: const MarkerId('business-entrance'),
              infoWindow: const InfoWindow(title: 'Business entrance'),
              position: _pin!,
              draggable: true,
              onDragEnd: (point) => setState(() => _pin = point),
            ),
        },
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cancel'),
      ),
      FilledButton(
        onPressed: _pin == null ? null : () => Navigator.pop(context, _pin),
        child: const Text('Use this pin'),
      ),
    ],
  );
}

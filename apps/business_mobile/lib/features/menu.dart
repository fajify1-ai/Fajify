import 'package_public_options.dart';
import 'catalogue_media.dart';
import '../shared/business_language.dart';
import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:go_router/go_router.dart';
import 'package:image_picker/image_picker.dart';

import '../core/business_api.dart';
import '../core/business_controller.dart';
import '../core/models.dart';
import '../shared/business_ui.dart';

const _maxMenuPhotoBytes = 5 * 1024 * 1024;

bool isSupportedMenuImage(String name, Uint8List bytes) {
  if (bytes.lengthInBytes > _maxMenuPhotoBytes) return false;
  final extension = name.toLowerCase().split('.').last;
  final isJpeg = extension == 'jpg' || extension == 'jpeg';
  final hasJpegSignature =
      bytes.length >= 3 &&
      bytes[0] == 0xff &&
      bytes[1] == 0xd8 &&
      bytes[2] == 0xff;
  const pngSignature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
  var hasPngSignature = bytes.length >= pngSignature.length;
  for (var index = 0; hasPngSignature && index < pngSignature.length; index++) {
    hasPngSignature = bytes[index] == pngSignature[index];
  }
  return (isJpeg && hasJpegSignature) ||
      (extension == 'png' && hasPngSignature);
}


class MenuThumbnail extends StatelessWidget {
  const MenuThumbnail({super.key, required this.item});
  final MenuItem item;
  @override
  Widget build(BuildContext context) {
    final fallback = Container(
      width: 54,
      height: 54,
      alignment: Alignment.center,
      decoration: BoxDecoration(
        color: brand.withValues(alpha: .1),
        borderRadius: BorderRadius.circular(12),
      ),
      child: Icon(
        item.category == 'Drinks'
            ? Icons.local_bar_outlined
            : item.category == 'Desserts'
            ? Icons.cake_outlined
            : Icons.restaurant_outlined,
        color: brand,
        semanticLabel: '${item.category} placeholder',
      ),
    );
    if (item.imageBytes case final bytes?) {
      return ClipRRect(
        borderRadius: BorderRadius.circular(12),
        child: Image.memory(
          bytes,
          width: 54,
          height: 54,
          fit: BoxFit.cover,
          errorBuilder: (_, error, stack) => fallback,
        ),
      );
    }
    return item.imageAsset == null
        ? fallback
        : ClipRRect(
            borderRadius: BorderRadius.circular(12),
            child: Image.asset(
              item.imageAsset!,
              width: 54,
              height: 54,
              fit: BoxFit.cover,
              errorBuilder: (_, error, stack) => fallback,
            ),
          );
  }
}

class MenuPage extends StatelessWidget {
  const MenuPage({super.key, required this.controller});
  final BusinessController controller;
  @override
  Widget build(BuildContext context) {
    final tokens = context.businessTokens;
    return SingleChildScrollView(
      physics: const AlwaysScrollableScrollPhysics(),
      key: const PageStorageKey('Menu'),
      padding: EdgeInsets.fromLTRB(
        MediaQuery.sizeOf(context).width < 360 ? 14 : 20,
        tokens.pageTopPadding,
        MediaQuery.sizeOf(context).width < 360 ? 14 : 20,
        tokens.pageBottomPadding,
      ),
      child: Align(
        alignment: Alignment.topCenter,
        child: ConstrainedBox(
          constraints: BoxConstraints(maxWidth: tokens.pageMaxWidth),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Semantics(
                header: true,
                child: Text(
                  context.businessText('Menu'),
                  style: Theme.of(context).textTheme.headlineMedium,
                ),
              ),
              const SizedBox(height: 4),
              Text(
                context.businessText('Manage menu items and pricing'),
                style: Theme.of(context).textTheme.bodySmall,
              ),
              const SizedBox(height: 18),
              Row(
                children: [
                  Expanded(
                    child: Semantics(
                      header: true,
                      child: Text(
                          context.businessText('{count} Menu items').replaceAll(
                            '{count}', '${controller.data.menu.length}'),
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                    ),
                  ),
                  if (controller.canManageBusiness)
                    SizedBox(
                      height: 36,
                      child: FilledButton.icon(
                        key: const ValueKey('add-menu'),
                        onPressed: () => _showAddMenuSheet(context, controller),
                        style: FilledButton.styleFrom(
                          backgroundColor: brand,
                          foregroundColor: Colors.white,
                          padding: const EdgeInsets.symmetric(horizontal: 14),
                          minimumSize: const Size(0, 36),
                          tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                          shape: const StadiumBorder(),
                        ),
                        icon: const Icon(Icons.add, size: 17),
                          label: Text(
                            context.businessText('Add Menu Item'),
                            style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w600,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
              const SizedBox(height: 10),
              if (controller.data.menu.isEmpty)
                emptyState(
                  controller.isSample
                    ? 'No menu items yet. Add a sample item to preview your catalogue.'
                    : 'No menu items yet.',
                ),
              ...controller.data.menu.map(
                (item) => Padding(
                  padding: const EdgeInsets.only(bottom: 8),
                  child: _MenuCard(item: item, controller: controller),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

void _showAddMenuSheet(BuildContext context, BusinessController controller) {
  showModalBottomSheet<void>(
    context: context,
    useRootNavigator: true,
    enableDrag: false,
    isScrollControlled: true,
    backgroundColor: Colors.transparent,
    builder: (_) => _AddMenuSheet(controller: controller),
  );
}

class _MenuCard extends StatelessWidget {
  const _MenuCard({required this.item, required this.controller});

  final MenuItem item;
  final BusinessController controller;

  @override
  Widget build(BuildContext context) => Material(
    color: context.businessTokens.surface,
    shape: RoundedRectangleBorder(
      borderRadius: BorderRadius.circular(18),
      side: BorderSide(color: context.businessTokens.border),
    ),
    clipBehavior: Clip.antiAlias,
    child: Padding(
      padding: const EdgeInsets.all(12),
      child: Row(
        children: [
          MenuThumbnail(item: item),
          const SizedBox(width: 10),
          Expanded(
            child: InkWell(
              onTap: () => context.go('/menu/${item.id}'),
              borderRadius: BorderRadius.circular(8),
              child: Padding(
                padding: const EdgeInsets.symmetric(vertical: 2),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      item.name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(
                        color: Theme.of(context).colorScheme.onSurface,
                        fontSize: 15,
                        fontWeight: FontWeight.w500,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      item.category,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: TextStyle(color: context.businessTokens.mutedText, fontSize: 11),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      money(item.amount, currency: item.currency),
                      style: const TextStyle(
                        color: brand,
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                      ),
                    ),
                  ],
                ),
              ),
            ),
          ),
          const SizedBox(width: 6),
          SizedBox(
            width: 54,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Semantics(
                  label: '${item.name} availability',
                  child: Transform.scale(
                    scale: .82,
                    child: Switch(
                      value: item.available,
                      onChanged:
                          controller.busy ||
                              !controller.canManageBusiness ||
                              (!item.available && !controller.canTransact)
                          ? null
                          : (value) async {
                              final ok = await controller.saveMenu(
                                item.withAvailability(value),
                              );
                              if (context.mounted) feedback(context, ok);
                            },
                      materialTapTargetSize: MaterialTapTargetSize.shrinkWrap,
                      activeTrackColor: brand,
                      activeThumbColor: Colors.white,
                      inactiveTrackColor: context.businessTokens.statTileSurface,
                      inactiveThumbColor: Colors.white,
                      trackOutlineColor: WidgetStateProperty.all(
                        Colors.transparent,
                      ),
                    ),
                  ),
                ),
                Text(
                  item.available ? 'Available' : 'Off',
                  style: TextStyle(
                    color: item.available ? good : muted,
                    fontSize: 10,
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
    ),
  );
}

class _AddMenuSheet extends StatefulWidget {
  const _AddMenuSheet({required this.controller});
  final BusinessController controller;

  @override
  State<_AddMenuSheet> createState() => _AddMenuSheetState();
}

class _AddMenuSheetState extends State<_AddMenuSheet> {
  final _formKey = GlobalKey<FormState>();
  final _name = TextEditingController();
  final _price = TextEditingController();
  late final List<String> _categories;
  String? _selectedCategory;
  Uint8List? _imageBytes;
  String? _submissionKey;
  (String, String, int, Uint8List?)? _previous;

  String _photoRequest(String category) {
    final draft = (_name.text.trim(), category, parsePrice(_price.text)!, _imageBytes);
    if (_previous != draft) {
      _previous = draft;
      _submissionKey = merchantRequestKey();
    }
    return _submissionKey!;
  }
  String? _imageName;
  bool _saving = false;

  bool get _isDemo => widget.controller.isSample;
  bool get _canSave =>
      !_saving &&
      !widget.controller.busy &&
      _name.text.trim().isNotEmpty &&
      _selectedCategory != null &&
      parsePrice(_price.text) != null;

  @override
  void initState() {
    super.initState();
    _categories = _isDemo
        ? {
            'Mains',
            'Starters',
            'Drinks',
            'Desserts',
            ...widget.controller.data.menu.map((item) => item.category),
          }.toList()
        : ['product', 'service', 'package', 'event'];
    _name.addListener(_refreshSaveState);
    _price.addListener(_refreshSaveState);
  }

  @override
  void dispose() {
    _name
      ..removeListener(_refreshSaveState)
      ..dispose();
    _price
      ..removeListener(_refreshSaveState)
      ..dispose();
    super.dispose();
  }

  void _refreshSaveState() {
    if (mounted) setState(() {});
  }

  Future<void> _close() async {
    if (_saving) return;
    final dirty = _name.text.isNotEmpty || _price.text.isNotEmpty ||
        _selectedCategory != null || _imageBytes != null;
    if (dirty && !await confirmDiscard(context)) return;
    if (mounted) Navigator.of(context).pop();
  }

  @override
  Widget build(BuildContext context) {
    final media = MediaQuery.of(context);
    final maxHeight =
        (media.size.height - media.viewInsets.bottom - media.padding.top - 8)
            .clamp(0.0, media.size.height * .92)
            .toDouble();
    return PopScope(
      canPop: false,
      onPopInvokedWithResult: (didPop, result) {
        if (!didPop) _close();
      },
      child: AnimatedPadding(
      duration: const Duration(milliseconds: 180),
      padding: EdgeInsets.only(bottom: media.viewInsets.bottom),
      child: ConstrainedBox(
        constraints: BoxConstraints(maxHeight: maxHeight),
        child: Material(
          color: context.businessTokens.surface,
          clipBehavior: Clip.antiAlias,
          shape: const RoundedRectangleBorder(
            borderRadius: BorderRadius.vertical(top: Radius.circular(24)),
          ),
          child: SingleChildScrollView(
            keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
            padding: EdgeInsets.fromLTRB(
              20,
              10,
              20,
              16 + (media.viewInsets.bottom == 0 ? media.padding.bottom : 0),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              mainAxisSize: MainAxisSize.min,
              children: [
                _sheetHeader(context),
                const SizedBox(height: 4),
                Text(
                  context.businessText('Add Menu Item'),
                  style: Theme.of(context).textTheme.titleLarge?.copyWith(
                    color: Theme.of(context).colorScheme.onSurface,
                    fontWeight: FontWeight.w700,
                  ),
                ),
                if (_isDemo) ...[
                  const SizedBox(height: 3),
                  Text(
                    'Demo only · changes stay on this device',
                    style: TextStyle(color: context.businessTokens.mutedText, fontSize: 11),
                  ),
                ],
                const SizedBox(height: 16),
                Form(
                  key: _formKey,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      _fieldLabel('ITEM PHOTO'),
                      const SizedBox(height: 7),
                      _photoUploadArea(),
                      const SizedBox(height: 14),
                      _fieldLabel('NAME'),
                      const SizedBox(height: 7),
                      TextFormField(
                          controller: _name,
                          textInputAction: TextInputAction.next,
                        maxLength: 80,
                        decoration: _inputDecoration(
                          hint: 'e.g. Grilled Snapper',
                        ).copyWith(counterText: ''),
                        style: TextStyle(color: Theme.of(context).colorScheme.onSurface),
                        textCapitalization: TextCapitalization.words,
                        validator: (value) =>
                            value == null || value.trim().isEmpty
                            ? context.businessText('Enter an item name')
                            : null,
                      ),
                      const SizedBox(height: 14),
                      Row(
                        children: [
                          Expanded(child: _fieldLabel('CATEGORY')),
                          if (_isDemo)
                            TextButton(
                              onPressed: _createCategory,
                              style: TextButton.styleFrom(
                                foregroundColor: brand,
                                padding: EdgeInsets.zero,
                                minimumSize: const Size(0, 28),
                                tapTargetSize: MaterialTapTargetSize.shrinkWrap,
                              ),
                              child: const Text(
                                '+ Create category',
                                style: TextStyle(fontSize: 12),
                              ),
                            ),
                        ],
                      ),
                      const SizedBox(height: 7),
                      DropdownButtonFormField<String>(
                        initialValue: _selectedCategory,
                        isExpanded: true,
                        dropdownColor: context.businessTokens.surface,
                          icon: Icon(
                          Icons.keyboard_arrow_down,
                          color: context.businessTokens.mutedText,
                          size: 20,
                        ),
                        style: TextStyle(
                          color: Theme.of(context).colorScheme.onSurface,
                          fontSize: 14,
                        ),
                        decoration: _inputDecoration(),
                          hint: Text(
                            context.businessText('Select a category'),
                          style: TextStyle(color: context.businessTokens.mutedText, fontSize: 14),
                        ),
                        items: _categories
                            .map(
                              (category) => DropdownMenuItem(
                                value: category,
                                child: Text(_isDemo ? category : context.businessText(category)),
                              ),
                            )
                            .toList(),
                        onChanged: (value) => setState(() {
                          _selectedCategory = value;
                        }),
                        validator: (value) =>
                              value == null ? context.businessText('Select a category') : null,
                      ),
                      const SizedBox(height: 14),
                      _fieldLabel('PRICE'),
                      const SizedBox(height: 7),
                      TextFormField(
                        controller: _price,
                        keyboardType: const TextInputType.numberWithOptions(
                          decimal: true,
                        ),
                        inputFormatters: [
                          FilteringTextInputFormatter.allow(RegExp(r'[0-9.]')),
                        ],
                        style: TextStyle(color: Theme.of(context).colorScheme.onSurface),
                        decoration: _inputDecoration(hint: '0').copyWith(
                          prefixIcon: Padding(
                            padding: const EdgeInsets.only(left: 14, right: 8),
                            child: Text(
                              '₦',
                              style: TextStyle(
                                color: Theme.of(context).colorScheme.onSurface,
                                fontSize: 16,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ),
                          prefixIconConstraints: const BoxConstraints(
                            minWidth: 0,
                            minHeight: 0,
                          ),
                        ),
                        validator: (value) => parsePrice(value ?? '') == null
                            ? context.businessText('Enter a positive price with up to two decimals')
                            : null,
                      ),
                      const SizedBox(height: 5),
                        Text(
                          context.businessText('Enter the customer-facing price in Nigerian Naira.'),
                        style: TextStyle(color: context.businessTokens.mutedText, fontSize: 11),
                      ),
                      const SizedBox(height: 20),
                      SizedBox(
                        height: 48,
                        child: FilledButton(
                          onPressed: _canSave ? _save : null,
                          style: FilledButton.styleFrom(
                            backgroundColor: brand,
                            disabledBackgroundColor: brand.withValues(alpha: .12),
                            foregroundColor: Colors.white,
                            disabledForegroundColor: context.businessTokens.mutedText,
                            shape: RoundedRectangleBorder(
                              borderRadius: BorderRadius.circular(14),
                            ),
                          ),
                            child: Text(
                              context.businessText('Save Item'),
                              style: const TextStyle(
                              fontWeight: FontWeight.w700,
                              fontSize: 15,
                            ),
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
      ),
    );
  }

  Widget _sheetHeader(BuildContext context) => SizedBox(
    height: 24,
    child: Stack(
      alignment: Alignment.topCenter,
      children: [
        Container(
          margin: const EdgeInsets.only(top: 2),
          width: 36,
          height: 4,
          decoration: BoxDecoration(
            color: Theme.of(context).colorScheme.onSurface.withValues(alpha: .3),
            borderRadius: BorderRadius.circular(4),
          ),
        ),
        Positioned(
          top: -10,
          right: -12,
          child: IconButton(
            tooltip: 'Close',
          onPressed: _saving ? null : _close,
          icon: Icon(Icons.close, color: context.businessTokens.mutedText, size: 20),
            constraints: const BoxConstraints.tightFor(width: 42, height: 42),
            padding: EdgeInsets.zero,
          ),
        ),
      ],
    ),
  );

  Widget _fieldLabel(String text) => Text(
    context.businessText(text),
    style: TextStyle(
      color: Theme.of(context).colorScheme.onSurface,
      fontSize: 11,
      fontWeight: FontWeight.w700,
      letterSpacing: .7,
    ),
  );

  InputDecoration _inputDecoration({String? hint}) => InputDecoration(
    hintText: hint,
    hintStyle: TextStyle(color: context.businessTokens.mutedText, fontSize: 14),
    filled: true,
    fillColor: context.businessTokens.statTileSurface,
    contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 13),
    border: OutlineInputBorder(
      borderRadius: BorderRadius.circular(12),
      borderSide: BorderSide.none,
    ),
    enabledBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(12),
      borderSide: BorderSide.none,
    ),
    focusedBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(12),
      borderSide: const BorderSide(color: brand, width: 1),
    ),
    errorBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(12),
      borderSide: const BorderSide(color: brand, width: 1),
    ),
    focusedErrorBorder: OutlineInputBorder(
      borderRadius: BorderRadius.circular(12),
      borderSide: const BorderSide(color: brand, width: 1),
    ),
  );

  Widget _photoUploadArea() {
    final hasPhoto = _imageBytes != null;
    return GestureDetector(
      onTap: _saving ? null : _pickPhoto,
      child: CustomPaint(
        foregroundPainter: _DashedRoundedBorderPainter(
          color: Theme.of(context).colorScheme.onSurface.withValues(alpha: .18),
        ),
        child: SizedBox(
          height: 132,
          width: double.infinity,
          child: ClipRRect(
            borderRadius: BorderRadius.circular(14),
            child: Stack(
              fit: StackFit.expand,
              children: [
                if (hasPhoto)
                  Image.memory(
                    _imageBytes!,
                    fit: BoxFit.cover,
                    errorBuilder: (_, error, stack) => _photoPlaceholder(),
                  )
                else
                  _photoPlaceholder(),
                if (hasPhoto)
                  Positioned(
                    top: 6,
                    right: 6,
                    child: IconButton.filled(
                      tooltip: 'Remove photo',
                      onPressed: () => setState(() {
                        _imageBytes = null;
                        _imageName = null;
                      }),
                      style: IconButton.styleFrom(
                        backgroundColor: Colors.black.withValues(alpha: .7),
                        foregroundColor: Colors.white,
                        minimumSize: const Size(32, 32),
                        padding: const EdgeInsets.all(6),
                      ),
                      icon: const Icon(Icons.delete_outline, size: 18),
                    ),
                  ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _photoPlaceholder() => Container(
    color: context.businessTokens.statTileSurface,
    alignment: Alignment.center,
    child: Column(
      mainAxisSize: MainAxisSize.min,
      children: [
        const Icon(Icons.image_outlined, color: brand, size: 28),
        const SizedBox(height: 5),
        Text(
          _imageName ??
                        context.businessText('Tap to upload photo'),
          style: const TextStyle(
            color: brand,
            fontSize: 13,
            fontWeight: FontWeight.w600,
          ),
        ),
        const SizedBox(height: 3),
        Text(
          _isDemo
              ? 'JPG, PNG — max 5MB'
              : 'JPG',
          style: TextStyle(color: context.businessTokens.mutedText, fontSize: 10),
        ),
      ],
    ),
  );

  Future<void> _pickPhoto() async {
    try {
      final file = await ImagePicker().pickImage(
        source: ImageSource.gallery,
        maxWidth: _isDemo ? null : 320,
        maxHeight: _isDemo ? null : 320,
        imageQuality: _isDemo ? null : 68,
      );
      if (file == null || !mounted) return;
      final bytes = await file.readAsBytes();
      if (!mounted) return;
      if (bytes.lengthInBytes > _maxMenuPhotoBytes) {
        _showMessage('Choose an image smaller than 5MB.');
        return;
      }
      if (!_isDemo && (!isSupportedMenuImage('photo.jpg', bytes) || bytes.length > 41982)) {
        _showMessage('Choose a smaller JPG photo.');
        return;
      }
      if (_isDemo && !isSupportedMenuImage(file.name, bytes)) {
        _showMessage('Choose a valid JPG or PNG image.');
        return;
      }
      setState(() {
        _imageBytes = bytes;
        _imageName = file.name;
      });
    } on PlatformException catch (error) {
      if (mounted) {
        _showMessage(error.message ?? 'Could not open the photo picker.');
      }
    } on Exception {
      if (mounted) _showMessage('Could not read the selected photo.');
    }
  }

  Future<void> _createCategory() async {
    final value = await showDialog<String>(
      context: context,
      builder: (_) => _CreateCategoryDialog(categories: _categories),
    );
    if (value == null || !mounted) return;
    setState(() {
      _categories.add(value);
      _selectedCategory = value;
    });
  }

  Future<void> _save() async {
    if (!_formKey.currentState!.validate() || _selectedCategory == null) {
      return;
    }
    if (_saving || widget.controller.busy) return;
    FocusScope.of(context).unfocus();
    setState(() => _saving = true);
    final category = _selectedCategory!;
    final item = MenuItem(
      widget.controller.nextMenuId(),
      _name.text.trim(),
      category,
      parsePrice(_price.text)!,
      available: true,
      imageBytes: _imageBytes,
      photoRequest: !_isDemo && _imageBytes != null ? _photoRequest(category) : null,
      kind: _isDemo ? 'product' : category,
      currency: 'NGN',
      active: true,
    );
    final saved = await widget.controller.saveMenu(item);
    if (!mounted) return;
    setState(() => _saving = false);
    feedback(context, saved);
    if (saved) {
      Navigator.of(context).pop();
    } else if (widget.controller.error case final message?) {
      _showMessage(message);
    }
  }

  void _showMessage(String message) {
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }
}

class _CreateCategoryDialog extends StatefulWidget {
  const _CreateCategoryDialog({required this.categories});
  final List<String> categories;

  @override
  State<_CreateCategoryDialog> createState() => _CreateCategoryDialogState();
}

class _CreateCategoryDialogState extends State<_CreateCategoryDialog> {
  final _name = TextEditingController();
  String? _error;

  @override
  void dispose() {
    _name.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    backgroundColor: context.businessTokens.surface,
    title: const Text('Create category'),
    content: TextField(
      key: const ValueKey('new-menu-category'),
      controller: _name,
      autofocus: true,
      textCapitalization: TextCapitalization.words,
      style: TextStyle(color: Theme.of(context).colorScheme.onSurface),
      decoration: InputDecoration(
        hintText: 'Category name',
        hintStyle: TextStyle(color: context.businessTokens.mutedText),
        errorText: _error,
        filled: true,
        fillColor: context.businessTokens.statTileSurface,
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: BorderSide.none,
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(12),
          borderSide: const BorderSide(color: brand),
        ),
      ),
      onChanged: (_) {
        if (_error != null) setState(() => _error = null);
      },
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.of(context).pop(),
        child: const Text('Cancel'),
      ),
      TextButton(
        onPressed: () {
          final category = _name.text.trim();
          if (category.isEmpty) {
            setState(() => _error = 'Enter a category name');
          } else if (widget.categories.any(
            (existing) => existing.toLowerCase() == category.toLowerCase(),
          )) {
            setState(() => _error = 'That category already exists');
          } else {
            Navigator.of(context).pop(category);
          }
        },
        child: const Text('Create'),
      ),
    ],
  );
}

class _DashedRoundedBorderPainter extends CustomPainter {
  const _DashedRoundedBorderPainter({required this.color});
  final Color color;

  @override
  void paint(Canvas canvas, Size size) {
    final rect = Offset.zero & size;
    final path = Path()
      ..addRRect(
        RRect.fromRectAndRadius(rect.deflate(.5), const Radius.circular(14)),
      );
    final paint = Paint()
      ..color = color
      ..style = PaintingStyle.stroke
      ..strokeWidth = 1;
    for (final metric in path.computeMetrics()) {
      var distance = 0.0;
      while (distance < metric.length) {
        final end = (distance + 5).clamp(0.0, metric.length).toDouble();
        canvas.drawPath(metric.extractPath(distance, end), paint);
        distance += 9;
      }
    }
  }

  @override
  bool shouldRepaint(_DashedRoundedBorderPainter oldDelegate) =>
      oldDelegate.color != color;
}

class MenuFormPage extends StatefulWidget {
  const MenuFormPage({super.key, required this.controller, this.id, this.initialKind});
  final BusinessController controller;
  final String? id;
  final String? initialKind;
  @override
  State<MenuFormPage> createState() => _MenuFormPageState();
}

class _MenuFormPageState extends State<MenuFormPage> {
  final form = GlobalKey<FormState>();
  final name = TextEditingController();
  final price = TextEditingController();
  String category = 'Mains';
  String kind = 'product';
  bool available = true;
  MenuItem? original;
  Uint8List? editedPhoto;
  bool photoChanged = false;
  bool picking = false;
  final requestKey = merchantRequestKey();

  Future<void> selectPhoto() async {
    if (picking) return;
    setState(() => picking = true);
    try {
      final file = await ImagePicker().pickImage(source: ImageSource.gallery,
        maxWidth: 320, maxHeight: 320, imageQuality: 68);
      if (file == null || !mounted) return;
      final bytes = await file.readAsBytes();
      if (!mounted) return;
      if (bytes.length > 41982 || !isSupportedMenuImage('photo.jpg', bytes)) {
        throw const FormatException();
      }
      editedPhoto = bytes;
      photoChanged = true;
    } on Exception {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(const SnackBar(content: Text('Choose a smaller JPEG photo.')));
      }
    } finally {
      if (mounted) setState(() => picking = false);
    }
  }
  late final (String, String, String, String, bool) initial;
  bool saved = false;
  bool hasDraft() => mounted && !saved && (photoChanged ||
      initial != (name.text, price.text, category, kind, available));

  @override
  void initState() {
    super.initState();
    available = widget.controller.canTransact;
    final draftKind = widget.initialKind;
    if (widget.id == null && draftKind != null &&
        const {'product', 'service', 'event', 'package'}.contains(draftKind)) {
      kind = draftKind;
    }
    final matches = widget.controller.data.menu.where((m) => m.id == widget.id);
    if (matches.isNotEmpty) {
      original = matches.first;
      editedPhoto = original!.imageBytes;
      name.text = original!.name;
      price.text = (original!.amount / 100).toStringAsFixed(2);
      category = original!.category;
      kind = original!.kind;
      available = original!.available;
    }
    initial = (name.text, price.text, category, kind, available);
    widget.controller.draftChecks.add(hasDraft);
  }

  @override
  void dispose() {
    widget.controller.draftChecks.remove(hasDraft);
    name.dispose();
    price.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) {
    if (widget.id != null && original == null) {
      return PageBody(
        title: 'Menu item not found',
        subtitle: widget.controller.isSample ? 'This sample item is unavailable.' : '',
        children: [
          TextButton(
            onPressed: () => context.go('/menu'),
            child: const Text('Back to menu'),
          ),
        ],
      );
    }
    return PageBody(
      title: widget.id == null
          ? (widget.controller.isSample
                ? 'Add sample item'
                : 'Add Menu Item')
          : (widget.controller.isSample
                ? 'Edit sample item'
                : 'Edit Menu Item'),
      subtitle: widget.controller.isSample
          ? 'Local demo preview · changes reset when you log out'
          : widget.controller.businessName,
      children: [
        Form(
          key: form,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              if (!widget.controller.isSample && widget.controller.canManageBusiness) ...[
                if (editedPhoto != null)
                  ClipRRect(borderRadius: BorderRadius.circular(14), child: Image.memory(
                    editedPhoto!, height: 155, fit: BoxFit.cover,
                    errorBuilder: (_, error, stack) => const Icon(Icons.broken_image_outlined))),
                Wrap(children: [
                  TextButton.icon(
                    onPressed: picking || widget.controller.busy ? null : selectPhoto,
                    icon: const Icon(Icons.photo_outlined),
                    label: Text(context.businessText(editedPhoto == null ? 'Add photo' : 'Replace photo'))),
                  if (editedPhoto != null)
                    TextButton(onPressed: picking || widget.controller.busy ? null : () => setState(() {
                      editedPhoto = null;
                      photoChanged = true;
                    }), child: Text(context.businessText('Remove photo'))),
                ]),
              ],
              TextFormField(
                controller: name,
                maxLength: 80,
                textInputAction: TextInputAction.next,
                decoration: InputDecoration(labelText: context.businessText('Name')),
                validator: (v) =>
                    v == null || v.trim().isEmpty ? context.businessText('Enter an item name') : null,
              ),
              const SizedBox(height: 16),
              TextFormField(
                controller: price,
                decoration: InputDecoration(
                  labelText: context.businessText('Price ({currency})').replaceAll('{currency}', original?.currency ?? 'NGN'),
                  hintText: '7000.00',
                ),
                keyboardType: const TextInputType.numberWithOptions(
                  decimal: true,
                ),
                validator: (v) => parsePrice(v ?? '') == null
                    ? context.businessText('Enter a positive price with up to two decimals')
                    : null,
              ),
              const SizedBox(height: 16),
              DropdownButtonFormField<String>(
                initialValue: widget.controller.isSample ? category : kind,
                isExpanded: true,
                decoration: InputDecoration(
                  labelText: widget.controller.isSample
                      ? 'Category'
                      : context.businessText('Type'),
                ),
                items:
                    (widget.controller.isSample
                            ? ['Mains', 'Starters', 'Drinks', 'Desserts']
                            : ['product', 'service', 'package', 'event'])
                    .map((s) => DropdownMenuItem(value: s, child: Text(widget.controller.isSample ? s : context.businessText(s))))
                        .toList(),
                onChanged: widget.id != null && !widget.controller.isSample
                    ? null
                    : (value) => setState(() {
                        if (widget.controller.isSample) {
                          category = value!;
                        } else {
                          kind = value!;
                        }
                      }),
              ),
              SwitchListTile(
                title: Text(context.businessText('Available to customers')),
                value: available,
                subtitle: widget.controller.canTransact
                    ? null
                    : const Text('Publishing requires business approval.'),
                onChanged: widget.controller.canTransact || available
                    ? (value) => setState(() => available = value)
                    : null,
              ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: widget.controller.busy
                    ? null
                    : () async {
                        if (picking || !form.currentState!.validate()) return;
                      FocusScope.of(context).unfocus();
                      final c = widget.controller;
                        final item = MenuItem(
                          widget.id ?? c.nextMenuId(),
                          name.text.trim(),
                          widget.controller.isSample ? category : kind,
                          parsePrice(price.text)!,
                          available: available,
                          imageAsset: original?.imageAsset,
                          imageBytes: editedPhoto,
                    description: original?.description,
                    photoRequest: photoChanged ? requestKey : null,
                          kind: widget.controller.isSample ? 'product' : kind,
                          currency: original?.currency ?? 'NGN',
                          active: original?.active ?? true,
                        );
                        final ok = await c.saveMenu(item);
                        if (context.mounted) {
                          feedback(context, ok);
                        if (ok) {
                          saved = true;
                          context.go('/menu');
                        }
                        }
                      },
                child: Text(
                  context.businessText(widget.controller.busy
                      ? 'Saving…'
                      : widget.controller.isSample
                      ? 'Save sample item'
                      : 'Save Item'),
                ),
              ),
              TextButton(
                onPressed: () => context.go('/menu'),
                child: Text(context.businessText('Cancel')),
              ),
            ],
          ),
        ),
        if (!widget.controller.isSample && widget.controller.canManageBusiness &&
            original != null &&
            (original!.kind == 'event' || original!.kind == 'package'))
          Panel(
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Text(
                  original!.kind == 'event'
                      ? 'Event configuration'
                      : 'Package components',
                  style: Theme.of(context).textTheme.titleMedium,
                ),
                const SizedBox(height: 8),
                Text(
                  original!.kind == 'event'
                      ? 'Set the event time window and maximum guest count.'
                      : 'Choose active same-branch catalogue items included in this package.',
                ),
                const SizedBox(height: 12),
                OutlinedButton.icon(
                  onPressed: widget.controller.busy
                      ? null
                      : original!.kind == 'event'
                      ? _configureEvent
                      : _configurePackage,
                  icon: const Icon(Icons.tune),
                  label: Text(
                    original!.kind == 'event'
                        ? 'Configure event'
                        : 'Configure components',
                  ),
                ),
                if (original!.kind == 'event' && widget.controller.canTransact)
                  OutlinedButton.icon(
                    onPressed: widget.controller.busy ? null : _configureTicketCapacity,
                    icon: const Icon(Icons.confirmation_number_outlined),
                    label: const Text('Set ticket capacity'),
                  ),
              ],
            ),
          ),
        if (!widget.controller.isSample && widget.controller.canManageBusiness &&
            widget.controller.selectedBranchId != null && original?.kind == 'package')
          PackagePublicOptions(itemId: original!.id, controller: widget.controller),
        if (!widget.controller.isSample && widget.controller.canManageBusiness &&
            widget.controller.selectedBranchId != null && original != null)
          ExpansionTile(
            title: const Text('Edit catalogue media'),
            children: [CatalogueMedia(controller: widget.controller, itemId: original!.id)],
          ),
      ],
    );
  }

  Future<void> _configureTicketCapacity() async {
    final controller = widget.controller;
    final scope = (controller.businessId, controller.selectedBranchId);
    final item = original!.id;
    final capacity = await showDialog<int>(
      context: context,
      builder: (_) => const _TicketCapacityDialog(),
    );
    if (capacity == null || !mounted ||
        scope != (controller.businessId, controller.selectedBranchId)) {
      return;
    }
    final saved = await controller.setTicketCapacity(item, capacity);
    if (!mounted) return;
    if (saved) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Ticket capacity saved.')),
      );
    } else {
      _showFormError(controller.error ?? 'Could not save ticket capacity.');
    }
  }

  Future<void> _configureEvent() async {
    final controller = widget.controller;
    MerchantEventConfig? current;
    try {
      current = await controller.loadEventConfig(original!.id);
    } on BusinessApiFailure catch (failure) {
      if (failure.statusCode != 404) {
        if (mounted) _showFormError(controller.error ?? failure.message);
        return;
      }
    } on Exception {
      if (mounted) {
        _showFormError(controller.error ?? 'Could not load event settings.');
      }
      return;
    }
    if (!mounted) return;
    final config = await showDialog<Map<String, Object?>>(
      context: context,
      builder: (context) => _EventConfigDialog(initial: current),
    );
    if (config == null || !mounted) return;
    final saved = await controller.configureEvent(original!.id, config);
    if (mounted) {
      if (saved) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Event configuration saved.')),
        );
      } else {
        _showFormError(
          controller.error ?? 'Could not save event configuration.',
        );
      }
    }
  }

  Future<void> _configurePackage() async {
    final controller = widget.controller;
    List<MerchantPackageComponent> current;
    try {
      current = await controller.loadPackageComponents(original!.id);
    } on Exception {
      if (mounted) {
        _showFormError(
          controller.error ?? 'Could not load package components.',
        );
      }
      return;
    }
    if (!mounted) return;
    final candidates = controller.data.menu
        .where(
          (item) =>
              item.id != original!.id && item.kind != 'package' && item.active,
        )
        .toList(growable: false);
    if (candidates.isEmpty) {
      _showFormError('Add an active non-package catalogue item first.');
      return;
    }
    final components = await showDialog<List<Map<String, Object>>>(
      context: context,
      builder: (context) =>
          _PackageConfigDialog(candidates: candidates, initial: current),
    );
    if (components == null || !mounted) return;
    final saved = await controller.savePackageComponents(
      original!.id,
      components,
    );
    if (mounted) {
      if (saved) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Package components saved.')),
        );
      } else {
        _showFormError(
          controller.error ?? 'Could not save package components.',
        );
      }
    }
  }

  void _showFormError(String message) {
    ScaffoldMessenger.of(
      context,
    ).showSnackBar(SnackBar(content: Text(message)));
  }
}

class _EventConfigDialog extends StatefulWidget {
  const _EventConfigDialog({required this.initial});

  final MerchantEventConfig? initial;

  @override
  State<_EventConfigDialog> createState() => _EventConfigDialogState();
}

class _EventConfigDialogState extends State<_EventConfigDialog> {
  final _formKey = GlobalKey<FormState>();
  late final _guests = TextEditingController(
    text: '${widget.initial?.maxGuests ?? 20}',
  );
  late DateTime _startsAt =
      widget.initial?.startsAt.toLocal() ??
      DateTime.now().add(const Duration(days: 1));
  late DateTime _endsAt =
      widget.initial?.endsAt.toLocal() ??
      DateTime.now().add(const Duration(days: 1, hours: 2));

  @override
  void dispose() {
    _guests.dispose();
    super.dispose();
  }

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Configure event'),
    content: Form(
      key: _formKey,
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          TextFormField(
            controller: _guests,
            keyboardType: TextInputType.number,
            decoration: const InputDecoration(labelText: 'Maximum guests'),
            validator: (value) {
              final parsed = int.tryParse(value ?? '');
              return parsed == null || parsed <= 0
                  ? 'Enter a positive guest limit.'
                  : null;
            },
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Starts'),
            subtitle: Text(_eventDateLabel(_startsAt)),
            onTap: () => _pick(true),
          ),
          ListTile(
            contentPadding: EdgeInsets.zero,
            title: const Text('Ends'),
            subtitle: Text(_eventDateLabel(_endsAt)),
            onTap: () => _pick(false),
          ),
          if (!_endsAt.isAfter(_startsAt))
            const Text(
              'End must be after start.',
              style: TextStyle(color: Colors.red),
            ),
        ],
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cancel'),
      ),
      FilledButton(
        onPressed: () {
          if (!_formKey.currentState!.validate() ||
              !_endsAt.isAfter(_startsAt)) {
            return;
          }
          Navigator.pop(context, {
            'startsAt': _startsAt.toUtc().toIso8601String(),
            'endsAt': _endsAt.toUtc().toIso8601String(),
            'maxGuests': int.parse(_guests.text),
          });
        },
        child: const Text('Save'),
      ),
    ],
  );

  Future<void> _pick(bool start) async {
    final selected = start ? _startsAt : _endsAt;
    final date = await showDatePicker(
      context: context,
      initialDate: selected,
      firstDate: DateTime.now(),
      lastDate: DateTime.now().add(const Duration(days: 365 * 5)),
    );
    if (!mounted || date == null) return;
    final time = await showTimePicker(
      context: context,
      initialTime: TimeOfDay.fromDateTime(selected),
    );
    if (!mounted || time == null) return;
    final value = DateTime(
      date.year,
      date.month,
      date.day,
      time.hour,
      time.minute,
    );
    setState(() {
      if (start) {
        _startsAt = value;
      } else {
        _endsAt = value;
      }
    });
  }
}

class _PackageConfigDialog extends StatefulWidget {
  const _PackageConfigDialog({required this.candidates, required this.initial});

  final List<MenuItem> candidates;
  final List<MerchantPackageComponent> initial;

  @override
  State<_PackageConfigDialog> createState() => _PackageConfigDialogState();
}

class _PackageConfigDialogState extends State<_PackageConfigDialog> {
  late final List<_PackageLineInput> _lines = [
    for (final item in widget.initial)
      if (widget.candidates.any(
        (candidate) => candidate.id == item.catalogueId,
      ))
        _PackageLineInput(item.catalogueId, item.quantity),
  ];

  @override
  Widget build(BuildContext context) => AlertDialog(
    title: const Text('Package components'),
    content: SizedBox(
      width: 440,
      child: SingleChildScrollView(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            if (_lines.isEmpty)
              const Text('Add at least one active same-branch item.'),
            for (var index = 0; index < _lines.length; index++)
              Row(
                children: [
                  Expanded(
                    child: DropdownButton<String>(
                      isExpanded: true,
                      value: _lines[index].catalogueId,
                      items: [
                        for (final candidate in widget.candidates)
                          DropdownMenuItem(
                            value: candidate.id,
                            child: Text(
                              candidate.name,
                              overflow: TextOverflow.ellipsis,
                            ),
                          ),
                      ],
                      onChanged: (value) {
                        if (value != null) {
                          setState(() => _lines[index].catalogueId = value);
                        }
                      },
                    ),
                  ),
                  SizedBox(
                    width: 72,
                    child: TextFormField(
                      initialValue: '${_lines[index].quantity}',
                      keyboardType: TextInputType.number,
                      decoration: const InputDecoration(labelText: 'Qty'),
                      onChanged: (value) {
                        _lines[index].quantity = int.tryParse(value) ?? 0;
                      },
                    ),
                  ),
                  IconButton(
                    tooltip: 'Remove component',
                    onPressed: () => setState(() => _lines.removeAt(index)),
                    icon: const Icon(Icons.remove_circle_outline),
                  ),
                ],
              ),
            TextButton.icon(
              onPressed: () {
                final selected = widget.candidates.firstWhere(
                  (candidate) =>
                      !_lines.any((line) => line.catalogueId == candidate.id),
                  orElse: () => widget.candidates.first,
                );
                if (_lines.length >= widget.candidates.length ||
                    _lines.any((line) => line.catalogueId == selected.id)) {
                  return;
                }
                setState(() => _lines.add(_PackageLineInput(selected.id, 1)));
              },
              icon: const Icon(Icons.add),
              label: const Text('Add component'),
            ),
          ],
        ),
      ),
    ),
    actions: [
      TextButton(
        onPressed: () => Navigator.pop(context),
        child: const Text('Cancel'),
      ),
      FilledButton(
        onPressed:
            _lines.isEmpty ||
                _lines.any((line) => line.quantity < 1) ||
                _lines.map((line) => line.catalogueId).toSet().length !=
                    _lines.length
            ? null
            : () => Navigator.pop(context, [
                for (final line in _lines)
                  <String, Object>{
                    'catalogueId': line.catalogueId,
                    'quantity': line.quantity,
                  },
              ]),
        child: const Text('Save'),
      ),
    ],
  );
}

class _PackageLineInput {
  _PackageLineInput(this.catalogueId, this.quantity);

  String catalogueId;
  int quantity;
}

String _eventDateLabel(DateTime value) =>
    '${value.year}-${value.month.toString().padLeft(2, '0')}-${value.day.toString().padLeft(2, '0')} '
    '${value.hour.toString().padLeft(2, '0')}:${value.minute.toString().padLeft(2, '0')}';

class _TicketCapacityDialog extends StatelessWidget {
  const _TicketCapacityDialog();

  @override
  Widget build(BuildContext context) {
    final form = GlobalKey<FormState>();
    int? capacity;
    return AlertDialog(
      scrollable: true,
      title: const Text('Ticket inventory'),
      content: Form(key: form, child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          const Text('Capacity cannot be lower than the tickets already held or issued.'),
          TextFormField(
            keyboardType: TextInputType.number,
            decoration: const InputDecoration(labelText: 'Ticket capacity'),
            validator: (value) {
              final n = int.tryParse(value ?? '');
              if (n == null || n < 1 || n > 1000000) return 'Enter 1–1,000,000';
              capacity = n;
              return null;
            },
          ),
        ],
      )),
      actions: [
        TextButton(onPressed: () => Navigator.pop(context), child: const Text('Cancel')),
        FilledButton(onPressed: () {
          if (form.currentState!.validate()) Navigator.pop(context, capacity);
        }, child: const Text('Save capacity')),
      ],
    );
  }
}

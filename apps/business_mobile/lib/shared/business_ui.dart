import 'business_language.dart';
import 'package:flutter/material.dart';

import '../core/business_controller.dart';
import '../core/models.dart';

// Business-local adapter until D2 publishes reviewed shared widget exports.
const brand = Color(0xFFFA3F38);
const canvas = Color(0xFF0F0F0F);
const surface = Color(0xFF1C1C1C);
const muted = Color(0xFF777477);
const good = Color(0xFF5CD58C);
const amber = Color(0xFFFFB341);
const availableLegendColor = brand;

const businessThemeMode = ThemeMode.dark;

/// Business assets are root assets in the standalone app and package assets
/// when rendered by the unified Customer host.
class EmbeddedBusinessAssets extends InheritedWidget {
  const EmbeddedBusinessAssets({super.key, required super.child});

  static String? packageOf(BuildContext context) =>
      context.dependOnInheritedWidgetOfExactType<EmbeddedBusinessAssets>() == null
      ? null
      : 'faji_business';

  @override
  bool updateShouldNotify(EmbeddedBusinessAssets oldWidget) => false;
}


@immutable
class BusinessUiTokens extends ThemeExtension<BusinessUiTokens> {
  const BusinessUiTokens({
    required this.background,
    required this.surface,
    required this.border,
    required this.mutedText,
    required this.success,
    required this.warning,
    required this.bookedDaySurface,
    required this.bookedDayBorder,
    required this.available,
    required this.fillingUp,
    required this.nearFull,
    required this.capacityTrack,
    required this.statTileSurface,
    required this.scanSurface,
    required this.scanBorder,
    required this.selectedSegmentSurface,
    required this.unselectedSegmentSurface,
    required this.navigationIndicator,
    required this.unreadDotColor,
    required this.spacing2,
    required this.spacing4,
    required this.spacing6,
    required this.spacing8,
    required this.spacing10,
    required this.spacing12,
    required this.spacing14,
    required this.spacing16,
    required this.spacing18,
    required this.spacing20,
    required this.spacing22,
    required this.spacing24,
    required this.spacing32,
    required this.radius10,
    required this.radius12,
    required this.radius14,
    required this.radius16,
    required this.radius20,
    required this.radius22,
    required this.statusPillRadius,
    required this.statusPillOpacity,
    required this.borderWidth,
    required this.pageHorizontalPadding,
    required this.pageTopPadding,
    required this.pageBottomPadding,
    required this.pageMaxWidth,
    required this.toolbarHeight,
    required this.toolbarTitleSpacing,
    required this.avatarSize,
    required this.actionButtonSize,
    required this.unreadDotSize,
    required this.businessStatusDotSize,
    required this.calendarAspectRatio,
    required this.calendarCellBorderWidth,
    required this.legendDotSize,
    required this.scanIconTileSize,
    required this.scanIconSize,
    required this.progressHeight,
    required this.statTileVerticalPadding,
  });

  final Color background;
  final Color surface;
  final Color border;
  final Color mutedText;
  final Color success;
  final Color warning;
  final Color bookedDaySurface;
  final Color bookedDayBorder;
  final Color available;
  final Color fillingUp;
  final Color nearFull;
  final Color capacityTrack;
  final Color statTileSurface;
  final Color scanSurface;
  final Color scanBorder;
  final Color selectedSegmentSurface;
  final Color unselectedSegmentSurface;
  final Color navigationIndicator;
  final Color unreadDotColor;
  final double spacing2;
  final double spacing4;
  final double spacing6;
  final double spacing8;
  final double spacing10;
  final double spacing12;
  final double spacing14;
  final double spacing16;
  final double spacing18;
  final double spacing20;
  final double spacing22;
  final double spacing24;
  final double spacing32;
  final double radius10;
  final double radius12;
  final double radius14;
  final double radius16;
  final double radius20;
  final double radius22;
  final double statusPillRadius;
  final double statusPillOpacity;
  final double borderWidth;
  final double pageHorizontalPadding;
  final double pageTopPadding;
  final double pageBottomPadding;
  final double pageMaxWidth;
  final double toolbarHeight;
  final double toolbarTitleSpacing;
  final double avatarSize;
  final double actionButtonSize;
  final double unreadDotSize;
  final double businessStatusDotSize;
  final double calendarAspectRatio;
  final double calendarCellBorderWidth;
  final double legendDotSize;
  final double scanIconTileSize;
  final double scanIconSize;
  final double progressHeight;
  final double statTileVerticalPadding;

  @override
  BusinessUiTokens copyWith({Color? background, Color? surface, Color? border, Color? mutedText, Color? success, Color? warning, Color? bookedDaySurface, Color? bookedDayBorder, Color? available, Color? fillingUp, Color? nearFull, Color? capacityTrack, Color? statTileSurface, Color? scanSurface, Color? scanBorder, Color? selectedSegmentSurface, Color? unselectedSegmentSurface, Color? navigationIndicator, Color? unreadDotColor}) => BusinessUiTokens(
    background: background ?? this.background,
    surface: surface ?? this.surface,
    border: border ?? this.border,
    mutedText: mutedText ?? this.mutedText,
    success: success ?? this.success,
    warning: warning ?? this.warning,
    bookedDaySurface: bookedDaySurface ?? this.bookedDaySurface,
    bookedDayBorder: bookedDayBorder ?? this.bookedDayBorder,
    available: available ?? this.available,
    fillingUp: fillingUp ?? this.fillingUp,
    nearFull: nearFull ?? this.nearFull,
    capacityTrack: capacityTrack ?? this.capacityTrack,
    statTileSurface: statTileSurface ?? this.statTileSurface,
    scanSurface: scanSurface ?? this.scanSurface,
    scanBorder: scanBorder ?? this.scanBorder,
    selectedSegmentSurface: selectedSegmentSurface ?? this.selectedSegmentSurface,
    unselectedSegmentSurface: unselectedSegmentSurface ?? this.unselectedSegmentSurface,
    navigationIndicator: navigationIndicator ?? this.navigationIndicator,
    unreadDotColor: unreadDotColor ?? this.unreadDotColor,
    spacing2: spacing2,
    spacing4: spacing4,
    spacing6: spacing6,
    spacing8: spacing8,
    spacing10: spacing10,
    spacing12: spacing12,
    spacing14: spacing14,
    spacing16: spacing16,
    spacing18: spacing18,
    spacing20: spacing20,
    spacing22: spacing22,
    spacing24: spacing24,
    spacing32: spacing32,
    radius10: radius10,
    radius12: radius12,
    radius14: radius14,
    radius16: radius16,
    radius20: radius20,
    radius22: radius22,
    statusPillRadius: statusPillRadius,
    statusPillOpacity: statusPillOpacity,
    borderWidth: borderWidth,
    pageHorizontalPadding: pageHorizontalPadding,
    pageTopPadding: pageTopPadding,
    pageBottomPadding: pageBottomPadding,
    pageMaxWidth: pageMaxWidth,
    toolbarHeight: toolbarHeight,
    toolbarTitleSpacing: toolbarTitleSpacing,
    avatarSize: avatarSize,
    actionButtonSize: actionButtonSize,
    unreadDotSize: unreadDotSize,
    businessStatusDotSize: businessStatusDotSize,
    calendarAspectRatio: calendarAspectRatio,
    calendarCellBorderWidth: calendarCellBorderWidth,
    legendDotSize: legendDotSize,
    scanIconTileSize: scanIconTileSize,
    scanIconSize: scanIconSize,
    progressHeight: progressHeight,
    statTileVerticalPadding: statTileVerticalPadding,
  );

  @override
  BusinessUiTokens lerp(covariant BusinessUiTokens? other, double t) {
    if (other == null) return this;
    return copyWith(
      background: Color.lerp(background, other.background, t),
      surface: Color.lerp(surface, other.surface, t),
      border: Color.lerp(border, other.border, t),
      mutedText: Color.lerp(mutedText, other.mutedText, t),
      success: Color.lerp(success, other.success, t),
      warning: Color.lerp(warning, other.warning, t),
      bookedDaySurface: Color.lerp(bookedDaySurface, other.bookedDaySurface, t),
      bookedDayBorder: Color.lerp(bookedDayBorder, other.bookedDayBorder, t),
      available: Color.lerp(available, other.available, t),
      fillingUp: Color.lerp(fillingUp, other.fillingUp, t),
      nearFull: Color.lerp(nearFull, other.nearFull, t),
      capacityTrack: Color.lerp(capacityTrack, other.capacityTrack, t),
      statTileSurface: Color.lerp(statTileSurface, other.statTileSurface, t),
      scanSurface: Color.lerp(scanSurface, other.scanSurface, t),
      scanBorder: Color.lerp(scanBorder, other.scanBorder, t),
      selectedSegmentSurface: Color.lerp(selectedSegmentSurface, other.selectedSegmentSurface, t),
      unselectedSegmentSurface: Color.lerp(unselectedSegmentSurface, other.unselectedSegmentSurface, t),
      navigationIndicator: Color.lerp(navigationIndicator, other.navigationIndicator, t),
      unreadDotColor: Color.lerp(unreadDotColor, other.unreadDotColor, t),
    );
  }
}

const lightBusinessUiTokens = BusinessUiTokens(
  background: Color(0xFFF8F8F8),
  surface: Colors.white,
  border: Color(0xFFE8E8E8),
  mutedText: Color(0xFF69666A),
  success: Color(0xFF10743C),
  warning: Color(0xFF895000),
  bookedDaySurface: Color(0xFFFFF0EF),
  bookedDayBorder: Color(0xFFF4D1CF),
  available: availableLegendColor,
  fillingUp: Color(0xFFF59E0B),
  nearFull: Color(0xFFFF706A),
  capacityTrack: Color(0xFFE8E8E8),
  statTileSurface: Color(0xFFF7F1F1),
  scanSurface: Color(0xFFFFF3F2),
  scanBorder: Color(0xFFF4C8C5),
  selectedSegmentSurface: Color(0xFFF7F1F1),
  unselectedSegmentSurface: Colors.white,
  navigationIndicator: Color(0x1FFA3F38),
  unreadDotColor: Color(0xFFE5484D),
  spacing2: 2,
  spacing4: 4,
  spacing6: 6,
  spacing8: 8,
  spacing10: 10,
  spacing12: 12,
  spacing14: 14,
  spacing16: 16,
  spacing18: 18,
  spacing20: 20,
  spacing22: 22,
  spacing24: 24,
  spacing32: 32,
  radius10: 10,
  radius12: 12,
  radius14: 14,
  radius16: 16,
  radius20: 20,
  radius22: 22,
  statusPillRadius: 30,
  statusPillOpacity: .10,
  borderWidth: 1,
  pageHorizontalPadding: 18,
  pageTopPadding: 22,
  pageBottomPadding: 32,
  pageMaxWidth: 920,
  toolbarHeight: 80,
  toolbarTitleSpacing: 16,
  avatarSize: 40,
  actionButtonSize: 40,
  unreadDotSize: 8,
  businessStatusDotSize: 6,
  calendarAspectRatio: .9,
  calendarCellBorderWidth: 1,
  legendDotSize: 6,
  scanIconTileSize: 40,
  scanIconSize: 18,
  progressHeight: 6,
  statTileVerticalPadding: 10,
);

const darkBusinessUiTokens = BusinessUiTokens(
  background: Color(0xFF0B0B0B),
  surface: Color(0xFF1A1A1A),
  border: Color(0xFF262626),
  mutedText: Color(0xFFA4A4A4),
  success: Color(0xFF22C55E),
  warning: Color(0xFFF59E0B),
  bookedDaySurface: Color(0xFF2A1C1B),
  bookedDayBorder: Color(0xFF4A2523),
  available: availableLegendColor,
  fillingUp: Color(0xFFF59E0B),
  nearFull: Color(0xFFFF706A),
  capacityTrack: Color(0xFF303030),
  statTileSurface: Color(0xFF141414),
  scanSurface: Color(0xFF211111),
  scanBorder: Color(0xFF4A2523),
  selectedSegmentSurface: Color(0xFF262626),
  unselectedSegmentSurface: Color(0xFF1A1A1A),
  navigationIndicator: Color(0x1FFA3F38),
  unreadDotColor: Color(0xFFE5484D),
  spacing2: 2,
  spacing4: 4,
  spacing6: 6,
  spacing8: 8,
  spacing10: 10,
  spacing12: 12,
  spacing14: 14,
  spacing16: 16,
  spacing18: 18,
  spacing20: 20,
  spacing22: 22,
  spacing24: 24,
  spacing32: 32,
  radius10: 10,
  radius12: 12,
  radius14: 14,
  radius16: 16,
  radius20: 20,
  radius22: 22,
  statusPillRadius: 30,
  statusPillOpacity: .10,
  borderWidth: 1,
  pageHorizontalPadding: 18,
  pageTopPadding: 22,
  pageBottomPadding: 32,
  pageMaxWidth: 920,
  toolbarHeight: 80,
  toolbarTitleSpacing: 16,
  avatarSize: 40,
  actionButtonSize: 40,
  unreadDotSize: 8,
  businessStatusDotSize: 6,
  calendarAspectRatio: .9,
  calendarCellBorderWidth: 1,
  legendDotSize: 6,
  scanIconTileSize: 40,
  scanIconSize: 18,
  progressHeight: 6,
  statTileVerticalPadding: 10,
);

extension BusinessUiTokenContext on BuildContext {
  BusinessUiTokens get businessTokens =>
      Theme.of(this).extension<BusinessUiTokens>() ??
      (Theme.of(this).brightness == Brightness.dark
      ? darkBusinessUiTokens
      : lightBusinessUiTokens);
}

ThemeData businessTheme({String? fontPackage, bool darkMode = false}) {
  final tokens = darkMode ? darkBusinessUiTokens : lightBusinessUiTokens;
  final brightness = darkMode ? Brightness.dark : Brightness.light;
  final background = tokens.background;
  final surfaceColor = tokens.surface;
  final ink = darkMode ? const Color(0xFFF0F0F0) : const Color(0xFF1A1A1A);
  final mutedColor = tokens.mutedText;
  final line = tokens.border;
  final subtleSurface = darkMode ? tokens.border : tokens.statTileSurface;
  final colorScheme =
      (darkMode
              ? ColorScheme.dark(
                  primary: brand,
                  surface: surfaceColor,
                  onPrimary: Colors.white,
                  onSurface: ink,
                  secondary: tokens.success,
                )
              : ColorScheme.light(
                  primary: brand,
                  surface: surfaceColor,
                  onPrimary: Colors.white,
                  onSurface: ink,
                  secondary: tokens.success,
                ))
          .copyWith(
            onSurfaceVariant: mutedColor,
            outline: line,
            surfaceContainerHighest: subtleSurface,
          );

  return ThemeData(
    useMaterial3: true,
    extensions: [tokens],
    fontFamily: fontPackage == null ? 'Montserrat' : 'packages/$fontPackage/Montserrat',
    fontFamilyFallback: [fontPackage == null ? 'Roboto' : 'packages/$fontPackage/Roboto'],
    progressIndicatorTheme: ProgressIndicatorThemeData(
      color: brand,
      linearTrackColor: line,
    ),
    brightness: brightness,
    scaffoldBackgroundColor: background,
    colorScheme: colorScheme,
    textTheme: TextTheme(
      headlineMedium: TextStyle(
        fontSize: 22,
        fontWeight: FontWeight.w500,
        letterSpacing: -.6,
        color: ink,
      ),
      titleLarge: TextStyle(
        fontSize: 18,
        fontWeight: FontWeight.w500,
        color: ink,
      ),
      titleMedium: TextStyle(
        fontSize: 16,
        fontWeight: FontWeight.w500,
        color: ink,
      ),
      titleSmall: TextStyle(
        fontSize: 14,
        fontWeight: FontWeight.w500,
        color: ink,
      ),
      labelLarge: TextStyle(
        fontSize: 14,
        fontWeight: FontWeight.w700,
        color: ink,
      ),
      labelMedium: TextStyle(
        fontSize: 12,
        fontWeight: FontWeight.w600,
        color: ink,
      ),
      labelSmall: TextStyle(
        fontSize: 10,
        fontWeight: FontWeight.w500,
        color: mutedColor,
      ),
      bodyMedium: TextStyle(fontSize: 14, height: 1.4, color: ink),
      bodySmall: TextStyle(fontSize: 12, color: mutedColor, height: 1.4),
    ),
    cardTheme: CardThemeData(
      color: surfaceColor, elevation: 0, margin: EdgeInsets.zero,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18),
          side: BorderSide(color: line)),
    ),
    dialogTheme: DialogThemeData(
      backgroundColor: surfaceColor,
      surfaceTintColor: Colors.transparent,
      shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(18)),
    ),
    bottomSheetTheme: BottomSheetThemeData(
      backgroundColor: surfaceColor, modalBackgroundColor: surfaceColor,
      surfaceTintColor: Colors.transparent,
      shape: const RoundedRectangleBorder(borderRadius: BorderRadius.vertical(top: Radius.circular(22))),
    ),
    appBarTheme: AppBarTheme(
      backgroundColor: surfaceColor,
      scrolledUnderElevation: 0,
      surfaceTintColor: Colors.transparent,
    ),
    inputDecorationTheme: InputDecorationTheme(
      filled: true,
      errorMaxLines: 4,
      fillColor: tokens.statTileSurface,
      border: OutlineInputBorder(
        borderRadius: BorderRadius.circular(tokens.radius14),
        borderSide: BorderSide(color: line),
      ),
      contentPadding: EdgeInsets.all(tokens.spacing16),
    ),
    filledButtonTheme: FilledButtonThemeData(
      style: FilledButton.styleFrom(
        minimumSize: Size(48, 48),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(tokens.radius14),
        ),
      ),
    ),
    outlinedButtonTheme: OutlinedButtonThemeData(
      style: OutlinedButton.styleFrom(
        minimumSize: const Size(48, 48),
        foregroundColor: ink,
        side: BorderSide(color: line),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(tokens.radius14),
        ),
      ),
    ),
    dividerTheme: DividerThemeData(color: line, thickness: 1),
    navigationRailTheme: NavigationRailThemeData(
      backgroundColor: surfaceColor,
      indicatorColor: brand.withValues(alpha: .12),
      selectedIconTheme: const IconThemeData(color: brand),
      selectedLabelTextStyle: const TextStyle(color: brand),
      unselectedIconTheme: IconThemeData(color: mutedColor),
    ),
    segmentedButtonTheme: SegmentedButtonThemeData(
      style: ButtonStyle(
        backgroundColor: WidgetStateProperty.resolveWith(
          (states) => states.contains(WidgetState.selected)
              ? subtleSurface
              : surfaceColor,
        ),
        foregroundColor: WidgetStatePropertyAll(ink),
      ),
    ),
    navigationBarTheme: NavigationBarThemeData(
      backgroundColor: surfaceColor,
      indicatorColor: tokens.navigationIndicator,
      indicatorShape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(tokens.radius12),
      ),
      labelTextStyle: WidgetStateProperty.resolveWith(
        (states) => TextStyle(
          fontSize: 11,
          color: states.contains(WidgetState.selected) ? brand : mutedColor,
        ),
      ),
    ),
  );
}

class Panel extends StatelessWidget {
  const Panel({
    super.key,
    required this.child,
    this.color,
    this.borderColor,
    this.padding,
  });
  final Widget child;
  final Color? color;
  final Color? borderColor;
  final EdgeInsets? padding;
  @override
  Widget build(BuildContext context) {
    final tokens = context.businessTokens;
    return Material(
      color: color ?? Theme.of(context).colorScheme.surface,
      clipBehavior: Clip.antiAlias,
      shape: RoundedRectangleBorder(
        borderRadius: BorderRadius.circular(18),
        side: BorderSide(
          color: borderColor ?? Theme.of(context).colorScheme.outline,
          width: tokens.borderWidth,
        ),
      ),
      child: Padding(
        padding: padding ?? EdgeInsets.all(tokens.spacing16),
        child: child,
      ),
    );
  }
}

class PageBody extends StatelessWidget {
  const PageBody({
    super.key,
    required this.title,
    required this.subtitle,
    required this.children,
    this.storageKey,
  });
  final String title;
  final String subtitle;
  final List<Widget> children;
  final String? storageKey;
  @override
  Widget build(BuildContext context) {
    final tokens = context.businessTokens;
    return SingleChildScrollView(
      keyboardDismissBehavior: ScrollViewKeyboardDismissBehavior.onDrag,
      physics: const AlwaysScrollableScrollPhysics(),
      key: PageStorageKey(storageKey ?? title),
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
                  context.businessText(title),
                  style: Theme.of(context).textTheme.headlineMedium,
                ),
              ),
              SizedBox(height: tokens.spacing4),
                Text(context.businessText(subtitle), style: Theme.of(context).textTheme.bodySmall),
              SizedBox(height: tokens.spacing22),
              ...children.expand(
                (child) => [child, SizedBox(height: tokens.spacing14)],
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class StatusPill extends StatelessWidget {
  const StatusPill(this.label, {super.key, this.color = good});
  final String label;
  final Color color;
  @override
  Widget build(BuildContext context) {
    final tokens = context.businessTokens;
    final ink = tokens.statusInk(color);
    return Container(
      padding: EdgeInsets.symmetric(
        horizontal: tokens.spacing10,
        vertical: tokens.spacing6,
      ),
      decoration: BoxDecoration(
        color: ink.withValues(alpha: tokens.statusPillOpacity),
        borderRadius: BorderRadius.circular(tokens.statusPillRadius),
      ),
      child: Text(
        context.businessText(label),
        style: Theme.of(context).textTheme.labelMedium?.copyWith(color: ink),
      ),
    );
  }
}

class SectionHeading extends StatelessWidget {
  const SectionHeading(this.title, {super.key, this.action});
  final String title;
  final Widget? action;
  @override
  Widget build(BuildContext context) => Row(
    children: [
      Expanded(
        child: Semantics(
          header: true,
          child: Text(context.businessText(title), style: Theme.of(context).textTheme.titleMedium),
        ),
      ),
      if (action != null) action!,
    ],
  );
}

class DataGate extends StatelessWidget {
  const DataGate({super.key, required this.controller, required this.child});
  final BusinessController controller;
  final Widget child;
  @override
  Widget build(BuildContext context) {
    switch (controller.state) {
      case LoadState.loading:
        return const BusinessLoading();
      case LoadState.error:
        return Center(
          child: SingleChildScrollView(
            padding: const EdgeInsets.all(24),
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Icon(Icons.cloud_off_outlined, size: 36, color: context.businessTokens.mutedText),
                const SizedBox(height: 12),
                Text(
                  controller.error ?? context.businessText('Could not load business data.'),
                  textAlign: TextAlign.center,
                ),
                const SizedBox(height: 16),
                FilledButton(
                  onPressed: controller.isSample
                      ? () => controller.scenario(DemoScenario.populated)
                      : controller.reload,
                  child: Text(
                    controller.isSample ? 'Retry sample data' : context.businessText('Retry'),
                  ),
                ),
              ],
            ),
          ),
        );
      case LoadState.empty:
      case LoadState.data:
        return child;
    }
  }
}

class BusinessLoading extends StatelessWidget {
  const BusinessLoading({super.key});

  @override
  Widget build(BuildContext context) {
    final tokens = context.businessTokens;
    return Semantics(
      label: context.businessText('Loading business data'),
      liveRegion: true,
      child: ExcludeSemantics(child: SingleChildScrollView(
        padding: const EdgeInsets.all(20),
        child: Column(children: [
          LinearProgressIndicator(value: MediaQuery.disableAnimationsOf(context) ? 0 : null),
          for (final height in [126.0, 74.0, 90.0])
            Padding(
              padding: const EdgeInsets.only(top: 16),
              child: Panel(child: SizedBox(height: height, child: Column(
                mainAxisAlignment: MainAxisAlignment.spaceEvenly,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  for (final width in [.38, .84, .58])
                    FractionallySizedBox(widthFactor: width, child: Container(
                      height: 12, decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(6), color: tokens.border),
                    )),
                ],
              ))),
            ),
        ]),
      )),
    );
  }
}

Widget emptyState(String message) => Builder(builder: (context) => Panel(
  child: Column(children: [
    Icon(Icons.inbox_outlined, color: context.businessTokens.mutedText, size: 32),
    const SizedBox(height: 12),
    Text(context.businessText(message), textAlign: TextAlign.center,
      style: Theme.of(context).textTheme.bodyMedium),
  ]),
));

Future<bool> confirmDiscard(BuildContext context) async {
  FocusScope.of(context).unfocus();
  return await showDialog<bool>(
    context: context,
    builder: (dialog) => AlertDialog(
      title: Text(context.businessText('Discard changes?')),
      actions: [
        TextButton(onPressed: () => Navigator.pop(dialog, false),
          child: Text(context.businessText('Keep editing'))),
        FilledButton(onPressed: () => Navigator.pop(dialog, true),
          child: Text(context.businessText('Discard'))),
      ],
    ),
  ) ?? false;
}

Future<void> preview(BuildContext context, String title, String message) =>
    showDialog<void>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(title),
        content: Text(message),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context),
            child: const Text('Got it'),
          ),
        ],
      ),
    );

Future<bool> confirmDemo(
  BuildContext context,
  String title,
  String message,
) async =>
    await showDialog<bool>(
      context: context,
      builder: (context) => AlertDialog(
        title: Text(title),
        content: Text(message),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(context, false),
            child: const Text('Cancel'),
          ),
          FilledButton(
            onPressed: () => Navigator.pop(context, true),
            child: const Text('Apply demo change'),
          ),
        ],
      ),
    ) ??
    false;

void feedback(BuildContext context, bool ok) {
  ScaffoldMessenger.of(context).showSnackBar(
    SnackBar(
      content: Text(
        context.businessText(ok
            ? 'Changes saved.'
            : 'Could not save changes. Please retry.'),
      ),
    ),
  );
}

String orderAmount(MerchantOrder order) {
  final amount = order.amount;
  return amount == null
      ? 'Amount unavailable'
      : money(amount, currency: order.currency);
}

extension MerchantStatusInk on BusinessUiTokens {
  Color statusInk(Color source) {
    if (source == good) return success;
    if (source == amber) return warning;
    if (source == muted) return mutedText;
    if (source == brand) {
      return ThemeData.estimateBrightnessForColor(surface) == Brightness.dark
          ? const Color(0xFFFF7973) : const Color(0xFFAA241F);
    }
    return source;
  }
}

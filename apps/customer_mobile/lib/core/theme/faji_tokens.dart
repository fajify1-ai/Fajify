import 'package:flutter/material.dart';

/// Shared dimensions derived from the Make spacing scale and auth sheet.
abstract final class FajiSpace {
  static const xxs = 4.0;
  static const xs = 8.0;
  static const sm = 12.0;
  static const md = 16.0;
  static const lg = 20.0;
  static const xl = 24.0;
  static const xxl = 32.0;
}

abstract final class FajiInsets {
  static const screen = EdgeInsets.all(FajiSpace.xl);
  static const authSheet = EdgeInsets.symmetric(horizontal: FajiSpace.xl);
  static const field = EdgeInsets.symmetric(
    horizontal: FajiSpace.md,
    vertical: 14,
  );
}

abstract final class FajiRadii {
  static const input = 13.0;
  static const tab = 10.0;
  static const segmented = 13.0;
  static const button = 16.0;
  static const card = 20.0;
  static const sheet = 28.0;
  static const pill = 999.0;
}

abstract final class FajiSizes {
  static const authButtonHeight = 54.0;
  static const recoveryButtonHeight = 62.0;
  static const inputHeight = 48.0;
  static const segmentedControlHeight = 40.0;
  static const minimumTapTarget = 48.0;
}

abstract final class FajiMotion {
  static const fast = Duration(milliseconds: 160);
  static const standard = Duration(milliseconds: 240);
  static const enter = Duration(milliseconds: 420);
}

abstract final class FajiShadows {
  static const card = BoxShadow(
    color: Color(0x120F0B0B),
    blurRadius: 18,
    offset: Offset(0, 6),
  );

  static const authPrimary = BoxShadow(
    color: Color(0x40FA3F38),
    blurRadius: 20,
    offset: Offset(0, 6),
  );

  static const tabSelected = BoxShadow(
    color: Color(0x17000000),
    blurRadius: 4,
    offset: Offset(0, 1),
  );
}

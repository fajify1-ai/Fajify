/// Backend-dependent authentication flows are deliberately disabled during
/// development. Their implementations stay in place for a later approved
/// reactivation after backend and delivery-provider acceptance.
abstract final class DeferredAuthFeatures {
  static const enabled = bool.fromEnvironment(
    'FAJI_DEFERRED_AUTH_FEATURES_ENABLED',
    defaultValue: false,
  );
}

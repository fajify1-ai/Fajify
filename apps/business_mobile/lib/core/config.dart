class BusinessConfig {
  static const productionOrigin = 'https://api.fajify.com';
  static const productionApiBaseUrl = '$productionOrigin/api/v1';

  const BusinessConfig({
    this.environment = 'development',
    this.useMocks = true,
    this.apiBaseUrl = productionApiBaseUrl,
    this.allowedLiveAuthApiOrigin = '',
  });

  final String environment;
  final bool useMocks;
  final String apiBaseUrl;
  final String allowedLiveAuthApiOrigin;

  static const fromBuild = BusinessConfig(
    environment: String.fromEnvironment('APP_ENV', defaultValue: 'development'),
    useMocks:
        String.fromEnvironment('USE_MOCK_SERVICES', defaultValue: 'false') ==
        'true',
    apiBaseUrl: String.fromEnvironment(
      'API_BASE_URL',
      defaultValue: productionApiBaseUrl,
    ),
    allowedLiveAuthApiOrigin: String.fromEnvironment(
      'ALLOW_LIVE_AUTH_API_ORIGIN',
      defaultValue: '',
    ),
  );

  String? get problem {
    if (environment == 'production') {
      if (useMocks ||
          apiBaseUrl != productionApiBaseUrl ||
          allowedLiveAuthApiOrigin != productionOrigin) {
        return 'Use the approved Business production configuration for this build.';
      }
      return null;
    }
    if (environment != 'development') {
      return 'This build has an unsupported Business environment.';
    }
    if (useMocks) return null;

    final api = Uri.tryParse(apiBaseUrl);
    final allowedOrigin = Uri.tryParse(allowedLiveAuthApiOrigin);
    if (!_isSafeEndpoint(api) ||
        !_isSafeOrigin(allowedOrigin) ||
        api!.origin != allowedOrigin!.origin) {
      return 'Configure API_BASE_URL and ALLOW_LIVE_AUTH_API_ORIGIN to the approved API origin for live authentication.';
    }
    return null;
  }

  bool _isSafeOrigin(Uri? uri) =>
      _isSafeEndpoint(uri) && (uri!.path.isEmpty || uri.path == '/');

  bool _isSafeEndpoint(Uri? uri) =>
      uri != null &&
      (uri.scheme == 'https' ||
          (uri.scheme == 'http' &&
              (uri.host == 'localhost' || uri.host == '127.0.0.1'))) &&
      uri.host.isNotEmpty &&
      uri.userInfo.isEmpty &&
      !uri.hasQuery &&
      !uri.hasFragment;
}

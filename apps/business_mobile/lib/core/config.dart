class BusinessConfig {
  const BusinessConfig({
    this.environment = 'development',
    this.useMocks = true,
    this.apiBaseUrl = 'https://api.fajify.com/api/v1',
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
      defaultValue: 'https://api.fajify.com/api/v1',
    ),
    allowedLiveAuthApiOrigin: String.fromEnvironment(
      'ALLOW_LIVE_AUTH_API_ORIGIN',
      defaultValue: '',
    ),
  );

  String? get problem {
    if (environment != 'development') {
      return 'Only the development environment is configured for this build.';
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

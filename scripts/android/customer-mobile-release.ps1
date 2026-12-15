[CmdletBinding()]
param(
    [Parameter(Mandatory = $true)]
    [ValidateSet('development-apk', 'presentation-apk', 'production-apk', 'production-aab', 'validation-tests')]
    [string]$Artifact,
    [switch]$Demo
)

$ErrorActionPreference = 'Stop'
$scriptRoot = (Resolve-Path -LiteralPath $PSScriptRoot).Path
$repoRoot = (Resolve-Path -LiteralPath (Join-Path $scriptRoot '../..')).Path
$appPath = Join-Path $repoRoot 'apps/customer_mobile'
$androidPath = Join-Path $appPath 'android'
$gradleWrapper = Join-Path $androidPath 'gradlew.bat'
$wrapperJar = Join-Path $androidPath 'gradle/wrapper/gradle-wrapper.jar'
$wrapperProperties = Join-Path $androidPath 'gradle/wrapper/gradle-wrapper.properties'
$localProperties = Join-Path $androidPath 'local.properties'
$productionDartDefines = @(
    '--dart-define=API_BASE_URL=https://api.fajify.com',
    '--dart-define=APP_ENV=production',
    '--dart-define=FAJIFY_DISCOVERY_DEMO=false',
    '--dart-define=USE_MOCK_SERVICES=false',
    '--dart-define=FAJI_DEFERRED_AUTH_FEATURES_ENABLED=false'
)

if ($Demo -and $Artifact -ne 'presentation-apk') {
    throw 'Demo mode is supported only for presentation-apk.'
}
if ($Artifact -eq 'presentation-apk' -and -not $Demo) {
    throw 'presentation-apk requires -Demo to make the opt-in explicit.'
}

$missing = @(
    @{ Path = $gradleWrapper; Name = 'Windows Gradle wrapper (gradlew.bat)' },
    @{ Path = $wrapperJar; Name = 'Gradle wrapper bootstrap JAR' },
    @{ Path = $wrapperProperties; Name = 'Gradle wrapper properties' },
    @{ Path = $localProperties; Name = 'Android local.properties' }
) | Where-Object { -not (Test-Path -LiteralPath $_.Path -PathType Leaf) }
if ($missing.Count -gt 0) {
    $items = ($missing | ForEach-Object { "$($_.Name): $($_.Path)" }) -join [Environment]::NewLine
    throw "Android build prerequisites are missing:`n$items`nRestore the standard Gradle wrapper for this project's configured Gradle version and create local.properties with valid flutter.sdk and sdk.dir paths."
}

$flutterCommand = Get-Command flutter -ErrorAction SilentlyContinue
if ($null -eq $flutterCommand) {
    throw 'Flutter was not found on PATH. Install/configure Flutter before building the customer Android app.'
}

$distribution = Get-Content -LiteralPath $wrapperProperties -Raw
if ($distribution -notmatch 'distributionUrl=.*gradle-9\.3\.1-all\.zip') {
    throw "Android Gradle wrapper is not configured for the expected Gradle 9.3.1 distribution: $wrapperProperties"
}

$localValues = @{}
foreach ($key in @('flutter.sdk', 'sdk.dir')) {
    $matches = @(Get-Content -LiteralPath $localProperties | Where-Object { $_ -match "^$([regex]::Escape($key))=" })
    if ($matches.Count -ne 1) {
        throw "Android local.properties must contain exactly one '$key=' entry: $localProperties"
    }
    $localValues[$key] = $matches[0].Substring($key.Length + 1).Replace('\\', '\')
    if (-not (Test-Path -LiteralPath $localValues[$key] -PathType Container)) {
        throw "Android local.properties '$key' path does not exist: $($localValues[$key])"
    }
}

Push-Location $appPath
try {
    switch ($Artifact) {
        'validation-tests' {
            Push-Location $androidPath
            try {
                & $gradleWrapper --no-daemon :app:checkCustomerReleaseDefineValidation
            } finally {
                Pop-Location
            }
            if ($LASTEXITCODE -ne 0) { throw 'Gradle production define validation tests failed.' }
            $artifactPath = $null
        }
        'development-apk' {
            & flutter build apk --debug
            $artifactPath = 'build/app/outputs/flutter-apk/app-debug.apk'
        }
        'presentation-apk' {
            & flutter build apk --debug --dart-define=FAJIFY_DISCOVERY_DEMO=true
            $artifactPath = 'build/app/outputs/flutter-apk/app-debug.apk'
        }
        'production-apk' {
            & flutter build apk --release @productionDartDefines
            if ($LASTEXITCODE -ne 0) { throw 'Production APK build failed.' }
            $artifactPath = 'build/app/outputs/flutter-apk/app-release.apk'
        }
        'production-aab' {
            & flutter build appbundle --release @productionDartDefines
            if ($LASTEXITCODE -ne 0) { throw 'Production AAB build failed.' }
            $artifactPath = 'build/app/outputs/bundle/release/app-release.aab'
        }
    }
    if ($LASTEXITCODE -ne 0) { throw "Flutter build failed with exit code $LASTEXITCODE." }
    if ($artifactPath) {
        $resolvedArtifact = (Resolve-Path $artifactPath).Path
        Get-FileHash -Algorithm SHA256 $resolvedArtifact
        Write-Output "Artifact: $resolvedArtifact"
    }
} finally {
    Pop-Location
}

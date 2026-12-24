#!/usr/bin/env bash
# Standalone local demo only. Expo's generated release variant uses a debug signer.
set -euo pipefail
cd "$(dirname "$0")"
export EXPO_PUBLIC_API_URL=http://127.0.0.1:8080
export NODE_ENV=production
npx expo prebuild --platform android --no-install
cd android

# The generated directory is ignored. Keep the exception specific to this
# release variant and to the loopback destination used with adb reverse.
release=app/src/release
mkdir -p "$release/res/xml"
cat >"$release/AndroidManifest.xml" <<'XML'
<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application android:networkSecurityConfig="@xml/housekeeping_loopback" />
</manifest>
XML
cat >"$release/res/xml/housekeeping_loopback.xml" <<'XML'
<network-security-config>
  <base-config cleartextTrafficPermitted="false" />
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">127.0.0.1</domain>
  </domain-config>
</network-security-config>
XML

./gradlew :app:assembleRelease -PreactNativeArchitectures=x86_64 --max-workers=2 -Dorg.gradle.parallel=false
echo "APK at mobile/android/app/build/outputs/apk/release/app-release.apk"

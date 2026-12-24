# Hospitality Housekeeping Companion

An Android prototype for hotel housekeeping staff. Phase 0 checks connectivity from an Expo app to a local Spring Boot service and its H2 database. The only screen checks the service and lets you retry. Login, rooms, issues, offline sync and demo accounts are still pending.

## Requirements

The setup below uses Linux, JDK 21 (tested with OpenJDK 21.0.13.1), Node.js 26.13.1 and npm 11.20.0. Allow network access for the first dependency downloads.

| Component | Versions used |
| --- | --- |
| Service | Maven wrapper 3.3.4, Maven 3.9.11, Spring Boot 3.5.16, Spring Data JPA 3.5.13, H2 2.3.232 |
| App | Expo 58.1.5, Expo Router 58.1.2, React Native 0.88.2, React 19.3.0, TypeScript 6.0.3, Axios 1.23.0 |
| Android | SDK platform 37.0, build tools 37.0.0 and 36.0.0, NDK 27.1.12297006, CMake 3.22.1, Gradle 9.4.1, Android 35 x86_64 emulator |

Install Android SDK command-line tools and the listed components via the Android SDK manager, including platform tools, emulator and a system image. Set `JAVA_HOME` to your JDK and `ANDROID_HOME` to your actual SDK directory. The following example assumes the SDK is in the default user directory.

```bash
export JAVA_HOME="$(dirname "$(dirname "$(readlink -f "$(command -v javac)")")")"
export ANDROID_HOME="$HOME/Android/Sdk"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
```

Create and start a standard Android virtual device with Android Studio's Device Manager or the command line. For example, with the Android 35 default x86_64 image installed, run the first command once, then leave the emulator running.

```bash
avdmanager create avd --name HHC_Phase0 --package "system-images;android-35;default;x86_64" --device pixel_5
emulator -avd HHC_Phase0
```

## Run locally

Start each terminal at the repository root. Keep the service and Metro running while using the app.

**Terminal 1 · service**

```bash
cd backend
./mvnw spring-boot:run
```

The API binds to loopback on port 8080 and creates `backend/data/housekeeping.mv.db`. Run from `backend/` so the relative path stays consistent. No separate database server, global Maven, credentials or seed data are needed for this check.

**Terminal 2 · Android app**

```bash
curl -i http://127.0.0.1:8080/health
adb devices
cd mobile
npm ci
npm run android
```

Expect HTTP 200 with `{"status":"UP"}` and one running device. The Android script generates the native project, builds and installs a debug app and starts Metro. The screen should change from **Checking connection** to **Connected**. Use **Check again** after stopping Spring Boot to see **Connection failed**. Restart the service, wait for the health check to succeed and tap **Retry**.

The standard emulator reaches the development computer at `http://10.0.2.2:8080`. To override it, copy `mobile/.env.example` to `mobile/.env.local`, change `EXPO_PUBLIC_API_URL` and restart Metro. This value is visible to the app. Keep credentials out of it. For an authorized USB device, use `adb reverse tcp:8080 tcp:8080` and `http://127.0.0.1:8080`. Without forwarding, that address on Android points back to Android itself. The USB route is an alternative and has not been tested here.

HTTP is for this local debug setup only. The generated debug manifest allows it. No global release exception is configured. A debug APK requires Metro. A standalone submission build and the hotel's acceptance scenarios are pending.

## Verify

```bash
(cd backend && ./mvnw verify)
(cd mobile && npm run typecheck && npm test && npx expo install --check)
```

The two backend tests exercise a real H2 query in memory and a simulated failure. The three UI tests simulate a valid reply, network failure followed by retry, and a malformed reply. The Android check above covers actual networking.

For a separate build and installation on a running x86_64 emulator, run these from `mobile/` after `npm ci`. The generated `android/` directory is local. Keep durable configuration in `app.json`.

```bash
npx expo prebuild --platform android --no-install
(cd android && NODE_ENV=development ./gradlew :app:assembleDebug -PreactNativeArchitectures=x86_64 --max-workers=4)
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb reverse tcp:8081 tcp:8081
npm start -- --localhost --port 8081
```

Open **Housekeeping** on the emulator. If Metro cannot load, check port 8081 and the reverse mapping. If the app opens but cannot connect, check the API on port 8080 and the configured host. If the service cannot open the file, check that only one service process is running and the data directory is writable.

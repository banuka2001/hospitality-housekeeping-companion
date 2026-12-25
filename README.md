# Hospitality Housekeeping Companion

An Android app for hotel housekeepers and inspectors. Housekeepers see their assigned rooms, update cleaning progress and report issues. Inspectors check rooms marked Ready. A local Spring Boot API stores confirmed changes in H2. The app keeps unsent work in SQLite across restarts.

## Submission materials

| Material | Where to find it |
| --- | --- |
| Android app for an x86_64 emulator | [Download the v0.1.0 APK](https://github.com/banuka2001/hospitality-housekeeping-companion/releases/download/v0.1.0/Housekeeping-x86_64.apk) · [Installation](#standalone-android-demo) |
| Full demonstration | [Watch on Google Drive](https://drive.google.com/file/d/13hAqUDDB5bFKa_FdJIkwlB8nyr7v1b71/view?usp=sharing) |
| Navigation, architecture, storage and queue design | [Technical documentation (PDF)](submission/Technical-Documentation.pdf) |
| Acceptance tests and recovery evidence | [Test evidence (PDF)](submission/Test-Evidence.pdf) · [Run the tests](#verify) |
| Screenshots | [Browse by workflow](submission/Screenshots) · [View on Google Drive](https://drive.google.com/drive/folders/1f07WZxbGk-q5eIROJHG1siJ_vRP9VfRs?usp=sharing) |

The full walkthrough exceeds the requested 3–5 minutes. For a quick review of offline recovery and conflict handling, see AC-01 and AC-02 in the test report.

[Run the app](#run-locally) · [Demo accounts](#local-demo-accounts) · [Room walkthrough](#mobile-inspection-walkthrough) · [Recovery checks](#verify-synchronization) · [Build from source](#build-from-source) · [Limitations](#known-limitations)

## Run locally

The quickest path uses the released APK, JDK 21 and one Android 35 **x86_64** emulator. The host runs the mock API. The released APK runs without Node.js or Metro. The first backend build needs internet access to download dependencies.

Clone the project and start the service in a terminal on the host.

```bash
git clone https://github.com/banuka2001/hospitality-housekeeping-companion.git
cd hospitality-housekeeping-companion/backend
./mvnw spring-boot:run
```

Leave that terminal open. In another terminal, run `curl -i http://127.0.0.1:8080/health`. Expect HTTP 200 and `{"status":"UP"}`. Spring Boot binds to loopback and initializes the file-based H2 database. The project includes the Maven wrapper.

### Standalone Android demo

Start an [Android emulator](#android-environment), download the [standalone APK](https://github.com/banuka2001/hospitality-housekeeping-companion/releases/download/v0.1.0/Housekeeping-x86_64.apk) and run these commands from the download directory. Check that `adb devices` lists one emulator in the `device` state.

```bash
adb devices
adb install -r Housekeeping-x86_64.apk
adb reverse tcp:8080 tcp:8080
adb shell am start -n com.example.housekeeping/.MainActivity
```

The APK bundles JavaScript and calls `http://127.0.0.1:8080` on the emulator. The reverse mapping connects that port to the host. Reapply it after reconnecting the emulator. If sign-in fails, check the health endpoint and `adb reverse --list`.

## Local demo accounts

Both roles use the same sign-in screen. All accounts and assignments are fictional.

**Shared demo password** `Test@123`

| Username | Role | Internal ID | Access on a fresh database |
| --- | --- | --- | --- |
| `staff-01` | Housekeeper | `staff-001` | 204, 201 and 208 |
| `staff-02` | Housekeeper | `staff-002` | 309 and 305 |
| `inspector-01` | Inspector | `staff-003` | 208 under Ready and 305 under Inspected |

Inspectors can see Ready and Inspected rooms across assignments. The initial filter shows Ready only. Select **Filter rooms → All statuses** to see both. Housekeepers cannot inspect rooms, and inspectors cannot submit issues or perform cleaning steps.

### Demo room fixtures

| Room | API ID | Housekeeper | Priority | Initial status | Updated (UTC) |
| --- | --- | --- | --- | --- | --- |
| 204 | `r1` | `staff-01` | High | Pending | 08:00 |
| 201 | `r2` | `staff-01` | Normal | Cleaning | 08:15 |
| 208 | `r3` | `staff-01` | Normal | Ready | 08:30 |
| 305 | `r4` | `staff-02` | Normal | Inspected | 08:45 |
| 309 | `r5` | `staff-02` | High | Pending | 09:00 |

All rooms start at version 0 with fictional timestamps on 24 December 2026. The app displays local time. [DemoStaffInitializer](backend/src/main/java/com/example/housekeeping/staff/DemoStaffInitializer.java) creates the accounts with BCrypt password hashes. [DemoRooms](backend/src/main/java/com/example/housekeeping/room/DemoRooms.java) seeds the rooms and assignments. [schema.sql](backend/src/main/resources/schema.sql) defines the tables. [application.properties](backend/src/main/resources/application.properties) sets the file location, `backend/data/housekeeping.mv.db` when launched from `backend/`.

### Reset the demo

A normal backend restart keeps the data and invalidates the in-memory sessions. For a fresh fixture, use a disposable emulator and database. **Resetting rooms deletes assignments, room events, reports and photos.** Finish outstanding work first. Log out and clear the app's storage in Android settings if you need to remove queued work as well. Clearing storage deletes all local work.

Stop Spring Boot, then run this once from `backend/`.

```bash
./mvnw spring-boot:run -Dspring-boot.run.arguments="--reset-demo-staff --reset-demo-rooms"
```

Omit both flags on later starts. To update just the three demo logins and keep room data, use only `--reset-demo-staff`. Remove any unused [failure markers](#reproducible-failure-controls) before starting another scenario.

## Mobile inspection walkthrough

Start with the seeded rooms. **Rooms**, **Sync** and **Profile** are the main tabs. The list shows priority, confirmed status and last update. Filters narrow the list while counts cover all accessible rooms.

1. Sign in as `staff-01`. In **My rooms**, filter by High priority, open Room 204 and tap **Start cleaning**. Wait for Cleaning.
2. Open **Report an issue**, choose Plumbing, enter fictional notes and submit. A saved report shows pending work until the server returns an issue reference. Return to the room.
3. Tap **Mark ready**. Wait for Ready, then choose **Profile → Log out**.
4. Sign in as `inspector-01`. In **Inspections**, open Room 204 and tap **Mark inspected**. Check the Inspected filter. Sign back in as `staff-01` and confirm the same status.

### Issue rules

Housekeepers can choose Maintenance, Electrical, Plumbing, Missing supplies or Other. Notes must contain 1–300 UTF-16 code units after trimming. A single optional synthetic JPEG or PNG may be up to 5 MiB and 16 million pixels. The app checks the image metadata. The server verifies the declared type and decodes the file.

**Take photo** requests camera permission on demand. **Choose sample photo** opens the system picker. The app copies a selected attachment into private storage before enqueuing the report. A missing or altered copy stops that request for review. Completion or discard triggers cleanup, with another cleanup attempt on sign-in.

## Verify synchronization

Use the standalone APK and [fresh fixtures](#reset-the-demo). AC-01 and AC-04 can share one offline queue. To run them together, switch accounts after AC-01 step 3, before the original owner resumes delivery.

### AC-01 · Offline restart and recovery

1. Sign in as `staff-01` while online and open Room 204 at Pending, version 0. Confirm the [H2 counts](#local-h2-console) start at zero.
2. Stop Spring Boot with **Ctrl+C** in its terminal. Tap **Refresh** and wait for the cached-data warning. Tap **Start cleaning**, then **Report an issue**. Select Plumbing and enter “Leaking tap”. To reproduce the photo case in the report, select a synthetic PNG with **Choose sample photo**. Tap **Save issue locally**. Sync should show two pending actions. The confirmed room remains Pending.
3. Force-stop and reopen the app while the backend is still down. Check **Sync** for both requests. Keep the app data intact.

   ```bash
   adb shell am force-stop com.example.housekeeping
   adb shell am start -n com.example.housekeeping/.MainActivity
   ```

4. Restart the backend from `backend/` with `./mvnw spring-boot:run`, without reset flags. A server restart expires the old session. Sign in again as `staff-01` when prompted. Keep the app open and use **Sync now** if available.
5. Expect Cleaning at version 1, an empty queue and a confirmed issue reference. Reconnect the H2 console and check for one status event and one issue. Match the reference with the one in Sync.

To test a lost response as well, run `touch data/lose-next` from `backend/` before restarting Spring Boot in step 4. Once the owner signs back in, the first status write commits but returns HTTP 503. The retry should leave the event count at one.

### AC-02 · Version conflict

Use two clients signed in as `staff-01`. Load Room 201 at Cleaning, version 0 on both. Leave the service running. When multiple emulators are connected, use `adb -s SERIAL` for each device, replacing `SERIAL` with the ID from `adb devices`.

1. On the first standalone client, redirect the API to an unused host port with `adb reverse tcp:8080 tcp:18089`. Force-stop and reopen the app to close existing connections. Confirm the cached warning, then tap **Mark ready**.
2. On the connected client, mark the same room Ready. The service records one event and advances the room to version 1.
3. Restore the first client's mapping with `adb reverse tcp:8080 tcp:8080`. Open **Sync**. The queued request receives HTTP 409 because it still expects version 0.
4. Open **Refresh & review** and tap **Refresh latest**. Compare both versions and review the dependent count before confirming **Discard saved change**. The server should still have one event for `r2`. Reopen the room to make a new request if a further action is allowed.

### AC-03 · Camera permission denied

Start with camera permission unset. To match the test report, mark Room 204 Ready after AC-01. As `staff-01`, open the room, select **Report an issue → Plumbing**, enter “Slow drain”, tap **Take photo** and deny permission. Check that the notes remain. Submit without a photo. Expect a confirmed reference, one new issue and no additional photo. The room version stays the same.

### AC-04 · Account isolation

With both AC-01 requests still queued, log out while offline and reopen the app. Expect the sign-in screen. Restart the service without reset flags and sign in as `staff-02`. Verify that only rooms 309 and 305 appear and Sync is empty. Log out, sign back in as `staff-01` and verify the two requests complete as described in AC-01 step 5.

## Reproducible failure controls

With the service initialized, run one command from `backend/` before a status update or issue submission. [DemoFailures](backend/src/main/java/com/example/housekeeping/auth/DemoFailures.java) consumes the marker once. Unused markers remain on disk across restarts.

| Command | Expected behavior |
| --- | --- |
| `touch data/fail-next` | HTTP 503 before processing. The queued request retries. |
| `touch data/lose-next` | The next successful write commits, then returns HTTP 503. The same action ID recovers the result. |
| `touch data/expire-next` | The session is revoked. HTTP 401 requires sign-in before the owner can resume. |

### Local H2 console

While Spring Boot is running, open [H2 Console](http://127.0.0.1:8080/h2-console/) on the host. Use driver `org.h2.Driver` and JDBC URL `jdbc:h2:file:./data/housekeeping;IFEXISTS=TRUE`. Clear both **User Name** and **Password**, then click **Connect**. The console has direct write access. Keep it local and use read-only queries for these checks.

```sql
SELECT room_number, status, version FROM room WHERE id IN ('r1', 'r2');

SELECT room_id, COUNT(*) AS events
FROM room_event WHERE room_id IN ('r1', 'r2') GROUP BY room_id;

SELECT COUNT(*) AS reports, COUNT(photo) AS photos
FROM issue WHERE room_id = 'r1';

SELECT issue_reference, category, accepted_at
FROM issue WHERE room_id = 'r1' ORDER BY accepted_at DESC;
```

A room with no events has no row in the grouped result. Run the queries again after each action. The backend terminal also prints HTTP status and database-wide totals for status events, issues and photos after writes.

## Local API

The base URL on the host is `http://127.0.0.1:8080`. Use the issued bearer token for all protected requests. The service derives the staff ID and role from the session.

| Method and path | Request and response |
| --- | --- |
| `GET /health` | Public database check. Returns UP or HTTP 503 and DOWN. |
| `POST /auth/login` | Public JSON request with `username` and `password`. Returns `token`, `expiresAt` and `staff`. |
| `GET /me` | Returns the authenticated staff ID, username and role. |
| `GET /me/rooms` | Lists authorized rooms in priority and room number order. |
| `GET /rooms/{id}` | Returns `id`, `number`, `priority`, `status`, `updatedAt` and `version`. Missing and inaccessible rooms return 404. |
| `PATCH /rooms/{id}/status` | Send JSON such as `{"status":"CLEANING","expectedVersion":0,"actionId":"clean-204-1"}` to `/rooms/r1/status`. Returns the updated room. |
| `POST /issues` | Housekeepers send multipart fields `roomId`, `actionId`, `expectedVersion`, `category`, `notes` and optional `photo`. Use a category such as `PLUMBING`. Returns `reference`. |
| `POST /auth/logout` | Revokes the current session and returns 204. |

[RoomService](backend/src/main/java/com/example/housekeeping/room/RoomService.java) checks access and enforces **Pending → Cleaning → Ready → Inspected**. Each accepted status change increments the version. An issue leaves the version unchanged. The mobile inspector performs the final step. The backend also supports a startup fixture for a Ready room, for example `./mvnw spring-boot:run -Dspring-boot.run.arguments=--inspect-room=r3` from `backend/`. This advances Room 208 without creating a staff action event.

## State, cache and offline queue

- **Session.** [SessionProvider](mobile/src/auth/SessionProvider.tsx) stores the session and API address in SecureStore. The app checks `GET /me` at launch and on return to the foreground. An unexpired session can open cached assignments when the service is unreachable. HTTP 401 requires sign-in.
- **Room data.** React state holds the current screen, filters and draft. The [SQLite cache](mobile/src/rooms/cache.ts) stores confirmed room snapshots by API address, staff ID and room ID. New local requests appear separately. Logout clears the saved session, room cache and local receipts. Queued work and its photos remain isolated for the owner.
- **Order.** [The queue](mobile/src/sync/queue.ts) stores the account, API address, sequence, room, stable action ID, expected version, payload, creation time, state, attempts and last problem. The worker sends the oldest action first. If Cleaning is pending at version 0, [the next report](mobile/src/sync/projection.ts) expects version 1 even while the screen still shows Pending.
- **Retries.** [The worker](mobile/src/sync/worker.ts) retries transport errors, HTTP 408, 429 and 5xx after 2, 4, 8, 16 and then 30 seconds per attempt. Startup, reconnection, saving work and **Sync now** can also trigger delivery. The app reuses the original ID. An identical retry returns the original status snapshot or issue reference. The local completion transaction stores the result and removes the queued item.
- **Conflicts.** A stale version returns HTTP 409 `STALE_VERSION`. Reusing an accepted ID for a different valid payload under the same account returns 409 `ACTION_ID_REUSED`. A blocked request pauses later work for that account and API. Discarding a blocked status request also removes later queued requests for that room after confirmation. The server record stays unchanged.

## Build from source

### Android environment

The commands below use Bash on Linux. Install Android SDK command-line tools, platform tools, the emulator and an Android 35 x86_64 system image. For native builds, install the SDK, build tools, NDK and CMake versions listed below. Set the paths in each terminal as needed.

```bash
export JAVA_HOME="$(dirname "$(dirname "$(readlink -f "$(command -v javac)")")")"
export ANDROID_HOME="$HOME/Android/Sdk"
export PATH="$ANDROID_HOME/platform-tools:$ANDROID_HOME/emulator:$ANDROID_HOME/cmdline-tools/latest/bin:$PATH"
```

If you need an emulator, install the default image and create an Android virtual device once. Use `emulator -list-avds` to find an existing device.

```bash
sdkmanager "platform-tools" "emulator" "system-images;android-35;default;x86_64"
avdmanager create avd --name HousekeepingDemo --package "system-images;android-35;default;x86_64" --device pixel_5
emulator -avd HousekeepingDemo
```

### Dependency versions

| Component | Versions used |
| --- | --- |
| Host | OpenJDK 21.0.13.1, Node.js 26.13.1, npm 11.20.0 |
| API | Maven 3.9.11, wrapper 3.3.4, Spring Boot 3.5.16, Spring Data JPA 3.5.13, Spring Security 6.5.11, H2 2.3.232 |
| App | React Native 0.88.2, React 19.3.0, Expo 58.1.5, Expo Router 58.1.2, TypeScript 6.0.3, Axios 1.23.0 |
| Device services | Expo SQLite 58.0.20, SecureStore 58.0.4, Crypto 58.0.9, FileSystem 58.0.18, ImagePicker 58.0.10, NetInfo 12.0.1 |
| Native build | SDK platform 37.0, build tools 37.0.0 and 36.0.0, NDK 27.1.12297006, CMake 3.22.1, Gradle 9.4.1 |

See [pom.xml](backend/pom.xml) and [package-lock.json](mobile/package-lock.json) for the backend configuration and resolved npm packages.

### Development app

Start the API and one emulator. From the repository root, run the following commands.

```bash
cd mobile
npm ci
npm run android
```

Expo generates the native project, builds and installs the debug app, and starts Metro. Keep Metro running. The development app defaults to `http://10.0.2.2:8080`. To change it, copy [mobile/.env.example](mobile/.env.example) to `mobile/.env.local`, set `EXPO_PUBLIC_API_URL` and restart Metro. This value is visible in the app.

### Build the standalone APK

From the repository root, run the [build script](mobile/build-demo.sh) and install the output on the running emulator.

```bash
(cd mobile && npm ci && bash build-demo.sh)
adb install -r mobile/android/app/build/outputs/apk/release/app-release.apk
adb reverse tcp:8080 tcp:8080
adb shell am start -n com.example.housekeeping/.MainActivity
```

Both variants use the same Android package. If Android rejects an update because the signing keys differ, use a fresh emulator or uninstall the previous build after syncing any pending work. Uninstalling clears local data.

## Verify

Run each line from the repository root. The backend tests use isolated H2 databases. The mobile tests use Jest, React Native Testing Library and Node’s SQLite module. No emulator is required for these commands.

```bash
(cd backend && ./mvnw verify)
(cd mobile && npm ci && npm run typecheck && npm test)
```

On 26 December 2026, all 27 backend tests and 41 mobile tests passed and TypeScript reported no errors. [RecoveryTest](backend/src/test/java/com/example/housekeeping/auth/RecoveryTest.java) exercises lost replies, stale writes and expired sessions. [Mobile tests](mobile/__tests__) cover queue order, caching, session changes, permission denial and form behavior. Use [the Android scenarios](#verify-synchronization) for process restarts, native storage and permission dialogs.

## Assumptions

- The mock service runs on a trusted local computer. The bundled APK targets an Android x86_64 emulator and uses a debug signing key. It requires the local service for first sign-in.
- Load assignments online before working offline. Keep the app running while it delivers queued requests.

## Known limitations

- Cached rooms can become stale. Closing the app may lose an unsaved draft. Android background delivery is not guaranteed.
- Sessions last up to eight hours. Offline logout clears local access, but the server token may remain valid until expiry or service restart. The app uses Android sandbox storage without separate encryption for each account's queued files.
- The documented Android runs used an emulator. Physical phones, TalkBack and a full contrast audit remain unverified. The [test report](submission/Test-Evidence.pdf) distinguishes the earlier housekeeping checks from the later inspector run.
- I used OpenAI Codex to help with implementation, debugging, automated tests, emulator checks and documentation.

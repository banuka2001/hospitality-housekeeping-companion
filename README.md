# Hospitality Housekeeping Companion

An Android housekeeping prototype with fictional staff and rooms. Staff can
filter assignments, start cleaning, mark rooms ready and report issues with
optional synthetic photos. Inspectors can [approve ready rooms](#mobile-inspection-walkthrough) from the same app. SQLite keeps unsent requests across app restarts.
A local Spring Boot fixture enforces assignment ownership, version checks
and duplicate prevention.

## Submission materials

| Material | Where to find it |
| --- | --- |
| Android app for an x86_64 emulator | [Download the v0.1.0 APK](https://github.com/banuka2001/hospitality-housekeeping-companion/releases/download/v0.1.0/Housekeeping-x86_64.apk) · [Installation instructions](#standalone-android-demo) |
| Full demonstration (13 min 56 sec) | [Watch on Google Drive](https://drive.google.com/file/d/13hAqUDDB5bFKa_FdJIkwlB8nyr7v1b71/view?usp=sharing) |
| Architecture, navigation, cache and offline queue | [Technical documentation (PDF)](submission/Technical-Documentation.pdf) |
| Acceptance results, conflict and recovery | [Test evidence (PDF)](submission/Test-Evidence.pdf) · [Run the tests](#verify) |
| Screenshots | [Browse by workflow](submission/Screenshots) · [View on Google Drive](https://drive.google.com/drive/folders/1f07WZxbGk-q5eIROJHG1siJ_vRP9VfRs?usp=sharing) |

The full walkthrough exceeds the requested 3–5 minutes. For a quick review of failure recovery, see AC-01 and AC-02 in the test evidence report.

## Getting started

**Start here.** Run the [service](#run-locally), then use the
[standalone APK](#standalone-android-demo) or debug app. Sign in with a
[demo account](#local-demo-accounts). For a fresh test, see
[local H2 console](#local-h2-console), [reset and failure controls](#reproducible-failure-controls) and
[verification](#fresh-checkout-verification).

| From | What staff can do |
| --- | --- |
| Sign in → Rooms | Review all confirmed counts, combine status and priority filters and open an assignment |
| Inspections → room detail | Inspect a Ready room, confirm the result and review completed rooms using filters |
| Room detail | Check the confirmed timeline, queue an allowed cleaning step or open the report form |
| Report → receipt | Submit category, notes and optional photo. See a saved message, then the official reference after acceptance |
| Sync → saved request | Review pending work in order, retry delivery or compare a conflict before discarding |
| Profile | Check the current account and log out. Pending work stays with its owner |

## Assumptions

- The standalone demo runs on an Android 35 x86_64 emulator. The host runs
  the local Spring Boot API on port 8080 and connects it through `adb reverse`.
- Staff sign in online and load their assigned rooms before working offline.
  The app must be open to deliver queued work when the API becomes reachable.
- The demo uses fictional staff and rooms. The walkthroughs assume a fresh
  [room fixture](#demo-room-fixtures) unless stated otherwise.

## Requirements

The setup below uses Linux, JDK 21 (tested with OpenJDK 21.0.13.1), Node.js 26.13.1 and npm 11.20.0. Allow network access for the first dependency downloads.

| Component | Versions used |
| --- | --- |
| Service | Maven wrapper 3.3.4, Maven 3.9.11, Spring Boot 3.5.16, Spring Data JPA 3.5.13, Spring Security 6.5.11, H2 2.3.232 |
| App | Expo 58.1.5, Expo Router 58.1.2, React Native 0.88.2, React 19.3.0, TypeScript 6.0.3, Axios 1.23.0, Expo SecureStore 58.0.4 |
| Device storage and connectivity | Expo SQLite 58.0.20, SecureStore 58.0.4, Crypto 58.0.9, FileSystem 58.0.18, ImagePicker 58.0.10, NetInfo 12.0.1 |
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

Start each terminal at the repository root. Keep the service running. Only the debug app needs Metro.

**Terminal 1 · service**

```bash
cd backend
./mvnw spring-boot:run
```

The API binds to loopback on port 8080 and creates `backend/data/housekeeping.mv.db`. Run from `backend/` so the relative path stays consistent. The staff fixtures load automatically on an empty staff table. No separate database server or global Maven is needed.

**Terminal 2 · Android app**

```bash
curl -i http://127.0.0.1:8080/health
adb devices
cd mobile
npm ci
npm run android
```

Expect HTTP 200 with `{"status":"UP"}` and one running device. The Android script generates the native project, builds and installs a debug app and starts Metro. Sign in with a [demo account](#local-demo-accounts). The app opens **My rooms** for housekeepers or **Inspections** for inspectors. The debug app requires Metro. The standalone demo bundles its interface. Open Profile to verify the username and staff ID. Try an incorrect password first to check the error. Rebuild after upgrading from a previous phase so the app includes SecureStore, SQLite, Crypto and NetInfo.

The standard emulator reaches the development computer at `http://10.0.2.2:8080`. To override it, copy `mobile/.env.example` to `mobile/.env.local`, change `EXPO_PUBLIC_API_URL` and restart Metro. This value is visible to the app. Keep credentials out of it. For an authorized USB device, use `adb reverse tcp:8080 tcp:8080` and `http://127.0.0.1:8080`. Without forwarding, that address on Android points back to Android itself. The USB route is an alternative and has not been tested here.

HTTP is for local demonstration only. A debug APK requires Metro. For a bundled installation, see [Standalone Android demo](#standalone-android-demo).

## Local demo accounts

Use the same sign-in screen for both roles. The backend assigns the role.
These credentials are public, fictional and for local use only.

**Shared demo password** `Test@123`. Enter the username in the first column.

| Username | Role | Room access | Internal staff ID |
| --- | --- | --- | --- |
| `staff-01` | Housekeeper | 204, 201, 208 | `staff-001` |
| `staff-02` | Housekeeper | 309, 305 | `staff-002` |
| `inspector-01` | Inspector | Ready and Inspected rooms across the hotel | `staff-003` |

### Where the accounts live

[application.properties](backend/src/main/resources/application.properties) sets the H2 file location.
When you start the service from `backend/`, H2 stores the local database in
`backend/data/housekeeping.mv.db`. Git ignores the file. [schema.sql](backend/src/main/resources/schema.sql)
defines the tables. [DemoStaffInitializer.java](backend/src/main/java/com/example/housekeeping/staff/DemoStaffInitializer.java)
seeds accounts and stores a separate BCrypt hash for each password.
[DemoRooms.java](backend/src/main/java/com/example/housekeeping/room/DemoRooms.java)
seeds the rooms and links them to the internal staff IDs.

**Upgrading from earlier demo logins?** An ordinary restart preserves saved accounts.
Log out, stop the backend and run the following once from `backend/` to apply
the new usernames and password. Fresh databases already use these logins.

```bash
./mvnw spring-boot:run -Dspring-boot.run.arguments=--reset-demo-staff
```

This starts the server and replaces the usernames and password hashes for the three fixed IDs, recreating missing demo rows. Other IDs are untouched. Omit the flag on later starts. Rooms, assignments, events and issues stay intact.

## Mobile inspection walkthrough

Use the current app and backend together. Earlier APKs lack the inspection action.

1. Sign in as `staff-01`. Open Room 204, tap **Start cleaning**, wait for Cleaning,
   then tap **Mark ready**. Wait for server confirmation before logging out.
2. Sign in as `inspector-01`. **Inspections** defaults to Ready rooms. Open
   Room 204, check the room and tap **Mark inspected**. Wait for **Status
   confirmed · Inspected**. Use **Filter rooms → Inspected** to view completed rooms.
3. Log out and sign back in as `staff-01`. Verify Room 204 shows **Inspected**.
   On a second device already signed in as `staff-01`, tap **Refresh**.

For a shorter demo, begin at step 2 with Room 208, which starts Ready.
An inspector who has already loaded a Ready room can queue the inspection
offline. The confirmed badge stays Ready until the server accepts the action.
The same Sync screen handles retries and stale versions for both roles.

## Local API

| Request | Behavior |
| --- | --- |
| GET /health | Public H2 readiness check |
| POST /auth/login | Send JSON with username and password. Returns token, expiresAt (UTC) and staff (staffId, username and role, either STAFF or INSPECTOR). Missing fields return 400. Incorrect credentials return 401. |
| GET /me | Requires an Authorization header with the Bearer scheme and the issued token. Returns the authenticated staff identity. |
| POST /auth/logout | Send the same Bearer header. Returns 204 and revokes only this session. |

Each random token lasts eight hours. The server keeps sessions in memory, so restarting it invalidates them. Protected requests with missing, invalid or expired credentials return 401. Use the tests to exercise the exchange without copying tokens to terminal history. This loopback fixture uses HTTP for Android development. Keep it local and use only the public demo accounts.

## Session restoration

First sign-in requires the local service. Expo SecureStore holds the issued session and its API origin. The app checks GET /me on relaunch and when returning to the foreground. An unreachable service allows an unexpired saved identity to appear with a verification warning. Retry when the service is reachable. Expired sessions and rejected credentials require signing in again. There is no offline password check. Rooms, room detail and profile require a session.

## Log out and switch accounts

In **My profile**, tap **Log out**. Cancel to stay signed in or confirm to hide the profile and remove the saved session. If secure storage fails, use **Clear session and retry** to finish removal. Back and a fresh launch should both keep the profile inaccessible after logout. Sign in as the second staff member and check the ID changes.

Try confirming logout while the service is unreachable. The phone clears its local session independently. If the revocation request cannot reach a running server, the server token can remain valid until expiry or a service restart. Unfinished changes remain isolated by account.

## Room access rules

GET `/me/rooms` returns authorized rooms in priority and room number order. GET `/rooms/{id}` (for example `/rooms/r1`) checks access again. Both use the role and staff ID from Spring Security. Each result contains id, number, priority, status, updatedAt (UTC status time) and version. A client-supplied staff ID cannot select another account.

- Inspectors can read Ready and Inspected room snapshots across assignments. They cannot see Pending or Cleaning rooms, submit issues or perform cleaning steps. Housekeepers cannot approve inspections.
- Housekeepers see only rooms assigned to them. Check the assignment again for details, status changes, issue reports and attachments, including retries.
- Return 401 for invalid authentication. Give the same 404 for missing and unassigned rooms so another staff member cannot discover them by ID.
- Saved rooms belong to the signed-in staff member and are removed on logout. Queued work stays scoped to its owner. A second user must never see or submit another person's pending work.

## Verify

```bash
(cd backend && ./mvnw verify)
(cd mobile && npm run typecheck && npm test && npx expo install --check)
```

The backend tests exercise multipart issue validation, action replay, stale changes, simulated recovery, the health probe, demo identities, valid and invalid password checks, startup, reset, authentication, expiry and revocation. Run `./mvnw -Dtest=DemoStaffInitializerTest test` inside `backend/` for just the staff checks. The mobile tests cover FIFO delivery, receipt handling, interrupted sends, denied camera access, missing attachments, draft cancellation, the development probe, protected navigation, sign-in errors, secure storage, restoration, logout and late responses after switching accounts. RoomAccessTest checks both housekeepers and direct ID requests. The mobile tests cover filtering, detail, offline restoration, refresh, denial and logout during an unfinished request. The SQLite tests use Node’s built-in SQLite module. Use the Android walkthrough below to check real device storage.

For a separate build and installation on a running x86_64 emulator, run these from `mobile/` after `npm ci`. The generated `android/` directory is local. Keep durable configuration in `app.json`.

```bash
npx expo prebuild --platform android --no-install
(cd android && NODE_ENV=development ./gradlew :app:assembleDebug -PreactNativeArchitectures=x86_64 --max-workers=4)
adb install -r android/app/build/outputs/apk/debug/app-debug.apk
adb reverse tcp:8081 tcp:8081
npm start -- --localhost --port 8081
```

Open **Housekeeping** on the emulator. If Metro cannot load, check port 8081 and the reverse mapping. If the app opens but cannot connect, check the API on port 8080 and the configured host. If the service cannot open the file, check that only one service process is running and the data directory is writable.

## Demo room fixtures

`staff-01` has 204 (High, Pending), 201 (Normal, Cleaning) and 208 (Normal, Ready). `staff-02` has 309 (High, Pending) and 305 (Normal, Inspected). Times are fixed fictional UTC status updates. The service seeds an empty room table after loading staff. To replace the demo room and assignment tables, stop the service, log out on the phone and run once from `backend/`.

```sh
./mvnw spring-boot:run -Dspring-boot.run.arguments=--reset-demo-rooms
```

Restart normally to preserve changes. A server restart invalidates sessions.

## Offline room walkthrough

Rebuild Android after installing expo-sqlite. The debug build uses a private app SQLite file named `assignments.db`. A complete list replaces that staff member's rows in one transaction. A successful detail read updates one record. Each row includes the server status time and version. The phone records a separate fetch time. Keys include the API origin, staff ID and room ID. Logout removes all saved assignment lists and rooms. For a fresh demo, log out before resetting the server fixtures.

1. Sign in online with the first demo account. Check the three assignments and open Room 204. **Filter rooms** combines status and priority. Counts at the top cover the full assignment list. Each detail shows the confirmed status and next action with a separate pending indicator for local requests.
2. Keep Metro and the backend process running. Temporarily redirect the API to an unused port using the emulator steps below. Force-stop the app from Android settings and relaunch within the saved session lifetime. Open Room 204 again. Expect a cached label and fetch time. The room timestamp is the last server status update. Assignments may change while disconnected.
3. Restore API access and press **Try again**. Expect the cached label to disappear after a successful read. A backend restart invalidates tokens and requires a fresh login. A missing local copy requires a connection. An expired or rejected session clears saved rooms. Denied details cannot be opened from cache.
4. Disconnect the API again. From **Profile**, log out and confirm. Relaunch and expect sign-in. Restore access, use the second demo account and check that only 309 and 305 appear. In the demo, the service keeps sessions in memory. Disconnecting the phone preserves these sessions until expiry.

Automated verification uses `./mvnw verify` from backend and `npm run typecheck` and `npm test` from mobile. For reproducible service outages on the emulator, start Metro with `EXPO_PUBLIC_API_URL=http://127.0.0.1:18082` and the backend on port 18082 (`./mvnw spring-boot:run -Dspring-boot.run.arguments=--server.port=18082`). Set `adb reverse tcp:18082 tcp:18082` before login. Point the same mapping at an unused port with `adb reverse tcp:18082 tcp:18083` to simulate failure. Restore the original mapping for recovery. Use a single emulator, leave the Metro port mapped and remove the test mapping afterwards with `adb reverse --remove tcp:18082`.

## Room status API

Use the same bearer session as for the list. Send `PATCH /rooms/r1/status` with JSON such as `{"status":"CLEANING","expectedVersion":0,"actionId":"example-first-clean"}`. Choose a unique action ID per intended change (1–64 letters, digits, underscores or hyphens). Use the version from the confirmed snapshot. The response is the same room shape as GET with the new version and UTC time. The service derives staff identity from authentication. Missing credentials return 401. Missing and unassigned rooms return 404. A 400 includes a code of INVALID_REQUEST or INVALID_TRANSITION. Pending allows Start cleaning, Cleaning allows Mark ready. Only an inspector can send `INSPECTED` for a Ready room.

A stale expectedVersion returns 409 with code STALE_VERSION. Refresh and review the current room before requesting another change. Every accepted step increments the version by one.

Repeated delivery with the same actor, ID, room, target and expected version returns the original snapshot, including its original timestamp. Using that ID for another payload returns 409 ACTION_ID_REUSED. Inspect the H2 room_event table in the demo database after stopping the service. Use `SELECT room_id, status, result_version, COUNT(*) FROM room_event GROUP BY room_id, status, result_version` to count accepted staff steps. Resetting demo rooms also removes this evidence. Log out all clients before resetting.

For an optional automated fixture instead of mobile approval, stop the backend after a room is Ready. From backend run `./mvnw spring-boot:run -Dspring-boot.run.arguments=--inspect-room=r3` once for the seeded Ready room. Log back in and verify room 208 is Inspected. This startup-only fixture advances the version without a staff action. Use a normal startup next time. A repeated inspection or an unknown ID fails startup.

## Online cleaning walkthrough

Rebuild Android with Expo Crypto installed. From the first demo account choose 204, tap Start cleaning and wait for Cleaning before tapping Mark ready. The next step requires inspection. While the response is outstanding, repeated taps are disabled. A rejected command retains the confirmed status for review. Refresh to check the latest assignment after a conflict. If a response is lost, Retry change uses the identity saved in SQLite.

## Offline delivery model

The private SQLite database keeps confirmed rooms separate from pending work in
`outbox_v1`. An increasing sequence orders each API origin and staff member's
actions even when timestamps tie. Each row stores the original ID, version,
room, typed payload, device time, delivery state, attempts and safe error text.
Logging out clears room snapshots and retains unfinished work for the same
account. Finish or resolve outstanding work before resetting the fixtures.

One strict FIFO stops at the first unresolved change. Each queued cleaning step
predicts one version increment, so Start cleaning at v0 and Mark ready at v1
can both be saved offline. Confirmation alone advances the displayed status.
A newer read never rewrites a pending version. Discarding a rejected status
also discards its later same-room dependents after explicit confirmation.
Issue reports check the projected version without incrementing it.

## Verify synchronization

1. Start with a fresh demo. Use the port mapping in the offline walkthrough. Open 204 before interrupting the API. Existing HTTP connections may survive a mapping change. Force-stop and reopen after changing the mapping and verify the cached warning before tapping Start cleaning. Check that Pending remains the confirmed status. Open Sync and inspect the outstanding change.
2. Force-stop and reopen the installed app without changing the mapping, clearing data or restarting the server. The change should still appear. Restore the mapping. A failed connection, timeout, 408, 429 or 5xx schedules another attempt after 2, 4, 8, 16 then 30 seconds while the app runs. NetInfo reconnect, startup, enqueue and Sync now also trigger delivery. A link alone cannot prove the API is reachable.
3. For a conflict, repeat with 201 and Mark ready. While disconnected, sign in as the same staff member on a second client and mark 201 ready. Reconnect the first client. Select Sync → Refresh & review. Compare the requested and current versions. The matching status does not confirm the first client's action. Discard only after reviewing the dependent count. Reopen the room before making a new request.
4. Restarting the service invalidates sessions. A 401 closes protected screens. Sign back in as the original owner to continue. Other permanent rejections stop the queue for explicit review. Inspect the event counts with the query above. The client runs in the foreground and on launch, with no background service.

Android 35 debug verification used a fresh fixture and a real process restart.
Room 309 kept its action ID across two attempts, then automatic retry drained the
queue after reconnection. H2 contained one matching Cleaning event at version 1.
A separate Room 201 conflict left only the competing request in H2.

## Issue rules

Maintenance, Electrical, Plumbing, Missing supplies and Other are the demo
categories. Notes must contain 1–300 UTF-16 units after trimming. One optional
synthetic JPEG or PNG may be up to 5 MiB and 16 million pixels. The server
checks the decoded image and declared type. The fixture stores bytes in H2
to keep one report, attachment and action receipt atomic. This is for small
local demonstrations. Resetting rooms removes reports and attachments too.

POST `/issues` uses bearer authentication and multipart fields `roomId`,
`actionId`, `expectedVersion`, `category` (uppercase, underscores for spaces),
`notes` and optional `photo`. The response contains `reference`. A stale
version blocks a new report with 409. Reports never advance the room. The
issue row is also the event and receipt. An exact replay returns its original
reference. Reusing an ID across action types or changing the report returns 409.

### Try a report

Open an assigned room, choose **Report an issue**, select a category and enter
fictional notes. Choose a synthetic sample from the system picker or tap
**Take photo** and deny the camera permission to continue with text alone.
Cancel selection or remove a photo without clearing the form. A saved photo
is copied to the app's private documents directory before enqueue. A missing
or changed copy stops that item for review. Discard explicitly and make a
new report instead of changing a sent payload. Completed or discarded files
are removed, with another cleanup on sign-in. Confirmed references remain
in Sync until logout. Read-only event checks after stopping the server:

```sql
SELECT room_id, expected_version, issue_reference, OCTET_LENGTH(photo) FROM issue;
SELECT staff_id, action_id, COUNT(*) FROM issue GROUP BY staff_id, action_id;
```

## Local H2 console

The [standard startup](#run-locally) starts the API and H2 console together.
Both use the same file-backed database. With the service running, open [H2 Console](http://127.0.0.1:8080/h2-console/) on the same computer.
Enter these settings and click **Connect**.

| Field | Value |
| --- | --- |
| Driver Class | `org.h2.Driver` |
| JDBC URL | `jdbc:h2:file:./data/housekeeping;IFEXISTS=TRUE` |
| User Name | Leave blank, removing any prefilled value |
| Password | Leave blank |

The console has direct SQL access, including writes. Keep it on a trusted
local machine, never forward the console publicly, and use only SELECT
queries during the recording. Crop the address bar and connection details
out of screenshots. Disconnect after use and stop the local service when
finished. The mobile API still requires a bearer session for protected routes.

Run these queries before and after syncing Room 204. Use **Run** again to
refresh the results. Compare the issue reference with the one in Sync.

```sql
SELECT room_number, status, version FROM room WHERE room_number = '204';

SELECT status, result_version, COUNT(*) AS events
FROM room_event WHERE room_id = 'r1'
GROUP BY status, result_version ORDER BY result_version;

SELECT issue_reference, category, accepted_at
FROM issue WHERE room_id = 'r1' ORDER BY accepted_at DESC;
```

## Reproducible failure controls

Use a disposable local database and an isolated test emulator. For a **new**
run only, clear the test installation in Android settings (erases all work).
Stop any previous backend. From `backend/` run the following. Reset flags
delete the previous demo results. Omit both for a normal restart.

```bash
./mvnw spring-boot:run -Dspring-boot.run.arguments="--reset-demo-staff --reset-demo-rooms"
```

The backend simulates a failure only when a marker file is present. In a second
terminal from `backend/`, use **one** of these before an action.

| Command | Expected observation |
| --- | --- |
| `touch data/fail-next` | One 503 before processing, then retry |
| `touch data/lose-next` | Success committed but receipt replaced by 503, retry returns the original result |
| `touch data/expire-next` | Session revoked, 401, same account must sign back in |

The backend console prints HTTP status and committed totals. Use a clean run
to compare counts and inspect H2 for individual IDs. A simulated 503 after
commit tests lost confirmation. Test an actual connection failure separately
with the port mapping above. No marker files or demo routes are needed in
normal use. Unconsumed markers remain active across restarts.

### Recovery checks performed

On an Android 35 emulator with an isolated fixture, a queued status and issue
survived process death. Logging out offline removed the three cached rooms.
The second staff member saw two assignments and an empty Sync screen. The
original owner resumed both actions. The simulated lost confirmation showed
one status event before and after replay, then one issue. In a separate
write, session expiry and a pre-commit failure preserved the same ID through
reauthentication and successful delivery. Reproduce the service checks with
`./mvnw -Dtest=RecoveryTest,RoomAccessTest,IssueApiTest test` from backend.
These checks use fictional local data. App sandboxing and owner-scoped queries
do not provide separate encryption for each owner's files.

## Fresh checkout verification

Use a clean directory with only the repository contents. Ensure the service
port is free and the test database is disposable. From the repository root:

```bash
(cd backend && ./mvnw -q verify)
(cd mobile && npm ci && npm run typecheck && npm test && npx expo install --check)
```

Start the backend with `./mvnw spring-boot:run` from `backend/`. Check `curl -fsS http://127.0.0.1:8080/health`
for UP. Sign in after a fresh seed or explicit reset to check three assignments
for `staff-01` and two for `staff-02`. On a fresh seed, `inspector-01` sees 208 as Ready and 305 under Inspected. Use the same API origin throughout one test.
Neither the assessment nor any local development notes are needed to run it.

## Standalone Android demo

The local assessment APK targets an **x86_64 emulator**. It includes the
JavaScript bundle and does not require Metro. The generated release variant
uses the Expo template's debug signer for local evaluation only. It is not
a store build or an ARM phone package. Build from the repository root with
the Android toolchain above. The script overwrites the generated release
manifest and loopback network configuration inside ignored `mobile/android`.

```bash
(cd mobile && npm ci && bash build-demo.sh)
adb install -r mobile/android/app/build/outputs/apk/release/app-release.apk
adb reverse tcp:8080 tcp:8080
adb shell am start -n com.example.housekeeping/.MainActivity
```

Run the backend on the host as above. If given the standalone APK separately,
use its path with `adb install -r` and skip the build. Reapply the mapping
after reconnecting a device. Release HTTP is permitted only to 127.0.0.1.
Unlike the debug example, the standalone APK always calls **device port
8080**. For a backend on host port 18088 map `adb reverse tcp:8080 tcp:18088`.
To simulate an outage redirect to an unused port with
`adb reverse tcp:8080 tcp:18089`, force-stop and reopen while still mapped
to the unused port. Check the cached label **before** saving work. Force-stop
and reopen again to verify persistence, then restore the actual mapping.
Never clear app data in the middle of this test.

```bash
adb shell am force-stop com.example.housekeeping
adb shell am start -n com.example.housekeeping/.MainActivity
```

## Known limitations

This project is a local fixture. H2 is authoritative. A small per-staff
transaction lock protects accepted IDs across the two write types. The mobile
database and document files use the app sandbox. Sign-in requires a live
service and an unsaved draft can be lost on process termination. A blocked
queue item pauses all later work for that account. The app does not provide
guaranteed background delivery or automatic rewriting of stale versions.

The reference target is an Android 35 x86_64 emulator. A physical phone and
TalkBack were not verified. AI assistance included implementation, tests,
debugging, documentation and emulator operation. Independent candidate
review remains part of the handover.

## Before sharing a source snapshot

Run `bash scripts/check-repository.sh` from a Git checkout. It checks the
staged file list against repository exclusions, verifies required setup
files and checks staged whitespace. Also review the diff for sensitive
content inside allowed files. For a clean source snapshot use
`git archive --format=zip -o ../housekeeping-source.zip HEAD` from the
repository root after committing the intended changes. The archive contains
only files from that commit.

## Trace a saved report

Follow a plumbing report for Room 204 while Cleaning is still pending.

1. [Projection](mobile/src/sync/projection.ts) predicts v1 from Pending v0
   and the queued Cleaning step. [Enqueue](mobile/src/sync/queue.ts) stores
   the report with expected version 1. The displayed room stays Pending.
2. The [worker](mobile/src/sync/worker.ts) delivers Cleaning first, then
   [sends the report](mobile/src/api/issues.ts) with its saved ID.
3. [RoomService.report](backend/src/main/java/com/example/housekeeping/room/RoomService.java)
   looks up a previous receipt before checking the current version for a
   new report. An exact retry can recover the original reference even if
   the room has since advanced to Ready.
4. In SQLite, `complete` records the reference and removes the queued item
   in one transaction. File cleanup follows the commit.

To change the set of issue categories, keep the mobile `categories` list and
[Issue.Category](backend/src/main/java/com/example/housekeeping/room/Issue.java)
in sync. Check the form, multipart validation and replay using a new fixture.
Run the focused checks from the repository root.

```bash
(cd backend && ./mvnw -q -Dtest=IssueApiTest,RecoveryTest test)
(cd mobile && npm run typecheck && npm test -- worker photo)
```

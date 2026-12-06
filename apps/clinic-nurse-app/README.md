# Clinic nurse tablet

Android kiosk for the clinic nurse board. It signs in with the clinic staff login and shows today's procedures for that nurse — the same four columns and the same check-in call as `https://clinic.era-365.online/nurse?mine=1`.

Package: `online.era365.nurse`. Device-admin receiver: `online.era365.nurse.AdminReceiver`.

Landscape only. The board is sized for a 9.5–10.5 inch tablet: four equal columns fill the width and the height under a single header line. Each column scrolls on its own. Time and room sit on one line, the guest name is the large line, and Check-in is a 48dp target.

Expo Go is not used. Build with EAS (`eas build -p android --profile preview`) or `npx expo prebuild --platform android`.

## Config

| Variable | Meaning |
|---|---|
| `EXPO_PUBLIC_CLINIC_URL` | Clinic origin. Default `https://clinic.era-365.online`. |
| `EXPO_PUBLIC_UPDATE_URL` | Folder that serves `version.json` and APK files. Default `https://app.era-365.online/tablet-apps/nurse`. |
| `EXPO_PUBLIC_KIOSK_PIN_HASH` | PBKDF2-SHA256 service PIN hash (`pbkdf2-sha256$<iter>$<saltHex>$<hashHex>`). Required for admin/kiosk exit. Generate with `node scripts/make-pin-hash.mjs`. Inject via EAS secret — never commit a plaintext PIN. |

`version.json`:

```json
{ "versionCode": 12, "apkUrl": "https://app.era-365.online/tablet-apps/nurse/Clinic-Nurse-12.apk" }
```

The release file name is `Clinic-Nurse-release.apk` (`base.archivesName` in the Android gradle file, applied by `plugins/withKiosk.js` on prebuild). Upload that file (or a copy named in `apkUrl`) next to `version.json`. Org id is not part of the URL: one nurse APK serves every clinic.

Every APK must be signed with the same EAS key or Android will refuse the silent install.

## Device owner (one time per tablet)

Factory-reset the tablet and do not add a Google account. Install the APK, then:

```text
adb shell dpm set-device-owner online.era365.nurse/.AdminReceiver
```

After that the app is the home screen, the status bar stays hidden, and APK updates install without a dialog. A reboot opens the app again.

Silent update relaunch: after `PackageInstaller` replaces the APK the process is killed (full install). Before commit, `online.era365.nurse.cover` covers the screen. `InstallResultReceiver`, `MY_PACKAGE_REPLACED`, and exact alarms at 3s/10s bring `MainActivity` back with `NEW_TASK|CLEAR_TASK|CLEAR_TOP`, then lock task + HOME preferred activity are applied again. The download lives only under `filesDir/updates/update.apk` and is deleted when install finishes (success or failure).

PIN exit (service hash from `EXPO_PUBLIC_KIOSK_PIN_HASH` / `BuildConfig.ADMIN_PIN_HASH`): five taps top-right, then PIN. Rate limit: 5 failures → 60 s lockout. Error screens never show the PIN. Resume only via «Return to kiosk» or reboot — not on plain `onResume`.

Honest caveat: a motivated attacker with the APK can still brute-force the hash offline. The win is no plaintext PIN in the repo, docs, or on-screen error copy. Already-installed tablets keep working on the old APK until the next rebuild.

JS verification uses `crypto.subtle` PBKDF2 when available; if SubtleCrypto is missing on a given Hermes build, the JS path fails closed (native Kotlin `SecretKeyFactory` still verifies when the admin chrome runs).

Without device owner the app only pins the screen. The nurse can leave by holding Back, and the app does not start on boot.

## Releases

- Native APK: `eas build -p android --profile preview` (or `gradlew assembleRelease -PadminPinHash=…` after prebuild). Copy the APK into `era-orchestrator/apps/web/tablet-apps/nurse/` on the server and bump `version.json`. The tablet checks on launch and every six hours.
- JavaScript only: `eas update --channel preview` after `eas init` replaces the placeholder project id in `app.json`.

## Tests

`npm test` runs the place-order unit test.

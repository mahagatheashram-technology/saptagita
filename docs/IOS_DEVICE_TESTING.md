# Local iOS device testing

Status recorded October 20, 2026 (America/New_York). Branch `codex/ios-device-testing` starts at fetched `origin/release/android-1.0.4` (`08b3cee`). The original release checkout's `.gitignore` edits and untracked `docs/IOS_APP_STORE_READINESS_AUDIT.md` were preserved. No applicable AGENTS.md was found in the checkout or ancestor directories.

## Scope and native route

This is local physical-device preparation, not an App Store candidate. Expo SDK 54 / React Native 0.81.5 already support native iOS. Use the generated Xcode workspace and a **Release configuration with development signing**: it embeds Hermes JavaScript and audio assets and launches without Metro. Release configuration does not mean App Store distribution. The existing shipping configuration requires the live Clerk instance and release Convex URL.

Expo Go is insufficient for this QA: it has its own bundle ID, scheme, entitlements, and bundled native modules, and this app intentionally disables reminders there. `expo-dev-client` is not installed; the EAS development profile requests it but is not the route used here. A plain `expo run:ios` debug app can use Metro; it does not need that package. Do not call a JS export a native build.

Changes:

- Align Expo to `~54.0.37` and expo-constants to `~18.0.14`, retaining SDK 54, new architecture, React Native 0.81.5, and Android code 6.
- Explicit iOS build number `1` (increment before a later store upload).
- Remove unused remote-notification background execution and APNs entitlement through an iOS-only config plugin. The SDK 54 notifications plugin otherwise adds APNs unconditionally. Runtime notification permission is still required for local reminders.
- Adopt UIKit scenes in an iOS prebuild plugin for this Mac's Xcode 27 / iOS 27 SDK. Move React window startup to the scene, preserve initial URL/user activity launch options, and forward warm links and Expo lifecycle subscribers. Keep single-scene support. No native edits depend on retaining the ignored `ios/` folder.
- Make sign-in content scroll while the keyboard is visible. Correct the OAuth error label for native callbacks.
- Pin native pod resolution in `native/ios.Podfile.lock`. Add prepare/build/verify/install scripts and a compiled Expo-mod regression test.

[Expo local native builds](https://docs.expo.dev/guides/local-app-development/), [Apple scene requirement](https://developer.apple.com/documentation/uikit/transitioning-to-the-uikit-scene-based-life-cycle), and [Expo's upstream Xcode 27 issue](https://github.com/expo/expo/issues/46664) explain the relevant native constraints. The scene adapter is a project compatibility change, not a claim that SDK 54 has full upstream Xcode 27 certification. Real launch/auth/resume QA remains mandatory.

## Prerequisites and signing

Verified tools on this Mac: Xcode 27.0 (`27A266a`), iPhoneOS SDK 27.0, Node 22.18.0. CocoaPods 1.17.0 was installed with Homebrew (its bundled Ruby is 4.0.7). No usable simulator runtime is installed. Build output was placed on the external volume because the internal disk has limited free space.

An existing Apple Development identity belongs to team `U28VACMAZ7` and expires October 5, 2027. Initially only another app's profile was cached, and the first signed attempts failed with:

```
No Accounts: Add a new account in Accounts settings.
No profiles for 'com.mahagathe.saptagita' were found.
```

**Resolved during the October 20 follow-up:** Xcode's Apple Accounts UI showed the existing Personal Team despite the CLI error. Opening this workspace, selecting the `saptagita` target → Signing & Capabilities → Team → **Nithin Sameer Yerramilli (Personal Team)** created the correct development profile, including the connected iPhone. The subsequent CLI build, signature verification, installation, and launch all succeeded. The existing signing certificate was used; no credentials were changed or agreements accepted.

If setup is repeated on another Mac, the user signs into **Xcode → Settings → Apple Accounts** and resolves any Apple security/account/agreement prompt themselves. Select the team in the target's signing settings before retrying if the CLI cannot provision. Do not reuse another app's provisioning profile or change the release bundle ID silently. Personal Team installs require periodic re-signing: the verified profile expires **October 27, 2026 at 9:15:23 p.m. America/New_York** (`2026-10-28 01:15:23 UTC`). Rebuild/reinstall with a renewed profile when necessary. Paid program enrollment is separately needed for store distribution. See [Apple membership comparison](https://developer.apple.com/support/compare-memberships/).

Xcode knows iPhone **Sam**, UDID `00008150-000855E60C07801C`, iPhone 17 Pro, iOS 27.2, paired with Developer Mode enabled. It was initially unavailable, then was confirmed connected over **wired USB** during this session. Keep it unlocked through pairing/install and accept Trust if prompted. If Developer Mode is disabled on another phone, enable it under Settings → Privacy & Security and follow the phone's restart prompts. Do not unpair or erase the phone to troubleshoot.

## Reproduce preparation and compile

Run from this feature checkout, not the release checkout:

```sh
cd /Users/sameer/.codex/worktrees/ios-device-testing/sapta-gita
export PATH=/Users/sameer/.nvm/versions/node/v22.18.0/bin:/opt/homebrew/bin:$PATH
node --version
xcodebuild -version
pod --version
npm ci --no-audit --no-fund
npm run ios:prepare
```

Alternatively use `nvm use` with this repo's `.nvmrc`. Use npm/package-lock consistently. `ios:prepare` generates iOS, restores the reviewed pod lock, then runs `pod install --deployment`; it deliberately rejects dependency drift. After an intentional native dependency update, run normal `pod install --project-directory=ios`, review the resulting lock, and copy `ios/Podfile.lock` to `native/ios.Podfile.lock`. Never run prepare/pod install concurrently with an Xcode build. Native folders are generated and ignored; keep durable changes in Expo config/plugins.

Configure ignored `.env.production` privately with the same two **public** values used by the existing release: `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` (live) and `EXPO_PUBLIC_CONVEX_URL=https://quick-tiger-684.convex.cloud`. Existing private env files were copied into this checkout without displaying their contents. The build helper loads only `EXPO_PUBLIC_*` values from the selected env file, with explicit shell values taking priority; `IOS_ENV_FILE` can select another private file. It never runs Convex deployment. Do not commit env files or credentials.

Compile for ARM64 before signing is available:

```sh
export IOS_BUILD_DIR=/Volumes/NithinSameer/Personal/Mahagathe/sapta-gita-ios-build/DerivedData
npm run ios:build:usb -- --unsigned
npm run ios:verify -- --unsigned
```

An unsigned app cannot be installed on an iPhone. This path checks compilation, bundling, and built-app contents only; it cannot establish launch or feature behavior.

## Sign, verify, install, and launch over USB

After selecting the available team in Xcode's target signing settings:

```sh
xcrun devicectl list devices
security find-identity -v -p codesigning
export IOS_TEAM_ID=U28VACMAZ7   # only if Xcode confirms this is the selected usable team
export IOS_DEVICE_ID=00008150-000855E60C07801C  # use the physical UDID, not CoreDevice's UUID
export IOS_BUILD_DIR=/Volumes/NithinSameer/Personal/Mahagathe/sapta-gita-ios-build/DerivedData
npm run ios:build:usb
npm run ios:verify
npm run ios:install:usb
```

The signed build enables automatic **development** provisioning with `-allowProvisioningUpdates`. It may request access to the existing signing private key; the user handles any Keychain/Xcode prompt. It does not accept Apple agreements or buy membership. If account/team selection is needed, open `ios/saptagita.xcworkspace`, select the `saptagita` target → Signing & Capabilities → Automatically manage signing → your team. Register the connected phone through Xcode if required, then retry. No export/IPA/App Store record is required for direct `.app` installation.

The verifier checks the actual app's bundle ID, device platform/ARM64 architecture, embedded JS, URL scheme, scene manifest, ATS setting, absence of microphone and remote-background permissions, and parsable privacy manifests. For signed builds it additionally verifies the code signature, development entitlement, team/application identifiers, profile expiry, absence of APNs, and selected UDID membership. This is not a complete App Privacy or store manifest compliance audit.

`ios:install:usb` refuses unsigned artifacts, verifies first, installs with `devicectl`, and launches `com.mahagathe.saptagita`. Confirm visible UI and continued process survival; a successful CLI launch alone does not prove the JS screen rendered. If iOS requests developer trust, follow its Settings → General → VPN & Device Management prompt. For logs, use Xcode Devices and Simulators / device console, or `xcrun devicectl device process launch --device "$IOS_DEVICE_ID" --terminate-existing --console com.mahagathe.saptagita` (stop the attached console when done). Avoid copying account tokens or personal data from logs.

For later JS iteration, `npm run ios -- --device "$IOS_DEVICE_ID"` builds Debug and starts Metro; the Mac and phone must be able to reach the Metro URL. Rebuild Release to test unplugged startup. The local native method follows [Expo's documented build flow](https://docs.expo.dev/guides/local-app-development/).

## Physical-device QA checklist

**Installed and visibly launched on the physical iPhone in the October 20 follow-up.** The initial screenshot shows the rendered Google/Email sign-in screen. A subsequent capture after a cold launch with `saptagita://oauth-native-callback` shows an authenticated Today's Reading screen, Chapter 5 / Verse 18, with Devanagari text, translation, audio controls, progress/navigation, and tabs rendered. The app process remains running. The agent did not operate sign-in controls or enter credentials, so the authentication steps themselves were not observed; callback dispatch/relaunch is not a complete OAuth validation. Other runtime cases below remain pending unless explicitly checked. Record device/OS, build commit, timestamp, pass/fail, and reproduction steps. The current backend is production: **do not create QA users/communities, change bookmarks/profiles/progress, or run destructive flows against production under this task's no-production-data-change constraint**. Even sign-in can synchronize a user. Obtain an approved test environment/account/workflow before agent-driven mutation-dependent cases; do not deploy one as part of this task.

- [ ] Install, cold launch, force quit/relaunch, unplug USB, restart phone; no Metro dependency or native/JS crash. Check scene reconnect and return from Settings.
- [ ] Google browser OAuth completes at `saptagita://oauth-native-callback`; cancellation returns cleanly; failure is visible; session survives relaunch. Check callback while app is warm and from cold launch. Inspect allowed Clerk redirect configuration if rejected; do not change provider credentials implicitly.
- [ ] Email first/returning sign-in and code entry; keyboard avoids controls on a small screen/large text; cancel/resend/errors. Apple login remains unused and deferred to store work.
- [ ] Today reader loads the existing seven-verse set, vertical scroll and swipes cooperate, gesture hints dismiss, repeated/rapid swipes remain stable; approved completion tests update progress once.
- [ ] Telugu and Devanagari combining marks, conjuncts, line wrapping, and long verses render without clipping. Source uses iOS system Sangam MN families and preserves Android fallback; verify actual device glyphs and larger Dynamic Type/VoiceOver.
- [ ] Audio play/pause/replay, switching verses, opening/closing bookmark detail, silent switch, headphones/Bluetooth, interruption (call/Siri), background/resume. Existing code selects playback in silent mode and disables background playback; real sound/interruption behavior is unverified.
- [ ] Library list/buckets, bookmark detail scroll, save/remove, share sheet, keyboard in bucket creation, home-indicator clearance. Mutation cases require the approved test context.
- [ ] Profile/calendar/settings, display-name keyboard, safe-area/tab bar, public/private community picker and search. Create/join/leave/ownership/deletion cases require an approved isolated test context and are otherwise deferred.
- [ ] Local reminders: allow/deny permissions, choose a time a few minutes ahead, background/lock phone and receive exactly one alert; tap enters Today. Toggle off clears schedule; time persists after relaunch; completed-day suppression, sign-out clearing, timezone/DST changes, foreground/resume reconciliation. Source queues a rolling 30-day horizon; long inactivity behavior needs explicit validation. Foreground alert presentation is not proof of background delivery (and vice versa).
- [ ] Supported iPad layouts/sheets/keyboards and small iPhone sizes; large text, screen reader, reduced motion, offline/poor connectivity and session expiry. Android smoke test the shared sign-in layout and unchanged reading/reminder flows after patch alignment.

## Verification performed in this session

| Check | Result | Boundary |
| --- | --- | --- |
| `npm test` | **95 passed, 0 failed** | Includes compiled Expo mods; no physical UI coverage |
| `npx tsc --noEmit` | Passed | Shared TypeScript only |
| `npx expo install --check` | Passed after patch alignment | SDK 54 compatibility check |
| `check:auth-release`, `check:env-parity`, `git diff --check` | Passed | Local checks, not remote Clerk/account verification |
| `npm run ios:prepare` | Passed with CocoaPods `--deployment` | Generated workspace and pinned pods |
| `ios:build:usb -- --unsigned` | **Xcode `BUILD SUCCEEDED`** | Final scene adapter compiled; physical iPhoneOS ARM64 Release binary, not a JS export |
| `ios:verify -- --unsigned` | Passed | Version 1.0.4 / build 1, minimum iOS 15.1, embedded JS, OAuth scheme, scene manifest, 11 parsable privacy manifests; app approximately 66 MiB |
| USB discovery | Connected, wired, paired, Developer Mode enabled | iPhone 17 Pro / iOS 27.2 |
| `ios:build:usb` signed retry after selecting Personal Team in Xcode | **Xcode `BUILD SUCCEEDED`** | Development profile includes the exact connected phone; existing Apple Development identity used |
| Actual signed entitlements / profile | **Passed** | Strict/deep code-signature verification; matching team/application ID, development profile, phone UDID membership, profile expiry, no APNs entitlement |
| USB installation / launch | **Succeeded** | `devicectl` confirms version 1.0.4 / build 1 installed; process survives; screenshots show sign-in initially and Today's Reading subsequently |
| Cold callback-URL launch / reading rendering | **Observed on device** | App survives relaunch with callback URL; subsequent screenshot shows authenticated reader and an unclipped Devanagari verse sample. Exact login steps were not observed |
| Interactive feature QA | **Pending** | Full OAuth/email/cancellation, swiping/completion, Telugu and broader typography, audible playback/interruption, bookmarks/social/profile mutations, reminder delivery, unplugged/restart tests |
| Dependency security policy | Failed | Separate release blocker described below |

Build products remain at `/Volumes/NithinSameer/Personal/Mahagathe/sapta-gita-ios-build/DerivedData/Build/Products/Release-iphoneos/saptagita.app`. Signed verification is saved at `/Volumes/NithinSameer/Personal/Mahagathe/sapta-gita-ios-build/verification.json`; device screenshots are `/Volumes/NithinSameer/Personal/Mahagathe/sapta-gita-ios-build/first-device-launch.png` and `/Volumes/NithinSameer/Personal/Mahagathe/sapta-gita-ios-build/cold-callback-launch.png` (local evidence, not committed). The installed code comes from feature commit `00782e9`; this follow-up changes documentation only. The successful signed native build log is `/tmp/sapta-ios-personal-team-build.log`. Earlier diagnostics are `/tmp/sapta-ios-build-final.log`, `/tmp/sapta-ios-signing-retry.log`, `/tmp/sapta-ios-tests-final.log`, `/tmp/sapta-ios-prepare.log`, and `/tmp/sapta-ios-audit.log` (temporary files; not committed).

**Immediate device-install goal achieved.** Next is the physical feature checklist with approved test-data access for flows that write to the backend. Store enrollment/readiness remains separate. The installed app embeds its JavaScript/assets and does not require Metro or Expo Go.

## Deferred release work

The point-in-time audit in the original checkout remains background context. Re-check Apple login/provider configuration, privacy/support entry points, social moderation, account deletion/provider revocation, store metadata, rights, distribution signing, and iPad scope before submission. No Apple sign-in capability was added for USB testing. No EAS iOS build, store submission, production backend deployment, or merge to release was performed. The agent did not operate app controls that mutate production data; independent user interactions on the phone were not audited.

The dependency gate currently reports **1 critical, 33 high, 21 moderate, 1 low package findings**, with **29 unapproved critical/high advisories** after compatible Expo patch alignment. These are `npm audit --omit=dev`/the repository's policy classifications, not a demonstrated iOS runtime exploit assessment. Resolve and trace reachability separately before release; this local build does not claim readiness.

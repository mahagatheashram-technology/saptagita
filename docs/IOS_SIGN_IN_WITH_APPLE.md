# Sign in with Apple (iOS 1.0.4, build 3)

Team `MAHAGATHE` (`24HR249HB4`), bundle ID `com.mahagathe.saptagita`, last TestFlight build `2`. This branch sets `ios.buildNumber` to `3`.

## What the app does

| Area | Behavior |
| --- | --- |
| Sign-in screen (iOS) | The first tab is **Apple or Google**. It shows Apple's native black **Continue with Apple** button above **Continue with Google**, at the same height and corner radius. Email stays on its own tab. Android and web show only Google and email, as before. |
| Auth | The native `ASAuthorization` sheet runs through `expo-apple-authentication`. The identity token goes to Clerk as `oauth_token_apple`. A new user is transferred to sign-up. The name Apple shares the first time is forwarded as `firstName`/`lastName`. If Clerk rejects name fields, the app retries without them. |
| Cancellation | Closing the Apple sheet does nothing and shows no alert. Other failures (no Apple Account, Clerk misconfiguration, network, restricted sign-up) show calm copy that points to Google or email. |
| Returning users | Clerk signs returning Apple users straight in. A hint asks returning readers to use the method they signed up with, so they keep their streak. |
| Account linking | Clerk links an Apple sign-in to an existing account when Apple returns a verified email that matches it. A Hide My Email relay address never matches, so it creates a new account. That's why the hint is there. |
| Private relay | A relay address is never used as the public display name. New users get their Apple name or "Reader". The profile shows "Private email via Apple" instead of the random address. |
| Revoked credential | On launch and on foreground, the app checks `getCredentialStateAsync`. It also listens for Apple's revoke notification. If the person removes Sapta Gita under Settings › Apple Account › Sign in with Apple, they are signed out. |
| Account deletion | For Apple accounts, Profile › Account › Delete account first asks Apple for a fresh authorization code, before anything is deleted. The Convex action `appleAuth:revokeSignInWithApple` exchanges that code and revokes the token through Apple's REST API. Then the existing resumable deletion runs: Convex data, then the Clerk identity, then sign-out. Cancelling the Apple sheet stops deletion with nothing deleted. A missing key, a different Apple Account on the device, or an Apple outage is logged and deletion continues, so deletion is never blocked. |

Clerk does not see a refresh token in the native flow, because it only receives the identity token. The app therefore cannot rely on Clerk to revoke Apple tokens.

## External configuration (owner: release manager)

### 1. Apple Developer (developer.apple.com › Certificates, Identifiers & Profiles)

1. **Identifiers** › `com.mahagathe.saptagita` › **Capabilities**: tick **Sign In with Apple**. Choose **Enable as a primary App ID** and save. Existing provisioning profiles become invalid. EAS regenerates them on the next build (managed credentials sync the `com.apple.developer.applesignin` entitlement). Confirm the capability is still ticked afterwards.
2. **Keys** › **+**: name the key `Sapta Gita Sign in with Apple` and tick **Sign in with Apple**. Under **Configure**, set the primary App ID to `com.mahagathe.saptagita`, then save, register and download the `.p8` file. You can download it only once, so store it in the team vault. Record the **Key ID**.
3. *(Only if Clerk's production Apple form requires a Services ID.)* **Identifiers** › **+** › **Services IDs**: create, for example, `com.mahagathe.saptagita.signin`. Enable Sign in with Apple with primary App ID `com.mahagathe.saptagita`, and use the domain and return URL that Clerk displays.
4. **Services** › **Sign in with Apple for Email Communication** › **Configure**: add the email source Clerk sends from. Clerk Dashboard › Emails/Domains shows it (it looks like `bounces+…@clkmail.<your-domain>`). Add the sending domain too. Without this step, Clerk emails never reach Hide My Email users.

### 2. Clerk Dashboard (production instance)

0. **Check the result.** `curl -s https://clerk.mahagathe.org/v1/environment | grep -o oauth_apple` must print `oauth_apple`. On 2026-12-16 it did not: production listed only `oauth_google`. A device test then failed with Clerk's error "oauth_token_apple does not match one of the allowed values for parameter strategy". Build 3 now shows "Sign in with Apple isn't available right now" for this case instead of the raw error.
1. **Native applications** › add iOS: App ID Prefix `24HR249HB4`, Bundle ID `com.mahagathe.saptagita`. If this is missing, Clerk answers `authorization_invalid` (403) and the app shows "Sign in with Apple isn't available right now".
2. **SSO connections** › **Add connection** › **For all users** › **Apple**: turn on **Enable for sign-up and sign-in**. Production asks for custom credentials. Enter Team ID `24HR249HB4`, the Key ID and `.p8` from step 1.2, and the Services ID from step 1.3 if the form requires it.
3. **User & authentication**:
   - Keep **Allow users to delete their accounts** on. The app already depends on this.
   - Optional: turn on **First and last name** so Apple-shared names are stored. Leave it optional, not required.
   - Check that no extra required sign-up field exists that Apple can't supply, such as phone or username. If one does, Apple sign-up ends in `missing_requirements`, and the app tells the person to use Google or email.
4. Leave the existing Google connection and email-code settings unchanged.

### 3. Convex production (`quick-tiger-684`)

Add the revocation key. The private key is a secret, so set it from a terminal and never commit it.

```sh
npx convex env set APPLE_TEAM_ID 24HR249HB4 --prod
npx convex env set APPLE_SIGN_IN_KEY_ID <KEY_ID> --prod
npx convex env set APPLE_SIGN_IN_PRIVATE_KEY "$(cat AuthKey_<KEY_ID>.p8)" --prod
# Optional; defaults to com.mahagathe.saptagita
npx convex env set APPLE_SIGN_IN_CLIENT_ID com.mahagathe.saptagita --prod
npx convex deploy
```

The deploy only adds the `appleAuth:revokeSignInWithApple` action. Existing Android and iOS builds are unaffected. If build 3 ships before this deploy, or before the env vars are set, deletion still works. Revocation is logged as `failed` or `not_configured` in Convex logs.

### 4. EAS build

`eas build -p ios --profile testflight`. With `appVersionSource: local` and `autoIncrement`, EAS raises the build number from `3` to `4`. Either value is above build 2. To keep exactly `3`, use the `production` profile, or build with auto-increment disabled.

### 5. App Store Connect

- In App Review notes, say that Sign in with Apple is offered on the sign-in screen, and that deletion is under Profile › Account › Delete account and revokes Sign in with Apple.
- App Privacy: Name and Email are already collected for Google and email accounts. Confirm that the existing answers cover Apple accounts too.

## Device tests still needed (physical iPhone, TestFlight build)

Use one Apple Account that has never signed in to Sapta Gita, and one that has.

1. **New user, share email.** Continue with Apple, then share your email. Expected: you land on Today, the profile shows your Apple name and email, and a Clerk user exists with an Apple external account.
2. **New user, Hide My Email.** Expected: the profile email reads "Private email via Apple", and the leaderboard and community name is your Apple name or "Reader". It must never show a relay address.
3. **Cancel.** Open the Apple sheet, then close it. Expected: no alert, and you stay on the sign-in screen.
4. **Returning Apple user.** Sign out, then Continue with Apple. Expected: the same account and streak come back, and no sign-up runs.
5. **Linking.** Use an Apple Account whose email matches an existing Google or email account, and share the real email. Expected: you are signed in to the existing account. Repeat with Hide My Email. Expected: a separate new account is created.
6. **Revocation from Settings.** Go to Settings › Apple Account › Sign in with Apple › Sapta Gita › Stop Using, then return to the app. Expected: you are signed out.
7. **Deletion.**
   - Delete the account, confirm the alert, then confirm the Apple sheet. Expected: the account is deleted and you are signed out. The app disappears from Settings › Sign in with Apple. Convex logs show no `revocation incomplete` warning.
   - Repeat, but cancel the Apple sheet. Expected: "Account deletion was stopped before anything was deleted". Retry works.
8. **Errors.** Try with no Apple Account signed in on the device, and in airplane mode. Expected: friendly alerts, no crash.
9. **Regression.**
   - Google sign-in and email-code sign-in on iOS.
   - On Android (`eas build -p android --profile preview`): Google and email only, with no Apple UI.
   - Streak Restore card and deletion for a Google user, which must show no Apple prompt.

import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import test from "node:test";

const { expo } = JSON.parse(readFileSync(new URL("../app.json", import.meta.url), "utf8"));

test("compiled Expo mods keep local iOS reminders independent of APNs and preserve Android", () => {
  const output = execFileSync(process.execPath, [
    "node_modules/expo/bin/cli", "config", "--type", "introspect", "--json",
  ], {
    cwd: new URL("../", import.meta.url),
    env: { ...process.env, EXPO_NO_DOTENV: "1" },
    encoding: "utf8", maxBuffer: 10 * 1024 * 1024,
  });
  const config = JSON.parse(output);
  const ios = config._internal.modResults.ios;
  assert.equal(ios.entitlements["aps-environment"], undefined);
  assert.ok(!ios.infoPlist.UIBackgroundModes?.includes("remote-notification"));
  assert.ok(ios.infoPlist.CFBundleURLTypes.some((type) => type.CFBundleURLSchemes.includes("saptagita")));
  assert.equal(config.ios.bundleIdentifier, "com.mahagathe.saptagita");
  assert.equal(config.ios.buildNumber, expo.ios.buildNumber);
  assert.equal(ios.infoPlist.UIApplicationSceneManifest.UIApplicationSupportsMultipleScenes, false);
  assert.equal(ios.infoPlist.UIApplicationSceneManifest.UISceneConfigurations.UIWindowSceneSessionRoleApplication[0].UISceneDelegateClassName, "$(PRODUCT_MODULE_NAME).SaptaSceneDelegate");
  assert.equal(config.android.package, "com.mahagathe.saptagita");
  assert.equal(config.android.versionCode, expo.android.versionCode);
});

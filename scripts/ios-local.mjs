import { spawnSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import dotenv from "dotenv";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
process.chdir(root);
const [action, ...flags] = process.argv.slice(2);
const unsigned = flags.includes("--unsigned");
const buildDir = path.resolve(process.env.IOS_BUILD_DIR || ".expo/ios-build");
const app = path.join(buildDir, "Build/Products/Release-iphoneos/saptagita.app");
const env = { ...process.env, NODE_BINARY: process.execPath };

function run(command, args) {
  const result = spawnSync(command, args, { cwd: root, env, stdio: "inherit" });
  if (result.error) throw result.error;
  if (result.status !== 0) process.exit(result.status || 1);
}

function verify() {
  run("python3", ["scripts/verify-ios-app.py", app, ...(unsigned ? ["--unsigned"] : [])]);
}

if (process.platform !== "darwin") throw new Error("Local iOS builds require macOS and Xcode.");
if (flags.some((flag) => flag !== "--unsigned")) throw new Error("Unknown flag.");

switch (action) {
  case "prepare": {
    run(process.execPath, ["node_modules/expo/bin/cli", "prebuild", "--platform", "ios", "--no-install"]);
    // Preserve pod resolution across clean Expo prebuilds. npm ci pins JS/native
    // module sources; --deployment rejects unexpected CocoaPods lockfile drift.
    copyFileSync("native/ios.Podfile.lock", "ios/Podfile.lock");
    run("pod", ["install", "--project-directory=ios", "--deployment"]);
    break;
  }
  case "build": {
    if (!existsSync("ios/Pods/Manifest.lock")) throw new Error("Run npm run ios:prepare first.");
    if (!unsigned && !env.IOS_TEAM_ID) throw new Error("Set IOS_TEAM_ID to the team shown in Xcode, or pass --unsigned for compile-only verification.");
    const envFile = process.env.IOS_ENV_FILE || ".env.production";
    if (!existsSync(envFile)) throw new Error(`Missing ${envFile}; see docs/IOS_DEVICE_TESTING.md.`);
    const values = dotenv.parse(readFileSync(envFile));
    // Only public app configuration enters this build helper; never load backend
    // admin/deploy secrets from the env file. Explicit shell values take priority.
    for (const [key, value] of Object.entries(values)) {
      if (key.startsWith("EXPO_PUBLIC_") && !(key in env)) env[key] = value;
    }
    if (!env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY?.startsWith("pk_live_")) {
      throw new Error("Release runtime requires a live Clerk publishable key (existing app invariant).");
    }
    if (env.EXPO_PUBLIC_CONVEX_URL !== "https://quick-tiger-684.convex.cloud") {
      throw new Error("Release runtime must match the existing release backend; this command never deploys it.");
    }
    env.NODE_ENV = "production";
    env.EAS_BUILD_PROFILE = "production";
    mkdirSync(buildDir, { recursive: true });
    run("xcodebuild", [
      "-workspace", "ios/saptagita.xcworkspace", "-scheme", "saptagita",
      "-configuration", "Release", "-destination", "generic/platform=iOS",
      "-derivedDataPath", buildDir,
      ...(unsigned ? ["CODE_SIGNING_ALLOWED=NO"] : [
        "-allowProvisioningUpdates", `DEVELOPMENT_TEAM=${env.IOS_TEAM_ID}`, "CODE_SIGN_STYLE=Automatic",
      ]),
    ]);
    verify();
    break;
  }
  case "verify":
    verify();
    break;
  case "install": {
    if (unsigned) throw new Error("An unsigned build cannot be installed.");
    if (!env.IOS_DEVICE_ID) throw new Error("Set IOS_DEVICE_ID from xcrun devicectl list devices.");
    verify();
    run("xcrun", ["devicectl", "device", "install", "app", "--device", env.IOS_DEVICE_ID, app]);
    run("xcrun", ["devicectl", "device", "process", "launch", "--device", env.IOS_DEVICE_ID, "com.mahagathe.saptagita"]);
    break;
  }
  default:
    throw new Error("Usage: node scripts/ios-local.mjs prepare|build|verify|install [--unsigned]");
}

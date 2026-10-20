"""Inspect the built app, not only Expo's intended configuration. No third-party deps."""
import datetime
import json
import os
from pathlib import Path
import plistlib
import subprocess
import sys


def command(*args):
    return subprocess.check_output(args, stderr=subprocess.PIPE)


app = Path(sys.argv[1]).resolve()
unsigned = "--unsigned" in sys.argv[2:]
assert app.is_dir(), f"App not found: {app}"
info = plistlib.loads((app / "Info.plist").read_bytes())
bundle_id = "com.mahagathe.saptagita"
assert info["CFBundleIdentifier"] == bundle_id, "Unexpected bundle identifier"
assert info["CFBundleSupportedPlatforms"] == ["iPhoneOS"], "Expected a physical-device build"
assert (app / "main.jsbundle").stat().st_size > 0, "Missing embedded JavaScript"
assert "arm64" in command("lipo", "-archs", str(app / info["CFBundleExecutable"])).decode()
schemes = [scheme for item in info.get("CFBundleURLTypes", []) for scheme in item["CFBundleURLSchemes"]]
assert "saptagita" in schemes, "OAuth URL scheme is missing"
scene_config = info["UIApplicationSceneManifest"]["UISceneConfigurations"]["UIWindowSceneSessionRoleApplication"]
assert any(item["UISceneDelegateClassName"].endswith(".SaptaSceneDelegate") for item in scene_config), "Missing scene lifecycle for iOS 27 SDK"
assert "remote-notification" not in info.get("UIBackgroundModes", []), "Unexpected remote notification background mode"
assert not info.get("NSMicrophoneUsageDescription"), "Playback must not request microphone access"
assert info.get("NSAppTransportSecurity", {}).get("NSAllowsArbitraryLoads") is not True, "Unexpected broad ATS exception"
manifests = list(app.rglob("PrivacyInfo.xcprivacy"))
assert manifests, "No bundled privacy manifests found"
for manifest in manifests:
    plistlib.loads(manifest.read_bytes())

report = {
    "app": str(app), "bundleIdentifier": bundle_id,
    "version": info["CFBundleShortVersionString"], "build": info["CFBundleVersion"],
    "minimumOS": info["MinimumOSVersion"], "platform": "iPhoneOS / arm64",
    "embeddedJavaScript": True, "oauthScheme": "saptagita",
    "privacyManifestCount": len(manifests), "signatureVerified": not unsigned,
}
if not unsigned:
    command("codesign", "--verify", "--deep", "--strict", str(app))
    entitlements = plistlib.loads(command("codesign", "-d", "--entitlements", ":-", str(app)))
    assert "aps-environment" not in entitlements, "Unexpected signed APNs entitlement"
    profile = plistlib.loads(command("security", "cms", "-D", "-i", str(app / "embedded.mobileprovision")))
    team = entitlements["com.apple.developer.team-identifier"]
    assert entitlements["application-identifier"] == f"{team}.{bundle_id}"
    assert team in profile["TeamIdentifier"], "Profile team does not match signature"
    assert profile["ExpirationDate"] > datetime.datetime.now(datetime.timezone.utc).replace(tzinfo=None), "Profile expired"
    assert profile["Entitlements"].get("get-task-allow") is True, "Expected a development provisioning profile for USB testing"
    assert "aps-environment" not in profile["Entitlements"], "Unexpected APNs profile capability"
    expected_app = profile["Entitlements"]["application-identifier"]
    assert expected_app in [entitlements["application-identifier"], f"{team}.*"], "Profile app ID mismatch"
    device = os.environ.get("IOS_DEVICE_ID")
    if device:
        assert device in profile.get("ProvisionedDevices", []), "Selected phone is absent from profile"
    report.update({"team": team, "profileExpiresUTC": str(profile["ExpirationDate"]),
                   "developmentSigning": True, "debuggerAllowed": entitlements.get("get-task-allow", False),
                   "pushEntitlement": False})
else:
    report["note"] = "Compile verification only. This app cannot be installed or launched on a phone."
print(json.dumps(report, indent=2))

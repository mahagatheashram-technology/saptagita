const { withBaseMod } = require("expo/config-plugins");

// SDK 54's notifications plugin unconditionally adds APNs. This app uses
// scheduled local reminders only. Run after the other mods have finished:
// ordinary withEntitlementsPlist callbacks execute in reverse registration order.
// Local reminders need user permission at runtime, not a push entitlement.
module.exports = function withLocalRemindersIOS(config) {
  config = withBaseMod(config, {
    platform: "ios",
    mod: "entitlements",
    async action({ modRequest: { nextMod, ...modRequest }, ...mod }) {
      const result = await nextMod({ ...mod, modRequest });
      delete result.modResults["aps-environment"];
      return result;
    },
  });
  return withBaseMod(config, {
    platform: "ios",
    mod: "infoPlist",
    async action({ modRequest: { nextMod, ...modRequest }, ...mod }) {
      const result = await nextMod({ ...mod, modRequest });
      const modes = result.modResults.UIBackgroundModes?.filter(
        (mode) => mode !== "remote-notification"
      );
      if (modes?.length) result.modResults.UIBackgroundModes = modes;
      else delete result.modResults.UIBackgroundModes;
      return result;
    },
  });
};

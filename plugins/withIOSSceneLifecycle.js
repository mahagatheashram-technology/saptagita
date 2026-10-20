const { withAppDelegate, withInfoPlist } = require("expo/config-plugins");

// Expo SDK 54's template predates the scene lifecycle required by iOS 27 SDK.
// Keep the customization in prebuild so regenerating ios/ does not lose it.
const sceneDelegate = `
// Sapta Gita scene lifecycle compatibility for Expo SDK 54.
class SaptaSceneDelegate: UIResponder, UIWindowSceneDelegate {
  var window: UIWindow?

  private var appDelegate: AppDelegate? {
    UIApplication.shared.delegate as? AppDelegate
  }

  func scene(
    _ scene: UIScene,
    willConnectTo session: UISceneSession,
    options connectionOptions: UIScene.ConnectionOptions
  ) {
    guard let windowScene = scene as? UIWindowScene,
          let appDelegate,
          let factory = appDelegate.reactNativeFactory else { return }

    // React Native reads launch options for Linking.getInitialURL(). Scene
    // connection options now carry cold links rather than didFinishLaunching.
    var launchOptions = appDelegate.launchOptionsForScene ?? [:]
    if let context = connectionOptions.urlContexts.first {
      launchOptions[.url] = context.url
      launchOptions[.sourceApplication] = context.options.sourceApplication
      launchOptions[.annotation] = context.options.annotation
    }
    if let activity = connectionOptions.userActivities.first {
      launchOptions[.userActivityDictionary] = [
        "UIApplicationLaunchOptionsUserActivityTypeKey": activity.activityType,
        "UIApplicationLaunchOptionsUserActivityKey": activity
      ]
    }
    let window = UIWindow(windowScene: windowScene)
    self.window = window
    appDelegate.window = window
    factory.startReactNative(withModuleName: "main", in: window, launchOptions: launchOptions)
    appDelegate.launchOptionsForScene = nil
  }

  func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
    for context in URLContexts {
      var options: [UIApplication.OpenURLOptionsKey: Any] = [:]
      options[.sourceApplication] = context.options.sourceApplication
      options[.annotation] = context.options.annotation
      options[.openInPlace] = context.options.openInPlace
      _ = appDelegate?.application(UIApplication.shared, open: context.url, options: options)
    }
  }

  func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
    _ = appDelegate?.application(UIApplication.shared, continue: userActivity, restorationHandler: { _ in })
  }

  // UIKit delivers these through the scene delegate after scene adoption.
  // Preserve Expo subscribers (audio, web auth, notifications, and other modules).
  func sceneDidBecomeActive(_ scene: UIScene) {
    appDelegate?.applicationDidBecomeActive(UIApplication.shared)
  }
  func sceneWillResignActive(_ scene: UIScene) {
    appDelegate?.applicationWillResignActive(UIApplication.shared)
  }
  func sceneWillEnterForeground(_ scene: UIScene) {
    appDelegate?.applicationWillEnterForeground(UIApplication.shared)
  }
  func sceneDidEnterBackground(_ scene: UIScene) {
    appDelegate?.applicationDidEnterBackground(UIApplication.shared)
  }
}
`;

module.exports = function withIOSSceneLifecycle(config) {
  config = withInfoPlist(config, (mod) => {
    mod.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [{
          UISceneConfigurationName: "Default Configuration",
          UISceneDelegateClassName: "$(PRODUCT_MODULE_NAME).SaptaSceneDelegate",
        }],
      },
    };
    return mod;
  });
  return withAppDelegate(config, (mod) => {
    if (mod.modResults.language !== "swift") throw new Error("Scene compatibility requires the Expo SDK 54 Swift AppDelegate.");
    let source = mod.modResults.contents;
    if (source.includes("class SaptaSceneDelegate:")) return mod;
    const startup = /#if os\(iOS\) \|\| os\(tvOS\)\s+window = UIWindow\(frame: UIScreen\.main\.bounds\)\s+factory\.startReactNative\(\s+withModuleName: "main",\s+in: window,\s+launchOptions: launchOptions\)\s+#endif/;
    if (!startup.test(source) || !source.includes("var window: UIWindow?")) {
      throw new Error("Expo AppDelegate template changed; review the scene lifecycle adapter before building.");
    }
    source = source.replace("var window: UIWindow?", "var window: UIWindow?\n  var launchOptionsForScene: [UIApplication.LaunchOptionsKey: Any]?");
    source = source.replace(startup, "    launchOptionsForScene = launchOptions");
    mod.modResults.contents = source + sceneDelegate;
    return mod;
  });
};

// Adopts the UIScene life cycle, which apps built with the iOS 27 SDK must use: UIKit refuses to
// launch them otherwise ("UIScene life cycle is required for apps built with this SDK").
//
// Expo SDK 57 ships `ExpoAppSceneDelegate` (Obj-C name `EXExpoAppSceneDelegate`), which creates the
// window and starts React Native, but its project template still uses the app-delegate-only setup.
// This plugin makes the generated AppDelegate hand its React Native factory to the scene delegate
// and registers the scene in Info.plist. Remove it once the Expo template adopts scenes itself.
const { withAppDelegate, withInfoPlist } = require('expo/config-plugins');

const SCENE_DELEGATE = 'EXExpoAppSceneDelegate';

const WINDOW_BLOCK = /\n#if os\(iOS\) \|\| os\(tvOS\)\n\s*window = UIWindow\(frame: UIScreen\.main\.bounds\)\n\s*factory\.startReactNative\([\s\S]*?\n#endif\n/;

function patchAppDelegate(src) {
  if (src.includes('ExpoReactNativeFactoryProvider')) return src;
  const declaration = 'class AppDelegate: ExpoAppDelegate {';
  if (!src.includes(declaration) || !WINDOW_BLOCK.test(src)) {
    throw new Error(
      'withSceneLifecycle: the generated AppDelegate.swift no longer matches the expected Expo template. ' +
        'Check whether the template now adopts the UIScene life cycle, and update or remove this plugin.',
    );
  }
  return src
    .replace(declaration, 'class AppDelegate: ExpoAppDelegate, ExpoReactNativeFactoryProvider {')
    .replace(WINDOW_BLOCK, '\n    // The scene delegate (EXExpoAppSceneDelegate) creates the window and starts React Native.\n');
}

module.exports = function withSceneLifecycle(config) {
  config = withAppDelegate(config, (c) => {
    if (c.modResults.language !== 'swift') throw new Error('withSceneLifecycle: expected a Swift AppDelegate.');
    c.modResults.contents = patchAppDelegate(c.modResults.contents);
    return c;
  });
  return withInfoPlist(config, (c) => {
    c.modResults.UIApplicationSceneManifest = {
      UIApplicationSupportsMultipleScenes: false,
      UISceneConfigurations: {
        UIWindowSceneSessionRoleApplication: [
          { UISceneConfigurationName: 'Default Configuration', UISceneDelegateClassName: SCENE_DELEGATE },
        ],
      },
    };
    return c;
  });
};

module.exports.patchAppDelegate = patchAppDelegate;

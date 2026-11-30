import type { ExpoConfig } from "expo/config";

/**
 * FamCircle for iPhone and Android. Talks to the same backend as
 * www.famcircle.in; the website keeps working exactly as before.
 */
const config: ExpoConfig = {
  name: "FamCircle",
  slug: "famcircle",
  owner: "omkarramubandi",
  scheme: "famcircle",
  version: "1.0.0",
  updates: { url: "https://u.expo.dev/ea1dd813-1432-40ac-8e74-3ccd661f961b" },
  runtimeVersion: { policy: "appVersion" },
  orientation: "portrait",
  icon: "./assets/icon.png",
  userInterfaceStyle: "light",
  backgroundColor: "#f5f3ee",
  ios: {
    bundleIdentifier: "in.famcircle.app",
    supportsTablet: false,
    associatedDomains: ["applinks:www.famcircle.in", "applinks:famcircle.in"],
    infoPlist: {
      ITSAppUsesNonExemptEncryption: false,
      NSLocationWhenInUseUsageDescription: "FamCircle shows your family where you are, so they know you got there safely.",
      NSLocationAlwaysAndWhenInUseUsageDescription: "FamCircle keeps sharing where you are with your circle when the app is closed, so arrivals at Home or School reach them by themselves. You can pause any time.",
      NSMicrophoneUsageDescription: "FamCircle records voice notes for your family.",
      NSCameraUsageDescription: "FamCircle uses the camera for photos you share with your family.",
      NSPhotoLibraryUsageDescription: "FamCircle lets you pick photos to share with your family.",
      UIBackgroundModes: ["location", "remote-notification"],
    },
  },
  android: {
    package: "in.famcircle.app",
    googleServicesFile: "./google-services.json",
    adaptiveIcon: {
      backgroundColor: "#1d5a45",
      foregroundImage: "./assets/android-icon-foreground.png",
      backgroundImage: "./assets/android-icon-background.png",
      monochromeImage: "./assets/android-icon-monochrome.png",
    },
    permissions: ["ACCESS_COARSE_LOCATION", "ACCESS_FINE_LOCATION", "ACCESS_BACKGROUND_LOCATION", "FOREGROUND_SERVICE", "FOREGROUND_SERVICE_LOCATION", "RECORD_AUDIO", "VIBRATE", "POST_NOTIFICATIONS"],
    predictiveBackGestureEnabled: false,
    softwareKeyboardLayoutMode: "resize",
    intentFilters: [
      {
        action: "VIEW",
        autoVerify: true,
        data: [{ scheme: "https", host: "www.famcircle.in", pathPrefix: "/join" }, { scheme: "https", host: "famcircle.in", pathPrefix: "/join" }],
        category: ["BROWSABLE", "DEFAULT"],
      },
    ],
  },
  plugins: [
    "expo-router",
    "@rnmapbox/maps",
    "expo-image",
    "expo-secure-store",
    "@react-native-community/datetimepicker",
    ["expo-audio", { microphonePermission: "FamCircle records voice notes for your family." }],
    ["expo-image-picker", { photosPermission: "FamCircle lets you pick photos to share with your family.", cameraPermission: "FamCircle uses the camera for photos you share with your family." }],
    [
      "expo-location",
      {
        locationAlwaysAndWhenInUsePermission: "FamCircle keeps sharing where you are with your circle when the app is closed, so arrivals at Home or School reach them by themselves. You can pause any time.",
        locationWhenInUsePermission: "FamCircle shows your family where you are, so they know you got there safely.",
        isIosBackgroundLocationEnabled: true,
        isAndroidBackgroundLocationEnabled: true,
        isAndroidForegroundServiceEnabled: true,
        androidForegroundServiceIcon: "./assets/notification-icon.png",
      },
    ],
    ["expo-notifications", { icon: "./assets/notification-icon.png", color: "#1d5a45" }],
    ["expo-splash-screen", { image: "./assets/splash-icon.png", imageWidth: 120, backgroundColor: "#f5f3ee" }],
  ],
  experiments: { typedRoutes: false },
  extra: {
    apiUrl: process.env.EXPO_PUBLIC_API_URL ?? "https://www.famcircle.in",
    eas: { projectId: "ea1dd813-1432-40ac-8e74-3ccd661f961b" },
  },
};

export default config;

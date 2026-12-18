/**
 * iPhone screen time: Apple wakes this small extension each time the day's
 * usage passes a milestone (15 min, 30 min …). It writes the highest one to
 * a keychain item shared with the app, which sends it to the family.
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = () => ({
  type: "device-activity-monitor",
  name: "ScreenTimeMonitor",
  bundleIdentifier: ".ScreenTimeMonitor",
  deploymentTarget: "16.4",
  entitlements: {
    "com.apple.developer.family-controls": true,
    "keychain-access-groups": ["$(AppIdentifierPrefix)in.famcircle.shared"],
  },
});

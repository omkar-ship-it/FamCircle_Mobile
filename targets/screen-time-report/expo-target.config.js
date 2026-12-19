/**
 * iPhone screen time, exact, for the phone's owner: Apple draws this report
 * inside FamCircle (per-app time with real names and icons, today and past
 * days). It's sealed: FamCircle can show it but never read or send its numbers.
 * @type {import('@bacons/apple-targets/app.plugin').ConfigFunction}
 */
module.exports = () => ({
  type: "device-activity-report",
  name: "ScreenTimeReport",
  bundleIdentifier: ".ScreenTimeReport",
  deploymentTarget: "16.4",
  entitlements: {
    "com.apple.developer.family-controls": true,
  },
});

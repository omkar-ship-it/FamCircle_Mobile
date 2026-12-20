import DeviceActivity
import Foundation
import Security

/// Apple calls this when today's usage of the chosen apps passes a milestone.
/// Event names are "t" plus minutes ("t15", "t90"); we keep the highest per day.
class DeviceActivityMonitorExtension: DeviceActivityMonitor {
  override func eventDidReachThreshold(_ event: DeviceActivityEvent.Name, activity: DeviceActivityName) {
    super.eventDidReachThreshold(event, activity: activity)
    let name = event.rawValue
    guard name.hasPrefix("t"), let minutes = Int(name.dropFirst()) else { return }
    ScreenStore.record(minutes: minutes)
  }
}

/// A tiny keychain store shared with the app (same code lives in the app's ScreenTime module).
enum ScreenStore {
  static let service = "in.famcircle.screen"
  static let account = "days"

  /// Team ID + shared group, as listed in both targets' keychain-access-groups.
  static let group: String? = "UAKTX7ADU4.in.famcircle.shared"

  static func query() -> [String: Any] {
    var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account]
    if let g = group { q[kSecAttrAccessGroup as String] = g }
    return q
  }

  static func read() -> [String: Any] {
    var q = query()
    q[kSecReturnData as String] = true
    q[kSecMatchLimit as String] = kSecMatchLimitOne
    var out: AnyObject?
    guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data,
          let obj = try? JSONSerialization.jsonObject(with: data) as? [String: Any] else { return [:] }
    return obj
  }

  static func write(_ obj: [String: Any]) {
    guard let data = try? JSONSerialization.data(withJSONObject: obj) else { return }
    let q = query()
    let attrs: [String: Any] = [kSecValueData as String: data, kSecAttrAccessible as String: kSecAttrAccessibleAfterFirstUnlock]
    if SecItemUpdate(q as CFDictionary, attrs as CFDictionary) == errSecItemNotFound {
      var add = q
      attrs.forEach { add[$0.key] = $0.value }
      SecItemAdd(add as CFDictionary, nil)
    }
  }

  static func today() -> String {
    let f = DateFormatter()
    f.calendar = Calendar(identifier: .gregorian)
    f.locale = Locale(identifier: "en_US_POSIX")
    f.dateFormat = "yyyy-MM-dd"
    return f.string(from: Date())
  }

  static func record(minutes: Int) {
    var obj = read()
    // Right after monitoring (re)starts, iOS can fire past milestones at once; ignore that burst.
    // (Not when counting from midnight: then that burst is the real day so far.)
    if obj["past"] as? Bool != true, let started = obj["startedAt"] as? Double, Date().timeIntervalSince1970 - started < 45 { return }
    var days = obj["days"] as? [String: Int] ?? [:]
    let key = today()
    if minutes > (days[key] ?? 0) { days[key] = minutes }
    // Keep two weeks.
    if days.count > 15 { for k in days.keys.sorted().dropLast(15) { days.removeValue(forKey: k) } }
    obj["days"] = days
    write(obj)
  }
}

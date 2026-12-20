import DeviceActivity
import ExpoModulesCore
import FamilyControls
import SwiftUI

/// iPhone screen time. Apple never lets the app read app names or exact minutes,
/// so we ask Apple to tell a small extension each time today's usage passes a
/// milestone. The highest milestone reached is "about" today's screen time.
public class ScreenTimeModule: Module {
  /// 1, 5 and 10 minutes (so a first number shows quickly), then every 15 minutes
  /// to 4 hours, every 30 to 8 hours, and hourly to 14 hours.
  static let thresholds: [Int] = [1, 5, 10] + Array(stride(from: 15, through: 240, by: 15)) + Array(stride(from: 270, through: 480, by: 30)) + Array(stride(from: 540, through: 840, by: 60))
  /// Bumped when the milestones change, so phones restart counting with the new ones.
  static let eventsVersion = 3
  static let versionKey = "fc_screen_events_v"
  static let activity = DeviceActivityName("fc.daily")
  static let selectionKey = "fc_screen_selection"

  public func definition() -> ModuleDefinition {
    Name("FcScreenTime")

    /// This build can draw the owner's exact ring (older builds can't; the app checks).
    Constants(["ring": true])

    AsyncFunction("status") { () -> String in
      switch AuthorizationCenter.shared.authorizationStatus {
      case .approved: return UserDefaults.standard.data(forKey: Self.selectionKey) == nil ? "needsApps" : "on"
      case .denied: return "denied"
      default: return "off"
      }
    }

    AsyncFunction("requestAuth") { () async throws -> String in
      try await AuthorizationCenter.shared.requestAuthorization(for: .individual)
      return AuthorizationCenter.shared.authorizationStatus == .approved ? "approved" : "denied"
    }

    /// Shows Apple's app picker. People choose "All apps & categories" (or a few), and we start counting.
    AsyncFunction("pickApps") { (promise: Promise) in
      guard let top = self.appContext?.utilities?.currentViewController() else { promise.reject("E_NO_VC", "Couldn't open the picker."); return }
      var saved = FamilyActivitySelection(includeEntireCategory: true)
      if let data = UserDefaults.standard.data(forKey: Self.selectionKey), let s = try? JSONDecoder().decode(FamilyActivitySelection.self, from: data) { saved = s }
      var host: UIViewController?
      let view = PickerView(selection: saved) { picked in
        host?.dismiss(animated: true)
        guard let picked else { promise.resolve(false); return }
        if let data = try? JSONEncoder().encode(picked) { UserDefaults.standard.set(data, forKey: Self.selectionKey) }
        promise.resolve(Self.start(picked))
      }
      let h = UIHostingController(rootView: view)
      // Only Done or Cancel close it, so the answer always comes back.
      h.isModalInPresentation = true
      host = h
      top.present(h, animated: true)
    }.runOnQueue(.main)

    /// Makes sure counting is running (after an update or a restart). Doesn't reset today.
    AsyncFunction("ensure") { () -> Bool in
      guard AuthorizationCenter.shared.authorizationStatus == .approved,
            let data = UserDefaults.standard.data(forKey: Self.selectionKey),
            let sel = try? JSONDecoder().decode(FamilyActivitySelection.self, from: data) else { return false }
      if DeviceActivityCenter().activities.contains(Self.activity) && UserDefaults.standard.integer(forKey: Self.versionKey) == Self.eventsVersion { return true }
      return Self.start(sel)
    }

    /// The days the extension has recorded: [{ day, total }].
    AsyncFunction("readDays") { () -> [[String: Any]] in
      let days = ScreenStore.read()["days"] as? [String: Int] ?? [:]
      return days.keys.sorted().reversed().prefix(8).map { ["day": $0, "total": days[$0] ?? 0] }
    }

    /// Apple's exact report for this phone's owner (drawn by the ScreenTimeReport extension).
    View(ScreenTimeReportView.self) {
      Prop("weekBack") { (view: ScreenTimeReportView, back: Int) in
        view.setWeekBack(back)
      }
      /// "week" (the card) or "ring" (today's exact ring and time, around the owner's face).
      Prop("mode") { (view: ScreenTimeReportView, mode: String) in
        view.setMode(mode)
      }
    }

    AsyncFunction("stop") { () in
      DeviceActivityCenter().stopMonitoring([Self.activity])
      UserDefaults.standard.removeObject(forKey: Self.selectionKey)
    }
  }

  static func start(_ sel: FamilyActivitySelection) -> Bool {
    let center = DeviceActivityCenter()
    center.stopMonitoring([activity])
    if sel.applicationTokens.isEmpty && sel.categoryTokens.isEmpty && sel.webDomainTokens.isEmpty { return false }
    var events: [DeviceActivityEvent.Name: DeviceActivityEvent] = [:]
    // iOS 17.4+: count the whole day from midnight, even when counting (re)starts mid-day.
    var past = false
    for m in thresholds {
      let threshold = DateComponents(hour: m / 60, minute: m % 60)
      if #available(iOS 17.4, *) {
        events[DeviceActivityEvent.Name("t\(m)")] = DeviceActivityEvent(applications: sel.applicationTokens, categories: sel.categoryTokens, webDomains: sel.webDomainTokens, threshold: threshold, includesPastActivity: true)
        past = true
      } else {
        events[DeviceActivityEvent.Name("t\(m)")] = DeviceActivityEvent(applications: sel.applicationTokens, categories: sel.categoryTokens, webDomains: sel.webDomainTokens, threshold: threshold)
      }
    }
    let schedule = DeviceActivitySchedule(intervalStart: DateComponents(hour: 0, minute: 0), intervalEnd: DateComponents(hour: 23, minute: 59), repeats: true)
    var obj = ScreenStore.read()
    obj["startedAt"] = Date().timeIntervalSince1970
    // With past activity counted, the burst of milestones right after starting is real: keep it.
    obj["past"] = past
    ScreenStore.write(obj)
    do {
      try center.startMonitoring(activity, during: schedule, events: events)
      UserDefaults.standard.set(eventsVersion, forKey: versionKey)
      return true
    } catch {
      return false
    }
  }
}

struct PickerView: View {
  @State var selection: FamilyActivitySelection
  let done: (FamilyActivitySelection?) -> Void
  var body: some View {
    NavigationView {
      VStack(spacing: 0) {
        Text("Tap “All Apps & Categories” so FamCircle counts your whole day. Your family sees only the total, never app names.")
          .font(.footnote)
          .foregroundColor(.secondary)
          .padding(.horizontal, 20)
          .padding(.vertical, 10)
        FamilyActivityPicker(selection: $selection)
      }
      .navigationTitle("Screen time")
      .navigationBarTitleDisplayMode(.inline)
      .toolbar {
        ToolbarItem(placement: .cancellationAction) { Button("Cancel") { done(nil) } }
        ToolbarItem(placement: .confirmationAction) { Button("Done") { done(selection) } }
      }
    }
  }
}

/// Same store as the extension: a keychain item both can read.
enum ScreenStore {
  static let service = "in.famcircle.screen"
  static let account = "days"
  static let group = "UAKTX7ADU4.in.famcircle.shared"

  static func query() -> [String: Any] {
    [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: service, kSecAttrAccount as String: account, kSecAttrAccessGroup as String: group]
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
}

/// Hosts Apple's DeviceActivityReport for the week ending today (or `weekBack` weeks ago).
/// FamCircle never sees the numbers; Apple draws them.
class ScreenTimeReportView: ExpoView {
  private var host: UIHostingController<AnyView>?
  private var mode = "week"
  private var weekBack = 0

  required init(appContext: AppContext? = nil) {
    super.init(appContext: appContext)
    clipsToBounds = true
    show(weekBack: 0)
  }

  func setWeekBack(_ back: Int) { weekBack = max(0, back); show(weekBack: weekBack) }
  func setMode(_ m: String) { mode = m == "ring" ? "ring" : "week"; show(weekBack: weekBack) }

  private func show(weekBack: Int) {
    if mode == "ring" { showRing(); return }
    let cal = Calendar.current
    let endDay = cal.date(byAdding: .day, value: -7 * weekBack, to: cal.startOfDay(for: Date()))!
    let start = cal.date(byAdding: .day, value: -6, to: endDay)!
    let end = weekBack == 0 ? Date() : cal.date(byAdding: .day, value: 1, to: endDay)!
    let filter = DeviceActivityFilter(segment: .daily(during: DateInterval(start: start, end: end)), users: .all, devices: .init([.iPhone]))
    let report = AnyView(DeviceActivityReport(DeviceActivityReport.Context("fc.week"), filter: filter).background(Color.white))
    place(report, clear: false)
  }

  /// Today only, drawn on a clear background so the face sits inside the ring.
  private func showRing() {
    let start = Calendar.current.startOfDay(for: Date())
    let filter = DeviceActivityFilter(segment: .daily(during: DateInterval(start: start, end: Date())), users: .all, devices: .init([.iPhone]))
    let report = AnyView(DeviceActivityReport(DeviceActivityReport.Context("fc.ring"), filter: filter))
    place(report, clear: true)
  }

  private func place(_ report: AnyView, clear: Bool) {
    if let host {
      host.rootView = report
      host.view.backgroundColor = clear ? .clear : .white
    } else {
      let h = UIHostingController(rootView: report)
      h.view.backgroundColor = clear ? .clear : .white
      h.view.frame = bounds
      h.view.autoresizingMask = [.flexibleWidth, .flexibleHeight]
      addSubview(h.view)
      host = h
    }
  }

  override func layoutSubviews() {
    super.layoutSubviews()
    host?.view.frame = bounds
  }
}

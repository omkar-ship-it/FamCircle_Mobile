import DeviceActivity
import FamilyControls
import ManagedSettings
import SwiftUI

/// Apple runs this inside FamCircle to draw the owner's exact screen time.
/// Same context name as the app's ScreenTimeModule ("fc.week").
@main
struct ScreenTimeReport: DeviceActivityReportExtension {
  var body: some DeviceActivityReportScene {
    WeekReport { WeekView(model: $0) }
    RingReport { RingView(seconds: $0) }
  }
}

extension DeviceActivityReport.Context {
  static let week = Self("fc.week")
  static let ring = Self("fc.ring")
}

/// Today's exact total, for the ring around the owner's face on their profile.
struct RingReport: DeviceActivityReportScene {
  let context: DeviceActivityReport.Context = .ring
  let content: (TimeInterval) -> RingView

  func makeConfiguration(representing data: DeviceActivityResults<DeviceActivityData>) async -> TimeInterval {
    var total: TimeInterval = 0
    let today = Calendar.current.startOfDay(for: Date())
    for await d in data {
      for await seg in d.activitySegments where seg.dateInterval.start >= today {
        total += seg.totalActivityDuration
      }
    }
    return total
  }
}

struct AppStat: Identifiable {
  let id: String
  let token: ApplicationToken?
  let name: String
  let seconds: TimeInterval
}

struct DayStat: Identifiable {
  let id: Date
  let seconds: TimeInterval
  let pickups: Int
  let apps: [AppStat]
}

struct WeekModel {
  let days: [DayStat]
}

struct WeekReport: DeviceActivityReportScene {
  let context: DeviceActivityReport.Context = .week
  let content: (WeekModel) -> WeekView

  func makeConfiguration(representing data: DeviceActivityResults<DeviceActivityData>) async -> WeekModel {
    var seconds: [Date: TimeInterval] = [:]
    var pickups: [Date: Int] = [:]
    var apps: [Date: [String: AppStat]] = [:]
    let cal = Calendar.current
    for await d in data {
      for await seg in d.activitySegments {
        let day = cal.startOfDay(for: seg.dateInterval.start)
        seconds[day, default: 0] += seg.totalActivityDuration
        pickups[day, default: 0] += seg.totalPickupsWithoutApplicationActivity
        for await cat in seg.categories {
          for await app in cat.applications {
            let name = app.application.localizedDisplayName ?? "App"
            let key = app.application.bundleIdentifier ?? name
            let had = apps[day]?[key]
            apps[day, default: [:]][key] = AppStat(id: key, token: app.application.token, name: name, seconds: (had?.seconds ?? 0) + app.totalActivityDuration)
            pickups[day, default: 0] += app.numberOfPickups
          }
        }
      }
    }
    let days = seconds.keys.sorted().map { day in
      DayStat(id: day, seconds: seconds[day] ?? 0, pickups: pickups[day] ?? 0, apps: (apps[day] ?? [:]).values.sorted { $0.seconds > $1.seconds })
    }
    return WeekModel(days: days)
  }
}

// MARK: - Look (matches FamCircle: green under 2 h, amber to 4 h, red beyond)

private func zone(_ s: TimeInterval) -> Color {
  let m = s / 60
  if m < 120 { return Color(red: 0.18, green: 0.62, blue: 0.43) }
  if m < 240 { return Color(red: 0.89, green: 0.64, blue: 0.10) }
  return Color(red: 0.84, green: 0.27, blue: 0.27)
}

private func hm(_ s: TimeInterval) -> String {
  let m = Int((s / 60).rounded())
  let h = m / 60, r = m % 60
  if h == 0 { return "\(r)m" }
  return r == 0 ? "\(h)h" : "\(h)h \(r)m"
}

private let ink = Color(red: 0.086, green: 0.125, blue: 0.106)
private let soft = Color(red: 0.41, green: 0.44, blue: 0.42)
private let faint = Color(red: 0.60, green: 0.63, blue: 0.61)
private let sunk = Color(red: 0.93, green: 0.92, blue: 0.89)

/// The ring (110 pt, the app puts the face inside it) and "5h 14m today" under it.
/// Same look as the app's own ring: full at 6 hours.
struct RingView: View {
  let seconds: TimeInterval
  @State private var shown: CGFloat = 0
  private let size: CGFloat = 110, width: CGFloat = 5

  var body: some View {
    let fill = CGFloat(max(0.04, min(1, seconds / (6 * 3600))))
    VStack(spacing: 6) {
      ZStack {
        Circle().stroke(Color(red: 0.086, green: 0.125, blue: 0.106).opacity(0.08), lineWidth: width)
        Circle()
          .trim(from: 0, to: shown)
          .stroke(zone(seconds), style: StrokeStyle(lineWidth: width, lineCap: .round))
          .rotationEffect(.degrees(-90))
      }
      .padding(width / 2)
      .frame(width: size, height: size)
      Text("\(hm(seconds)) today").font(.system(size: 14, weight: .semibold)).foregroundColor(soft).monospacedDigit()
    }
    .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .top)
    .onAppear { withAnimation(.easeOut(duration: 0.9)) { shown = fill } }
  }
}

struct WeekView: View {
  let model: WeekModel
  @State private var picked: Date?

  private var shown: DayStat? {
    if let p = picked, let d = model.days.first(where: { $0.id == p }) { return d }
    return model.days.last(where: { $0.seconds > 0 }) ?? model.days.last
  }

  private func label(_ d: Date) -> String {
    let cal = Calendar.current
    if cal.isDateInToday(d) { return "Today" }
    if cal.isDateInYesterday(d) { return "Yesterday" }
    let f = DateFormatter()
    f.dateFormat = "EEE, d MMM"
    return f.string(from: d)
  }

  var body: some View {
    let maxS = max(3600, model.days.map(\.seconds).max() ?? 0)
    VStack(alignment: .leading, spacing: 0) {
      if let d = shown {
        Text(label(d.id) + " · exact, from your iPhone").font(.system(size: 12.5, weight: .medium)).foregroundColor(faint)
        Text(hm(d.seconds)).font(.system(size: 28, weight: .bold)).foregroundColor(zone(d.seconds)).padding(.top, 2)
      } else {
        Text("No screen time recorded yet").font(.system(size: 14)).foregroundColor(soft)
      }
      // The week: tap a bar for that day.
      HStack(alignment: .bottom, spacing: 6) {
        ForEach(model.days) { d in
          let on = d.id == shown?.id
          VStack(spacing: 6) {
            RoundedRectangle(cornerRadius: 7)
              .fill(d.seconds > 0 ? zone(d.seconds) : Color.black.opacity(0.08))
              .opacity(on || d.seconds == 0 ? 1 : 0.42)
              .frame(height: max(4, CGFloat(d.seconds / maxS) * 64))
            Text(String(DateFormatter().shortWeekdaySymbols[Calendar.current.component(.weekday, from: d.id) - 1].prefix(1)))
              .font(.system(size: 10.5, weight: on ? .bold : .regular))
              .foregroundColor(on ? ink : faint)
          }
          .frame(maxWidth: .infinity)
          .contentShape(Rectangle())
          .onTapGesture { withAnimation(.easeOut(duration: 0.2)) { picked = d.id } }
        }
      }
      .frame(height: 88, alignment: .bottom)
      .padding(.top, 8)
      if let d = shown {
        VStack(spacing: 10) {
          ForEach(Array(d.apps.prefix(5))) { a in
            HStack(spacing: 12) {
              if let t = a.token {
                Label(t).labelStyle(.iconOnly).frame(width: 30, height: 30)
              } else {
                RoundedRectangle(cornerRadius: 9).fill(sunk).frame(width: 30, height: 30)
              }
              Text(a.name).font(.system(size: 14, weight: .medium)).foregroundColor(ink).lineLimit(1).frame(width: 100, alignment: .leading)
              GeometryReader { g in
                ZStack(alignment: .leading) {
                  Capsule().fill(sunk)
                  Capsule().fill(zone(d.seconds).opacity(0.85)).frame(width: g.size.width * CGFloat(a.seconds / max(1, d.apps.first?.seconds ?? 1)))
                }
              }
              .frame(height: 6)
              Text(hm(a.seconds)).font(.system(size: 13, weight: .medium)).foregroundColor(soft).frame(width: 54, alignment: .trailing)
            }
          }
        }
        .padding(.top, 16)
        if d.pickups > 0 {
          Divider().padding(.top, 14)
          Text("\(d.pickups) pickups").font(.system(size: 12.5)).foregroundColor(soft).padding(.top, 10)
        }
      }
      Spacer(minLength: 0)
    }
    .padding(.horizontal, 2)
    .frame(maxWidth: .infinity, alignment: .leading)
    .background(Color.white)
  }
}

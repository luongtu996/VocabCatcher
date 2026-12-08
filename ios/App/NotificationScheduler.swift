import Foundation
import SwiftData
import UserNotifications
import VocabCore

/// Daily review reminder at the chosen time, with the number of cards due.
///
/// Instead of one repeating trigger (whose text would go stale), it schedules one non-repeating
/// `UNCalendarNotificationTrigger` per day for the next week, each with the due count expected at that moment, and
/// skips days with nothing due. It is rebuilt whenever the app becomes active and after every review session.
@MainActor
enum NotificationScheduler {
    static let identifierPrefix = "daily-review-"
    static let daysAhead = 7

    static func requestAuthorization() async -> Bool {
        do {
            return try await UNUserNotificationCenter.current().requestAuthorization(options: [.alert, .sound, .badge])
        } catch {
            return false
        }
    }

    static func reschedule(container: ModelContainer, settings: SharedSettings = .shared, now: Date = Date()) async {
        let center = UNUserNotificationCenter.current()
        let pending = await center.pendingNotificationRequests()
        let ours = pending.map(\.identifier).filter { $0.hasPrefix(identifierPrefix) }
        center.removePendingNotificationRequests(withIdentifiers: ours)

        let status = await center.notificationSettings().authorizationStatus
        guard status == .authorized || status == .provisional || status == .ephemeral else { return }

        let repo = WordRepository(context: container.mainContext, settings: settings)
        let calendar = Calendar.current
        let today = calendar.startOfDay(for: now)
        for offset in 0..<daysAhead {
            guard let day = calendar.date(byAdding: .day, value: offset, to: today),
                  let fire = calendar.date(bySettingHour: settings.reminderHour, minute: settings.reminderMinute,
                                           second: 0, of: day),
                  fire > now else { continue }
            let count = (try? repo.dueCount(at: fire)) ?? 0
            guard count > 0 else { continue }

            let content = UNMutableNotificationContent()
            content.title = "Đến giờ ôn từ vựng"
            content.body = "Bạn có \(count) từ cần ôn hôm nay."
            content.sound = .default
            content.userInfo = ["url": "vocabcatcher://review"]

            let components = calendar.dateComponents([.year, .month, .day, .hour, .minute], from: fire)
            let trigger = UNCalendarNotificationTrigger(dateMatching: components, repeats: false)
            let request = UNNotificationRequest(identifier: identifierPrefix + Scheduling.dayKey(fire),
                                                content: content, trigger: trigger)
            try? await center.add(request)
        }
    }
}

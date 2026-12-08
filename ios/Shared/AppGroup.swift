import Foundation
import SwiftData

/// App Group shared by the app and the Safari extension.
///
/// The identifier comes from the `AppGroupIdentifier` key in each target's Info.plist, which is filled from the
/// `APP_GROUP_ID` build setting in project.yml (the same setting feeds both .entitlements files), so it only has to be
/// changed in one place.
enum AppGroup {
    static let fallbackIdentifier = "group.com.example.vocabcatcher"

    static var identifier: String {
        if let id = Bundle.main.object(forInfoDictionaryKey: "AppGroupIdentifier") as? String,
           !id.isEmpty, !id.hasPrefix("$(") {
            return id
        }
        return fallbackIdentifier
    }

    /// Shared defaults; falls back to `.standard` if the group is not configured (e.g. unit tests without entitlements).
    static var defaults: UserDefaults {
        UserDefaults(suiteName: identifier) ?? .standard
    }

    static let storeName = "VocabCatcher"

    static let schema = Schema([Word.self, WordContext.self, ReviewLog.self])

    /// The persistent store in the App Group container. Both processes open the same SQLite file.
    static func makeContainer() throws -> ModelContainer {
        let config = ModelConfiguration(storeName, schema: schema, isStoredInMemoryOnly: false, allowsSave: true,
                                        groupContainer: .identifier(identifier), cloudKitDatabase: .none)
        return try ModelContainer(for: schema, configurations: [config])
    }

    /// For previews and tests. Each call gets its own empty store.
    static func makeInMemoryContainer() throws -> ModelContainer {
        let config = ModelConfiguration("memory-\(UUID().uuidString)", schema: schema, isStoredInMemoryOnly: true, allowsSave: true,
                                        groupContainer: .none, cloudKitDatabase: .none)
        return try ModelContainer(for: schema, configurations: [config])
    }
}

/// Typed access to the shared `UserDefaults`. Every key is readable by both the app and the extension.
final class SharedSettings {
    enum Key {
        static let isPro = "isPro"
        static let extensionLastPing = "extensionLastPing"
        static let newPerDay = "newPerDay"
        static let reminderHour = "reminderHour"
        static let reminderMinute = "reminderMinute"
        static let voice = "voice"
        static let newIntroducedDay = "newIntroducedDay"
        static let newIntroducedCount = "newIntroducedCount"
        static let reviewDays = "reviewDays"
    }

    static let shared = SharedSettings(defaults: AppGroup.defaults)

    let defaults: UserDefaults

    init(defaults: UserDefaults) {
        self.defaults = defaults
    }

    var isPro: Bool {
        get { defaults.bool(forKey: Key.isPro) }
        set { defaults.set(newValue, forKey: Key.isPro) }
    }

    /// Last time the extension sent PING (stored as seconds since 1970).
    var extensionLastPing: Date? {
        get {
            let t = defaults.double(forKey: Key.extensionLastPing)
            return t > 0 ? Date(timeIntervalSince1970: t) : nil
        }
        set { defaults.set(newValue?.timeIntervalSince1970, forKey: Key.extensionLastPing) }
    }

    /// New cards per day, 5...50, default 10.
    var newPerDay: Int {
        get {
            let v = defaults.integer(forKey: Key.newPerDay)
            guard v > 0 else { return 10 }
            return min(max(v, 5), 50)
        }
        set { defaults.set(min(max(newValue, 5), 50), forKey: Key.newPerDay) }
    }

    /// Daily reminder hour, default 20.
    var reminderHour: Int {
        get { defaults.object(forKey: Key.reminderHour) == nil ? 20 : defaults.integer(forKey: Key.reminderHour) }
        set { defaults.set(min(max(newValue, 0), 23), forKey: Key.reminderHour) }
    }

    var reminderMinute: Int {
        get { defaults.integer(forKey: Key.reminderMinute) }
        set { defaults.set(min(max(newValue, 0), 59), forKey: Key.reminderMinute) }
    }

    /// "en-US" or "en-GB".
    var voice: String {
        get { defaults.string(forKey: Key.voice) ?? "en-US" }
        set { defaults.set(newValue, forKey: Key.voice) }
    }

    var newIntroducedDay: String? {
        get { defaults.string(forKey: Key.newIntroducedDay) }
        set { defaults.set(newValue, forKey: Key.newIntroducedDay) }
    }

    var newIntroducedCount: Int {
        get { defaults.integer(forKey: Key.newIntroducedCount) }
        set { defaults.set(newValue, forKey: Key.newIntroducedCount) }
    }

    /// Day keys ("YYYY-MM-DD") with at least one review, for the streak.
    var reviewDays: [String] {
        get { defaults.stringArray(forKey: Key.reviewDays) ?? [] }
        set { defaults.set(newValue, forKey: Key.reviewDays) }
    }
}

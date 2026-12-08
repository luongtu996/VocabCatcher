import Foundation

/// Review queue and stats, mirroring `extension/src/lib/store.js`, over plain values so it is testable on Linux.
public enum Scheduling {
    public static let maxContexts = 5
    public static let freeWordLimit = 50
    public static let freeReviewsPerDay = 20
    public static let newPerDayRange = 5...50
    public static let defaultNewPerDay = 10

    /// What the queue needs to know about a saved word.
    public struct Item: Equatable, Sendable {
        public var lemma: String
        public var createdAt: Date
        public var state: CardState
        public var due: Date

        public init(lemma: String, createdAt: Date, state: CardState, due: Date) {
            self.lemma = lemma
            self.createdAt = createdAt
            self.state = state
            self.due = due
        }
    }

    public struct Stats: Equatable, Sendable {
        public var total: Int
        /// Due learning/review cards plus the new cards still allowed today.
        public var dueCount: Int
        public var savedToday: Int
        public var reviewedToday: Int
        public var streak: Int

        public init(total: Int, dueCount: Int, savedToday: Int, reviewedToday: Int, streak: Int) {
            self.total = total
            self.dueCount = dueCount
            self.savedToday = savedToday
            self.reviewedToday = reviewedToday
            self.streak = streak
        }
    }

    /// Gregorian calendar in the given time zone (the device's by default).
    public static func calendar(timeZone: TimeZone = .current) -> Calendar {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = timeZone
        return cal
    }

    /// Local calendar day "YYYY-MM-DD" (same format as store.js `dayKey`).
    public static func dayKey(_ date: Date, timeZone: TimeZone = .current) -> String {
        dayKey(date, calendar: calendar(timeZone: timeZone))
    }

    public static func dayKey(_ date: Date, calendar: Calendar) -> String {
        let c = calendar.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    /// New cards that may still be introduced today.
    /// - Parameter newIntroducedToday: new cards answered for the first time today (0 if the counter is from another day).
    public static func newLeftToday(newPerDay: Int, newIntroducedToday: Int) -> Int {
        max(0, newPerDay - newIntroducedToday)
    }

    /// Counter value that applies to `now`: the stored count if it was recorded today, else 0.
    public static func introducedToday(storedDay: String?, storedCount: Int, now: Date, calendar: Calendar) -> Int {
        storedDay == dayKey(now, calendar: calendar) ? storedCount : 0
    }

    /// Lemmas to review now: due learning/review cards (oldest due first), then today's new cards (oldest saved first).
    public static func reviewQueue(_ items: [Item], now: Date, newPerDay: Int, newIntroducedToday: Int) -> [String] {
        let due = items
            .filter { $0.state != .new && $0.due <= now }
            .sorted { $0.due != $1.due ? $0.due < $1.due : $0.lemma < $1.lemma }
        let fresh = items
            .filter { $0.state == .new }
            .sorted { $0.createdAt != $1.createdAt ? $0.createdAt < $1.createdAt : $0.lemma < $1.lemma }
            .prefix(newLeftToday(newPerDay: newPerDay, newIntroducedToday: newIntroducedToday))
        return (due + fresh).map(\.lemma)
    }

    public static func dueCount(_ items: [Item], now: Date, newPerDay: Int, newIntroducedToday: Int) -> Int {
        let learned = items.filter { $0.state != .new && $0.due <= now }.count
        let fresh = min(items.filter { $0.state == .new }.count,
                        newLeftToday(newPerDay: newPerDay, newIntroducedToday: newIntroducedToday))
        return learned + fresh
    }

    /// - Parameters:
    ///   - reviewTimes: times of review log entries (only today's matter; passing more is fine).
    ///   - reviewDays: day keys with at least one review, for the streak.
    public static func stats(_ items: [Item], reviewTimes: [Date], reviewDays: [String], now: Date, newPerDay: Int,
                             newIntroducedToday: Int, calendar: Calendar) -> Stats {
        let today = dayKey(now, calendar: calendar)
        return Stats(
            total: items.count,
            dueCount: dueCount(items, now: now, newPerDay: newPerDay, newIntroducedToday: newIntroducedToday),
            savedToday: items.filter { dayKey($0.createdAt, calendar: calendar) == today }.count,
            reviewedToday: reviewTimes.filter { dayKey($0, calendar: calendar) == today }.count,
            streak: streak(reviewDays: reviewDays, now: now, calendar: calendar)
        )
    }

    /// Consecutive days with at least one review, counting today or (if nothing yet today) from yesterday.
    public static func streak(reviewDays: [String], now: Date, calendar: Calendar) -> Int {
        let set = Set(reviewDays)
        var t = calendar.startOfDay(for: now)
        if !set.contains(dayKey(t, calendar: calendar)) {
            guard let y = calendar.date(byAdding: .day, value: -1, to: t) else { return 0 }
            t = y
        }
        var n = 0
        while set.contains(dayKey(t, calendar: calendar)) {
            n += 1
            guard let prev = calendar.date(byAdding: .day, value: -1, to: t) else { break }
            t = prev
        }
        return n
    }

    /// Append today's key to the list of review days (deduplicated, last 400 kept), as store.js does.
    public static func addingReviewDay(_ days: [String], now: Date, calendar: Calendar) -> [String] {
        let today = dayKey(now, calendar: calendar)
        guard !days.contains(today) else { return days }
        return Array((days + [today]).suffix(400))
    }

    // MARK: - Context helpers

    /// Ranges of every occurrence of the word (lemma or any surface form) in `sentence`, case-insensitive and on
    /// word boundaries. Longer forms are tried first so "running" wins over "run".
    public static func wordRanges(in sentence: String, forms: [String]) -> [Range<String.Index>] {
        let candidates = Array(Set(forms.map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }))
            .sorted { $0.count != $1.count ? $0.count > $1.count : $0 < $1 }
        guard !candidates.isEmpty else { return [] }
        let alternation = candidates.map { NSRegularExpression.escapedPattern(for: $0) }.joined(separator: "|")
        let pattern = "(?<![\\p{L}\\p{N}])(?:" + alternation + ")(?![\\p{L}\\p{N}])"
        guard let re = try? NSRegularExpression(pattern: pattern, options: [.caseInsensitive]) else { return [] }
        let whole = NSRange(sentence.startIndex..<sentence.endIndex, in: sentence)
        return re.matches(in: sentence, options: [], range: whole).compactMap { Range($0.range, in: sentence) }
    }

    /// The sentence with every occurrence of the word replaced by "____" (unchanged if the word is not found).
    public static func cloze(_ sentence: String, forms: [String], blank: String = "____") -> String {
        var out = ""
        var cursor = sentence.startIndex
        for r in wordRanges(in: sentence, forms: forms) {
            out += sentence[cursor..<r.lowerBound]
            out += blank
            cursor = r.upperBound
        }
        out += sentence[cursor...]
        return out
    }
}

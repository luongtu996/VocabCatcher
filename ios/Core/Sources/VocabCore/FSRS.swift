import Foundation

/// Spaced-repetition scheduler based on FSRS-4.5.
///
/// Exact port of `extension/src/lib/fsrs.js`. Both implementations are checked against
/// `tests/fixtures/fsrs-vectors.json`; change them together and regenerate the vectors.
///
/// Times are milliseconds since the epoch (`Int64`), like the JS side.
public enum FSRS {
    public static let w: [Double] = [0.4872, 1.4003, 3.7145, 13.8206, 5.1618, 1.2298, 0.8975, 0.031, 1.6474, 0.1367,
                                     1.0461, 2.1072, 0.0793, 0.3246, 1.587, 0.2272, 2.8755]
    public static let decay: Double = -0.5
    public static let factor: Double = 19.0 / 81.0 // 0.9 ** (1 / DECAY) - 1
    public static let minute: Int64 = 60 * 1000
    public static let day: Int64 = 24 * 60 * minute

    public struct Options: Equatable, Sendable {
        public var requestRetention: Double
        public var maximumInterval: Int
        public init(requestRetention: Double = 0.9, maximumInterval: Int = 36500) {
            self.requestRetention = requestRetention
            self.maximumInterval = maximumInterval
        }
        public static let `default` = Options()
    }

    public struct ReviewResult: Equatable, Sendable {
        public var card: Card
        public var log: ReviewLogEntry
    }

    /// Time until due for each rating, in ms.
    public struct Preview: Equatable, Sendable {
        public var again: Int64
        public var hard: Int64
        public var good: Int64
        public var easy: Int64

        public subscript(rating: Rating) -> Int64 {
            switch rating {
            case .again: return again
            case .hard: return hard
            case .good: return good
            case .easy: return easy
            }
        }
    }

    // MARK: - JS-compatible math

    /// `Math.round`: nearest integer, ties towards +infinity.
    @inlinable
    static func jsRound(_ x: Double) -> Double {
        let f = x.rounded(.down)
        return x - f >= 0.5 ? f + 1 : f
    }

    /// Keeps JS and Swift results identical in fixtures.
    static func round8(_ x: Double) -> Double { jsRound(x * 1e8) / 1e8 }

    static func clamp(_ x: Double, _ lo: Double, _ hi: Double) -> Double { min(max(x, lo), hi) }

    static func initStability(_ r: Rating) -> Double { max(w[r.rawValue - 1], 0.1) }

    static func initDifficulty(_ r: Rating) -> Double {
        clamp(w[4] - Double(r.rawValue - 3) * w[5], 1, 10)
    }

    public static func retrievability(elapsedDays: Double, stability s: Double) -> Double {
        pow(1 + factor * elapsedDays / s, decay)
    }

    static func nextDifficulty(_ d: Double, _ r: Rating) -> Double {
        let next = d - w[6] * Double(r.rawValue - 3)
        return clamp(w[7] * initDifficulty(.good) + (1 - w[7]) * next, 1, 10)
    }

    static func nextRecallStability(_ d: Double, _ s: Double, _ ret: Double, _ r: Rating) -> Double {
        let hard = r == .hard ? w[15] : 1
        let easy = r == .easy ? w[16] : 1
        return s * (1 + exp(w[8]) * (11 - d) * pow(s, -w[9]) * (exp((1 - ret) * w[10]) - 1) * hard * easy)
    }

    static func nextForgetStability(_ d: Double, _ s: Double, _ ret: Double) -> Double {
        w[11] * pow(d, -w[12]) * (pow(s + 1, w[13]) - 1) * exp((1 - ret) * w[14])
    }

    static func intervalDays(_ s: Double, _ opts: Options) -> Int {
        let ivl = (s / factor) * (pow(opts.requestRetention, 1 / decay) - 1)
        return Int(clamp(jsRound(ivl), 1, Double(opts.maximumInterval)))
    }

    // MARK: - API

    public static func newCard(now: Int64) -> Card { Card(due: now) }

    /// Apply one review. Pure: returns the new card and a log entry.
    public static func review(_ card: Card, rating: Rating, now: Int64, options: Options = .default) -> ReviewResult {
        var c = card
        let prevState = c.state
        let elapsed: Int
        if let last = c.lastReview {
            elapsed = max(0, Int((Double(now - last) / Double(day)).rounded(.down)))
        } else {
            elapsed = 0
        }
        c.elapsedDays = elapsed
        c.lastReview = now
        c.reps += 1

        func inMinutes(_ m: Int64) {
            c.scheduledDays = 0
            c.due = now + m * minute
        }
        func inDays(_ d: Int) {
            c.scheduledDays = d
            c.due = now + Int64(d) * day
        }

        switch c.state {
        case .new:
            c.difficulty = initDifficulty(rating)
            c.stability = initStability(rating)
            if rating == .easy {
                c.state = .review
                inDays(intervalDays(c.stability, options))
            } else {
                c.state = .learning
                inMinutes(rating == .again ? 1 : rating == .hard ? 5 : 10)
            }
        case .learning, .relearning:
            c.difficulty = nextDifficulty(c.difficulty, rating)
            switch rating {
            case .again: inMinutes(5)
            case .hard: inMinutes(10)
            case .good, .easy:
                let good = intervalDays(c.stability, options)
                c.state = .review
                inDays(rating == .good ? good : max(good + 1, intervalDays(c.stability * w[16], options)))
            }
        case .review:
            let d = c.difficulty
            let s = c.stability
            let ret = retrievability(elapsedDays: Double(elapsed), stability: s)
            c.difficulty = nextDifficulty(d, rating)
            if rating == .again {
                c.lapses += 1
                c.stability = nextForgetStability(d, s, ret)
                c.state = .relearning
                inMinutes(5)
            } else {
                let sHard = nextRecallStability(d, s, ret, .hard)
                let sGood = nextRecallStability(d, s, ret, .good)
                let sEasy = nextRecallStability(d, s, ret, .easy)
                var hard = intervalDays(sHard, options)
                var good = intervalDays(sGood, options)
                var easy = intervalDays(sEasy, options)
                hard = min(hard, good)
                good = max(good, hard + 1)
                easy = max(easy, good + 1)
                c.stability = rating == .hard ? sHard : rating == .good ? sGood : sEasy
                inDays(rating == .hard ? hard : rating == .good ? good : easy)
            }
        }
        c.stability = round8(c.stability)
        c.difficulty = round8(c.difficulty)
        let log = ReviewLogEntry(rating: rating, state: prevState, reviewedAt: now, elapsedDays: elapsed,
                                 scheduledDays: c.scheduledDays)
        return ReviewResult(card: c, log: log)
    }

    /// Time until due for each rating, in ms.
    public static func preview(_ card: Card, now: Int64, options: Options = .default) -> Preview {
        func after(_ r: Rating) -> Int64 { review(card, rating: r, now: now, options: options).card.due - now }
        return Preview(again: after(.again), hard: after(.hard), good: after(.good), easy: after(.easy))
    }

    /// Short human label for an interval: "1 phút", "10 phút", "3 ngày", "2 tháng", "1,5 năm" (vi)
    /// or "1min", "3d", "2mo", "1.5y" (en). `language` is a BCP-47 code; anything starting with "vi" is Vietnamese.
    public static func formatInterval(ms: Int64, language: String = "vi") -> String {
        let vi = language.hasPrefix("vi")
        let unit = vi
            ? (m: "phút", h: "giờ", d: "ngày", mo: "tháng", y: "năm")
            : (m: "min", h: "h", d: "d", mo: "mo", y: "y")
        func fmt(_ x: Double) -> String {
            let s: String
            if x >= 10 || x == x.rounded(.towardZero) {
                s = String(Int64(jsRound(x)))
            } else {
                s = String(format: "%.1f", x)
            }
            return vi ? s.replacingOccurrences(of: ".", with: ",") : s
        }
        let sep = vi ? " " : ""
        let msD = Double(ms)
        let minuteD = Double(minute)
        let dayD = Double(day)
        if msD < 60 * minuteD { return fmt(max(1, jsRound(msD / minuteD))) + sep + unit.m }
        if msD < dayD { return fmt(jsRound(msD / (60 * minuteD))) + sep + unit.h }
        let days = msD / dayD
        if days < 30 { return fmt(jsRound(days)) + sep + unit.d }
        if days < 365 { return fmt(jsRound((days / 30) * 10) / 10) + sep + unit.mo }
        return fmt(jsRound((days / 365) * 10) / 10) + sep + unit.y
    }
}

public enum Rating: Int, Codable, CaseIterable, Sendable {
    case again = 1, hard = 2, good = 3, easy = 4
}

public enum CardState: Int, Codable, CaseIterable, Sendable {
    case new = 0, learning = 1, review = 2, relearning = 3
}

/// FSRS card state. JSON field names match the JS card objects (and the fixtures).
public struct Card: Codable, Equatable, Sendable {
    public var due: Int64
    public var stability: Double
    public var difficulty: Double
    public var elapsedDays: Int
    public var scheduledDays: Int
    public var reps: Int
    public var lapses: Int
    public var state: CardState
    public var lastReview: Int64?

    public init(due: Int64, stability: Double = 0, difficulty: Double = 0, elapsedDays: Int = 0,
                scheduledDays: Int = 0, reps: Int = 0, lapses: Int = 0, state: CardState = .new,
                lastReview: Int64? = nil) {
        self.due = due
        self.stability = stability
        self.difficulty = difficulty
        self.elapsedDays = elapsedDays
        self.scheduledDays = scheduledDays
        self.reps = reps
        self.lapses = lapses
        self.state = state
        self.lastReview = lastReview
    }
}

public struct ReviewLogEntry: Codable, Equatable, Sendable {
    public var rating: Rating
    /// State of the card *before* this review.
    public var state: CardState
    public var reviewedAt: Int64
    public var elapsedDays: Int
    public var scheduledDays: Int

    public init(rating: Rating, state: CardState, reviewedAt: Int64, elapsedDays: Int, scheduledDays: Int) {
        self.rating = rating
        self.state = state
        self.reviewedAt = reviewedAt
        self.elapsedDays = elapsedDays
        self.scheduledDays = scheduledDays
    }
}

public extension Date {
    /// Milliseconds since the epoch, as used by `Card` and the extension.
    var epochMilliseconds: Int64 { Int64((timeIntervalSince1970 * 1000).rounded()) }

    init(epochMilliseconds ms: Int64) {
        self.init(timeIntervalSince1970: Double(ms) / 1000)
    }
}

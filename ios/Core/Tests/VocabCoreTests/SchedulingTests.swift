import Foundation
import XCTest
@testable import VocabCore

final class SchedulingTests: XCTestCase {
    let hcm = TimeZone(identifier: "Asia/Ho_Chi_Minh") ?? TimeZone(secondsFromGMT: 7 * 3600)!
    lazy var cal = Scheduling.calendar(timeZone: hcm)

    /// 2026-01-10 20:00 in Ho Chi Minh City (13:00 UTC).
    let now = Date(timeIntervalSince1970: 1_768_050_000)

    func item(_ lemma: String, created: TimeInterval, state: CardState = .new, due: TimeInterval = 0) -> Scheduling.Item {
        Scheduling.Item(lemma: lemma, createdAt: now.addingTimeInterval(created), state: state,
                        due: now.addingTimeInterval(due))
    }

    func testDayKeyUsesTimeZone() {
        // 2026-01-10 18:30 UTC is already 2026-01-11 in UTC+7.
        let t = Date(timeIntervalSince1970: 1_768_069_800)
        XCTAssertEqual(Scheduling.dayKey(t, timeZone: TimeZone(identifier: "UTC")!), "2026-01-10")
        XCTAssertEqual(Scheduling.dayKey(t, timeZone: hcm), "2026-01-11")
    }

    func testQueueOrdersDueThenNewAndRespectsNewLimit() {
        let items = [
            item("new2", created: -100),
            item("review-late", created: -900_000, state: .review, due: -10),
            item("new1", created: -200),
            item("future", created: -900_000, state: .review, due: 3600),
            item("learning-early", created: -900_000, state: .learning, due: -500),
            item("new3", created: -50),
            item("relearn-now", created: -900_000, state: .relearning, due: 0),
        ]
        XCTAssertEqual(Scheduling.reviewQueue(items, now: now, newPerDay: 10, newIntroducedToday: 0),
                       ["learning-early", "review-late", "relearn-now", "new1", "new2", "new3"])
        XCTAssertEqual(Scheduling.reviewQueue(items, now: now, newPerDay: 10, newIntroducedToday: 8),
                       ["learning-early", "review-late", "relearn-now", "new1", "new2"])
        XCTAssertEqual(Scheduling.reviewQueue(items, now: now, newPerDay: 10, newIntroducedToday: 12),
                       ["learning-early", "review-late", "relearn-now"])
        XCTAssertEqual(Scheduling.dueCount(items, now: now, newPerDay: 10, newIntroducedToday: 9), 4)
    }

    func testIntroducedTodayResetsOnNewDay() {
        XCTAssertEqual(Scheduling.introducedToday(storedDay: "2026-01-10", storedCount: 4, now: now, calendar: cal), 4)
        XCTAssertEqual(Scheduling.introducedToday(storedDay: "2026-01-09", storedCount: 4, now: now, calendar: cal), 0)
        XCTAssertEqual(Scheduling.introducedToday(storedDay: nil, storedCount: 4, now: now, calendar: cal), 0)
    }

    func testStats() {
        let items = [
            item("a", created: -60, state: .new),
            item("b", created: -86400 * 3, state: .review, due: -1),
            item("c", created: -86400 * 3, state: .review, due: 86400),
        ]
        let s = Scheduling.stats(items,
                                 reviewTimes: [now.addingTimeInterval(-3600), now.addingTimeInterval(-86400)],
                                 reviewDays: ["2026-01-10", "2026-01-09"],
                                 now: now, newPerDay: 10, newIntroducedToday: 0, calendar: cal)
        XCTAssertEqual(s, Scheduling.Stats(total: 3, dueCount: 2, savedToday: 1, reviewedToday: 1, streak: 2))
    }

    func testStreak() {
        XCTAssertEqual(Scheduling.streak(reviewDays: [], now: now, calendar: cal), 0)
        // Nothing today yet: count from yesterday.
        XCTAssertEqual(Scheduling.streak(reviewDays: ["2026-01-09", "2026-01-08", "2026-01-06"], now: now,
                                         calendar: cal), 2)
        XCTAssertEqual(Scheduling.streak(reviewDays: ["2026-01-10", "2026-01-09"], now: now, calendar: cal), 2)
        // Gap of two days breaks it.
        XCTAssertEqual(Scheduling.streak(reviewDays: ["2026-01-08"], now: now, calendar: cal), 0)
        // Across a month boundary.
        let feb1 = Date(timeIntervalSince1970: 1_769_940_000) // 2026-02-01 17:00 +07
        XCTAssertEqual(Scheduling.streak(reviewDays: ["2026-02-01", "2026-01-31", "2026-01-30"], now: feb1,
                                         calendar: cal), 3)
    }

    func testAddingReviewDay() {
        XCTAssertEqual(Scheduling.addingReviewDay([], now: now, calendar: cal), ["2026-01-10"])
        XCTAssertEqual(Scheduling.addingReviewDay(["2026-01-10"], now: now, calendar: cal), ["2026-01-10"])
        let many = (0..<400).map { "d\($0)" }
        let out = Scheduling.addingReviewDay(many, now: now, calendar: cal)
        XCTAssertEqual(out.count, 400)
        XCTAssertEqual(out.last, "2026-01-10")
    }

    func testCloze() {
        XCTAssertEqual(Scheduling.cloze("Communities proved remarkably Resilient after the storm.", forms: ["resilient"]),
                       "Communities proved remarkably ____ after the storm.")
        XCTAssertEqual(Scheduling.cloze("She ran and kept running; run!", forms: ["run", "ran", "running"]),
                       "She ____ and kept ____; ____!")
        // Word boundaries: "run" must not match inside "brunch".
        XCTAssertEqual(Scheduling.cloze("We had brunch.", forms: ["run"]), "We had brunch.")
        XCTAssertEqual(Scheduling.cloze("Không có từ.", forms: []), "Không có từ.")
        let s = "A résumé, the résumé."
        XCTAssertEqual(Scheduling.wordRanges(in: s, forms: ["résumé"]).count, 2)
    }
}

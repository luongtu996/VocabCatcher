import Foundation
import XCTest
@testable import VocabCore

/// Replays tests/fixtures/fsrs-vectors.json (generated from extension/src/lib/fsrs.js) step by step.
final class FSRSVectorTests: XCTestCase {
    struct Fixture: Decodable {
        var t0: Int64
        var scenarios: [String: [Step]]
    }

    struct Step: Decodable {
        var now: Int64
        var rating: Int
        var card: Card
        var log: ReviewLogEntry
        var preview: [String: Int64]
    }

    static var fixtureURL: URL {
        // ios/Core/Tests/VocabCoreTests/FSRSVectorTests.swift -> repo root is four levels up.
        URL(fileURLWithPath: #filePath)
            .deletingLastPathComponent() // VocabCoreTests
            .deletingLastPathComponent() // Tests
            .deletingLastPathComponent() // Core
            .deletingLastPathComponent() // ios
            .deletingLastPathComponent() // repo root
            .appendingPathComponent("tests/fixtures/fsrs-vectors.json")
    }

    func loadFixture() throws -> Fixture {
        let data = try Data(contentsOf: Self.fixtureURL)
        return try JSONDecoder().decode(Fixture.self, from: data)
    }

    func testAllScenariosMatchJavaScript() throws {
        let fixture = try loadFixture()
        XCTAssertFalse(fixture.scenarios.isEmpty)
        var checkedSteps = 0
        for (name, steps) in fixture.scenarios.sorted(by: { $0.key < $1.key }) {
            var card = FSRS.newCard(now: fixture.t0)
            for (i, step) in steps.enumerated() {
                let label = "\(name)[\(i)]"
                let rating = try XCTUnwrap(Rating(rawValue: step.rating), label)
                let result = FSRS.review(card, rating: rating, now: step.now)
                let got = result.card
                let want = step.card
                XCTAssertEqual(got.due, want.due, "\(label) due")
                XCTAssertEqual(got.stability, want.stability, accuracy: 1e-6, "\(label) stability")
                XCTAssertEqual(got.difficulty, want.difficulty, accuracy: 1e-6, "\(label) difficulty")
                XCTAssertEqual(got.state, want.state, "\(label) state")
                XCTAssertEqual(got.reps, want.reps, "\(label) reps")
                XCTAssertEqual(got.lapses, want.lapses, "\(label) lapses")
                XCTAssertEqual(got.scheduledDays, want.scheduledDays, "\(label) scheduledDays")
                XCTAssertEqual(got.elapsedDays, want.elapsedDays, "\(label) elapsedDays")
                XCTAssertEqual(got.lastReview, want.lastReview, "\(label) lastReview")
                XCTAssertEqual(result.log, step.log, "\(label) log")

                let preview = FSRS.preview(got, now: step.now + FSRS.day)
                for r in Rating.allCases {
                    XCTAssertEqual(preview[r], step.preview[String(r.rawValue)], "\(label) preview \(r)")
                }
                // Continue from the fixture's card so one mismatch does not cascade.
                card = want
                checkedSteps += 1
            }
        }
        XCTAssertGreaterThan(checkedSteps, 30)
    }

    func testCardDecodesNullLastReview() throws {
        let json = #"{"due":1,"stability":0,"difficulty":0,"elapsedDays":0,"scheduledDays":0,"reps":0,"lapses":0,"state":0,"lastReview":null}"#
        let card = try JSONDecoder().decode(Card.self, from: Data(json.utf8))
        XCTAssertEqual(card, FSRS.newCard(now: 1))
    }

    func testJSRoundTiesGoUp() {
        XCTAssertEqual(FSRS.jsRound(2.5), 3)
        XCTAssertEqual(FSRS.jsRound(-2.5), -2)
        XCTAssertEqual(FSRS.jsRound(0.49999999999999994), 0)
        XCTAssertEqual(FSRS.jsRound(1.4), 1)
    }

    func testFormatInterval() {
        let m = FSRS.minute
        let d = FSRS.day
        XCTAssertEqual(FSRS.formatInterval(ms: 0), "1 phút")
        XCTAssertEqual(FSRS.formatInterval(ms: m), "1 phút")
        XCTAssertEqual(FSRS.formatInterval(ms: 10 * m), "10 phút")
        XCTAssertEqual(FSRS.formatInterval(ms: 90 * m), "2 giờ")
        XCTAssertEqual(FSRS.formatInterval(ms: 3 * d), "3 ngày")
        XCTAssertEqual(FSRS.formatInterval(ms: 45 * d), "1,5 tháng")
        XCTAssertEqual(FSRS.formatInterval(ms: 60 * d), "2 tháng")
        XCTAssertEqual(FSRS.formatInterval(ms: 548 * d), "1,5 năm")
        XCTAssertEqual(FSRS.formatInterval(ms: 45 * d, language: "en"), "1.5mo")
        XCTAssertEqual(FSRS.formatInterval(ms: 10 * m, language: "en-US"), "10min")
        XCTAssertEqual(FSRS.formatInterval(ms: 3 * d, language: "en"), "3d")
    }

    func testDateMilliseconds() {
        let ms: Int64 = 1_767_254_400_123
        XCTAssertEqual(Date(epochMilliseconds: ms).epochMilliseconds, ms)
    }
}

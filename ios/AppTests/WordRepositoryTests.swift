import Foundation
import SwiftData
import VocabCore
import XCTest

/// WordRepository over an in-memory SwiftData store. The test target compiles ios/Shared directly (no host app),
/// so the model and repository types are part of this module.
final class WordRepositoryTests: XCTestCase {
    var container: ModelContainer!
    var context: ModelContext!
    var defaults: UserDefaults!
    var suiteName = ""
    var repo: WordRepository!

    let calendar = Scheduling.calendar(timeZone: TimeZone(identifier: "Asia/Ho_Chi_Minh") ?? .current)
    /// 2026-01-10 20:00 +07.
    let now = Date(timeIntervalSince1970: 1_768_050_000)

    override func setUpWithError() throws {
        container = try AppGroup.makeInMemoryContainer()
        context = ModelContext(container)
        suiteName = "WordRepositoryTests-\(UUID().uuidString)"
        defaults = try XCTUnwrap(UserDefaults(suiteName: suiteName))
        repo = WordRepository(context: context, settings: SharedSettings(defaults: defaults), calendar: calendar)
    }

    override func tearDownWithError() throws {
        defaults.removePersistentDomain(forName: suiteName)
        repo = nil
        context = nil
        container = nil
    }

    private func payload(_ lemma: String, surface: String? = nil, sentence: String? = nil) -> SavePayload {
        SavePayload(lemma: lemma, surface: surface, ipa: "ipa", pos: "adj",
                    meanings: [Meaning(pos: "adj", text: "nghĩa của \(lemma)")], sentence: sentence,
                    url: "https://example.com", title: "Example")
    }

    func testSaveCreatesWordWithNewCard() throws {
        let out = try repo.save(payload("resilient", sentence: "They were resilient."), isPro: false, now: now)
        XCTAssertEqual(out, SaveOutcome(isNew: true, total: 1))
        let w = try XCTUnwrap(try repo.word(lemma: "resilient"))
        XCTAssertEqual(w.cardState, .new)
        XCTAssertEqual(w.due, now)
        XCTAssertEqual(w.meanings.count, 1)
        XCTAssertEqual(w.contexts.count, 1)
        XCTAssertEqual(w.contexts.first?.sentence, "They were resilient.")
    }

    func testSaveMergesExistingLemma() throws {
        try repo.save(payload("run", surface: "run", sentence: "I run."), isPro: false, now: now)
        let out = try repo.save(payload("run", surface: "Ran", sentence: "She ran."), isPro: false,
                                now: now.addingTimeInterval(60))
        XCTAssertEqual(out, SaveOutcome(isNew: false, total: 1))
        // Duplicate sentence is not added again.
        try repo.save(payload("run", surface: "ran", sentence: "She ran."), isPro: false, now: now.addingTimeInterval(120))
        let w = try XCTUnwrap(try repo.word(lemma: "run"))
        XCTAssertEqual(w.surfaceForms, ["ran"])
        XCTAssertEqual(w.sortedContexts.map(\.sentence), ["She ran.", "I run."])
    }

    func testContextsCappedAtFive() throws {
        for i in 0..<7 {
            try repo.save(payload("run", sentence: "Sentence \(i)."), isPro: false, now: now.addingTimeInterval(Double(i)))
        }
        let w = try XCTUnwrap(try repo.word(lemma: "run"))
        XCTAssertEqual(w.sortedContexts.map(\.sentence),
                       ["Sentence 6.", "Sentence 5.", "Sentence 4.", "Sentence 3.", "Sentence 2."])
    }

    func testFreeWordLimit() throws {
        for i in 0..<Scheduling.freeWordLimit {
            try repo.save(payload("w\(i)"), isPro: false, now: now)
        }
        XCTAssertThrowsError(try repo.save(payload("one-more"), isPro: false, now: now)) { error in
            XCTAssertEqual(error as? WordRepository.RepositoryError, .limit)
        }
        // Existing words can still be merged, and Pro has no limit.
        XCTAssertNoThrow(try repo.save(payload("w0", sentence: "Again."), isPro: false, now: now))
        XCTAssertEqual(try repo.save(payload("one-more"), isPro: true, now: now).total, Scheduling.freeWordLimit + 1)
    }

    func testDelete() throws {
        try repo.save(payload("run", sentence: "I run."), isPro: false, now: now)
        try repo.answer(lemma: "run", rating: .good, now: now)
        try repo.delete(lemma: "run")
        XCTAssertNil(try repo.word(lemma: "run"))
        XCTAssertEqual(try context.fetchCount(FetchDescriptor<WordContext>()), 0)
        XCTAssertEqual(try context.fetchCount(FetchDescriptor<ReviewLog>()), 0)
        // Deleting a missing word is fine.
        XCTAssertNoThrow(try repo.delete(lemma: "missing"))
    }

    func testAnswerUpdatesCardLogsAndCounters() throws {
        try repo.save(payload("run"), isPro: false, now: now)
        let w = try repo.answer(lemma: "run", rating: .good, now: now)
        XCTAssertEqual(w.cardState, .learning)
        XCTAssertEqual(w.reps, 1)
        XCTAssertEqual(w.due, now.addingTimeInterval(600))
        XCTAssertEqual(w.logs.count, 1)
        XCTAssertEqual(w.logs.first?.state, CardState.new.rawValue)
        XCTAssertEqual(repo.newIntroducedToday(now: now), 1)
        XCTAssertEqual(repo.settings.reviewDays, ["2026-01-10"])
        XCTAssertEqual(try repo.reviewsToday(now: now), 1)
        XCTAssertThrowsError(try repo.answer(lemma: "missing", rating: .good, now: now))
    }

    func testQueueAndStats() throws {
        repo.settings.newPerDay = 5
        for i in 0..<7 {
            try repo.save(payload("w\(i)"), isPro: false, now: now.addingTimeInterval(Double(i)))
        }
        XCTAssertEqual(try repo.reviewQueue(now: now.addingTimeInterval(10)), ["w0", "w1", "w2", "w3", "w4"])

        try repo.answer(lemma: "w0", rating: .again, now: now.addingTimeInterval(10)) // due in 1 minute
        let later = now.addingTimeInterval(10 + 61)
        XCTAssertEqual(try repo.reviewQueue(now: later), ["w0", "w1", "w2", "w3", "w4"])

        let stats = try repo.stats(now: later)
        XCTAssertEqual(stats.total, 7)
        XCTAssertEqual(stats.dueCount, 5) // 1 learning + 4 new left today
        XCTAssertEqual(stats.savedToday, 7)
        XCTAssertEqual(stats.reviewedToday, 1)
        XCTAssertEqual(stats.streak, 1)

        let state = try repo.state(now: later)
        XCTAssertEqual(Set(state.savedLemmas), Set((0..<7).map { "w\($0)" }))
        XCTAssertEqual(state.total, 7)
        XCTAssertEqual(state.dueCount, 5)
        XCTAssertFalse(state.isPro)
    }

    func testUpdateMeaningsAndNote() throws {
        try repo.save(payload("run"), isPro: false, now: now)
        let w = try XCTUnwrap(try repo.word(lemma: "run"))
        try repo.updateMeanings(w, meanings: [Meaning(pos: "v", text: "chạy")])
        try repo.updateNote(w, note: "  ghi chú  ")
        XCTAssertEqual(w.meanings, [Meaning(pos: "v", text: "chạy")])
        XCTAssertEqual(w.userNote, "ghi chú")
        try repo.updateNote(w, note: "   ")
        XCTAssertNil(w.userNote)
    }

    func testCardRoundTrip() throws {
        try repo.save(payload("run"), isPro: false, now: now)
        let w = try XCTUnwrap(try repo.word(lemma: "run"))
        let card = FSRS.review(w.toCard(), rating: .easy, now: now.epochMilliseconds).card
        w.apply(card)
        XCTAssertEqual(w.toCard(), card)
    }
}

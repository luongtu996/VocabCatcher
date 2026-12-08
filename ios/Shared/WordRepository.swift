import Foundation
import SwiftData
import VocabCore

/// All reads and writes of saved words, mirroring `extension/src/lib/store.js`.
///
/// Not an actor: an instance is bound to one `ModelContext` and must be used on that context's thread.
/// The app uses `container.mainContext` on the main actor; the extension handler creates its own context on the
/// request's thread and finishes synchronously. Every mutating call saves immediately so the other process sees it.
final class WordRepository {
    enum RepositoryError: Error, Equatable {
        /// Free plan word limit reached.
        case limit
        case notFound
    }

    let context: ModelContext
    let settings: SharedSettings
    let calendar: Calendar

    init(context: ModelContext, settings: SharedSettings = .shared, calendar: Calendar = Scheduling.calendar()) {
        self.context = context
        self.settings = settings
        self.calendar = calendar
    }

    // MARK: - Reads

    func word(lemma: String) throws -> Word? {
        var descriptor = FetchDescriptor<Word>(predicate: #Predicate<Word> { $0.lemma == lemma })
        descriptor.fetchLimit = 1
        return try context.fetch(descriptor).first
    }

    /// Newest first.
    func allWords() throws -> [Word] {
        try context.fetch(FetchDescriptor<Word>(sortBy: [SortDescriptor(\Word.createdAt, order: .reverse)]))
    }

    func count() throws -> Int {
        try context.fetchCount(FetchDescriptor<Word>())
    }

    func newIntroducedToday(now: Date) -> Int {
        Scheduling.introducedToday(storedDay: settings.newIntroducedDay, storedCount: settings.newIntroducedCount,
                                   now: now, calendar: calendar)
    }

    /// Reviews answered since local midnight.
    func reviewsToday(now: Date) throws -> Int {
        let start = calendar.startOfDay(for: now)
        return try context.fetchCount(FetchDescriptor<ReviewLog>(predicate: #Predicate<ReviewLog> {
            $0.reviewedAt >= start
        }))
    }

    func reviewQueue(now: Date) throws -> [String] {
        Scheduling.reviewQueue(try allWords().map(\.schedulingItem), now: now, newPerDay: settings.newPerDay,
                               newIntroducedToday: newIntroducedToday(now: now))
    }

    func stats(now: Date) throws -> Scheduling.Stats {
        let start = calendar.startOfDay(for: now)
        let todaysLogs = try context.fetch(FetchDescriptor<ReviewLog>(predicate: #Predicate<ReviewLog> {
            $0.reviewedAt >= start
        }))
        return Scheduling.stats(try allWords().map(\.schedulingItem), reviewTimes: todaysLogs.map(\.reviewedAt),
                                reviewDays: settings.reviewDays, now: now, newPerDay: settings.newPerDay,
                                newIntroducedToday: newIntroducedToday(now: now), calendar: calendar)
    }

    /// Due count at a future time assuming no reviews happen before then (for reminders).
    func dueCount(at date: Date) throws -> Int {
        let introduced = Scheduling.introducedToday(storedDay: settings.newIntroducedDay,
                                                    storedCount: settings.newIntroducedCount, now: date,
                                                    calendar: calendar)
        return Scheduling.dueCount(try allWords().map(\.schedulingItem), now: date, newPerDay: settings.newPerDay,
                                   newIntroducedToday: introduced)
    }

    /// Answer to GET_STATE.
    func state(now: Date) throws -> StateSnapshot {
        let words = try allWords()
        let items = words.map(\.schedulingItem)
        let today = Scheduling.dayKey(now, calendar: calendar)
        return StateSnapshot(
            savedLemmas: words.map(\.lemma),
            total: words.count,
            dueCount: Scheduling.dueCount(items, now: now, newPerDay: settings.newPerDay,
                                          newIntroducedToday: newIntroducedToday(now: now)),
            savedToday: items.filter { Scheduling.dayKey($0.createdAt, calendar: calendar) == today }.count,
            isPro: settings.isPro
        )
    }

    // MARK: - Writes

    /// SAVE_WORD. A known lemma is merged (surface form added, context prepended, at most 5, no duplicate sentences);
    /// a new one is created unless the free plan already has `Scheduling.freeWordLimit` words.
    @discardableResult
    func save(_ p: SavePayload, isPro: Bool, now: Date = Date()) throws -> SaveOutcome {
        let lemma = p.lemma.lowercased()
        let existing = try word(lemma: lemma)
        let w: Word
        if let existing {
            w = existing
        } else {
            if !isPro, try count() >= Scheduling.freeWordLimit { throw RepositoryError.limit }
            w = Word(lemma: lemma, ipa: p.ipa, pos: p.pos, meanings: p.meanings ?? [], createdAt: now)
            context.insert(w)
        }

        let surface = (p.surface ?? lemma).lowercased()
        if surface != lemma, !w.surfaceForms.contains(surface) {
            w.surfaceForms.append(surface)
        }

        if let sentence = p.sentence, !w.contexts.contains(where: { $0.sentence == sentence }) {
            let ctx = WordContext(sentence: sentence, url: p.url, title: p.title, capturedAt: now)
            context.insert(ctx)
            w.contexts.append(ctx)
            let others = w.contexts.filter { $0 !== ctx }.sorted { $0.capturedAt > $1.capturedAt }
            for old in others.dropFirst(Scheduling.maxContexts - 1) {
                w.contexts.removeAll { $0 === old }
                context.delete(old)
            }
        }

        if w.meanings.isEmpty, let meanings = p.meanings, !meanings.isEmpty {
            w.meanings = meanings
        }
        if w.ipa == nil { w.ipa = p.ipa }
        if w.pos == nil { w.pos = p.pos }

        try context.save()
        return SaveOutcome(isNew: existing == nil, total: try count())
    }

    /// DELETE_WORD. Succeeds when the word does not exist.
    func delete(lemma: String) throws {
        if let w = try word(lemma: lemma.lowercased()) {
            context.delete(w)
            try context.save()
        }
    }

    func delete(_ word: Word) throws {
        context.delete(word)
        try context.save()
    }

    /// Apply one review: updates the card, writes a ReviewLog, bumps the new-card counter and the review days.
    @discardableResult
    func answer(lemma: String, rating: Rating, now: Date = Date()) throws -> Word {
        guard let w = try word(lemma: lemma) else { throw RepositoryError.notFound }
        let wasNew = w.cardState == .new
        let result = FSRS.review(w.toCard(), rating: rating, now: now.epochMilliseconds)
        w.apply(result.card)

        let log = ReviewLog(rating: result.log.rating.rawValue, state: result.log.state.rawValue,
                            reviewedAt: Date(epochMilliseconds: result.log.reviewedAt),
                            elapsedDays: result.log.elapsedDays, scheduledDays: result.log.scheduledDays)
        context.insert(log)
        w.logs.append(log)
        try context.save()

        let today = Scheduling.dayKey(now, calendar: calendar)
        if wasNew {
            let count = settings.newIntroducedDay == today ? settings.newIntroducedCount : 0
            settings.newIntroducedDay = today
            settings.newIntroducedCount = count + 1
        }
        settings.reviewDays = Scheduling.addingReviewDay(settings.reviewDays, now: now, calendar: calendar)
        return w
    }

    func updateMeanings(_ word: Word, meanings: [Meaning]) throws {
        word.meanings = meanings
        try context.save()
    }

    func updateNote(_ word: Word, note: String?) throws {
        let trimmed = note?.trimmingCharacters(in: .whitespacesAndNewlines)
        word.userNote = (trimmed?.isEmpty ?? true) ? nil : trimmed
        try context.save()
    }
}

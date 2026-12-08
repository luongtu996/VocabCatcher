import Foundation
import SwiftData
import VocabCore

/// A saved word with its FSRS card embedded. The store lives in the App Group and is written by both the app and
/// the Safari extension.
@Model
final class Word {
    @Attribute(.unique) var lemma: String
    var surfaceForms: [String] = []
    var ipa: String?
    var pos: String?
    var meanings: [Meaning] = []
    var userNote: String?
    var createdAt: Date = Date()

    // FSRS card (see VocabCore.Card). `state` is CardState.rawValue.
    var due: Date = Date()
    var stability: Double = 0
    var difficulty: Double = 0
    var elapsedDays: Int = 0
    var scheduledDays: Int = 0
    var reps: Int = 0
    var lapses: Int = 0
    var state: Int = 0
    var lastReview: Date?

    @Relationship(deleteRule: .cascade, inverse: \WordContext.word) var contexts: [WordContext] = []
    @Relationship(deleteRule: .cascade, inverse: \ReviewLog.word) var logs: [ReviewLog] = []

    init(lemma: String, ipa: String? = nil, pos: String? = nil, meanings: [Meaning] = [], createdAt: Date = Date()) {
        self.lemma = lemma
        self.surfaceForms = []
        self.ipa = ipa
        self.pos = pos
        self.meanings = meanings
        self.userNote = nil
        self.createdAt = createdAt
        self.due = createdAt
        self.stability = 0
        self.difficulty = 0
        self.elapsedDays = 0
        self.scheduledDays = 0
        self.reps = 0
        self.lapses = 0
        self.state = CardState.new.rawValue
        self.lastReview = nil
    }
}

@Model
final class WordContext {
    var sentence: String = ""
    var url: String?
    var title: String?
    var capturedAt: Date = Date()
    var word: Word?

    init(sentence: String, url: String?, title: String?, capturedAt: Date) {
        self.sentence = sentence
        self.url = url
        self.title = title
        self.capturedAt = capturedAt
    }
}

@Model
final class ReviewLog {
    /// Rating.rawValue (1 Again … 4 Easy).
    var rating: Int = 3
    /// CardState.rawValue before the review.
    var state: Int = 0
    var reviewedAt: Date = Date()
    var elapsedDays: Int = 0
    var scheduledDays: Int = 0
    var word: Word?

    init(rating: Int, state: Int, reviewedAt: Date, elapsedDays: Int, scheduledDays: Int) {
        self.rating = rating
        self.state = state
        self.reviewedAt = reviewedAt
        self.elapsedDays = elapsedDays
        self.scheduledDays = scheduledDays
    }
}

// Helpers live in extensions so the @Model macro only sees stored properties above.
extension Word {
    var cardState: CardState { CardState(rawValue: state) ?? .new }

    func toCard() -> Card {
        Card(due: due.epochMilliseconds, stability: stability, difficulty: difficulty, elapsedDays: elapsedDays,
             scheduledDays: scheduledDays, reps: reps, lapses: lapses, state: cardState,
             lastReview: lastReview?.epochMilliseconds)
    }

    func apply(_ card: Card) {
        due = Date(epochMilliseconds: card.due)
        stability = card.stability
        difficulty = card.difficulty
        elapsedDays = card.elapsedDays
        scheduledDays = card.scheduledDays
        reps = card.reps
        lapses = card.lapses
        state = card.state.rawValue
        lastReview = card.lastReview.map { Date(epochMilliseconds: $0) }
    }

    /// Contexts newest first (SwiftData does not keep relationship order).
    var sortedContexts: [WordContext] {
        contexts.sorted { $0.capturedAt > $1.capturedAt }
    }

    /// Lemma plus surface forms, for finding the word inside a sentence.
    var allForms: [String] { [lemma] + surfaceForms }

    var schedulingItem: Scheduling.Item {
        Scheduling.Item(lemma: lemma, createdAt: createdAt, state: cardState, due: due)
    }

    /// Meanings grouped by part of speech, keeping first-seen order. Meanings without pos use the word's pos.
    var meaningsByPos: [(pos: String, texts: [String])] {
        var order: [String] = []
        var groups: [String: [String]] = [:]
        for m in meanings {
            let key = m.pos ?? pos ?? ""
            if groups[key] == nil { order.append(key) }
            groups[key, default: []].append(m.text)
        }
        return order.map { (pos: $0, texts: groups[$0] ?? []) }
    }
}

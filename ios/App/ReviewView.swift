import SwiftData
import SwiftUI
import VocabCore

/// One review session. The queue is recomputed after every answer, so learning cards come back when they are due.
struct ReviewView: View {
    @Environment(\.modelContext) private var modelContext
    @Environment(\.dismiss) private var dismiss
    @EnvironmentObject private var store: Store

    @State private var current: Word?
    @State private var remaining = 0
    @State private var flipped = false
    @State private var reviewedInSession = 0
    @State private var limitReached = false
    @State private var showPaywall = false
    @State private var errorMessage: String?
    @State private var loaded = false

    var body: some View {
        NavigationStack {
            Group {
                if !loaded {
                    ProgressView()
                } else if limitReached {
                    limitView
                } else if let word = current {
                    card(for: word)
                } else {
                    doneView
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity)
            .navigationTitle(current == nil ? "Ôn tập" : "Còn \(remaining)")
            .navigationBarTitleDisplayMode(.inline)
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Đóng") { dismiss() }
                }
            }
            .alert("Lỗi", isPresented: Binding(get: { errorMessage != nil }, set: { if !$0 { errorMessage = nil } })) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(errorMessage ?? "")
            }
        }
        .sheet(isPresented: $showPaywall, onDismiss: loadNext) {
            PaywallView()
        }
        .onAppear(perform: loadNext)
        .onDisappear {
            let container = modelContext.container
            Task { await NotificationScheduler.reschedule(container: container) }
        }
    }

    // MARK: - Card

    @ViewBuilder
    private func card(for word: Word) -> some View {
        VStack(spacing: 0) {
            ScrollView {
                VStack(spacing: 20) {
                    if flipped {
                        back(word)
                    } else {
                        front(word)
                    }
                }
                .padding(24)
                .frame(maxWidth: .infinity)
            }
            .contentShape(Rectangle())
            .onTapGesture {
                if !flipped { withAnimation(.easeInOut(duration: 0.2)) { flipped = true } }
            }

            if flipped {
                ratingButtons(word)
            } else {
                Button {
                    withAnimation(.easeInOut(duration: 0.2)) { flipped = true }
                } label: {
                    Text("Xem đáp án").frame(maxWidth: .infinity)
                }
                .buttonStyle(.borderedProminent)
                .controlSize(.large)
                .padding()
            }
        }
    }

    private func front(_ word: Word) -> some View {
        VStack(spacing: 20) {
            HStack(spacing: 12) {
                Text(word.lemma)
                    .font(.system(size: 40, weight: .bold, design: .serif))
                SpeakButton(text: word.lemma)
            }
            if let ctx = word.sortedContexts.first {
                Text(Scheduling.cloze(ctx.sentence, forms: word.allForms))
                    .font(.title3)
                    .multilineTextAlignment(.center)
                    .foregroundStyle(.secondary)
            }
            Text("Chạm để lật thẻ")
                .font(.footnote)
                .foregroundStyle(.tertiary)
        }
    }

    private func back(_ word: Word) -> some View {
        VStack(alignment: .leading, spacing: 16) {
            HStack(alignment: .firstTextBaseline, spacing: 12) {
                Text(word.lemma)
                    .font(.system(size: 32, weight: .bold, design: .serif))
                SpeakButton(text: word.lemma)
                Spacer()
            }
            if let ipa = word.ipa {
                Text("/\(ipa)/").font(.title3).foregroundStyle(.secondary)
            }

            MeaningsList(word: word)

            if let note = word.userNote {
                Label(note, systemImage: "note.text")
                    .font(.callout)
            }

            if let ctx = word.sortedContexts.first {
                Divider()
                Text(highlighted(ctx.sentence, forms: word.allForms))
                    .font(.body)
                SourceLink(context: ctx)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    private func ratingButtons(_ word: Word) -> some View {
        let preview = FSRS.preview(word.toCard(), now: Date().epochMilliseconds)
        return HStack(spacing: 8) {
            RatingButton(title: "Lại", interval: preview.again, color: .red) { answer(.again) }
            RatingButton(title: "Khó", interval: preview.hard, color: .orange) { answer(.hard) }
            RatingButton(title: "Được", interval: preview.good, color: .green) { answer(.good) }
            RatingButton(title: "Dễ", interval: preview.easy, color: .blue) { answer(.easy) }
        }
        .padding()
    }

    // MARK: - States

    private var doneView: some View {
        ContentUnavailableView {
            Label(reviewedInSession > 0 ? "Xong rồi!" : "Không có từ cần ôn", systemImage: "checkmark.seal.fill")
        } description: {
            Text(reviewedInSession > 0
                 ? "Bạn đã ôn \(reviewedInSession) lượt. Hẹn gặp lại lần sau."
                 : "Hãy lưu thêm từ khi đọc trong Safari, hoặc quay lại sau.")
        } actions: {
            Button("Đóng") { dismiss() }
                .buttonStyle(.borderedProminent)
        }
    }

    private var limitView: some View {
        ContentUnavailableView {
            Label("Hết lượt ôn miễn phí hôm nay", systemImage: "lock.fill")
        } description: {
            Text("Bản miễn phí cho ôn \(Scheduling.freeReviewsPerDay) lượt mỗi ngày. Nâng cấp Pro để ôn không giới hạn, hoặc quay lại vào ngày mai.")
        } actions: {
            Button("Nâng cấp Pro") { showPaywall = true }
                .buttonStyle(.borderedProminent)
            Button("Để mai") { dismiss() }
        }
    }

    // MARK: - Actions

    private func loadNext() {
        let repo = WordRepository(context: modelContext)
        let now = Date()
        do {
            let queue = try repo.reviewQueue(now: now)
            remaining = queue.count
            if !store.isPro, !queue.isEmpty {
                limitReached = try repo.reviewsToday(now: now) >= Scheduling.freeReviewsPerDay
            } else {
                limitReached = false
            }
            if let lemma = queue.first {
                current = try repo.word(lemma: lemma)
            } else {
                current = nil
            }
        } catch {
            current = nil
            errorMessage = error.localizedDescription
        }
        flipped = false
        loaded = true
    }

    private func answer(_ rating: Rating) {
        guard let word = current else { return }
        do {
            try WordRepository(context: modelContext).answer(lemma: word.lemma, rating: rating, now: Date())
            reviewedInSession += 1
        } catch {
            errorMessage = error.localizedDescription
        }
        loadNext()
    }

    /// The sentence with every occurrence of the word in bold.
    private func highlighted(_ sentence: String, forms: [String]) -> AttributedString {
        var out = AttributedString()
        var cursor = sentence.startIndex
        for r in Scheduling.wordRanges(in: sentence, forms: forms) {
            out += AttributedString(String(sentence[cursor..<r.lowerBound]))
            var bold = AttributedString(String(sentence[r]))
            bold.inlinePresentationIntent = .stronglyEmphasized
            out += bold
            cursor = r.upperBound
        }
        out += AttributedString(String(sentence[cursor...]))
        return out
    }
}

struct SpeakButton: View {
    let text: String

    var body: some View {
        Button {
            Speech.shared.speak(text)
        } label: {
            Image(systemName: "speaker.wave.2.fill")
                .font(.title3)
        }
        .buttonStyle(.borderless)
        .accessibilityLabel("Phát âm")
    }
}

struct MeaningsList: View {
    let word: Word

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            ForEach(Array(word.meaningsByPos.enumerated()), id: \.offset) { _, group in
                VStack(alignment: .leading, spacing: 4) {
                    if !group.pos.isEmpty {
                        Text(group.pos)
                            .font(.caption.weight(.semibold))
                            .padding(.horizontal, 8)
                            .padding(.vertical, 2)
                            .background(Capsule().fill(Color.accentColor.opacity(0.15)))
                    }
                    ForEach(Array(group.texts.enumerated()), id: \.offset) { _, text in
                        Text("• \(text)")
                    }
                }
            }
            if word.meanings.isEmpty {
                Text("Chưa có nghĩa. Bạn có thể thêm trong mục Từ của tôi.")
                    .foregroundStyle(.secondary)
            }
        }
    }
}

struct SourceLink: View {
    let context: WordContext
    @Environment(\.openURL) private var openURL

    var body: some View {
        if let link = context.url, let url = URL(string: link) {
            Button {
                openURL(url)
            } label: {
                Label(context.title ?? url.host ?? link, systemImage: "link")
                    .font(.footnote)
                    .lineLimit(1)
            }
            .buttonStyle(.borderless)
        } else if let title = context.title {
            Label(title, systemImage: "doc.text")
                .font(.footnote)
                .foregroundStyle(.secondary)
        }
    }
}

private struct RatingButton: View {
    let title: String
    let interval: Int64
    let color: Color
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            VStack(spacing: 2) {
                Text(title).font(.headline)
                Text(FSRS.formatInterval(ms: interval, language: "vi")).font(.caption2)
            }
            .frame(maxWidth: .infinity)
            .padding(.vertical, 6)
        }
        .buttonStyle(.bordered)
        .tint(color)
    }
}

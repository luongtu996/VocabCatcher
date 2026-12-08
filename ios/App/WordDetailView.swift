import SwiftData
import SwiftUI
import VocabCore

/// Looks the word up by lemma so it can be opened from a deep link (vocabcatcher://word/<lemma>).
struct WordDetailView: View {
    @Query private var matches: [Word]

    init(lemma: String) {
        let key = lemma.lowercased()
        _matches = Query(filter: #Predicate<Word> { $0.lemma == key })
    }

    var body: some View {
        if let word = matches.first {
            WordDetailContent(word: word)
        } else {
            ContentUnavailableView("Không tìm thấy từ", systemImage: "questionmark.circle",
                                   description: Text("Từ này có thể đã bị xoá."))
        }
    }
}

private struct WordDetailContent: View {
    let word: Word

    @Environment(\.modelContext) private var modelContext
    @Environment(\.dismiss) private var dismiss
    @Environment(\.openURL) private var openURL
    @State private var editingMeanings = false
    @State private var meaningsText = ""
    @State private var noteText = ""
    @State private var confirmDelete = false
    @State private var deleted = false
    @State private var errorMessage: String?
    @FocusState private var noteFocused: Bool

    var body: some View {
        Form {
            Section {
                HStack(alignment: .firstTextBaseline, spacing: 12) {
                    Text(word.lemma).font(.largeTitle.bold())
                    SpeakButton(text: word.lemma)
                }
                if let ipa = word.ipa {
                    Text("/\(ipa)/").foregroundStyle(.secondary)
                }
                if !word.surfaceForms.isEmpty {
                    Text("Dạng đã gặp: \(word.surfaceForms.joined(separator: ", "))")
                        .font(.footnote)
                        .foregroundStyle(.secondary)
                }
            }

            Section {
                if editingMeanings {
                    TextEditor(text: $meaningsText)
                        .frame(minHeight: 120)
                    Text("Mỗi dòng một nghĩa. Có thể ghi loại từ trong ngoặc ở đầu dòng, ví dụ: (adj) kiên cường")
                        .font(.caption)
                        .foregroundStyle(.secondary)
                } else {
                    MeaningsList(word: word)
                }
            } header: {
                HStack {
                    Text("Nghĩa")
                    Spacer()
                    Button(editingMeanings ? "Lưu" : "Sửa") {
                        if editingMeanings {
                            saveMeanings()
                        } else {
                            meaningsText = Self.text(from: word.meanings)
                            editingMeanings = true
                        }
                    }
                    .font(.footnote)
                    .textCase(nil)
                }
            }

            Section("Ghi chú của bạn") {
                TextField("Thêm ghi chú…", text: $noteText, axis: .vertical)
                    .lineLimit(2...6)
                    .focused($noteFocused)
                    .onSubmit(saveNote)
                if noteFocused {
                    Button("Lưu ghi chú", action: saveNote)
                }
            }

            Section("Ngữ cảnh") {
                if word.contexts.isEmpty {
                    Text("Chưa có câu nào.").foregroundStyle(.secondary)
                }
                ForEach(word.sortedContexts) { ctx in
                    VStack(alignment: .leading, spacing: 6) {
                        Text(ctx.sentence)
                        SourceLink(context: ctx)
                        Text(ctx.capturedAt, format: .dateTime.day().month().year())
                            .font(.caption2)
                            .foregroundStyle(.tertiary)
                    }
                    .padding(.vertical, 2)
                }
            }

            Section("Ôn tập") {
                LabeledContent("Trạng thái") { StateBadge(state: word.cardState) }
                if word.cardState != .new {
                    LabeledContent("Lần ôn tới") {
                        Text(word.due, format: .dateTime.day().month().hour().minute())
                    }
                }
                LabeledContent("Số lần ôn", value: "\(word.reps)")
                LabeledContent("Số lần quên", value: "\(word.lapses)")
                LabeledContent("Ngày lưu") {
                    Text(word.createdAt, format: .dateTime.day().month().year())
                }
            }

            Section {
                Button("Xoá từ này", role: .destructive) { confirmDelete = true }
            }
        }
        .navigationTitle(word.lemma)
        .navigationBarTitleDisplayMode(.inline)
        .onAppear { noteText = word.userNote ?? "" }
        .onDisappear(perform: saveNoteIfChanged)
        .confirmationDialog("Xoá “\(word.lemma)”?", isPresented: $confirmDelete, titleVisibility: .visible) {
            Button("Xoá", role: .destructive, action: deleteWord)
        } message: {
            Text("Từ, các câu ngữ cảnh và lịch sử ôn sẽ bị xoá.")
        }
        .alert("Lỗi", isPresented: Binding(get: { errorMessage != nil }, set: { if !$0 { errorMessage = nil } })) {
            Button("OK", role: .cancel) {}
        } message: {
            Text(errorMessage ?? "")
        }
    }

    private func saveMeanings() {
        do {
            try WordRepository(context: modelContext).updateMeanings(word, meanings: Self.meanings(from: meaningsText))
            editingMeanings = false
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func saveNote() {
        do {
            try WordRepository(context: modelContext).updateNote(word, note: noteText)
            noteFocused = false
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    private func saveNoteIfChanged() {
        guard !deleted, noteText != (word.userNote ?? "") else { return }
        try? WordRepository(context: modelContext).updateNote(word, note: noteText)
    }

    private func deleteWord() {
        do {
            deleted = true
            try WordRepository(context: modelContext).delete(word)
            dismiss()
        } catch {
            errorMessage = error.localizedDescription
        }
    }

    // MARK: - Meanings <-> text, one per line, optional "(pos) " prefix

    static func text(from meanings: [Meaning]) -> String {
        meanings.map { m -> String in
            if let pos = m.pos, !pos.isEmpty { return "(\(pos)) \(m.text)" }
            return m.text
        }.joined(separator: "\n")
    }

    static func meanings(from text: String) -> [Meaning] {
        text.split(whereSeparator: \.isNewline).compactMap { raw -> Meaning? in
            var line = raw.trimmingCharacters(in: .whitespaces)
            guard !line.isEmpty else { return nil }
            var pos: String?
            if line.hasPrefix("("), let close = line.firstIndex(of: ")") {
                let inner = line[line.index(after: line.startIndex)..<close].trimmingCharacters(in: .whitespaces)
                let rest = line[line.index(after: close)...].trimmingCharacters(in: .whitespaces)
                if !inner.isEmpty, !rest.isEmpty {
                    pos = inner
                    line = rest
                }
            }
            return Meaning(pos: pos, text: line)
        }
    }
}

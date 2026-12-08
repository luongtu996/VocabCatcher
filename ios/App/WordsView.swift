import SwiftData
import SwiftUI
import VocabCore

struct WordsView: View {
    @EnvironmentObject private var router: AppRouter
    @Environment(\.modelContext) private var modelContext
    @Query(sort: \Word.createdAt, order: .reverse) private var words: [Word]
    @State private var search = ""
    @State private var errorMessage: String?

    private var filtered: [Word] {
        let q = search.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return words }
        return words.filter { w in
            w.lemma.localizedCaseInsensitiveContains(q)
                || w.surfaceForms.contains { $0.localizedCaseInsensitiveContains(q) }
                || w.meanings.contains { $0.text.localizedCaseInsensitiveContains(q) }
        }
    }

    var body: some View {
        NavigationStack(path: $router.wordsPath) {
            List {
                ForEach(filtered) { word in
                    NavigationLink(value: word.lemma) {
                        WordRow(word: word)
                    }
                }
                .onDelete(perform: delete)
            }
            .listStyle(.plain)
            .overlay {
                if words.isEmpty {
                    ContentUnavailableView("Chưa có từ nào", systemImage: "book",
                                           description: Text("Bôi đen một từ tiếng Anh trong Safari và bấm Lưu."))
                } else if filtered.isEmpty {
                    ContentUnavailableView.search(text: search)
                }
            }
            .searchable(text: $search, prompt: "Tìm từ hoặc nghĩa")
            .navigationTitle("Từ của tôi")
            .navigationDestination(for: String.self) { lemma in
                WordDetailView(lemma: lemma)
            }
            .alert("Lỗi", isPresented: Binding(get: { errorMessage != nil }, set: { if !$0 { errorMessage = nil } })) {
                Button("OK", role: .cancel) {}
            } message: {
                Text(errorMessage ?? "")
            }
        }
    }

    private func delete(at offsets: IndexSet) {
        let list = filtered
        let repo = WordRepository(context: modelContext)
        for index in offsets where list.indices.contains(index) {
            do {
                try repo.delete(list[index])
            } catch {
                errorMessage = error.localizedDescription
            }
        }
    }
}

private struct WordRow: View {
    let word: Word

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            HStack(alignment: .firstTextBaseline) {
                Text(word.lemma).font(.headline)
                if let ipa = word.ipa {
                    Text("/\(ipa)/").font(.caption).foregroundStyle(.secondary)
                }
                Spacer()
                StateBadge(state: word.cardState)
            }
            if let first = word.meanings.first {
                Text(first.text)
                    .font(.subheadline)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
        }
        .padding(.vertical, 2)
    }
}

struct StateBadge: View {
    let state: CardState

    var body: some View {
        Text(label)
            .font(.caption2.weight(.semibold))
            .padding(.horizontal, 6)
            .padding(.vertical, 2)
            .background(Capsule().fill(color.opacity(0.15)))
            .foregroundStyle(color)
    }

    private var label: String {
        switch state {
        case .new: return "Mới"
        case .learning: return "Đang học"
        case .review: return "Ôn tập"
        case .relearning: return "Học lại"
        }
    }

    private var color: Color {
        switch state {
        case .new: return .blue
        case .learning, .relearning: return .orange
        case .review: return .green
        }
    }
}

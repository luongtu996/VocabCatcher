import SwiftData
import SwiftUI
import VocabCore

struct TodayView: View {
    @Environment(\.modelContext) private var modelContext
    @EnvironmentObject private var router: AppRouter
    @EnvironmentObject private var store: Store
    /// Observed only so the numbers refresh when words are added or removed.
    @Query private var words: [Word]
    @State private var stats = Scheduling.Stats(total: 0, dueCount: 0, savedToday: 0, reviewedToday: 0, streak: 0)
    @State private var loadError: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 16) {
                    dueCard
                    HStack(spacing: 16) {
                        StatTile(value: stats.streak, title: "Ngày liên tiếp", icon: "flame.fill", tint: .orange)
                        StatTile(value: stats.savedToday, title: "Từ lưu hôm nay", icon: "star.fill", tint: .yellow)
                    }
                    HStack(spacing: 16) {
                        StatTile(value: stats.reviewedToday, title: "Lượt ôn hôm nay", icon: "checkmark.circle.fill",
                                 tint: .green)
                        StatTile(value: stats.total, title: "Tổng số từ", icon: "book.fill", tint: .blue)
                    }
                    if !store.isPro {
                        Text("Bản miễn phí: lưu tối đa \(Scheduling.freeWordLimit) từ, ôn \(Scheduling.freeReviewsPerDay) lượt mỗi ngày.")
                            .font(.footnote)
                            .foregroundStyle(.secondary)
                            .multilineTextAlignment(.center)
                    }
                    if let loadError {
                        Text(loadError).font(.footnote).foregroundStyle(.red)
                    }
                }
                .padding()
            }
            .navigationTitle("Hôm nay")
            .refreshable { reload() }
        }
        .onAppear(perform: reload)
        .onChange(of: words.count) { reload() }
        .onChange(of: router.isReviewing) { _, reviewing in
            if !reviewing { reload() }
        }
    }

    private var dueCard: some View {
        VStack(spacing: 12) {
            Text("\(stats.dueCount)")
                .font(.system(size: 64, weight: .bold, design: .rounded))
                .contentTransition(.numericText())
            Text(stats.dueCount == 0 ? "Không có từ nào cần ôn" : "từ cần ôn")
                .foregroundStyle(.secondary)
            Button {
                router.isReviewing = true
            } label: {
                Label("Bắt đầu ôn", systemImage: "play.fill")
                    .frame(maxWidth: .infinity)
            }
            .buttonStyle(.borderedProminent)
            .controlSize(.large)
            .disabled(stats.dueCount == 0)

            if stats.total == 0 {
                Text("Chưa có từ nào. Hãy mở Safari, bôi đen một từ tiếng Anh và bấm Lưu.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
            }
        }
        .padding(20)
        .frame(maxWidth: .infinity)
        .background(RoundedRectangle(cornerRadius: 20).fill(Color(.secondarySystemBackground)))
    }

    private func reload() {
        do {
            stats = try WordRepository(context: modelContext).stats(now: Date())
            loadError = nil
        } catch {
            loadError = "Không đọc được dữ liệu: \(error.localizedDescription)"
        }
    }
}

private struct StatTile: View {
    let value: Int
    let title: String
    let icon: String
    let tint: Color

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Image(systemName: icon).foregroundStyle(tint)
            Text("\(value)").font(.title2.bold())
            Text(title).font(.footnote).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding()
        .background(RoundedRectangle(cornerRadius: 16).fill(Color(.secondarySystemBackground)))
    }
}

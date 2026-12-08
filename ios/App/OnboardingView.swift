import Combine
import SwiftUI

/// Three steps: what the app does, how to turn the Safari extension on, notification permission.
struct OnboardingView: View {
    var onFinish: () -> Void

    @EnvironmentObject private var model: AppModel
    @State private var step = 0
    @State private var requestingNotifications = false

    var body: some View {
        VStack(spacing: 0) {
            TabView(selection: $step) {
                IntroStep().tag(0)
                EnableExtensionStep().tag(1)
                NotificationStep().tag(2)
            }
            .tabViewStyle(.page(indexDisplayMode: .always))
            .indexViewStyle(.page(backgroundDisplayMode: .always))

            VStack(spacing: 12) {
                if step < 2 {
                    Button {
                        withAnimation { step += 1 }
                    } label: {
                        Text("Tiếp tục").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.borderedProminent)
                    .controlSize(.large)
                } else {
                    Button {
                        Task { await enableNotificationsAndFinish() }
                    } label: {
                        Text("Bật nhắc ôn hằng ngày").frame(maxWidth: .infinity)
                    }
                    .buttonStyle(.borderedProminent)
                    .controlSize(.large)
                    .disabled(requestingNotifications)

                    Button("Để sau") { onFinish() }
                }
            }
            .padding(.horizontal, 24)
            .padding(.bottom, 24)
        }
        .interactiveDismissDisabled()
    }

    private func enableNotificationsAndFinish() async {
        requestingNotifications = true
        _ = await NotificationScheduler.requestAuthorization()
        await NotificationScheduler.reschedule(container: model.container)
        requestingNotifications = false
        onFinish()
    }
}

private struct IntroStep: View {
    var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                Image(systemName: "text.book.closed.fill")
                    .font(.system(size: 64))
                    .foregroundStyle(.tint)
                    .padding(.top, 48)
                Text("Học từ vựng ngay khi đọc")
                    .font(.title.bold())
                    .multilineTextAlignment(.center)
                VStack(alignment: .leading, spacing: 14) {
                    Bullet(icon: "hand.tap", text: "Bôi đen hoặc chạm đúp vào một từ tiếng Anh trong Safari để xem nghĩa tiếng Việt, phiên âm và nghe đọc.")
                    Bullet(icon: "star", text: "Bấm Lưu: từ được lưu cùng câu bạn đang đọc.")
                    Bullet(icon: "rectangle.on.rectangle.angled", text: "Ôn lại mỗi ngày bằng thẻ ghi nhớ, đúng lúc bạn sắp quên (thuật toán FSRS).")
                    Bullet(icon: "lock.shield", text: "Không tài khoản, không máy chủ. Dữ liệu chỉ nằm trên máy của bạn.")
                }
            }
            .padding(24)
        }
    }
}

private struct EnableExtensionStep: View {
    @Environment(\.scenePhase) private var scenePhase
    @Environment(\.openURL) private var openURL
    @State private var enabled = false
    private let timer = Timer.publish(every: 2, on: .main, in: .common).autoconnect()

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 18) {
                Text("Bật tiện ích trong Safari")
                    .font(.title.bold())
                    .padding(.top, 48)

                if #available(iOS 18, *) {
                    StepRow(n: 1, text: "Mở Safari và vào một trang web bất kỳ.")
                    StepRow(n: 2, text: "Chạm biểu tượng menu trang (bên trái thanh địa chỉ).")
                    StepRow(n: 3, text: "Chọn Quản lý tiện ích mở rộng, rồi bật VocabCatcher.")
                    StepRow(n: 4, text: "Chạm biểu tượng VocabCatcher, chọn Luôn cho phép trên mọi trang web.")
                } else {
                    StepRow(n: 1, text: "Mở ứng dụng Cài đặt > Safari > Tiện ích mở rộng.")
                    StepRow(n: 2, text: "Chọn VocabCatcher và bật lên.")
                    StepRow(n: 3, text: "Trong mục Quyền, chọn Tất cả trang web > Cho phép.")
                }

                Text("Tiện ích cần quyền trên mọi trang để tra được từ ở bất kỳ đâu bạn đọc. Nó chỉ đọc từ bạn chọn và câu chứa từ đó, không gửi gì ra ngoài.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)

                HStack {
                    if enabled {
                        Label("Extension đã bật ✓", systemImage: "checkmark.circle.fill")
                            .foregroundStyle(.green)
                    } else {
                        ProgressView()
                        Text("Đang chờ tiện ích… Hãy mở một trang trong Safari sau khi bật.")
                            .foregroundStyle(.secondary)
                    }
                }
                .font(.callout.weight(.medium))
                .padding(.vertical, 8)

                Button {
                    if let url = URL(string: "https://en.wikipedia.org/wiki/Psychological_resilience") {
                        openURL(url)
                    }
                } label: {
                    Label("Mở một bài đọc mẫu trong Safari", systemImage: "safari")
                }
            }
            .padding(24)
        }
        .onAppear(perform: check)
        .onReceive(timer) { _ in check() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { check() }
        }
    }

    private func check() {
        guard let last = SharedSettings.shared.extensionLastPing else {
            enabled = false
            return
        }
        enabled = Date().timeIntervalSince(last) < 24 * 3600
    }
}

private struct NotificationStep: View {
    var body: some View {
        ScrollView {
            VStack(spacing: 20) {
                Image(systemName: "bell.badge.fill")
                    .font(.system(size: 64))
                    .foregroundStyle(.tint)
                    .padding(.top, 48)
                Text("Nhắc ôn mỗi ngày")
                    .font(.title.bold())
                Text("Mỗi tối VocabCatcher nhắc bạn khi có từ cần ôn (mặc định 20:00, đổi được trong Cài đặt). Không có từ đến hạn thì không làm phiền.")
                    .multilineTextAlignment(.center)
                    .foregroundStyle(.secondary)
            }
            .padding(24)
        }
    }
}

private struct Bullet: View {
    let icon: String
    let text: String

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: icon)
                .frame(width: 28)
                .foregroundStyle(.tint)
            Text(text)
        }
    }
}

private struct StepRow: View {
    let n: Int
    let text: String

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Text("\(n)")
                .font(.headline)
                .frame(width: 28, height: 28)
                .background(Circle().fill(Color.accentColor.opacity(0.15)))
            Text(text)
        }
    }
}

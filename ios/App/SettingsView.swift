import SwiftData
import SwiftUI
import VocabCore

enum AppLinks {
    // Rendered from docs/privacy.md. Replace with your own site before submitting if the repo is private.
    static let privacyPolicy = URL(string: "https://github.com/luongtu996/VocabCatcher/blob/main/docs/privacy.md")
    static let termsOfUse = URL(string: "https://www.apple.com/legal/internet-services/itunes/dev/stdeula/")
}

struct SettingsView: View {
    @EnvironmentObject private var store: Store
    @EnvironmentObject private var model: AppModel
    @AppStorage(SharedSettings.Key.newPerDay, store: AppGroup.defaults) private var newPerDay = 10
    @AppStorage(SharedSettings.Key.reminderHour, store: AppGroup.defaults) private var reminderHour = 20
    @AppStorage(SharedSettings.Key.reminderMinute, store: AppGroup.defaults) private var reminderMinute = 0
    @AppStorage(SharedSettings.Key.voice, store: AppGroup.defaults) private var voice = "en-US"
    @State private var showPaywall = false
    @State private var restoring = false
    @State private var restoreMessage: String?

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    DatePicker("Giờ nhắc ôn", selection: reminderTime, displayedComponents: .hourAndMinute)
                    Stepper(value: $newPerDay, in: Scheduling.newPerDayRange, step: 5) {
                        LabeledContent("Thẻ mới mỗi ngày", value: "\(newPerDay)")
                    }
                } header: {
                    Text("Ôn tập")
                } footer: {
                    Text("Thông báo chỉ gửi khi có từ cần ôn.")
                }

                Section("Phát âm") {
                    Picker("Giọng đọc", selection: $voice) {
                        Text("Anh – Mỹ (en-US)").tag("en-US")
                        Text("Anh – Anh (en-GB)").tag("en-GB")
                    }
                    Button {
                        Speech.shared.speak("resilient", voice: voice)
                    } label: {
                        Label("Nghe thử", systemImage: "speaker.wave.2")
                    }
                }

                Section {
                    if store.isPro {
                        Label("Bạn đang dùng VocabCatcher Pro", systemImage: "checkmark.seal.fill")
                            .foregroundStyle(.green)
                    } else {
                        Button {
                            showPaywall = true
                        } label: {
                            Label("Nâng cấp Pro", systemImage: "sparkles")
                        }
                    }
                    Button {
                        Task {
                            restoring = true
                            await store.restore()
                            restoring = false
                            restoreMessage = store.isPro ? "Đã khôi phục Pro." : "Không tìm thấy giao dịch mua nào."
                        }
                    } label: {
                        HStack {
                            Text("Khôi phục giao dịch mua")
                            if restoring {
                                Spacer()
                                ProgressView()
                            }
                        }
                    }
                    .disabled(restoring)
                } header: {
                    Text("VocabCatcher Pro")
                } footer: {
                    if let restoreMessage { Text(restoreMessage) }
                }

                Section {
                    NavigationLink("Giới thiệu, nguồn từ điển và quyền riêng tư") {
                        AboutView()
                    }
                }
            }
            .navigationTitle("Cài đặt")
        }
        .sheet(isPresented: $showPaywall) {
            PaywallView()
        }
        .onChange(of: reminderHour) { reschedule() }
        .onChange(of: reminderMinute) { reschedule() }
        .onChange(of: newPerDay) { reschedule() }
    }

    private var reminderTime: Binding<Date> {
        Binding(
            get: {
                Calendar.current.date(bySettingHour: reminderHour, minute: reminderMinute, second: 0, of: Date())
                    ?? Date()
            },
            set: { date in
                let c = Calendar.current.dateComponents([.hour, .minute], from: date)
                reminderHour = c.hour ?? 20
                reminderMinute = c.minute ?? 0
            }
        )
    }

    private func reschedule() {
        let container = model.container
        Task { await NotificationScheduler.reschedule(container: container) }
    }
}

struct AboutView: View {
    private var version: String {
        let info = Bundle.main.infoDictionary
        let v = info?["CFBundleShortVersionString"] as? String ?? "?"
        let b = info?["CFBundleVersion"] as? String ?? "?"
        return "\(v) (\(b))"
    }

    var body: some View {
        Form {
            Section {
                LabeledContent("Phiên bản", value: version)
                Text("VocabCatcher giúp bạn tra và lưu từ tiếng Anh ngay khi đọc trong Safari, rồi ôn lại bằng lặp lại ngắt quãng (FSRS).")
            }

            Section("Quyền riêng tư") {
                Text("VocabCatcher không thu thập dữ liệu. Không có máy chủ, không tài khoản, không quảng cáo, không phân tích hành vi. Từ bạn lưu, câu ngữ cảnh và lịch sử ôn chỉ nằm trên thiết bị này.")
                Text("Tiện ích Safari chỉ đọc từ bạn chọn và câu chứa từ đó để tra nghĩa ngay trên máy. Nội dung trang không được gửi đi đâu.")
                if let url = AppLinks.privacyPolicy {
                    Link("Chính sách quyền riêng tư", destination: url)
                }
            }

            Section("Nguồn dữ liệu từ điển") {
                Text("Dữ liệu từ điển Anh–Việt của VocabCatcher được cấp phép Creative Commons Attribution-ShareAlike 4.0 (CC BY-SA 4.0).")
                Text("Nghĩa tiếng Việt: Wiktionary tiếng Việt và tiếng Anh (CC BY-SA 4.0 / GFDL, trích xuất qua kaikki.org). Phần lớn mục từ Anh–Việt bắt nguồn từ Free Vietnamese Dictionary Project (Hồ Ngọc Đức và cộng sự).")
                Text("Phiên âm: CMU Pronouncing Dictionary (CMUdict), © 1993–2015 Carnegie Mellon University, giấy phép kiểu BSD, đã chuyển sang IPA.")
                Text("Tần suất từ: wordfreq (Robyn Speer), dữ liệu CC BY-SA 4.0.")
                Text("Dữ liệu đã được lọc, rút gọn và chuẩn hoá cho ứng dụng.")
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                if let url = URL(string: "https://creativecommons.org/licenses/by-sa/4.0/") {
                    Link("Giấy phép CC BY-SA 4.0", destination: url)
                }
            }

            Section("Điều khoản") {
                if let url = AppLinks.termsOfUse {
                    Link("Điều khoản sử dụng (EULA)", destination: url)
                }
            }
        }
        .navigationTitle("Giới thiệu")
        .navigationBarTitleDisplayMode(.inline)
    }
}

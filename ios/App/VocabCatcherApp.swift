import SwiftData
import SwiftUI
import UIKit
import UserNotifications

@main
struct VocabCatcherApp: App {
    @UIApplicationDelegateAdaptor(AppDelegate.self) private var appDelegate
    @StateObject private var model = AppModel()
    @StateObject private var router = AppRouter.shared
    @StateObject private var store = Store()
    @Environment(\.scenePhase) private var scenePhase

    var body: some Scene {
        WindowGroup {
            RootView()
                .id(model.generation)
                .environmentObject(model)
                .environmentObject(router)
                .environmentObject(store)
                .modelContainer(model.container)
                .onOpenURL { router.handle($0) }
                .onChange(of: scenePhase) { _, phase in
                    // The extension writes to the same store from another process; SwiftData in this process does
                    // not notice, so reopen the container after a trip to the background (skipped during a review
                    // session to keep its state).
                    model.scenePhaseChanged(phase, allowReload: !router.isReviewing)
                    guard phase == .active else { return }
                    Task {
                        await store.refreshEntitlements()
                        await NotificationScheduler.reschedule(container: model.container)
                    }
                }
        }
    }
}

/// Owns the shared ModelContainer and replaces it when the app comes back to the foreground.
@MainActor
final class AppModel: ObservableObject {
    @Published private(set) var container: ModelContainer
    /// Bumped on every reload; RootView is keyed on it so @Query views refetch.
    @Published private(set) var generation = 0
    @Published private(set) var storeErrorMessage: String?
    private var wasInBackground = false

    init() {
        var message: String?
        let opened: ModelContainer
        do {
            opened = try AppGroup.makeContainer()
        } catch {
            message = "Không mở được dữ liệu dùng chung (App Group). Từ lưu trong Safari sẽ không hiện ở đây."
            do {
                opened = try AppGroup.makeInMemoryContainer()
            } catch {
                fatalError("Cannot create any ModelContainer: \(error)")
            }
        }
        container = opened
        storeErrorMessage = message
    }

    /// Call on every scene phase change. Returns true when the container was reopened.
    @discardableResult
    func scenePhaseChanged(_ phase: ScenePhase, allowReload: Bool) -> Bool {
        switch phase {
        case .background:
            wasInBackground = true
            try? container.mainContext.save()
            return false
        case .active:
            guard wasInBackground, allowReload else { return false }
            wasInBackground = false
            return reloadFromDisk()
        default:
            return false
        }
    }

    @discardableResult
    func reloadFromDisk() -> Bool {
        guard storeErrorMessage == nil else { return false }
        try? container.mainContext.save()
        guard let fresh = try? AppGroup.makeContainer() else { return false }
        container = fresh
        generation += 1
        return true
    }
}

enum AppTab: Hashable {
    case today, words, settings
}

/// Navigation state, driven by tabs, deep links (vocabcatcher://…) and notification taps.
@MainActor
final class AppRouter: ObservableObject {
    static let shared = AppRouter()

    @Published var tab: AppTab = .today
    @Published var isReviewing = false
    @Published var wordsPath: [String] = []

    func handle(_ url: URL) {
        guard url.scheme?.lowercased() == "vocabcatcher" else { return }
        switch url.host?.lowercased() {
        case "review":
            tab = .today
            isReviewing = true
        case "words":
            isReviewing = false
            tab = .words
            wordsPath = []
        case "word":
            let parts = url.pathComponents.filter { $0 != "/" }
            guard let lemma = parts.first?.lowercased(), !lemma.isEmpty else { return }
            isReviewing = false
            tab = .words
            wordsPath = [lemma]
        default:
            break
        }
    }
}

final class AppDelegate: NSObject, UIApplicationDelegate, UNUserNotificationCenterDelegate {
    func application(_ application: UIApplication,
                     didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil) -> Bool {
        UNUserNotificationCenter.current().delegate = self
        return true
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, willPresent notification: UNNotification,
                                withCompletionHandler completionHandler: @escaping (UNNotificationPresentationOptions) -> Void) {
        completionHandler([.banner, .sound])
    }

    func userNotificationCenter(_ center: UNUserNotificationCenter, didReceive response: UNNotificationResponse,
                                withCompletionHandler completionHandler: @escaping () -> Void) {
        let link = response.notification.request.content.userInfo["url"] as? String
        if let link, let url = URL(string: link) {
            Task { @MainActor in AppRouter.shared.handle(url) }
        }
        completionHandler()
    }
}

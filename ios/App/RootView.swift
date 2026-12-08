import SwiftUI

struct RootView: View {
    @EnvironmentObject private var router: AppRouter
    @EnvironmentObject private var model: AppModel
    @AppStorage("hasCompletedOnboarding") private var hasCompletedOnboarding = false

    var body: some View {
        // Review and onboarding covers sit on different views so they never compete for the same modifier slot.
        VStack(spacing: 0) {
            if let message = model.storeErrorMessage {
                Text(message)
                    .font(.footnote)
                    .foregroundStyle(.white)
                    .frame(maxWidth: .infinity)
                    .padding(8)
                    .background(.red)
            }
            TabView(selection: $router.tab) {
                TodayView()
                    .tabItem { Label("Hôm nay", systemImage: "sun.max") }
                    .tag(AppTab.today)
                WordsView()
                    .tabItem { Label("Từ của tôi", systemImage: "book") }
                    .tag(AppTab.words)
                SettingsView()
                    .tabItem { Label("Cài đặt", systemImage: "gearshape") }
                    .tag(AppTab.settings)
            }
            .fullScreenCover(isPresented: $router.isReviewing) {
                ReviewView()
            }
        }
        .fullScreenCover(isPresented: showOnboarding) {
            OnboardingView {
                hasCompletedOnboarding = true
            }
        }
    }

    private var showOnboarding: Binding<Bool> {
        Binding(
            get: { !hasCompletedOnboarding },
            set: { presented in if !presented { hasCompletedOnboarding = true } }
        )
    }
}

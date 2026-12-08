import Foundation
import StoreKit

/// StoreKit 2: products, purchases and the Pro entitlement.
///
/// `isPro` is mirrored into the App Group defaults so the Safari extension can apply the free word limit.
@MainActor
final class Store: ObservableObject {
    static let productIDs = ["pro.monthly", "pro.yearly", "pro.lifetime"]

    @Published private(set) var products: [Product] = []
    @Published private(set) var isPro: Bool
    @Published private(set) var isLoadingProducts = false
    @Published var lastError: String?

    private let settings: SharedSettings
    private var updatesTask: Task<Void, Never>?

    init(settings: SharedSettings = .shared) {
        self.settings = settings
        self.isPro = settings.isPro
        updatesTask = Task { [weak self] in
            // Renewals, refunds, Ask to Buy approvals and purchases made on other devices.
            for await result in Transaction.updates {
                if case .verified(let transaction) = result {
                    await transaction.finish()
                }
                await self?.refreshEntitlements()
            }
        }
        Task { [weak self] in await self?.refreshEntitlements() }
    }

    func loadProducts() async {
        guard products.isEmpty, !isLoadingProducts else { return }
        isLoadingProducts = true
        defer { isLoadingProducts = false }
        do {
            let loaded = try await Product.products(for: Self.productIDs)
            products = loaded.sorted { a, b in
                (Self.productIDs.firstIndex(of: a.id) ?? 99) < (Self.productIDs.firstIndex(of: b.id) ?? 99)
            }
            if products.isEmpty { lastError = "Chưa tải được gói Pro. Vui lòng thử lại sau." }
        } catch {
            lastError = "Không tải được gói Pro: \(error.localizedDescription)"
        }
    }

    /// Returns true when the purchase completed and Pro is active.
    @discardableResult
    func purchase(_ product: Product) async -> Bool {
        do {
            let result = try await product.purchase()
            switch result {
            case .success(let verification):
                switch verification {
                case .verified(let transaction):
                    await transaction.finish()
                    await refreshEntitlements()
                    return isPro
                case .unverified:
                    lastError = "Không xác minh được giao dịch."
                    return false
                }
            case .pending:
                lastError = "Giao dịch đang chờ phê duyệt."
                return false
            case .userCancelled:
                return false
            @unknown default:
                return false
            }
        } catch {
            lastError = "Mua không thành công: \(error.localizedDescription)"
            return false
        }
    }

    func restore() async {
        do {
            try await AppStore.sync()
        } catch {
            lastError = "Không khôi phục được: \(error.localizedDescription)"
        }
        await refreshEntitlements()
    }

    func refreshEntitlements() async {
        var pro = false
        for await result in Transaction.currentEntitlements {
            guard case .verified(let transaction) = result else { continue }
            if Self.productIDs.contains(transaction.productID), transaction.revocationDate == nil {
                pro = true
            }
        }
        isPro = pro
        settings.isPro = pro
    }
}

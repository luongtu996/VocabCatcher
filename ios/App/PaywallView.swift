import StoreKit
import SwiftUI
import VocabCore

struct PaywallView: View {
    @EnvironmentObject private var store: Store
    @Environment(\.dismiss) private var dismiss
    @State private var purchasingID: String?

    var body: some View {
        NavigationStack {
            ScrollView {
                VStack(spacing: 24) {
                    VStack(spacing: 8) {
                        Image(systemName: "sparkles")
                            .font(.system(size: 48))
                            .foregroundStyle(.tint)
                        Text("VocabCatcher Pro")
                            .font(.largeTitle.bold())
                        Text("Học không giới hạn")
                            .foregroundStyle(.secondary)
                    }
                    .padding(.top, 16)

                    VStack(alignment: .leading, spacing: 12) {
                        Benefit(text: "Lưu không giới hạn số từ (bản miễn phí: \(Scheduling.freeWordLimit) từ)")
                        Benefit(text: "Ôn không giới hạn mỗi ngày (bản miễn phí: \(Scheduling.freeReviewsPerDay) lượt)")
                        Benefit(text: "Ủng hộ một ứng dụng không quảng cáo, không thu thập dữ liệu")
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)

                    if store.products.isEmpty {
                        if store.isLoadingProducts {
                            ProgressView()
                        } else {
                            Button("Tải lại") { Task { await store.loadProducts() } }
                        }
                    }

                    VStack(spacing: 12) {
                        ForEach(store.products) { product in
                            ProductButton(product: product, isPurchasing: purchasingID == product.id) {
                                Task { await buy(product) }
                            }
                            .disabled(purchasingID != nil)
                        }
                    }

                    if let error = store.lastError {
                        Text(error)
                            .font(.footnote)
                            .foregroundStyle(.red)
                            .multilineTextAlignment(.center)
                    }

                    Button("Khôi phục giao dịch mua") {
                        Task { await store.restore() }
                    }
                    .font(.callout)

                    VStack(spacing: 8) {
                        Text("Gói tháng và gói năm là thuê bao tự động gia hạn. Phí được trừ vào tài khoản Apple khi xác nhận mua và khi gia hạn, trừ khi bạn tắt tự động gia hạn ít nhất 24 giờ trước khi kỳ hiện tại kết thúc. Quản lý hoặc huỷ trong Cài đặt > [tên bạn] > Đăng ký. Gói trọn đời là mua một lần.")
                        HStack(spacing: 16) {
                            if let terms = AppLinks.termsOfUse {
                                Link("Điều khoản sử dụng", destination: terms)
                            }
                            if let privacy = AppLinks.privacyPolicy {
                                Link("Quyền riêng tư", destination: privacy)
                            }
                        }
                    }
                    .font(.caption)
                    .foregroundStyle(.secondary)
                    .multilineTextAlignment(.center)
                }
                .padding(24)
            }
            .toolbar {
                ToolbarItem(placement: .cancellationAction) {
                    Button("Đóng") { dismiss() }
                }
            }
        }
        .task { await store.loadProducts() }
        .onChange(of: store.isPro) { _, pro in
            if pro { dismiss() }
        }
    }

    private func buy(_ product: Product) async {
        purchasingID = product.id
        await store.purchase(product)
        purchasingID = nil
    }
}

private struct Benefit: View {
    let text: String

    var body: some View {
        HStack(alignment: .top, spacing: 10) {
            Image(systemName: "checkmark.circle.fill").foregroundStyle(.green)
            Text(text)
        }
    }
}

private struct ProductButton: View {
    let product: Product
    let isPurchasing: Bool
    let action: () -> Void

    var body: some View {
        Button(action: action) {
            HStack {
                VStack(alignment: .leading, spacing: 4) {
                    Text(title).font(.headline)
                    if let detail {
                        Text(detail).font(.caption).foregroundStyle(.secondary)
                    }
                }
                Spacer()
                if isPurchasing {
                    ProgressView()
                } else {
                    Text(priceText).font(.headline)
                }
            }
            .padding()
            .frame(maxWidth: .infinity)
            .background(RoundedRectangle(cornerRadius: 14).stroke(Color.accentColor, lineWidth: product.id == "pro.yearly" ? 2 : 1))
        }
        .buttonStyle(.plain)
    }

    private var title: String {
        switch product.id {
        case "pro.monthly": return "Hằng tháng"
        case "pro.yearly": return "Hằng năm"
        case "pro.lifetime": return "Trọn đời"
        default: return product.displayName
        }
    }

    private var priceText: String {
        guard let period = product.subscription?.subscriptionPeriod else { return product.displayPrice }
        return "\(product.displayPrice) / \(Self.describe(period))"
    }

    private var detail: String? {
        if let offer = product.subscription?.introductoryOffer, offer.paymentMode == .freeTrial {
            return "Dùng thử miễn phí \(Self.describe(offer.period, includeOne: true))"
        }
        if product.type == .nonConsumable { return "Mua một lần, dùng mãi mãi" }
        return nil
    }

    static func describe(_ period: Product.SubscriptionPeriod, includeOne: Bool = false) -> String {
        let unit: String
        switch period.unit {
        case .day: unit = "ngày"
        case .week: unit = "tuần"
        case .month: unit = "tháng"
        case .year: unit = "năm"
        @unknown default: unit = ""
        }
        if period.value == 1 && !includeOne { return unit }
        return "\(period.value) \(unit)"
    }
}

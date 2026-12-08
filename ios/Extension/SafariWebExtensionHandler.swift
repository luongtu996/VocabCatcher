import Foundation
import SafariServices
import SwiftData
import VocabCore
import os.log

/// Native side of `browser.runtime.sendNativeMessage` (protocol: docs/protocol.md).
///
/// Runs in the extension process on the request's thread. Work is small and synchronous: parse, one SwiftData
/// operation on the shared App Group store, reply. Never throws; every failure becomes `{ok: false, error}`.
final class SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling {
    private static let log = Logger(subsystem: "VocabCatcher.Extension", category: "native")

    /// Opened once per extension process and reused across requests.
    private static let container: ModelContainer? = {
        do {
            return try AppGroup.makeContainer()
        } catch {
            log.error("Cannot open store: \(String(describing: error), privacy: .public)")
            return nil
        }
    }()

    func beginRequest(with context: NSExtensionContext) {
        let item = context.inputItems.first as? NSExtensionItem
        let userInfo = item?.userInfo
        let message: Any? = userInfo?[SFExtensionMessageKey] ?? userInfo?["message"]

        let backend = RepositoryBackend(container: Self.container, settings: SharedSettings.shared)
        let response = MessageRouter.handle(message, backend: backend)

        let reply = NSExtensionItem()
        reply.userInfo = [SFExtensionMessageKey: response]
        context.completeRequest(returningItems: [reply], completionHandler: nil)
    }
}

/// `ExtensionBackend` over the shared SwiftData store.
private final class RepositoryBackend: ExtensionBackend {
    let container: ModelContainer?
    let settings: SharedSettings
    private lazy var repository: WordRepository? = {
        guard let container = self.container else { return nil }
        return WordRepository(context: ModelContext(container), settings: self.settings)
    }()

    init(container: ModelContainer?, settings: SharedSettings) {
        self.container = container
        self.settings = settings
    }

    private func repo() throws -> WordRepository {
        guard let repository else { throw ExtensionError.store }
        return repository
    }

    func saveWord(_ payload: SavePayload) throws -> SaveOutcome {
        do {
            return try repo().save(payload, isPro: settings.isPro, now: Date())
        } catch WordRepository.RepositoryError.limit {
            throw ExtensionError.limit
        }
    }

    func deleteWord(lemma: String) throws {
        try repo().delete(lemma: lemma)
    }

    func state() throws -> StateSnapshot {
        try repo().state(now: Date())
    }

    func ping() -> String {
        settings.extensionLastPing = Date()
        let info = Bundle.main.infoDictionary
        let version = info?["CFBundleShortVersionString"] as? String ?? "?"
        let build = info?["CFBundleVersion"] as? String ?? "?"
        return "\(version) (\(build))"
    }
}

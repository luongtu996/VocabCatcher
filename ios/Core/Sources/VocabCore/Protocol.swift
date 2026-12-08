import Foundation

/// Extension ↔ app message protocol, version 1. See docs/protocol.md.
///
/// Messages arrive as `[String: Any]` (what `NSExtensionItem.userInfo[SFExtensionMessageKey]` holds: Foundation
/// property-list values, numbers usually as `NSNumber`). Unknown fields are ignored.
public enum ExtensionProtocol {
    public static let version = 1
    public static let maxSentenceLength = 2000
    public static let maxFieldLength = 500
}

public enum ExtensionError: String, Error, Equatable, Sendable {
    case badRequest = "bad-request"
    case limit
    case store
}

public struct Meaning: Codable, Hashable, Sendable {
    public var pos: String?
    public var text: String

    public init(pos: String?, text: String) {
        self.pos = pos
        self.text = text
    }
}

public struct SavePayload: Equatable, Sendable {
    /// Lowercased, trimmed, never empty.
    public var lemma: String
    public var surface: String?
    public var ipa: String?
    public var pos: String?
    public var meanings: [Meaning]?
    public var sentence: String?
    public var url: String?
    public var title: String?

    public init(lemma: String, surface: String? = nil, ipa: String? = nil, pos: String? = nil,
                meanings: [Meaning]? = nil, sentence: String? = nil, url: String? = nil, title: String? = nil) {
        self.lemma = lemma
        self.surface = surface
        self.ipa = ipa
        self.pos = pos
        self.meanings = meanings
        self.sentence = sentence
        self.url = url
        self.title = title
    }
}

public enum ExtensionRequest: Equatable, Sendable {
    case saveWord(SavePayload)
    case deleteWord(lemma: String)
    case getState
    case ping

    /// Parse an envelope `{type, v, payload}`. Throws `ExtensionError.badRequest` for anything malformed.
    public static func parse(_ message: Any?) throws -> ExtensionRequest {
        guard let env = message as? [String: Any] else { throw ExtensionError.badRequest }
        guard let type = env["type"] as? String else { throw ExtensionError.badRequest }
        guard let v = Self.integer(env["v"]), v == ExtensionProtocol.version else { throw ExtensionError.badRequest }

        let payload: [String: Any]
        switch env["payload"] {
        case nil, is NSNull:
            payload = [:]
        case let dict as [String: Any]:
            payload = dict
        default:
            throw ExtensionError.badRequest
        }

        switch type {
        case "SAVE_WORD":
            guard let lemma = Self.lemma(payload["lemma"]) else { throw ExtensionError.badRequest }
            return .saveWord(SavePayload(
                lemma: lemma,
                surface: Self.string(payload["surface"]).map { $0.lowercased() },
                ipa: Self.string(payload["ipa"]),
                pos: Self.string(payload["pos"]),
                meanings: Self.meanings(payload["meanings"]),
                sentence: Self.string(payload["sentence"], max: ExtensionProtocol.maxSentenceLength),
                url: Self.string(payload["url"], max: ExtensionProtocol.maxSentenceLength),
                title: Self.string(payload["title"])
            ))
        case "DELETE_WORD":
            guard let lemma = Self.lemma(payload["lemma"]) else { throw ExtensionError.badRequest }
            return .deleteWord(lemma: lemma)
        case "GET_STATE":
            return .getState
        case "PING":
            return .ping
        default:
            throw ExtensionError.badRequest
        }
    }

    // MARK: - Field helpers

    /// Accepts Int, Int64, NSNumber or an integral Double.
    static func integer(_ value: Any?) -> Int? {
        switch value {
        case let i as Int: return i
        case let i as Int64: return Int(exactly: i)
        case let d as Double: return d == d.rounded() ? Int(exactly: d) : nil
        case let n as NSNumber:
            let d = n.doubleValue
            return d == d.rounded() ? Int(exactly: d) : nil
        default: return nil
        }
    }

    static func lemma(_ value: Any?) -> String? {
        guard let s = value as? String else { return nil }
        let t = s.trimmingCharacters(in: .whitespacesAndNewlines).lowercased()
        guard !t.isEmpty, t.count <= 100 else { return nil }
        return t
    }

    /// Optional string field: wrong type or blank becomes nil; long values are truncated.
    static func string(_ value: Any?, max: Int = ExtensionProtocol.maxFieldLength) -> String? {
        guard let s = value as? String else { return nil }
        let t = s.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !t.isEmpty else { return nil }
        return t.count > max ? String(t.prefix(max)) : t
    }

    static func meanings(_ value: Any?) -> [Meaning]? {
        guard let list = value as? [Any] else { return nil }
        let out = list.prefix(20).compactMap { item -> Meaning? in
            guard let d = item as? [String: Any], let text = string(d["text"]) else { return nil }
            return Meaning(pos: string(d["pos"]), text: text)
        }
        return out
    }
}

public struct SaveOutcome: Equatable, Sendable {
    public var isNew: Bool
    public var total: Int
    public init(isNew: Bool, total: Int) {
        self.isNew = isNew
        self.total = total
    }
}

public struct StateSnapshot: Equatable, Sendable {
    public var savedLemmas: [String]
    public var total: Int
    public var dueCount: Int
    public var savedToday: Int
    public var isPro: Bool
    public init(savedLemmas: [String], total: Int, dueCount: Int, savedToday: Int, isPro: Bool) {
        self.savedLemmas = savedLemmas
        self.total = total
        self.dueCount = dueCount
        self.savedToday = savedToday
        self.isPro = isPro
    }
}

public enum ExtensionResponse {
    public static func failure(_ error: ExtensionError) -> [String: Any] {
        ["ok": false, "error": error.rawValue]
    }

    public static func saved(_ outcome: SaveOutcome) -> [String: Any] {
        ["ok": true, "isNew": outcome.isNew, "total": outcome.total]
    }

    public static func deleted() -> [String: Any] { ["ok": true] }

    public static func state(_ s: StateSnapshot) -> [String: Any] {
        ["ok": true, "savedLemmas": s.savedLemmas, "total": s.total, "dueCount": s.dueCount,
         "savedToday": s.savedToday, "isPro": s.isPro]
    }

    public static func pong(appVersion: String) -> [String: Any] { ["ok": true, "appVersion": appVersion] }
}

/// What the native handler needs to answer messages. Implemented over SwiftData in the extension target.
/// Throw `ExtensionError.limit` / `.store`; any other error is reported as `store`.
public protocol ExtensionBackend {
    func saveWord(_ payload: SavePayload) throws -> SaveOutcome
    func deleteWord(lemma: String) throws
    func state() throws -> StateSnapshot
    /// Record that the extension is alive and return the app version, e.g. "1.0 (1)".
    func ping() -> String
}

public enum MessageRouter {
    /// Parse, dispatch and build the response. Never throws.
    public static func handle(_ message: Any?, backend: ExtensionBackend) -> [String: Any] {
        do {
            switch try ExtensionRequest.parse(message) {
            case .saveWord(let payload):
                return ExtensionResponse.saved(try backend.saveWord(payload))
            case .deleteWord(let lemma):
                try backend.deleteWord(lemma: lemma)
                return ExtensionResponse.deleted()
            case .getState:
                return ExtensionResponse.state(try backend.state())
            case .ping:
                return ExtensionResponse.pong(appVersion: backend.ping())
            }
        } catch let error as ExtensionError {
            return ExtensionResponse.failure(error)
        } catch {
            return ExtensionResponse.failure(.store)
        }
    }
}

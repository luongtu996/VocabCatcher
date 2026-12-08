import Foundation
import XCTest
@testable import VocabCore

final class ProtocolTests: XCTestCase {
    final class FakeBackend: ExtensionBackend {
        var saved: [SavePayload] = []
        var deleted: [String] = []
        var pings = 0
        var saveError: Error?

        func saveWord(_ payload: SavePayload) throws -> SaveOutcome {
            if let saveError { throw saveError }
            saved.append(payload)
            return SaveOutcome(isNew: true, total: saved.count)
        }

        func deleteWord(lemma: String) throws { deleted.append(lemma) }

        func state() throws -> StateSnapshot {
            StateSnapshot(savedLemmas: ["run"], total: 1, dueCount: 2, savedToday: 1, isPro: false)
        }

        func ping() -> String {
            pings += 1
            return "1.0 (1)"
        }
    }

    struct Boom: Error {}

    func env(_ type: String, _ payload: [String: Any]? = nil, v: Any = 1) -> [String: Any] {
        var e: [String: Any] = ["type": type, "v": v]
        if let payload { e["payload"] = payload }
        return e
    }

    func testParsesFullSaveWord() throws {
        let msg = env("SAVE_WORD", [
            "lemma": "Resilient ",
            "surface": "Resilient",
            "ipa": "rɪˈzɪljənt",
            "pos": "adj",
            "meanings": [["pos": "adj", "text": "kiên cường"], ["text": "mau phục hồi"], ["pos": "n"], "junk"],
            "sentence": "Communities proved remarkably resilient after the storm.",
            "url": "https://example.com/article",
            "title": "Example article",
            "somethingNew": 42,
        ])
        let req = try ExtensionRequest.parse(msg)
        guard case .saveWord(let p) = req else { return XCTFail("expected saveWord, got \(req)") }
        XCTAssertEqual(p.lemma, "resilient")
        XCTAssertEqual(p.surface, "resilient")
        XCTAssertEqual(p.ipa, "rɪˈzɪljənt")
        XCTAssertEqual(p.pos, "adj")
        XCTAssertEqual(p.meanings, [Meaning(pos: "adj", text: "kiên cường"), Meaning(pos: nil, text: "mau phục hồi")])
        XCTAssertEqual(p.sentence, "Communities proved remarkably resilient after the storm.")
        XCTAssertEqual(p.url, "https://example.com/article")
        XCTAssertEqual(p.title, "Example article")
    }

    func testSaveWordWithOnlyLemma() throws {
        let req = try ExtensionRequest.parse(env("SAVE_WORD", ["lemma": "run", "ipa": 5, "meanings": "nope"]))
        XCTAssertEqual(req, .saveWord(SavePayload(lemma: "run")))
    }

    func testOtherMessages() throws {
        XCTAssertEqual(try ExtensionRequest.parse(env("DELETE_WORD", ["lemma": "run"])), .deleteWord(lemma: "run"))
        XCTAssertEqual(try ExtensionRequest.parse(env("GET_STATE", [:])), .getState)
        XCTAssertEqual(try ExtensionRequest.parse(env("GET_STATE")), .getState)
        XCTAssertEqual(try ExtensionRequest.parse(env("PING", ["x": 1])), .ping)
        XCTAssertEqual(try ExtensionRequest.parse(env("PING", v: NSNumber(value: 1))), .ping)
        XCTAssertEqual(try ExtensionRequest.parse(env("PING", v: 1.0)), .ping)
    }

    func testJSONSerializationInput() throws {
        let json = #"{"type":"SAVE_WORD","v":1,"payload":{"lemma":"run","surface":"ran"},"extra":{"a":[1,2]}}"#
        let obj = try JSONSerialization.jsonObject(with: Data(json.utf8))
        XCTAssertEqual(try ExtensionRequest.parse(obj), .saveWord(SavePayload(lemma: "run", surface: "ran")))
    }

    func testBadRequests() {
        let bad: [Any?] = [
            nil,
            "SAVE_WORD",
            [String: Any](),
            ["v": 1, "payload": ["lemma": "run"]],
            env("SAVE_WORD", ["lemma": "run"], v: 2),
            env("SAVE_WORD", ["lemma": "run"], v: "1"),
            env("SAVE_WORD", ["lemma": "run"], v: 1.5),
            ["type": "SAVE_WORD", "payload": ["lemma": "run"]],
            env("SAVE_WORD", [:]),
            env("SAVE_WORD", ["lemma": "   "]),
            env("SAVE_WORD", ["lemma": 3]),
            env("DELETE_WORD", [:]),
            env("UNKNOWN", [:]),
            ["type": "PING", "v": 1, "payload": "x"],
        ]
        for (i, msg) in bad.enumerated() {
            XCTAssertThrowsError(try ExtensionRequest.parse(msg), "case \(i)") { error in
                XCTAssertEqual(error as? ExtensionError, .badRequest, "case \(i)")
            }
        }
    }

    func testRouterResponses() {
        let backend = FakeBackend()
        let saved = MessageRouter.handle(env("SAVE_WORD", ["lemma": "run"]), backend: backend)
        XCTAssertEqual(saved["ok"] as? Bool, true)
        XCTAssertEqual(saved["isNew"] as? Bool, true)
        XCTAssertEqual(saved["total"] as? Int, 1)

        let deleted = MessageRouter.handle(env("DELETE_WORD", ["lemma": "run"]), backend: backend)
        XCTAssertEqual(deleted["ok"] as? Bool, true)
        XCTAssertEqual(backend.deleted, ["run"])

        let state = MessageRouter.handle(env("GET_STATE"), backend: backend)
        XCTAssertEqual(state["ok"] as? Bool, true)
        XCTAssertEqual(state["savedLemmas"] as? [String], ["run"])
        XCTAssertEqual(state["total"] as? Int, 1)
        XCTAssertEqual(state["dueCount"] as? Int, 2)
        XCTAssertEqual(state["savedToday"] as? Int, 1)
        XCTAssertEqual(state["isPro"] as? Bool, false)

        let pong = MessageRouter.handle(env("PING"), backend: backend)
        XCTAssertEqual(pong["ok"] as? Bool, true)
        XCTAssertEqual(pong["appVersion"] as? String, "1.0 (1)")
        XCTAssertEqual(backend.pings, 1)

        let bad = MessageRouter.handle(env("PING", v: 9), backend: backend)
        XCTAssertEqual(bad["ok"] as? Bool, false)
        XCTAssertEqual(bad["error"] as? String, "bad-request")
    }

    func testRouterMapsErrors() {
        let backend = FakeBackend()
        backend.saveError = ExtensionError.limit
        let limit = MessageRouter.handle(env("SAVE_WORD", ["lemma": "run"]), backend: backend)
        XCTAssertEqual(limit["ok"] as? Bool, false)
        XCTAssertEqual(limit["error"] as? String, "limit")

        backend.saveError = Boom()
        let store = MessageRouter.handle(env("SAVE_WORD", ["lemma": "run"]), backend: backend)
        XCTAssertEqual(store["error"] as? String, "store")
    }

    func testResponsesArePropertyListSafe() throws {
        let r = ExtensionResponse.state(StateSnapshot(savedLemmas: ["a"], total: 1, dueCount: 0, savedToday: 0,
                                                      isPro: true))
        XCTAssertTrue(JSONSerialization.isValidJSONObject(r))
        XCTAssertTrue(JSONSerialization.isValidJSONObject(ExtensionResponse.failure(.store)))
    }
}

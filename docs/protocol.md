# Extension ↔ app protocol (v1)

The Safari extension talks to the iOS app through `browser.runtime.sendNativeMessage`, which iOS delivers to
`SafariWebExtensionHandler` in the extension's native part. The handler reads and writes the SwiftData store in
the shared App Group, so the app sees the change the next time it reads.

JavaScript side: [`extension/src/lib/native.js`](../extension/src/lib/native.js).
Swift side: `ios/Core/Sources/VocabCore/Protocol.swift` (parsing, validation, routing; tested on Linux) and
`ios/Extension/SafariWebExtensionHandler.swift`.

The Swift parser also trims and lowercases `lemma` (empty or longer than 100 characters is `bad-request`), ignores
optional fields of the wrong type, and truncates very long strings (sentence/url 2000, other text 500 characters).

## Envelope

Request:

```json
{ "type": "SAVE_WORD", "v": 1, "payload": { } }
```

Response: always an object with `ok`. On failure `ok` is `false` and `error` is a short machine-readable code.
The handler never throws and must answer within one second (the JS side gives up after four).

| `error` | Meaning |
|---|---|
| `unavailable` | No native host (Chrome, or the app is not installed). Produced by the JS side only |
| `timeout` | No answer within 4 s. JS side only |
| `bad-request` | Unknown `type`, wrong `v`, or missing fields |
| `limit` | Free plan limit reached (50 saved words). The extension shows the upgrade hint |
| `store` | SwiftData could not be opened or saved |

Unknown fields must be ignored, so either side can add optional fields without bumping `v`.

## Messages

### `SAVE_WORD`

```json
{
  "lemma": "resilient",
  "surface": "resilient",
  "ipa": "rɪˈzɪljənt",
  "pos": "adj",
  "meanings": [{ "pos": "adj", "text": "Có khả năng phục hồi nhanh..." }],
  "sentence": "Communities proved remarkably resilient after the storm.",
  "url": "https://example.com/article",
  "title": "Example article"
}
```

`lemma` is required and lowercase. Everything else is optional. Saving an existing lemma does not create a new
card: it adds `surface` to the word's surface forms and prepends the context (max 5 contexts, no duplicates).

Response: `{ "ok": true, "isNew": true, "total": 12 }`.

### `DELETE_WORD`

`{ "lemma": "resilient" }` → `{ "ok": true }` (also `ok: true` when the word did not exist).

### `GET_STATE`

`{}` →

```json
{ "ok": true, "savedLemmas": ["resilient", "run"], "total": 2, "dueCount": 5, "savedToday": 1, "isPro": false }
```

The extension replaces its local cache of saved lemmas with `savedLemmas`.

### `PING`

`{}` → `{ "ok": true, "appVersion": "1.0 (1)" }`.

Side effect: the handler stores the current time as `extensionLastPing` in the App Group `UserDefaults`.
Onboarding uses it to show "Extension is on".

## Outbox

When a `SAVE_WORD` or `DELETE_WORD` fails with anything other than `limit` or `bad-request`, the extension keeps it in
`pending` (chrome.storage.local) and resends it, oldest first, the next time the popup opens or another word is
saved.

## URL scheme

The app registers `vocabcatcher://`. The popup's "Open VocabCatcher" button opens `vocabcatcher://review`.

| URL | Opens |
|---|---|
| `vocabcatcher://review` | Review session |
| `vocabcatcher://words` | Word list |
| `vocabcatcher://word/<lemma>` | Word detail |

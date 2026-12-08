# VocabCatcher – Kế hoạch dự án

> Bắt từ vựng tiếng Anh ngay khi đọc web trên Safari (iPhone/iPad), lưu kèm câu ngữ cảnh, ôn lại bằng flashcard lặp lại ngắt quãng.

- **Trạng thái:** Extension và từ điển xong, đã kiểm thử trên Chrome. App iOS đã viết, chờ build và chạy trên Mac (xem README.md)
- **Nền tảng:** iOS/iPadOS 17+ (Safari Web Extension + app SwiftUI)
- **Nguyên tắc:** chạy hoàn toàn trên máy, không server, không tài khoản, không quảng cáo

---

## Mục lục

1. [Mục tiêu và phạm vi](#1-mục-tiêu-và-phạm-vi)
2. [Người dùng mục tiêu](#2-người-dùng-mục-tiêu)
3. [Trải nghiệm người dùng](#3-trải-nghiệm-người-dùng)
4. [Kiến trúc](#4-kiến-trúc)
5. [Cấu trúc thư mục](#5-cấu-trúc-thư-mục)
6. [Thiết kế kỹ thuật chi tiết](#6-thiết-kế-kỹ-thuật-chi-tiết)
7. [Mô hình dữ liệu](#7-mô-hình-dữ-liệu)
8. [Giao thức tin nhắn extension ↔ native](#8-giao-thức-tin-nhắn-extension--native)
9. [Lộ trình và đầu việc](#9-lộ-trình-và-đầu-việc)
10. [Kiểm thử](#10-kiểm-thử)
11. [Thu phí](#11-thu-phí)
12. [Quyền riêng tư và App Store](#12-quyền-riêng-tư-và-app-store)
13. [Ra mắt và marketing](#13-ra-mắt-và-marketing)
14. [Rủi ro và cách xử lý](#14-rủi-ro-và-cách-xử-lý)
15. [Chỉ số đo lường](#15-chỉ-số-đo-lường)
16. [Câu hỏi còn mở](#16-câu-hỏi-còn-mở)

---

## 1. Mục tiêu và phạm vi

### Mục tiêu
- Biến mọi trang web tiếng Anh thành tài liệu học từ vựng, không phải rời Safari.
- Mỗi từ lưu lại đều có **câu ngữ cảnh** và **nguồn**, giúp nhớ lâu hơn học danh sách từ.
- Có **thói quen ôn hằng ngày** nhờ thông báo và thuật toán FSRS.

### Trong phạm vi bản 1.0 (MVP)
- Tra từ trong Safari: bôi đen một từ hoặc chạm đúp vào từ → bong bóng hiện nghĩa.
- Nghĩa Anh–Việt từ từ điển offline đóng gói sẵn.
- Phát âm (Web Speech API trong extension, `AVSpeechSynthesizer` trong app).
- Lưu từ kèm câu ngữ cảnh, URL và tiêu đề trang.
- App chính: danh sách từ, tìm kiếm, xoá, sửa nghĩa.
- Ôn flashcard bằng FSRS (4 mức: Again / Hard / Good / Easy).
- Thông báo nhắc ôn hằng ngày, giờ do người dùng chọn.
- Onboarding hướng dẫn bật extension.
- StoreKit 2: gói Pro.

### Ngoài phạm vi 1.0 (để sau)
- iCloud sync, widget, xuất Anki, tô màu từ đã lưu trên trang, dịch cả câu bằng Translation framework, ngôn ngữ khác ngoài tiếng Anh, bản macOS.

### Định nghĩa "xong" cho 1.0
- Người dùng mới cài app, bật extension, tra và lưu được từ đầu tiên trong **dưới 2 phút**.
- Tra từ hiện bong bóng trong **dưới 150 ms** trên iPhone 12 trở lên.
- Không có request mạng nào ra ngoài (trừ StoreKit của Apple).
- Qua vòng duyệt App Store.

---

## 2. Người dùng mục tiêu

| Nhóm | Nhu cầu | Ghi chú |
|---|---|---|
| Người Việt học IELTS/TOEIC | Mở rộng vốn từ từ bài báo, bài đọc | Nhóm chính, dễ tiếp cận qua cộng đồng Facebook |
| Sinh viên, người đi làm đọc tài liệu tiếng Anh | Tra nhanh, không mất mạch đọc | Dùng hằng ngày, phù hợp gói năm |
| Người học tiếng Anh nói chung (quốc tế) | Từ điển Anh–Anh | Mở rộng sau khi có nghĩa tiếng Anh |

**Persona chính:** Linh, 22 tuổi, đang ôn IELTS 7.0, đọc The Guardian và BBC trên iPhone mỗi tối. Hiện phải copy từ, mở app từ điển, rồi chép vào sổ, nên thường bỏ cuộc giữa chừng.

---

## 3. Trải nghiệm người dùng

### Luồng chính
```
Đọc bài trên Safari
  → bôi đen / chạm đúp vào "resilient"
  → bong bóng: /rɪˈzɪliənt/ 🔊 · (adj) kiên cường, mau phục hồi · câu gốc
  → bấm ⭐ Lưu  → bong bóng báo "Đã lưu"
  → 20:00 có thông báo "Bạn có 12 từ cần ôn hôm nay"
  → mở app → lật thẻ → Again / Hard / Good / Easy
```

### Các màn hình trong app chính
1. **Onboarding (3 bước):** giới thiệu → hướng dẫn bật extension (có ảnh minh hoạ cho iOS 17 và iOS 18) → xin quyền thông báo.
2. **Hôm nay:** số thẻ đến hạn, nút "Bắt đầu ôn", chuỗi ngày học liên tiếp (streak).
3. **Ôn tập:** mặt trước là từ + câu ngữ cảnh có từ bị che. Mặt sau là nghĩa, phát âm, nguồn. Bốn nút đánh giá.
4. **Từ của tôi:** danh sách, tìm kiếm, lọc theo nguồn/trạng thái, xem chi tiết, sửa nghĩa, xoá.
5. **Cài đặt:** giờ nhắc ôn, số thẻ mới mỗi ngày, cách tra từ (bôi đen / chạm đúp), Pro, giới thiệu và chính sách.

### Bong bóng trong extension
- Nhỏ, nổi gần từ được chọn, không che câu đang đọc.
- Nội dung: từ, phiên âm, loại từ, 1–3 nghĩa, nút 🔊, nút ⭐ Lưu (đổi thành ✓ nếu đã lưu).
- Đóng khi chạm ra ngoài, cuộn trang hoặc nhấn Esc.
- Hỗ trợ chế độ sáng/tối theo hệ thống.
- Dùng **Shadow DOM** để CSS của trang không làm vỡ giao diện bong bóng.

### Popup của extension (bấm icon trên thanh Safari)
- Bật/tắt tra từ cho trang hiện tại.
- Số từ đã lưu hôm nay, số thẻ đến hạn.
- Nút "Mở VocabCatcher".

---

## 4. Kiến trúc

```
┌──────────────────────── Safari ─────────────────────────┐
│  Trang web                                              │
│   └─ content script                                     │
│        ├─ capture.js   bắt bôi đen / chạm đúp           │
│        ├─ segment.js   tách từ + câu (Intl.Segmenter)   │
│        ├─ lemma.js     đưa về từ gốc                    │
│        └─ bubble.js    bong bóng (Shadow DOM)           │
│              │ runtime.sendMessage                      │
│  background (service worker, không thường trực)         │
│        ├─ dict.js      tra từ điển offline (đóng gói)   │
│        └─ storage.js   cache từ đã lưu (storage.local)  │
│              │ runtime.sendNativeMessage                │
└──────────────┼──────────────────────────────────────────┘
               ▼
┌─ SafariWebExtensionHandler (Swift) ─┐
│  nhận lệnh lưu / xoá / đọc thống kê │
└──────────────┬──────────────────────┘
               ▼
┌─ App Group: group.<bundle>.vocabcatcher ─┐
│  SwiftData store (dùng chung)            │
└──────────────┬───────────────────────────┘
               ▼
┌─ App chính (SwiftUI) ─────────────────────┐
│  Today · Review · Words · Settings        │
│  FSRS scheduler                           │
│  NotificationScheduler (local)            │
│  StoreKit 2 (Pro)                         │
└───────────────────────────────────────────┘
```

### Quyết định kiến trúc

| Quyết định | Lựa chọn | Lý do |
|---|---|---|
| Nơi tra từ điển | Trong extension (JS), dữ liệu đóng gói sẵn | Nhanh nhất, không phải gọi sang native mỗi lần tra |
| Nơi lưu dữ liệu chính | SwiftData trong App Group | App và extension cùng đọc/ghi. Dễ bật iCloud sync về sau |
| Cache trong extension | `browser.storage.local` | Biết từ nào đã lưu mà không gọi native mỗi lần |
| Nguồn sự thật (source of truth) | SwiftData | Cache JS chỉ là bản sao, đồng bộ lại khi mở popup hoặc sau mỗi lần lưu |
| Thuật toán ôn | FSRS | Hiệu quả hơn SM-2, Anki đã dùng, có bản mã nguồn mở |
| Phiên bản iOS tối thiểu | 17.0 | Đủ cho SwiftData và Safari Web Extension. Tính năng cần iOS 18 sẽ bật có điều kiện |
| Mã extension dùng chung với Chrome | Có | Phát triển và test phần JS trên Linux/Chrome trước khi có Mac |

---

## 5. Cấu trúc thư mục

```
VocabCatcher/
├── PLAN.md                     # tài liệu này
├── README.md
├── extension/                  # WebExtension dùng chung Chrome & Safari
│   ├── manifest.json           # Manifest V3
│   ├── _locales/{en,vi}/messages.json
│   ├── icons/
│   ├── src/
│   │   ├── content/
│   │   │   ├── capture.js
│   │   │   ├── bubble.js
│   │   │   └── bubble.css
│   │   ├── background/
│   │   │   └── service-worker.js
│   │   ├── popup/
│   │   │   ├── popup.html
│   │   │   ├── popup.js
│   │   │   └── popup.css
│   │   └── lib/
│   │       ├── segment.js
│   │       ├── lemma.js
│   │       ├── dict.js
│   │       ├── storage.js
│   │       ├── native.js       # bọc sendNativeMessage, fallback khi chạy trên Chrome
│   │       └── speech.js
│   └── dict/
│       ├── en-vi.json          # sinh ra từ tools/dict-build (có thể chia shard)
│       └── forms.json          # bảng biến thể → từ gốc
├── tools/
│   └── dict-build/             # script dựng từ điển từ nguồn mở
│       ├── README.md           # nguồn, giấy phép, cách chạy
│       └── build.py
├── tests/
│   ├── unit/                   # test JS (Vitest)
│   └── fixtures/               # trang HTML mẫu để test bắt từ
├── ios/                        # tạo bằng safari-web-extension-converter (cần Mac)
│   ├── VocabCatcher.xcodeproj
│   ├── VocabCatcher/           # app chính SwiftUI
│   │   ├── App/
│   │   ├── Features/{Onboarding,Today,Review,Words,Settings,Paywall}/
│   │   ├── Services/{FSRS,Notifications,Store,Speech}/
│   │   └── Resources/
│   ├── VocabCatcher Extension/ # SafariWebExtensionHandler + tham chiếu tới extension/
│   └── Shared/                 # Model SwiftData, AppGroup, Message types
└── docs/
    ├── app-store/              # mô tả, từ khoá, ảnh chụp màn hình
    └── privacy.md
```

---

## 6. Thiết kế kỹ thuật chi tiết

### 6.1 Bắt từ (`capture.js`)

Hai cách kích hoạt, chọn trong cài đặt:
1. **Bôi đen (mặc định):** lắng nghe `selectionchange`, debounce 300 ms. Nếu vùng chọn là 1 từ (hoặc cụm tối đa 4 từ) thì hiện bong bóng.
2. **Chạm đúp:** `dblclick` → `document.caretRangeFromPoint(x, y)` → lấy text node và offset.

Không dùng chạm đơn vì dễ xung đột với link và nút trên trang.

Bỏ qua khi:
- Vùng chọn nằm trong `input`, `textarea`, `[contenteditable]`.
- Vùng chọn không có chữ cái Latin.
- Trang nằm trong danh sách tắt của người dùng.

### 6.2 Tách từ và câu (`segment.js`)

```js
const wordSeg = new Intl.Segmenter('en', { granularity: 'word' });
const sentSeg = new Intl.Segmenter('en', { granularity: 'sentence' });

export function wordAt(text, offset) {
  for (const s of wordSeg.segment(text)) {
    if (s.isWordLike && offset >= s.index && offset <= s.index + s.segment.length) return s;
  }
  return null;
}

export function sentenceAt(text, index) {
  for (const s of sentSeg.segment(text)) {
    if (index >= s.index && index < s.index + s.segment.length) return s.segment.trim();
  }
  return null;
}
```

Câu ngữ cảnh lấy từ `textContent` của **phần tử khối gần nhất** (`p`, `li`, `blockquote`, `div`), không chỉ text node, vì một câu thường bị tách thành nhiều node bởi `<a>` hoặc `<em>`. Giới hạn 300 ký tự.

### 6.3 Đưa về từ gốc (`lemma.js`)

Thứ tự thử:
1. Chuyển về chữ thường, bỏ dấu nháy (`it's` → `it`, `children's` → `children`).
2. Tra `forms.json` (bảng biến thể bất quy tắc: `went → go`, `children → child`, `better → good`).
3. Quy tắc hậu tố: `-ies → -y`, `-es`, `-s`, `-ied → -y`, `-ed`, `-ing` (xử lý phụ âm đôi `running → run`, thêm lại `e`: `making → make`).
4. Sau mỗi bước, chỉ chấp nhận kết quả **có trong từ điển**.
5. Không tìm được thì dùng nguyên từ.

Bong bóng hiển thị từ gốc, kèm dòng nhỏ "từ dạng: running" nếu khác.

### 6.4 Từ điển offline (`dict.js` + `tools/dict-build`)

**Yêu cầu dữ liệu:** khoảng 30.000 từ thông dụng nhất. Mỗi từ có phiên âm IPA, loại từ và 1–3 nghĩa tiếng Việt ngắn.

> **Đã đánh giá (2026-12-08):** xem [docs/dictionary-evaluation.md](docs/dictionary-evaluation.md). Chọn Wiktionary tiếng Việt làm nguồn chính (80,3% top 30k từ, 97,4% top 2k), ghép Wiktionary tiếng Anh (lên 82,2%) và CMUdict cho phát âm (94,6%). Gói nén dưới 1 MB. Còn mở: xác nhận chuỗi giấy phép FVDP → GFDL → CC BY-SA, và xếp lại nghĩa cho các từ thông dụng.

**Nguồn ứng viên ban đầu (phải kiểm tra giấy phép trước khi dùng):**

| Nguồn | Nội dung | Giấy phép | Ghi chú |
|---|---|---|---|
| Wiktionary (bản trích xuất JSON, ví dụ kaikki.org) | Nghĩa, IPA, bản dịch tiếng Việt | CC BY-SA | Phải ghi nguồn trong app. Độ phủ nghĩa tiếng Việt cần đánh giá |
| WordNet | Nghĩa tiếng Anh, loại từ | Giấy phép riêng của Princeton (thoáng) | Dùng cho chế độ Anh–Anh |
| Danh sách tần suất (ví dụ dựa trên SUBTLEX hoặc COCA) | Xếp hạng độ phổ biến | Tuỳ nguồn | Dùng để chọn 30k từ và hiển thị độ khó |

**Định dạng đầu ra:**
```json
{
  "resilient": {
    "ipa": "/rɪˈzɪliənt/",
    "pos": "adj",
    "vi": ["kiên cường", "mau phục hồi"],
    "en": "able to recover quickly from difficulties",
    "rank": 8123
  }
}
```

**Kích thước và tốc độ:**
- Mục tiêu dưới 5 MB sau khi nén. Chia thành shard theo chữ cái đầu (`a.json` … `z.json`) để chỉ tải shard cần thiết.
- Tải shard bằng `fetch(browser.runtime.getURL('dict/a.json'))` trong service worker, giữ cache trong bộ nhớ. Service worker có thể bị tắt, nên phải chịu được việc tải lại.

**Phương án dự phòng:** nếu nguồn mở không đủ chất lượng cho tiếng Việt, bản 1.0 phát hành với nghĩa tiếng Anh (WordNet), tiếng Việt bổ sung ở bản sau.

### 6.5 Bong bóng (`bubble.js`)

- Tạo một `<div>` gốc gắn vào `document.documentElement`, dùng `attachShadow({ mode: 'closed' })`.
- Vị trí: dựa trên `range.getBoundingClientRect()`. Ưu tiên hiện **phía dưới** từ, nếu không đủ chỗ thì hiện phía trên. Giữ trong khung nhìn, cách mép 8 px.
- `z-index` cao nhất (`2147483647`).
- Đóng khi: chạm ra ngoài, cuộn quá 50 px, đổi vùng chọn.
- Không dùng framework, chỉ JS thuần, để content script nhẹ.

### 6.6 Phát âm (`speech.js`)

- `speechSynthesis.speak(new SpeechSynthesisUtterance(word))`, `lang = 'en-US'`.
- Cho chọn giọng US/UK trong cài đặt.
- Một số trang chặn audio, nên lỗi phải được bỏ qua êm, không làm hỏng bong bóng.

### 6.7 Lưu từ

1. Bong bóng gửi `SAVE_WORD` tới service worker.
2. Service worker ghi ngay vào `storage.local` (để bong bóng đổi thành ✓ tức thì), sau đó gọi `sendNativeMessage`.
3. Native handler ghi vào SwiftData trong App Group và trả về `id`.
4. Nếu native lỗi (hoặc đang chạy trên Chrome), từ được giữ trong hàng đợi `pendingSaves` trong `storage.local` và gửi lại vào lần sau.

**Lưu trùng:** cùng `lemma` thì không tạo thẻ mới, chỉ thêm câu ngữ cảnh mới vào danh sách `contexts` (tối đa 5).

### 6.8 Native handler (Swift)

- Lớp `SafariWebExtensionHandler: NSObject, NSExtensionRequestHandling`.
- Đọc `message` từ `context.inputItems`, giải mã thành enum `ExtensionMessage`.
- Mở `ModelContainer` trỏ tới App Group, thực hiện thao tác, trả lời trong **dưới 1 giây**.
- Không làm việc nặng ở đây. Extension bị giới hạn bộ nhớ và thời gian chạy.

### 6.9 Đồng bộ trạng thái giữa app và extension

- App ghi danh sách `lemma` đã lưu và thống kê (`dueCount`, `savedToday`) vào file JSON trong App Group mỗi khi dữ liệu đổi.
- Popup gửi `GET_STATE`, native đọc file đó trả về, popup cập nhật cache.
- Nhờ vậy cache JS và SwiftData không lệch nhau lâu.

### 6.10 Lập lịch ôn: FSRS

- Ưu tiên dùng thư viện FSRS cho Swift của dự án open-spaced-repetition. Nếu không phù hợp, tự cài theo đặc tả FSRS (khoảng 200 dòng).
- Thông số: `requestRetention = 0.9`, trọng số mặc định.
- Thẻ mới mỗi ngày: mặc định 10, chỉnh được từ 5 đến 50.
- Hàng đợi ôn: thẻ đến hạn (sắp theo `due`) → thẻ mới (sắp theo thứ tự lưu).
- Ghi `ReviewLog` cho mỗi lần ôn để sau này tối ưu trọng số FSRS theo từng người.

### 6.11 Màn ôn tập

- **Mặt trước:** từ + câu ngữ cảnh, từ trong câu bị thay bằng `____`. Nút 🔊.
- **Mặt sau:** nghĩa, phiên âm, loại từ, câu đầy đủ (từ được tô đậm), nguồn (bấm để mở lại trang).
- Bốn nút đánh giá, hiển thị khoảng thời gian dự kiến ("10 phút", "2 ngày"...).
- Có thể đảo chiều thẻ (nghĩa → từ) ở bản Pro.

### 6.12 Thông báo

- `UNUserNotificationCenter`, thông báo theo lịch hằng ngày (`UNCalendarNotificationTrigger`) vào giờ người dùng chọn (mặc định 20:00).
- Nội dung có số thẻ đến hạn. Cập nhật lại lịch mỗi khi mở app hoặc ôn xong.
- Không gửi thông báo nếu không có thẻ đến hạn.

### 6.13 StoreKit 2

- Sản phẩm: `pro.monthly`, `pro.yearly` (thuê bao tự gia hạn), `pro.lifetime` (mua một lần).
- `Transaction.currentEntitlements` để xác định Pro. Lắng nghe `Transaction.updates`.
- Ghi cờ `isPro` vào App Group để extension đọc được (ví dụ giới hạn số từ lưu).
- Dùng file `.storekit` để test trong Xcode. Có nút "Khôi phục giao dịch mua".

### 6.14 Đa ngôn ngữ giao diện
- Tiếng Việt và tiếng Anh, theo ngôn ngữ hệ thống.
- Extension dùng `_locales`. App dùng String Catalog.

---

## 7. Mô hình dữ liệu

### SwiftData (nguồn sự thật)

```swift
@Model final class Word {
    @Attribute(.unique) var id: UUID
    @Attribute(.unique) var lemma: String       // "run"
    var surfaceForms: [String]                  // ["running", "ran"]
    var ipa: String?
    var partOfSpeech: String?
    var meaningsVI: [String]
    var meaningEN: String?
    var userNote: String?                       // người dùng tự sửa / ghi chú
    var createdAt: Date
    @Relationship(deleteRule: .cascade) var contexts: [Context]
    @Relationship(deleteRule: .cascade) var card: Card?
}

@Model final class Context {
    var sentence: String
    var url: String
    var pageTitle: String?
    var capturedAt: Date
}

@Model final class Card {                       // trạng thái FSRS
    var due: Date
    var stability: Double
    var difficulty: Double
    var elapsedDays: Int
    var scheduledDays: Int
    var reps: Int
    var lapses: Int
    var state: Int                              // 0 New, 1 Learning, 2 Review, 3 Relearning
    var lastReview: Date?
    @Relationship(deleteRule: .cascade) var logs: [ReviewLog]
}

@Model final class ReviewLog {
    var rating: Int                             // 1 Again, 2 Hard, 3 Good, 4 Easy
    var reviewedAt: Date
    var elapsedDays: Int
    var scheduledDays: Int
    var state: Int
}
```

### Cache trong extension (`browser.storage.local`)

```json
{
  "savedLemmas": ["resilient", "run"],
  "pendingSaves": [{ "lemma": "...", "context": "...", "url": "...", "ts": 0 }],
  "settings": { "trigger": "selection", "disabledHosts": ["example.com"], "voice": "en-US" },
  "isPro": false,
  "stats": { "dueCount": 12, "savedToday": 3 }
}
```

---

## 8. Giao thức tin nhắn extension ↔ native

Tất cả tin nhắn có dạng `{ "type": string, "v": 1, "payload": object }`.

| `type` | Hướng | Payload | Phản hồi |
|---|---|---|---|
| `SAVE_WORD` | ext → native | `lemma, surface, ipa, pos, vi[], en, sentence, url, title` | `{ ok, id, isNew }` |
| `DELETE_WORD` | ext → native | `lemma` | `{ ok }` |
| `GET_STATE` | ext → native | — | `{ savedLemmas[], dueCount, savedToday, isPro }` |
| `PING` | ext → native | — | `{ ok, appVersion }`, đồng thời ghi cờ "extension đã bật" cho onboarding |

Quy tắc:
- Có trường `v` để thay đổi giao thức sau này mà không vỡ bản cũ.
- Native luôn trả `{ ok: false, error }` thay vì ném lỗi.
- `native.js` phát hiện khi chạy trên Chrome (không có native) và chuyển sang chế độ chỉ dùng `storage.local`.

---

## 9. Lộ trình và đầu việc

Ước lượng cho một người, làm bán thời gian, có AI hỗ trợ. Giai đoạn 0–1 làm được trên Linux. Từ giai đoạn 2 cần Mac.

### Giai đoạn 0 – Chuẩn bị (1–2 ngày)
- [ ] Kiểm tra đối thủ trên App Store (từ khoá: vocabulary, dictionary safari extension, learn english words).
- [x] Đánh giá nguồn từ điển: độ phủ tiếng Việt và giấy phép (mục 6.4, [báo cáo](docs/dictionary-evaluation.md)).
- [ ] Chốt tên app và bundle ID, kiểm tra tên còn trống trên App Store.
- [ ] Đăng ký Apple Developer Program (99 USD/năm).
- [ ] Thiết lập repo: ESLint, Prettier, Vitest, GitHub Actions chạy test JS.

### Giai đoạn 1 – Extension trên Chrome (tuần 1, Linux)
- [x] `manifest.json` MV3: `content_scripts`, `background.service_worker`, `action` (popup), `permissions: ["storage", "nativeMessaging"]`, `host_permissions: ["<all_urls>"]`.
- [x] `segment.js` + test đơn vị.
- [x] `lemma.js` + `forms.json` + test (ít nhất 100 cặp biến thể).
- [x] `tools/dict-build/build.py`: tạo `dict/*.json` từ nguồn đã chọn, ghi rõ nguồn và giấy phép (17.540 mục, 0,86 MB nén).
- [x] `dict.js`: tải shard và tra cứu, test với 50 từ mẫu.
- [x] `capture.js`: bôi đen và chạm đúp, bỏ qua ô nhập liệu.
- [x] `bubble.js`: Shadow DOM, định vị, sáng/tối, đóng đúng lúc.
- [x] `speech.js`: phát âm.
- [x] `storage.js` + `native.js` (chế độ Chrome): lưu từ, `pendingSaves`.
- [x] Popup: bật/tắt theo trang, thống kê đơn giản.
- [ ] Test thủ công trên 10 trang: BBC, The Guardian, Medium, Wikipedia, Reddit, NYTimes, một trang dùng iframe, một trang SPA (React), một PDF mở trong trình duyệt, một trang có CSS phức tạp.

**Kết quả:** cài được extension trên Chrome, bôi đen từ ra nghĩa, lưu được từ. ✅ Đã xong (2026-12-09): kiểm thử tự động bằng 17 bước e2e trên Chromium thay cho kiểm tra thủ công 10 trang; vẫn nên thử tay trên vài trang thật.

> **Ghi chú triển khai:** Thay vì chạy `safari-web-extension-converter`, project iOS được sinh bằng XcodeGen (`ios/project.yml`). Card FSRS được nhúng thẳng vào model `Word` thay vì model `Card` riêng. Phần app (giai đoạn 2–4) đã viết đủ trong `ios/`, nhưng chưa được build bằng Xcode.

### Giai đoạn 2 – Chuyển sang Safari iOS (tuần 2, cần Mac)
- [ ] `xcrun safari-web-extension-converter extension/ --project-location ios/ --app-name VocabCatcher --bundle-identifier <id> --swift --ios-only`.
- [ ] Cấu hình App Group cho cả app và extension target.
- [ ] Shared: model SwiftData, `AppGroup.containerURL`, kiểu `ExtensionMessage`.
- [ ] `SafariWebExtensionHandler`: xử lý `SAVE_WORD`, `DELETE_WORD`, `GET_STATE`, `PING`.
- [ ] Test trên iPhone thật: bôi đen trong Safari hoạt động khác Chrome desktop (menu bôi đen của iOS), cần chỉnh vị trí bong bóng để không bị menu hệ thống che.
- [ ] Gỡ lỗi bằng Web Inspector (Safari trên Mac → Develop → iPhone).

**Kết quả:** lưu từ trên iPhone, dữ liệu xuất hiện trong SwiftData.

### Giai đoạn 3 – App chính (tuần 3)
- [ ] Onboarding 3 bước, phát hiện extension đã bật nhờ cờ do `PING` ghi.
- [ ] Màn "Từ của tôi": danh sách, tìm kiếm, chi tiết, sửa, xoá.
- [ ] FSRS scheduler + test đơn vị (so với kết quả mẫu của bản tham chiếu).
- [ ] Màn "Ôn tập" và "Hôm nay", streak.
- [ ] `NotificationScheduler`.
- [ ] Phát âm bằng `AVSpeechSynthesizer`.
- [ ] Ghi file trạng thái cho extension (mục 6.9).

**Kết quả:** đi trọn vòng: lưu từ → nhận thông báo → ôn.

### Giai đoạn 4 – Pro, hoàn thiện, phát hành (tuần 4)
- [ ] StoreKit 2: 3 sản phẩm, paywall, khôi phục giao dịch, giới hạn bản miễn phí.
- [ ] Icon app, màu chủ đạo, chế độ tối.
- [ ] Đa ngôn ngữ vi/en.
- [ ] Màn "Giới thiệu": ghi nguồn từ điển (bắt buộc nếu dùng dữ liệu CC BY-SA).
- [ ] Trang chính sách quyền riêng tư và trang hỗ trợ (có thể dùng GitHub Pages).
- [ ] Ảnh chụp màn hình App Store (6.7" và 6.1"), mô tả, từ khoá (xem `docs/app-store/`).
- [ ] TestFlight với 5–10 người học IELTS, thu phản hồi trong 3–5 ngày.
- [ ] Submit.

### Sau 1.0 (gợi ý thứ tự)
1. **1.1:** dịch câu ngữ cảnh bằng Translation framework (iOS 18+), widget "từ của ngày".
2. **1.2:** iCloud sync (SwiftData + CloudKit), tô màu từ đã lưu trên trang.
3. **1.3:** xuất CSV/Anki, nhập danh sách từ (ví dụ bộ từ IELTS).
4. **2.0:** iPad tối ưu, macOS, thêm ngôn ngữ.

---

## 10. Kiểm thử

| Loại | Công cụ | Phạm vi |
|---|---|---|
| Unit test JS | Vitest + jsdom | `segment`, `lemma`, `dict`, `storage`, định vị bong bóng |
| Fixture HTML | `tests/fixtures/*.html` | Câu bị tách bởi `<a>`/`<em>`, từ có dấu nháy, từ gạch nối, trang RTL |
| Unit test Swift | XCTest / Swift Testing | FSRS, xử lý tin nhắn, model |
| UI test | XCUITest | Onboarding, ôn tập, paywall |
| Thủ công | iPhone thật (iOS 17 và 18) | Danh sách 10 trang ở giai đoạn 1, chế độ tối, cỡ chữ lớn (Dynamic Type) |
| Hiệu năng | Web Inspector, Instruments | Bong bóng < 150 ms, content script không làm chậm trang |

**Các ca biên cần kiểm tra:**
- Bôi đen nhiều đoạn, bôi đen trong iframe khác domain (không hỗ trợ, phải bỏ qua êm).
- Trang chặn chọn chữ (`user-select: none`).
- Trang SPA đổi nội dung mà không tải lại.
- Từ không có trong từ điển → bong bóng báo "Chưa có nghĩa" nhưng vẫn cho lưu và tự nhập nghĩa.
- Native không phản hồi → vẫn lưu vào `pendingSaves`.
- Hai lần lưu cùng một từ từ hai trang khác nhau.

---

## 11. Thu phí

| Tính năng | Miễn phí | Pro |
|---|---|---|
| Tra từ trong Safari | ✅ Không giới hạn | ✅ |
| Lưu từ | Tối đa 50 từ | Không giới hạn |
| Ôn tập | 20 thẻ/ngày | Không giới hạn |
| Thông báo nhắc ôn | ✅ | ✅ |
| Đảo chiều thẻ (nghĩa → từ) | — | ✅ |
| Dịch cả câu (1.1) | — | ✅ |
| Widget (1.1) | — | ✅ |
| iCloud sync (1.2) | — | ✅ |
| Xuất Anki/CSV (1.3) | — | ✅ |

**Giá đề xuất (thị trường Mỹ, App Store tự quy đổi):**
- `pro.monthly`: 2,99 USD
- `pro.yearly`: 19,99 USD, kèm dùng thử 7 ngày
- `pro.lifetime`: 39,99 USD

Xem xét giá riêng cho thị trường Việt Nam sau khi có số liệu chuyển đổi.

Paywall hiện khi: lưu từ thứ 51, ôn hết 20 thẻ, bấm vào tính năng Pro. Không hiện ngay khi mở app lần đầu.

---

## 12. Quyền riêng tư và App Store

### Quyền riêng tư
- Không server, không analytics, không tài khoản.
- Privacy label mục tiêu: **Data Not Collected**.
- Extension chỉ đọc vùng chữ người dùng chọn và câu chứa nó. Không gửi nội dung trang đi đâu.
- `host_permissions: <all_urls>` là bắt buộc để tra từ trên mọi trang. Mô tả trên App Store và onboarding phải giải thích rõ lý do.

### Kiểm tra theo App Store Review Guidelines
- [ ] **2.1:** app hoàn chỉnh, không có nút hay màn hình trống.
- [ ] **2.5.2:** không tải code thực thi từ xa. Từ điển là dữ liệu đóng gói sẵn.
- [ ] **3.1.1:** mọi tính năng Pro mở khoá qua In-App Purchase.
- [ ] **3.1.2:** thuê bao có mô tả rõ quyền lợi, giá, chu kỳ, link điều khoản và chính sách.
- [ ] **4.2:** app chính có giá trị riêng (ôn tập), không chỉ là vỏ bọc cho extension.
- [ ] **5.1.1:** có link chính sách quyền riêng tư trong app và trên App Store Connect.
- [ ] Ghi chú cho người duyệt: các bước bật extension và một trang mẫu để thử.
- [ ] Ghi nguồn và giấy phép từ điển trong app.

---

## 13. Ra mắt và marketing

### Trước ra mắt
- Trang giới thiệu một trang (GitHub Pages hoặc domain riêng): video 15 giây quay màn hình bôi đen → lưu → ôn.
- Thu email hoặc danh sách TestFlight từ các nhóm học IELTS.

### Ngày ra mắt
- Bài đăng kể chuyện "làm app trong 4 tuần" trên các nhóm Facebook học tiếng Anh/IELTS, kèm video.
- Reddit: r/iosapps, r/languagelearning, r/EnglishLearning (đọc kỹ luật của từng subreddit về tự quảng cáo).
- Tặng promo code Pro cho 20–50 người đầu tiên để đổi lấy đánh giá.

### Sau ra mắt
- Mỗi tuần một bài ngắn: mẹo học từ vựng từ báo tiếng Anh, chụp màn hình trong app.
- Hỏi đánh giá bằng `SKStoreReviewController` sau buổi ôn thứ 5 thành công (không hỏi khi người dùng vừa gặp lỗi).

---

## 14. Rủi ro và cách xử lý

| Rủi ro | Khả năng | Ảnh hưởng | Cách xử lý |
|---|---|---|---|
| Dữ liệu từ điển tiếng Việt mở không đủ tốt | Trung bình | Cao | Đánh giá ngay ở giai đoạn 0. Dự phòng: ra mắt Anh–Anh trước. Cho người dùng tự sửa nghĩa |
| Vi phạm giấy phép dữ liệu | Thấp | Cao | Ghi rõ nguồn trong `tools/dict-build/README.md` và trong app. Chỉ dùng nguồn có giấy phép cho phép dùng thương mại |
| Bôi đen trên iOS xung đột với menu hệ thống | Cao | Trung bình | Bong bóng tránh vùng menu. Hỗ trợ chạm đúp làm phương án thay thế |
| Người dùng không bật được extension | Cao | Cao | Onboarding có ảnh từng bước cho iOS 17/18, phát hiện trạng thái bằng `PING`, nhắc lại sau 24 giờ |
| Service worker bị tắt, mất cache từ điển | Cao | Thấp | Tải lại shard khi cần. Giữ shard nhỏ |
| Lệch dữ liệu giữa cache JS và SwiftData | Trung bình | Thấp | SwiftData là nguồn sự thật, đồng bộ qua `GET_STATE` |
| Bị từ chối vì 4.2 (app quá mỏng) | Thấp | Trung bình | App chính có ôn tập, thống kê, quản lý từ đầy đủ |
| Cạnh tranh từ app lớn | Trung bình | Trung bình | Tập trung vào người Việt học IELTS và trải nghiệm ngay trong Safari |
| Không có Mac | — | Chặn từ giai đoạn 2 | Làm giai đoạn 0–1 trước. Cân nhắc mượn hoặc thuê Mac (Mac mini cũ, dịch vụ Mac trên cloud) |

---

## 15. Chỉ số đo lường

Không dùng analytics, nên đo bằng dữ liệu App Store Connect và phản hồi trực tiếp.

| Chỉ số | Nguồn | Mục tiêu 30 ngày đầu |
|---|---|---|
| Lượt tải | App Store Connect | 1.000 |
| Tỉ lệ chuyển đổi trang App Store | App Store Connect | > 30% |
| Tỉ lệ mua Pro | App Store Connect | 2–5% lượt tải |
| Giữ chân ngày 7 | App Store Connect (người dùng đồng ý chia sẻ) | > 20% |
| Đánh giá trung bình | App Store | ≥ 4,5 |
| Thời gian từ cài đặt tới lưu từ đầu tiên | Test thủ công với người dùng TestFlight | < 2 phút |

---

## 16. Câu hỏi còn mở

- [ ] Có Mac để làm từ giai đoạn 2 không? Nếu chưa, kế hoạch mượn/thuê thế nào?
- [x] Chốt nguồn từ điển: Wiktionary tiếng Việt + Wiktionary tiếng Anh + CMUdict (xem [docs/dictionary-evaluation.md](docs/dictionary-evaluation.md)).
- [ ] Xác nhận pháp lý cho dữ liệu gốc FVDP khi dùng thương mại theo CC BY-SA.
- [ ] Tên chính thức: giữ "VocabCatcher" hay đổi tên dễ tìm hơn trên App Store (ví dụ có chữ "IELTS" hoặc "Vocabulary")?
- [ ] Hỗ trợ iPad ngay từ 1.0 hay để sau?
- [ ] Bản miễn phí giới hạn 50 từ có quá chặt hay quá lỏng? Kiểm chứng bằng TestFlight.
- [ ] Có làm bản Chrome desktop song song không, khi phần JS đã dùng chung được?

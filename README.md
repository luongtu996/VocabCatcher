# VocabCatcher

Bắt từ vựng tiếng Anh ngay khi đọc web, lưu kèm câu gốc, ôn lại bằng flashcard lặp lại ngắt quãng (FSRS).

- Bôi đen một từ trên trang → bong bóng hiện nghĩa Anh–Việt, phiên âm IPA, nút phát âm và nút **Lưu**.
- Bôi đen cả câu hoặc cả đoạn → danh sách các từ đáng học trong đoạn kèm nghĩa ngắn. Mỗi từ lưu kèm đúng câu chứa nó. Có nút dịch cả đoạn bằng bộ dịch offline của Chrome.
- Từ dạng biến thể được đưa về từ gốc (`went` → go, `geese` → goose). Với từ có nghĩa riêng như `running`, bong bóng có thêm nút chuyển sang `run`.
- Ôn hằng ngày: mặt trước là câu gốc có chỗ trống, mặt sau là nghĩa, phiên âm và nguồn.
- Chạy hoàn toàn trên máy: không server, không tài khoản, không quảng cáo, không analytics ([chính sách](docs/privacy.md)).

## Trạng thái

| Phần | Trạng thái | Đã kiểm tra |
|---|---|---|
| Từ điển offline ([`tools/dict-build`](tools/dict-build/README.md)) | ✅ 17.540 mục, phủ 82,3% top 30k từ, 0,86 MB nén | 21 test Python |
| Extension ([`extension/`](extension)) cho Chrome và Safari | ✅ Bong bóng tra từ, lưu, popup, trang ôn tập và danh sách từ (dùng trên Chrome) | 22 unit test + 23 bước e2e trên Chromium thật, chạy cả bản gốc và bản đóng gói cho Chrome Web Store |
| Lõi Swift ([`ios/Core`](ios/Core)): FSRS, giao thức, lịch ôn | ✅ | 20 test `swift test` trên Linux. FSRS khớp từng bước với bản JS |
| App iOS ([`ios/`](ios/README.md)): SwiftUI, SwiftData, StoreKit 2, Safari handler | ⚠️ Đã viết đủ, **chưa build bằng Xcode** (chỉ có Linux) | Cú pháp Swift đã kiểm tra. Cần build và chạy trên Mac |

Kế hoạch tổng thể: [PLAN.md](PLAN.md). Giao thức extension ↔ app: [docs/protocol.md](docs/protocol.md). Đánh giá từ điển: [docs/dictionary-evaluation.md](docs/dictionary-evaluation.md).

## Cài trên Chrome (không cần Mac)

Hướng dẫn đầy đủ: [docs/install-chrome.md](docs/install-chrome.md). Đưa lên Chrome Web Store: [docs/chrome-web-store.md](docs/chrome-web-store.md). Tóm tắt:

1. Mở `chrome://extensions`, bật **Developer mode**.
2. Bấm **Load unpacked**, chọn thư mục `extension/`.
3. Mở một bài báo tiếng Anh, bôi đen một từ hoặc cả đoạn.
4. Bấm icon VocabCatcher trên thanh công cụ để xem thống kê, mở **Ôn tập** hoặc **Từ của tôi**.

Trên Chrome, từ đã lưu nằm trong `chrome.storage.local` của extension. Trên Safari iOS, từ được lưu vào app.

## Chạy trên iPhone (cần Mac + Xcode)

Xem [ios/README.md](ios/README.md). Tóm tắt:

```bash
brew install xcodegen
```

```bash
cd ios && xcodegen generate && open VocabCatcher.xcodeproj
```

Trước khi build, sửa `APP_BUNDLE_ID`, `APP_GROUP_ID` và `DEVELOPMENT_TEAM` ở đầu `ios/project.yml`. Sau khi cài app lên máy, bật extension: Safari → menu trang → **Manage Extensions** → VocabCatcher (iOS 18), hoặc Settings → Safari → Extensions (iOS 17).

## Kiểm thử

```bash
npm install
```

```bash
npm test
```

```bash
npm run test:e2e
```

```bash
npm run test:e2e:chrome
```

```bash
python3 -I -m unittest discover -s tools/dict-build -p 'test_*.py'
```

```bash
cd ios/Core && swift test
```

`npm run test:e2e` cần Chromium của Playwright (`npx playwright-core install chromium`). Ảnh chụp màn hình được lưu ở `tests/e2e/screenshots/`. CI chạy toàn bộ các bước trên qua GitHub Actions ([.github/workflows/ci.yml](.github/workflows/ci.yml)).

## Cấu trúc

| Thư mục | Nội dung |
|---|---|
| `extension/` | WebExtension Manifest V3 dùng chung Chrome và Safari: `src/lib` (tách từ, đưa về từ gốc, tra từ điển, FSRS, lưu trữ, cầu nối native), `src/content` (bắt từ, bong bóng), `src/background`, `src/popup`, `src/pages` (ôn tập, danh sách từ), `dict/` (từ điển đã dựng), `_locales/` (en, vi) |
| `ios/` | App SwiftUI, Safari handler, lõi Swift `VocabCore`, spec XcodeGen |
| `tools/dict-build/` | Dựng và đánh giá từ điển từ Wiktionary, CMUdict, wordfreq |
| `tests/` | Unit test JS, e2e Playwright, dữ liệu mẫu FSRS dùng chung JS/Swift, script render icon |
| `design/` | Icon gốc (SVG), icon app 1024 px, ảnh cho Chrome Web Store (`store/`) |
| `docs/` | Hướng dẫn cài, đưa lên Chrome Web Store, giao thức, chính sách quyền riêng tư, đánh giá từ điển |

## Đóng gói cho Chrome Web Store

```bash
npm run package
```

Tạo `dist/VocabCatcher-chrome-<phiên bản>.zip` (đã bỏ quyền `nativeMessaging` chỉ dùng cho Safari). Ảnh cho trang Store nằm ở `design/store/`, chụp lại bằng `npm run store:assets`. Các bước và nội dung điền sẵn: [docs/chrome-web-store.md](docs/chrome-web-store.md).

## Giấy phép

Mã nguồn theo giấy phép **MIT** ([LICENSE](LICENSE)). Dữ liệu từ điển trong `extension/dict/` theo **CC BY-SA 4.0** (xem [ATTRIBUTION.md](extension/dict/ATTRIBUTION.md)). Nguồn gốc FVDP của phần lớn nghĩa Anh–Việt cần xác nhận pháp lý trước khi bán bản Pro (xem [đánh giá](docs/dictionary-evaluation.md#4-giấy-phép-điểm-cần-xác-nhận)).

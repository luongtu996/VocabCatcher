# Đưa VocabCatcher lên Chrome Web Store

Tài liệu này có hai phần: các bước bạn tự làm trên trang quản trị của Google, và nội dung soạn sẵn để copy vào từng ô.
Các yêu cầu của Store (kích thước ảnh, số ký tự…) có thể thay đổi; nếu trang quản trị báo khác thì làm theo trang quản trị.

## 1. Chuẩn bị file

```bash
npm run package
```

Lệnh này tạo:

- `dist/VocabCatcher-chrome-<phiên bản>.zip`: file để tải lên Store. Bản này đã bỏ quyền `nativeMessaging` (chỉ dùng cho Safari).
- `dist/chrome/`: cùng nội dung nhưng chưa nén. Nạp thử bằng **Load unpacked** trước khi tải lên.

Ảnh cho trang Store nằm sẵn trong [`design/store/`](../design/store). Muốn chụp lại sau khi đổi giao diện thì chạy:

```bash
npm run store:assets
```

| File | Dùng cho |
|---|---|
| `screenshot-1.png` … `screenshot-5.png` (1280×800) | Screenshots |
| `promo-small.png` (440×280) | Small promo tile |
| `extension/icons/icon-128.png` | Store icon (128×128) |

## 2. Các bước trên trang quản trị

1. Vào https://chrome.google.com/webstore/devconsole, đăng nhập tài khoản Google, trả phí đăng ký **5 USD (một lần)**.
   Tài khoản phải bật xác minh 2 bước.
2. Bấm **New item** → tải file zip lên.
3. Tab **Store listing**: điền theo mục 3 bên dưới, tải icon và ảnh.
4. Tab **Privacy practices**: điền theo mục 4.
5. Tab **Distribution**: chọn **Free**, hiển thị **Public**, khu vực **All regions** (nên dùng: người Việt ở nước ngoài cũng cài được; trang Store viết tiếng Việt đã đủ nhắm tới người Việt).
6. Bấm **Submit for review**. Thường mất vài ngày. Extension chạy trên mọi trang web có thể bị duyệt kỹ và lâu hơn.
7. Lần cập nhật sau: tăng `version` trong `extension/manifest.json` → `npm run package` → tab **Package** → **Upload new package** → gửi duyệt lại.

## 3. Store listing

Tên và mô tả ngắn lấy tự động từ `_locales` (tiếng Anh mặc định, tiếng Việt cho người dùng Chrome tiếng Việt).
Mô tả chi tiết thì dán vào trang quản trị cho từng ngôn ngữ.

**Category:** Education · **Language:** Tiếng Việt (thêm English để người duyệt đọc được)

| Ô | Giá trị |
|---|---|
| Homepage URL | `https://github.com/luongtu996/VocabCatcher` |
| Support URL | `https://github.com/luongtu996/VocabCatcher/issues` |
| Official URL | Để trống (chưa có tên miền đã xác minh) |
| Mature content | No |

### Mô tả chi tiết (tiếng Việt)

```
VocabCatcher giúp bạn học từ vựng tiếng Anh ngay trong lúc đọc báo, đọc tài liệu trên web.

• Bôi đen một từ: thấy ngay nghĩa tiếng Việt, phiên âm IPA và nghe phát âm, không phải mở tab mới.
• Bôi đen cả đoạn: VocabCatcher lọc ra những từ đáng học kèm nghĩa ngắn, ẩn bớt các từ quá quen thuộc.
• Lưu từ kèm đúng câu bạn đã đọc, để nhớ từ theo ngữ cảnh chứ không học vẹt.
• Ôn tập bằng flashcard: mặt trước là chính câu gốc với từ bị che. Lịch ôn FSRS tự tính khi nào cần ôn lại từng từ.
• Tự nhận ra dạng biến thể: went → go, geese → goose, studies → study.
• Dịch cả đoạn sang tiếng Việt bằng bộ dịch offline có sẵn của Chrome (Chrome 138 trở lên, nếu máy hỗ trợ).
• Kho từ của bạn: tìm kiếm, ghi chú, xem lại câu gốc và trang nguồn, xuất CSV sang Excel, Google Sheets hay Anki.

Phù hợp cho người đang luyện IELTS, TOEIC hoặc đọc tài liệu chuyên ngành bằng tiếng Anh.

Miễn phí, không cần tài khoản, không quảng cáo.
Từ điển Anh–Việt hơn 17.000 mục được đóng gói sẵn, tra từ không cần mạng.
Không thu thập dữ liệu: từ bạn lưu chỉ nằm trong trình duyệt của bạn.

Có thể tắt VocabCatcher riêng cho từng trang, hoặc chuyển sang tra bằng nhấp đúp.

Mã nguồn mở (MIT): https://github.com/luongtu996/VocabCatcher
Dữ liệu từ điển theo giấy phép CC BY-SA 4.0, nguồn: Wiktionary, CMU Pronouncing Dictionary, wordfreq.
```

### Detailed description (English)

```
VocabCatcher helps Vietnamese speakers learn English vocabulary while they read on the web.

• Select a word: see its Vietnamese meaning, IPA pronunciation and hear it spoken, right on the page.
• Select a whole paragraph: get a list of the words worth learning, with short meanings. Very common words are hidden.
• Save words together with the sentence you found them in, so you remember them in context.
• Review with flashcards built from your own sentences. FSRS spaced repetition schedules each word for you.
• Recognises word forms: went → go, geese → goose, studies → study.
• Translate a paragraph into Vietnamese with Chrome's built-in on-device translator (Chrome 138+, where supported).
• Your word list: search, notes, original sentences and source pages, CSV export for Excel, Google Sheets or Anki.

Free, no account, no ads.
A bundled English–Vietnamese dictionary with over 17,000 entries works offline.
No data collection: saved words stay in your browser.

Open source (MIT): https://github.com/luongtu996/VocabCatcher
Dictionary data CC BY-SA 4.0, from Wiktionary, the CMU Pronouncing Dictionary and wordfreq.
```

## 4. Privacy practices

**Single purpose description**

```
Look up English words on web pages in an English–Vietnamese dictionary, save them with the sentence they appeared in, and review them with flashcards.
```

**Permission justification**

| Ô trên trang quản trị | Nội dung |
|---|---|
| `storage` | `Stores the user's saved words, their example sentences, review schedule and settings locally in the browser. Nothing is sent to a server.` |
| Host permission (`<all_urls>`) | `The extension shows a dictionary popup when the user selects a word on any web page, so its content script must run on all sites the user reads. It only reads the selected text and its sentence, only after the user selects it, and never sends page content anywhere. Host access is also needed to show the current site's name in the popup so the user can turn lookups off for that site.` |

**Are you using remote code?** → **No, I am not using remote code.**
(Toàn bộ code và từ điển nằm trong gói; extension không tải script từ bên ngoài.)

**Data usage** → không tích ô nào trong danh sách loại dữ liệu (không thu thập dữ liệu người dùng).
Tích cả ba cam kết:

- I do not sell or transfer user data to third parties, outside of the approved use cases
- I do not use or transfer user data for purposes that are unrelated to my item's single purpose
- I do not use or transfer user data to determine creditworthiness or for lending purposes

**Privacy policy URL**

```
https://github.com/luongtu996/VocabCatcher/blob/main/docs/privacy.md
```

Repo đã để **public** nên link này mở được với người duyệt.

## 5. Tài khoản và hướng dẫn cho người duyệt

**Account:** Publisher display name `GTK Labs` · chọn **non-trader** (miễn phí, không kiếm tiền; bắt đầu thu tiền thì đổi sang trader) · xác minh contact email.
Tài khoản mới chỉ được phát hành 2 extension.

**Test instructions** (nếu trang quản trị có tab này):

```
No account or login is needed.
1. Open any English article, for example https://en.wikipedia.org/wiki/Climate_change
2. Select a single word such as "vulnerable": a popup shows its Vietnamese meaning, IPA pronunciation, a speaker button and a Save button.
3. Select a whole paragraph: a list of the less common words in it appears with short meanings. Click the star next to a word to save it.
4. Click the VocabCatcher toolbar icon: it shows statistics, a switch to turn lookups off on the current site, and buttons for Review and My words.
5. Review opens flashcards of the saved words, using the sentence each word was saved from.
All data stays in chrome.storage.local. The extension makes no network requests to any server.
```

## 6. Trước khi bấm gửi duyệt

- [ ] Nạp `dist/chrome/` bằng Load unpacked, thử tra một từ, tra một đoạn, lưu, ôn tập, mở trang Giới thiệu.
- [ ] Thử nút **Dịch sang tiếng Việt** trên Chrome thật (chưa kiểm tra được trên máy phát triển).
- [x] Repo GitHub để public (chính sách quyền riêng tư, mã nguồn và dữ liệu từ điển cần truy cập được).
- [ ] Số phiên bản trong `manifest.json` lớn hơn bản đã gửi trước đó.

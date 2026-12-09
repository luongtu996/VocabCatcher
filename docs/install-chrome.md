# Cài VocabCatcher trên Chrome (máy tính)

Hướng dẫn này dành cho bản đang phát triển, cài trực tiếp từ mã nguồn ("Load unpacked"). Chưa cần Chrome Web Store.

Chạy được trên Chrome, Edge, Brave và Cốc Cốc trên Windows, macOS và Linux. Bản chạy thử tự động mới chỉ kiểm tra trên Chromium. Chrome trên điện thoại không hỗ trợ extension.

## 1. Lấy mã nguồn

Chọn một trong hai cách.

**Cách A – dùng bản có sẵn trong WSL** (máy đang phát triển): không cần làm gì thêm. Thư mục extension nằm ở

```
\\wsl.localhost\Ubuntu\home\luongtu996\mysource\VocabCatcher\extension
```

**Cách B – tải về máy khác:**

```bash
git clone https://github.com/luongtu996/VocabCatcher.git
```

Hoặc trên trang GitHub của repo bấm **Code → Download ZIP** rồi giải nén. Thứ cần dùng là thư mục `extension` bên trong.

## 2. Nạp vào Chrome

1. Mở Chrome, gõ `chrome://extensions` vào thanh địa chỉ.
2. Bật **Developer mode** (Chế độ dành cho nhà phát triển) ở góc trên bên phải.
3. Bấm **Load unpacked** (Tải tiện ích đã giải nén).
4. Chọn thư mục `extension`, **không** chọn thư mục gốc `VocabCatcher`.
   - Với cách A: dán đường dẫn `\\wsl.localhost\...` ở trên vào ô địa chỉ của hộp chọn thư mục rồi bấm **Select Folder**.
5. Thẻ **VocabCatcher** hiện ra trong danh sách là xong.
6. Ghim icon: bấm biểu tượng mảnh ghép 🧩 cạnh thanh địa chỉ → bấm ghim 📌 cạnh VocabCatcher.

Trên Edge địa chỉ là `edge://extensions`, trên Cốc Cốc là `coccoc://extensions`, các bước còn lại giống hệt.

> Những tab đã mở **trước khi** cài cần tải lại (F5) thì mới tra từ được.

## 3. Dùng thử

Mở một bài báo tiếng Anh bất kỳ (BBC, The Guardian, VnExpress International…).

**Tra một từ:** bôi đen một từ → bong bóng hiện phiên âm, nghĩa tiếng Việt, nút 🔊 phát âm và nút **Lưu**.
- Từ biến thể được đưa về từ gốc: `went` → go, `geese` → goose.
- Từ như `running` có nghĩa riêng, bong bóng có thêm nút chuyển sang `run`.
- Từ được lưu kèm **câu gốc** chứa nó, để ôn lại theo ngữ cảnh.

**Tra cả đoạn:** bôi đen một câu hoặc một đoạn → bong bóng liệt kê các từ đáng học trong đoạn kèm nghĩa ngắn.
- Từ quá thông dụng (khoảng 2.000 từ phổ biến nhất) được ẩn, bấm **Hiện … từ thông dụng** để xem.
- Bấm ☆ để lưu ngay. Mỗi từ được lưu kèm đúng câu chứa nó, không phải cả đoạn.
- Bấm vào từ để xem chi tiết, bấm **‹** để quay lại danh sách. Từ đã lưu có dấu ★.
- **Dịch sang tiếng Việt:** dịch cả đoạn bằng bộ dịch offline có sẵn của Chrome (Chrome 138 trở lên). Lần đầu Chrome tải gói dịch Anh–Việt nên hơi lâu, các lần sau dịch ngay, không gửi chữ lên mạng. Trình duyệt không hỗ trợ thì nút này không hiện.

**Đóng bong bóng:** phím Esc, bấm ra ngoài hoặc cuộn trang.

**Popup** (bấm icon VocabCatcher):
- Số từ đã lưu, số từ cần ôn hôm nay, số ngày học liên tiếp.
- Tắt tra từ riêng cho trang đang mở.
- Đổi cách tra: **bôi đen** (mặc định) hoặc **nhấp đúp**. Ở chế độ nhấp đúp thì không có tra cả đoạn.
- Nút **Ôn tập** và **Từ của tôi**.

**Ôn tập:** mặt trước là câu gốc với từ bị che. Đoán từ bị che rồi bấm **Xem đáp án** (phím Space), rồi tự chấm:

| Phím | Nút | Khi nào |
|---|---|---|
| 1 | Lại | Không nhớ ra |
| 2 | Khó | Nhớ nhưng rất chật vật |
| 3 | Được | Nhớ ra bình thường |
| 4 | Dễ | Nhớ ngay lập tức |

Mỗi nút hiện luôn khi nào từ đó quay lại. Lịch ôn dùng thuật toán FSRS: từ càng nhớ chắc càng lâu mới phải ôn lại.

**Từ của tôi:** tìm kiếm, xem các câu gốc và trang nguồn, ghi chú, xoá từ, **Xuất CSV** (mở được bằng Excel, Google Sheets hoặc nhập vào Anki).

## 4. Cập nhật lên bản mới

1. Lấy code mới: `git pull` (cách B), còn cách A thì code đã tự cập nhật trong WSL.
2. Vào `chrome://extensions`, bấm nút tải lại ↻ trên thẻ VocabCatcher.
3. Tải lại (F5) các trang đang đọc.

Từ đã lưu **không mất** khi tải lại hay cập nhật.

## 5. Dữ liệu và sao lưu

- Mọi thứ nằm trên máy bạn, trong bộ nhớ riêng của extension. Không có tài khoản, không gửi đi đâu ([chính sách quyền riêng tư](privacy.md)).
- **Gỡ extension là mất hết từ đã lưu.** Trước khi gỡ, hoặc trước khi nạp lại từ một thư mục khác, hãy vào **Từ của tôi → Xuất CSV** để sao lưu.
- Bản Chrome chưa đồng bộ giữa các máy.

## 6. Gặp lỗi

| Hiện tượng | Cách xử lý |
|---|---|
| Bôi đen mà không hiện gì | Tải lại trang (F5). Kiểm tra popup xem trang này có bị tắt không và cách tra có đang là "bôi đen" không |
| Không chạy trên một số trang | Chrome không cho extension chạy trên `chrome://…`, Chrome Web Store, trình xem PDF có sẵn và trang Google Docs. Bôi đen trong ô nhập liệu cũng bị bỏ qua (có chủ đích) |
| Không chọn được thư mục `\\wsl.localhost\…` | Mở terminal Ubuntu một lần để khởi động WSL rồi thử lại. Hoặc thử `\\wsl$\Ubuntu\…`. Hoặc chép thư mục `extension` sang ổ C rồi nạp từ đó |
| Báo "Manifest file is missing" | Đang chọn nhầm thư mục gốc `VocabCatcher`. Hãy chọn thư mục con `extension` |
| Mỗi lần mở Chrome hiện cảnh báo "Disable developer mode extensions" | Bình thường với extension cài từ mã nguồn. Bấm đóng, extension vẫn chạy |
| Nút "Dịch sang tiếng Việt" báo lỗi | Cần Chrome 138 trở lên và có mạng ở lần đầu để tải gói dịch. Thử lại sau vài phút |
| Lỗi khác | Ở `chrome://extensions`, bấm **Errors** trên thẻ VocabCatcher, chụp màn hình gửi người phát triển |

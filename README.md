# VocabCatcher

Bắt từ vựng tiếng Anh ngay khi đọc web trên Safari (iPhone/iPad), lưu kèm câu ngữ cảnh, ôn lại bằng flashcard lặp lại ngắt quãng (FSRS).

- Bôi đen hoặc chạm đúp vào từ → bong bóng hiện nghĩa Anh–Việt, phiên âm, phát âm.
- Lưu từ kèm câu gốc và nguồn.
- Ôn hằng ngày trong app, có thông báo nhắc.
- Chạy hoàn toàn trên máy: không server, không tài khoản, không quảng cáo.

## Trạng thái

Đang lập kế hoạch. Xem [PLAN.md](PLAN.md) để biết kiến trúc, lộ trình và đầu việc chi tiết.

## Cấu trúc (dự kiến)

| Thư mục | Nội dung |
|---|---|
| `extension/` | WebExtension (Manifest V3) dùng chung cho Chrome và Safari |
| `tools/dict-build/` | Script dựng từ điển offline từ nguồn mở |
| `tests/` | Unit test JS và trang HTML mẫu |
| `ios/` | Project Xcode: app SwiftUI + Safari Web Extension |
| `docs/` | Tài liệu App Store, quyền riêng tư |

## Phát triển

Giai đoạn 1 (extension) làm được trên Linux bằng Chrome:

1. Mở `chrome://extensions`, bật **Developer mode**.
2. Bấm **Load unpacked**, chọn thư mục `extension/`.

Từ giai đoạn 2 cần Mac có Xcode để chuyển sang Safari iOS.

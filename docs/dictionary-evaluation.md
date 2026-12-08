# Đánh giá nguồn từ điển Anh–Việt

_Ngày đánh giá: 2026-12-08. Script: [`tools/dict-build/evaluate.py`](../tools/dict-build/evaluate.py). Cách chạy lại: xem [`tools/dict-build/README.md`](../tools/dict-build/README.md)._

> Tài liệu này không phải ý kiến pháp lý. Phần giấy phép cần được người có chuyên môn xem lại trước khi phát hành bản thương mại.

## Kết luận nhanh

| | |
|---|---|
| **Nguồn chính** | Wiktionary tiếng Việt (phần lớn nhập từ từ điển Anh–Việt của Hồ Ngọc Đức, FVDP) |
| **Độ phủ** | 97,4% top 2.000 từ, 87,9% top 10.000, **80,3% top 30.000** (gồm cả tên riêng nên con số thực tế cho từ thông thường còn cao hơn) |
| **Bổ sung** | Bản dịch tiếng Việt trong Wiktionary tiếng Anh: tăng lên 82,2%. CMUdict cho phát âm: 94,6% |
| **Kích thước** | Khoảng 21.000 mục, 2,4 MB JSON, **0,74 MB gzip**. Vừa vặn để đóng gói trong extension |
| **Chất lượng** | Tốt cho từ học thuật/IELTS (44/45 từ mẫu có nghĩa). Điểm yếu: nghĩa cũ được xếp trước, thiếu nghĩa hiện đại, vài từ rất thông dụng bị lỗi định dạng |
| **Rủi ro lớn nhất** | **Giấy phép.** Dữ liệu gốc là GPL kèm điều khoản "phi thương mại". Wiktionary được tác giả cho phép dùng GFDL rồi chuyển sang CC BY-SA. Chuỗi này cần được xác nhận trước khi bán bản Pro |
| **Quyết định đề xuất** | Dùng Wiktionary tiếng Việt làm nguồn chính, ghép thêm Wiktionary tiếng Anh và CMUdict. Đăng bộ dữ liệu đã dựng công khai theo CC BY-SA 4.0. Song song, hỏi ý kiến pháp lý và chuẩn bị phương án dự phòng không dùng FVDP |

## 1. Các nguồn đã xem xét

| Nguồn | Nội dung | Giấy phép | Đánh giá |
|---|---|---|---|
| **Wiktionary tiếng Việt** (bản trích xuất của kaikki.org, dump 2026-10-02) | 119.032 mục từ tiếng Anh có nghĩa tiếng Việt, có ví dụ và cụm từ | CC BY-SA 4.0 / GFDL (của Wikimedia). Nội dung gốc từ FVDP, xem mục 4 | ✅ Nguồn chính |
| **Wiktionary tiếng Anh**, bảng dịch sang tiếng Việt (dump 2026-10-01) | 16.737 từ tiếng Anh có bản dịch tiếng Việt, thường chỉ 1–3 từ | CC BY-SA 4.0 / GFDL, do cộng đồng viết | ✅ Bổ sung |
| **CMUdict** | Phát âm (ARPAbet) cho khoảng 134.000 từ | Kiểu BSD, cho phép dùng thương mại | ✅ Dùng cho phiên âm |
| **wordfreq** | Tần suất từ tiếng Anh (web, tin tức, sách, phụ đề...) | Code Apache 2.0, dữ liệu CC BY-SA 4.0 | ✅ Dùng để chọn từ và xếp độ khó |
| **FVDP bản gốc** (AnhViet.zip của Hồ Ngọc Đức) | Khoảng 109.000 mục | GPL, kèm câu "personal, non-commercial use" | ❌ Không dùng trực tiếp. Mâu thuẫn giấy phép, GPL khó dùng trên App Store |
| **Các bộ dữ liệu trên GitHub/Hugging Face** (ví dụ `npvinHnivqn/VietEngDictionary`, AFL-3.0) | Danh sách Anh–Việt | Ghi giấy phép mở nhưng không rõ nguồn gốc dữ liệu | ❌ Rủi ro "rửa giấy phép": nhiều bộ được cào từ từ điển có bản quyền |
| **Translation framework của Apple** | Dịch offline trên máy | Theo điều khoản của Apple | ⚠️ Chỉ dùng lúc chạy trong app chính (dịch câu). Không dùng để tạo bộ từ điển |
| **Tự sinh bằng LLM** | Nghĩa tiếng Việt cho từ còn thiếu, sắp xếp lại nghĩa | Nội dung do mình tạo | ⚠️ Phương án dự phòng và bổ sung. Cần kiểm tra chất lượng bằng mẫu |

## 2. Độ phủ

Đo trên **30.000 từ tiếng Anh thông dụng nhất** theo wordfreq. "Lemma" nghĩa là không có mục riêng nhưng đưa về từ gốc thì tìm được (ví dụ `rapidly` → `rapid`, `went` → `go`), dùng cùng quy tắc mà `lemma.js` sẽ dùng.

| Dải tần suất | Wiktionary tiếng Việt | Wiktionary tiếng Anh | Kết hợp |
|---|---|---|---|
| 1–2.000 | 97,4% | 89,2% | **98,7%** |
| 2.001–5.000 | 92,8% | 74,1% | **94,8%** |
| 5.001–10.000 | 87,9% | 59,8% | **89,9%** |
| 10.001–20.000 | 79,4% | 41,7% | **81,4%** |
| 20.001–30.000 | 70,1% | 29,2% | **72,0%** |
| **Tổng** | **80,3%** | 47,0% | **82,2%** |

Danh sách đo bằng phụ đề phim (OpenSubtitles) cho kết quả thấp hơn (76,5%) vì có nhiều tên nhân vật và từ lóng. Danh sách wordfreq sát với văn bản người dùng sẽ đọc (báo, blog, tài liệu) hơn.

**Phần còn thiếu chủ yếu là tên riêng:** `texas, obama, mexico, richard, oklahoma, madrid, sydney...`. Đây không phải lỗi thật, vì từ điển không cần có tên riêng. Bong bóng chỉ cần hiển thị "Tên riêng / chưa có nghĩa" và vẫn cho lưu.

**Nhưng có một số từ rất thông dụng bị thiếu:** `these, which, whose, off, born, yourself, himself, new, white, single, machine, district`. Nguyên nhân: các trang này trên Wiktionary tiếng Việt được viết theo định dạng ngắn kiểu cũ (`:'''table''' – bàn: ...`), không theo mẫu mà bộ trích xuất hiểu, nên ra mục rỗng (`no-gloss`). Có thể xử lý bằng một trong các cách:
- Viết bộ đọc riêng cho định dạng ngắn này từ dump wikitext.
- Lấy nghĩa từ Wiktionary tiếng Anh.
- Soạn tay khoảng 100 từ chức năng (đại từ, giới từ, từ hạn định). Không nhiều, làm một lần là xong.

**Phát âm:** chỉ 33% mục từ đủ dữ liệu có IPA. CMUdict phủ **94,6%** top 30.000 (99,6% top 5.000). Cần chuyển ARPAbet sang IPA, có thể làm bằng một bảng ánh xạ khoảng 40 dòng.

## 3. Chất lượng nghĩa

### Mẫu 45 từ thường gặp trong IELTS

44/45 từ có nghĩa. Chỉ thiếu `podcast`. Ví dụ tốt:

| Từ | Nghĩa trong dữ liệu |
|---|---|
| mitigate | Giảm nhẹ, giảm thiểu, làm dịu bớt, làm cho đỡ |
| infrastructure | Cơ sở hạ tầng, hạ tầng cơ sở |
| unprecedented | Không hề có; chưa hề thấy, chưa từng nghe thấy; vô tiền khoáng hậu |
| fluctuate | Dao động, lên xuống, thay đổi bất thường |
| biodiversity | Tính đa dạng sinh học |

### Các vấn đề chất lượng

| Vấn đề | Ví dụ | Mức độ |
|---|---|---|
| Nghĩa cũ hoặc hiếm được xếp trước | `sustainable`: "Có thể chống đỡ được" (thiếu nghĩa "bền vững"). `sedentary`: "Ngồi". `viable`: "Có thể sống được (thai nhi...)" | **Cao.** Người học chỉ đọc nghĩa đầu tiên |
| Thiếu nghĩa hiện đại | `stakeholder`: chỉ có "người giữ tiền đặt cược" (thiếu "bên liên quan") | Cao với từ vựng học thuật và kinh doanh |
| Nghĩa sai hoặc lẫn | `rapidly`: có thêm nghĩa "Đứng, rất dốc". `implement`: nghĩa đầu bị cắt dở "Số nhiều) đồ dùng..." | Trung bình, không nhiều |
| Văn phong cũ | "tắc xi", "Pa-ri", "thuỷ" | Thấp, chấp nhận được |
| Mục chỉ ghi "dạng của X" | `bikes`: "Động từ chia ở ngôi thứ ba số ít của bike" | Thấp. Xử lý bằng cách đưa về từ gốc rồi hiện nghĩa của từ gốc |

Tóm lại: dữ liệu có từ những năm 2000, **độ phủ tốt nhưng thứ tự và độ cập nhật của nghĩa chưa tốt.** Với app học từ, việc xếp đúng nghĩa phổ biến nhất lên đầu quan trọng hơn việc có thật nhiều nghĩa.

### Cách cải thiện chất lượng (đề xuất)

1. **Xếp lại và bổ sung nghĩa cho khoảng 10.000 từ thông dụng nhất bằng LLM:** đưa nghĩa có sẵn kèm nghĩa tiếng Anh (WordNet hoặc Wiktionary tiếng Anh), yêu cầu chọn 1–3 nghĩa phổ biến nhất hiện nay, sắp xếp lại và bổ sung nghĩa còn thiếu. Kết quả được đánh dấu là đã chỉnh sửa và vẫn tuân theo CC BY-SA vì là sản phẩm phái sinh.
2. **Kiểm tra bằng mẫu:** chấm tay 200 từ ngẫu nhiên trước và sau khi chỉnh. Mục tiêu: nghĩa đầu tiên đúng nghĩa phổ biến ở ≥ 95% số từ.
3. **Cho người dùng tự sửa nghĩa** (đã có trong PLAN) và gửi góp ý lỗi.

## 4. Giấy phép: điểm cần xác nhận

Chuỗi giấy phép của nội dung FVDP trên Wiktionary tiếng Việt, theo trang [Wiktionary:Nguồn gốc/FVDP](https://vi.wiktionary.org/wiki/Wiktionary:Ngu%E1%BB%93n_g%E1%BB%91c/FVDP):

1. **FVDP gốc:** Hồ Ngọc Đức phát hành dưới **GPL**. Cùng thông báo bản quyền đó lại có câu "Permission to use, copy, modify, and redistribute ... for **personal, non-commercial use**" và "All Rights Reserved". Hai câu này mâu thuẫn với GPL, vốn cho phép dùng thương mại.
2. **Năm 2006:** cộng đồng Wiktionary xin phép và được tác giả đồng ý phát hành thêm dưới **GFDL**.
3. **Năm 2009:** Wikimedia chuyển nội dung wiki sang **CC BY-SA** theo điều khoản chuyển đổi của GFDL 1.3. Điều khoản này áp dụng cho nội dung đã có trên wiki trước ngày 1/11/2008. Phần FVDP được nhập khoảng năm 2006–2007, nên **nhiều khả năng** được bao gồm.
4. **Hiện nay:** Wiktionary ghi nội dung theo CC BY-SA 4.0 và GFDL.

**Đánh giá rủi ro: trung bình.** Dùng qua Wiktionary theo CC BY-SA là con đường hợp lý nhất. Tuy vậy:
- Câu "non-commercial" trong thông báo gốc là điểm có thể bị tranh cãi.
- Cần xác nhận phần FVDP có thực sự đủ điều kiện chuyển sang CC BY-SA (mục 3) hay chỉ dùng được theo GFDL.

**Nghĩa vụ khi dùng theo CC BY-SA 4.0:**
- **Ghi nguồn:** trong app (màn Giới thiệu) và trong repo. Ví dụ: "Dữ liệu từ điển: Wiktionary (CC BY-SA 4.0), dựa trên Dự án Từ điển tiếng Việt miễn phí của Hồ Ngọc Đức. Phát âm: CMUdict. Tần suất: wordfreq."
- **Chia sẻ tương tự:** bộ dữ liệu đã dựng (`en-vi.json` và mọi bản chỉnh sửa, kể cả phần chỉnh bằng LLM) phải phát hành theo **CC BY-SA 4.0**. Code của app không bị ảnh hưởng, vì bộ dữ liệu là một tác phẩm tách riêng.
- **Biện pháp kỹ thuật (DRM):** CC BY-SA 4.0 không cho áp biện pháp kỹ thuật hạn chế quyền của người nhận. App Store mã hoá app (FairPlay). Cách xử lý phổ biến là **công bố bộ dữ liệu ở dạng mở**, ví dụ một repo công khai riêng `VocabCatcher-dict`, để ai cũng lấy được bản không bị hạn chế.

**Không dùng:** dữ liệu FVDP tải trực tiếp (GPL + phi thương mại), và các bộ dữ liệu không rõ nguồn gốc.

**Phương án dự phòng nếu xác định không dùng được dữ liệu FVDP:**
- Wiktionary tiếng Anh (CC BY-SA, cộng đồng tự viết): 89% top 2.000 nhưng chỉ 47% top 30.000.
- Cộng thêm nghĩa tiếng Việt tự sinh bằng LLM từ nghĩa tiếng Anh, cho các từ còn thiếu trong top 20.000, kiểm tra bằng mẫu.
- Bản 1.0 có thể giới hạn ở khoảng 15.000–20.000 từ thông dụng nhất. Từ ngoài danh sách hiện nghĩa tiếng Anh, hoặc dùng Translation framework trong app chính.

## 5. Bộ dữ liệu sẽ đóng gói

| Trường | Nguồn | Độ phủ top 30k |
|---|---|---|
| Nghĩa tiếng Việt (1–3) | Wiktionary tiếng Việt → Wiktionary tiếng Anh → LLM (cho từ còn thiếu, có đánh dấu) | 82,2% trước khi bổ sung bằng LLM |
| Loại từ | Wiktionary | Theo mục từ |
| Phiên âm IPA | CMUdict (đã chuyển sang IPA), nếu thiếu thì lấy từ Wiktionary | ~95% |
| Hạng tần suất | wordfreq | 100% |
| Biến thể → từ gốc | `forms` trong Wiktionary + quy tắc trong `lemma.js` | — |

Kích thước ước tính: dưới 1 MB khi nén cho 30.000 mục. Chia shard theo chữ cái đầu như trong PLAN.

## 6. Việc tiếp theo

- [ ] Hỏi ý kiến pháp lý về chuỗi giấy phép FVDP → GFDL → CC BY-SA (mục 4). Nếu cần, gửi email cho Hồ Ngọc Đức xin xác nhận dùng thương mại theo CC BY-SA.
- [x] Viết `build.py`: ghép ba nguồn, đưa về từ gốc, chuyển ARPAbet sang IPA, xuất shard. Kết quả: 17.540 mục, phủ 82,3% top 30.000, 98% mục có IPA, 2,69 MB (0,86 MB nén).
- [x] Từ thông dụng bị trống (`table`, `new`, `which`...): lấy từ Wiktionary tiếng Anh. Các từ còn thiếu (`off`, `yourself`, `found`...) soạn tay trong `tools/dict-build/overrides.json`.
- [ ] Thử chỉnh nghĩa bằng LLM trên 200 từ, chấm tay, rồi quyết định có làm cho cả 10.000 từ hay không.
- [ ] Tạo repo công khai cho bộ dữ liệu, kèm `LICENSE` CC BY-SA 4.0 và danh sách nguồn.
- [ ] Màn Giới thiệu trong app: ghi nguồn đầy đủ.

## Nguồn tham khảo

- [kaikki.org: Wiktionary tiếng Việt, dữ liệu thô](https://kaikki.org/viwiktionary/rawdata.html)
- [kaikki.org: Wiktionary tiếng Anh, dữ liệu thô](https://kaikki.org/dictionary/rawdata.html)
- [Wiktionary tiếng Việt: Nguồn gốc/FVDP](https://vi.wiktionary.org/wiki/Wiktionary:Ngu%E1%BB%93n_g%E1%BB%91c/FVDP)
- [Hồ Ngọc Đức: hướng dẫn cài đặt và giấy phép FVDP](https://informatik.uni-leipzig.de/~duc/Dict/install.html)
- [wiktextract](https://github.com/tatuylonen/wiktextract)
- [CMUdict](https://github.com/cmusphinx/cmudict)
- [wordfreq](https://pypi.org/project/wordfreq/)
- [hermitdave/FrequencyWords](https://github.com/hermitdave/FrequencyWords)
- [Hugging Face: npvinHnivqn/VietEngDictionary](https://huggingface.co/datasets/npvinHnivqn/VietEngDictionary)

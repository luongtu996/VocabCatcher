# dict-build

Script dựng và đánh giá từ điển Anh–Việt offline cho VocabCatcher. Kết quả đánh giá: [docs/dictionary-evaluation.md](../../docs/dictionary-evaluation.md).

## Tải dữ liệu nguồn

Dữ liệu thô nằm trong `raw/` (không đưa vào git).

```bash
mkdir -p tools/dict-build/raw && cd tools/dict-build/raw
# Wiktionary tiếng Việt (~33 MB)
curl -L -o viwiktionary.jsonl.gz https://kaikki.org/viwiktionary/raw-wiktextract-data.jsonl.gz
# Wiktionary tiếng Anh: chỉ giữ mục tiếng Anh có bản dịch tiếng Việt (tải ~2,9 GB, giữ ~73 MB)
curl -L https://kaikki.org/dictionary/raw-wiktextract-data.jsonl.gz | zcat \
  | grep '"lang_code": "en"' | grep '"lang_code": "vi"' | gzip > enwiktionary-en-with-vi.jsonl.gz
# Phát âm
curl -L -o cmudict.dict https://raw.githubusercontent.com/cmusphinx/cmudict/master/cmudict.dict
# Tần suất (phụ đề phim, dùng để so sánh)
curl -L -o en_50k.txt https://raw.githubusercontent.com/hermitdave/FrequencyWords/master/content/2018/en/en_50k.txt
```

Danh sách tần suất wordfreq (cần `pip install wordfreq` trong một venv):

```bash
python -c 'from wordfreq import top_n_list; open("wordfreq_en_60k.txt","w").write("\n".join(top_n_list("en", 60000)))'
```

## Dựng từ điển

```bash
python3 -I tools/dict-build/build.py            # mặc định: phủ top 30.000 từ, ghi vào extension/dict/
python3 -I -m unittest discover -s tools/dict-build -p 'test_*.py'
```

Kết quả trong `extension/dict/`:

| File | Nội dung |
|---|---|
| `a.json` … `z.json`, `_.json` | Mục từ, chia theo chữ cái đầu |
| `forms.json` | Biến thể → từ gốc, chỉ những trường hợp quy tắc hậu tố trong `lemma.js` không tự suy ra được (`geese → goose`, `neighbors → neighbour`) |
| `meta.json` | Phiên bản, số mục, độ phủ, nguồn, giấy phép |
| `ATTRIBUTION.md` | Ghi nguồn theo CC BY-SA 4.0 |

Định dạng một mục:

```json
"resilient": {
  "r": 14758,                       // hạng tần suất (wordfreq), nhỏ = phổ biến
  "i": "rɪˈzɪljənt",                // IPA, không có dấu /…/
  "s": [["adj", ["Bật nảy; co giãn, đàn hồi", "…"]]],   // tối đa 3 loại từ × 3 nghĩa
  "o": "en"                         // chỉ có khi nguồn không phải Wiktionary tiếng Việt: "en" hoặc "ov"
}
```

Thứ tự ưu tiên nguồn: `overrides.json` → Wiktionary tiếng Việt → Wiktionary tiếng Anh. Phát âm: CMUdict (đổi ARPAbet sang IPA) → Wiktionary.

### Bổ sung từ còn thiếu

Sau mỗi lần build, `out/missing.txt` liệt kê các từ thông dụng chưa có nghĩa (kèm hạng tần suất). Phần lớn là tên riêng và chữ viết tắt, không cần thêm. Với từ thật sự cần, thêm vào [`overrides.json`](overrides.json):

```json
"lifestyle": {"s": [["n", ["Lối sống, phong cách sống"]]]},
"organisation": {"see": "organization"}
```

`{"see": …}` dùng cho cách viết khác hoặc dạng biến thể trỏ về một mục có sẵn.

## Chạy đánh giá

```bash
python3 -I tools/dict-build/evaluate.py --top 30000 --samples 40
```

Tuỳ chọn:
- `--freq en_50k.txt` dùng danh sách phụ đề thay cho wordfreq.
- `--no-en` bỏ qua Wiktionary tiếng Anh.

Kết quả số liệu ghi vào `out/metrics.json`.

## Giấy phép dữ liệu

| Nguồn | Giấy phép |
|---|---|
| Wiktionary (tiếng Việt và tiếng Anh) | CC BY-SA 4.0 / GFDL. Phần lớn nội dung Anh–Việt có nguồn gốc từ FVDP, xem mục 4 của báo cáo đánh giá |
| CMUdict | Kiểu BSD |
| wordfreq | Code Apache 2.0, dữ liệu CC BY-SA 4.0 |

Bộ từ điển dựng ra từ các nguồn này phải phát hành theo **CC BY-SA 4.0** và ghi nguồn đầy đủ.

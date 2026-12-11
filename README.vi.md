# HTML to Anything — Dán một link. Có ngay một trang web.

[English](README.md) · **Tiếng Việt**

Claude làm cho bạn một trang rất được việc: bảng chấm điểm, sổ theo dõi, danh sách cho nhóm. Nhưng trang đó chỉ nằm trong Claude. Đóng lại là mất những gì đã nhập, và không biết gửi cho ai.

**HTML to Anything biến trang đó thành một trang web thật:**

- mở được bằng một địa chỉ, như mọi trang web;
- **nhớ** những gì bạn nhập, mai mở lại vẫn còn;
- **gửi được cho bạn bè**, họ bấm vào là dùng.

Bạn chỉ cần dán link. Không phải chọn gì, không phải trả lời câu hỏi nào.

## Cách dùng

### Trên máy tính của bạn (dùng được ngay hôm nay)

**Bước 1 — chỉ làm một lần:** vào [nodejs.org](https://nodejs.org), bấm nút tải về to nhất, cài như mọi phần mềm khác.

**Bước 2:** mở cửa sổ gõ lệnh.

- Windows: bấm phím Windows, gõ `cmd`, bấm Enter.
- Mac: bấm ⌘ + Space, gõ `Terminal`, bấm Enter.

Dán dòng dưới, thay `<link>` bằng link artifact của bạn, rồi bấm Enter:

```
npx html-to-anything <link>
```

Trình duyệt tự mở trang của bạn. Xong. Muốn dùng tiếp lần sau, chạy lại đúng dòng đó.

**Gửi cho bạn bè:** thêm `--share` vào cuối dòng, rồi chép link hiện ra và gửi đi. Link dùng được khi cửa sổ lệnh còn mở.

```
npx html-to-anything <link> --share
```

### Trên web, ở `<tên>.bizcity.vn` (sắp có)

Dán link vào Claude hoặc vào bizcity.vn, nhận lại một địa chỉ như `https://bangdiem.bizcity.vn`. Địa chỉ này mở được trên điện thoại, máy tính, gửi cho ai cũng được, và không cần để máy bạn bật. Đang chuẩn bị.

## Câu hỏi thường gặp

**Link nào dùng được?**
Link artifact của Claude ở chế độ công khai (trong Claude bấm **Share → Publish** rồi chép link). Hoặc bất kỳ link nào dẫn tới một trang web một file. Hoặc file bạn đã tải về (bấm **⋯ → Download** trong Claude).

**Dữ liệu của tôi nằm ở đâu?**
Trên máy bạn, trong thư mục mang tên trang (ví dụ `bang-cham-diem-comiss`), ở cạnh chỗ bạn chạy lệnh. Muốn sao lưu thì chép cả thư mục đó.

**Bạn bè có thấy dữ liệu của tôi không?**
Không. Mặc định mỗi người có dữ liệu riêng. Muốn cả nhóm cùng xem và sửa một bộ dữ liệu, thêm `--data shared`.

**Claude sửa trang thì dữ liệu có mất không?**
Không. Chạy lại lệnh với link mới: trang mới thay trang cũ, dữ liệu giữ nguyên.

**Người lạ có mở được không?**
Mỗi link có một mã riêng ở cuối (`?k=…`). Thiếu mã, trang chỉ báo "Cần đường link đầy đủ". Chỉ người có link bạn gửi mới mở được.

**Có nên gửi dữ liệu sức khoẻ, tiền bạc qua `--share` không?**
Không nên. Link tạm đi qua một dịch vụ trung gian. Dữ liệu nhạy cảm thì dùng trên máy của bạn, hoặc chờ bản web ở bizcity.vn.

**Trang lớn dần thành phần mềm quản lý thật thì sao?**
Chạy `npx html-to-anything promote <tên-thư-mục>`. Lệnh này viết sẵn bản mô tả công việc để [Clone Everything](https://github.com/hoanganh8389/clone-everything) dựng thành phần mềm đầy đủ trên [OpenSilk](https://github.com/hoanganh8389/open-silk), có đăng nhập, phân quyền, báo cáo.

## Cho người làm kỹ thuật

| Tuỳ chọn | Việc |
| --- | --- |
| `--share` | link https tạm thời (cloudflared nếu có, không thì `ssh` tới localhost.run) |
| `--lan` | cho máy cùng Wi-Fi mở được |
| `--data personal\|shared` | `localStorage` riêng từng người xem (mặc định) hoặc dùng chung |
| `--name <tên>` | tên thư mục app |
| `--port <số>` | cổng bắt đầu thử (mặc định 4321) |
| `--no-open` | không tự mở trình duyệt |
| `--lang en\|vi` | ngôn ngữ thông báo (mặc định theo máy) |
| `export <thư-mục>` | xuất toàn bộ dữ liệu ra `export.json` |
| `promote <thư-mục>` | soạn `business-doc.md` cho Clone Everything (chỉ tên và cấu trúc, không chép giá trị) |

- Nhận: link claude.ai công khai, link bất kỳ tới một trang `.html` hoặc file `.jsx`, file `.html` / `.jsx` / `.tsx`, thư mục app đã tạo trước đó.
- Artifact không bị sửa. Một shim được chèn ngay sau `<head>`, đưa `localStorage` và `window.storage` của Claude (riêng / chung) về máy chủ. Mọi dữ liệu nằm trong `data.db`, là SQLite có sẵn trong Node. Hợp đồng lưu trữ là `html_app_storage@1` (open-setup PHASE-004 §3.2), dùng chung cho bản trên máy và bản web.
- Artifact React được biên dịch ngay trong trình duyệt: React 18, Tailwind, lucide-react, recharts, lodash, d3, papaparse, mathjs, three, chart.js, xlsx.
- Mọi lời gọi đều cần khoá của app. Đến từ 127.0.0.1 không được coi là chủ, vì đường hầm cũng tới từ đó.
- Giới hạn: Node ≥ 22.13; `window.claude.complete` chỉ chạy trong Claude; chưa hỗ trợ shadcn/ui (`@/components/ui/...`); dữ liệu chung theo kiểu ghi sau thắng, người khác thấy thay đổi khi tải lại trang.
- Luật cho AI agent: [SKILL.md](SKILL.md) (dán link là chạy, không hỏi "cài máy hay web").

```bash
npm test                                           # máy chủ, lưu trữ, nhập link, promote
npm i -D playwright-core && npm run test:browser   # Chrome / Edge: tải lại trang, hai người, React
```

Giấy phép MIT.

<!-- opensilk:contact:start -->
**Liên hệ:** Johnny Chu (Chu Hoàng Anh)

📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com) · [x.com/hlvchu](https://x.com/hlvchu) · [x.com/johnnychubiz](https://x.com/johnnychubiz) · [bizcity.vn](https://bizcity.vn)
<!-- opensilk:contact:end -->

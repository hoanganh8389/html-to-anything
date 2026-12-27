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
npx @bizcity/html-to-anything <link>
```

Trình duyệt tự mở trang của bạn. Xong. Muốn dùng tiếp lần sau, chạy lại đúng dòng đó.

**Gửi cho bạn bè:** thêm `--share` vào cuối dòng, rồi chép link hiện ra và gửi đi. Link dùng được khi cửa sổ lệnh còn mở.

```
npx @bizcity/html-to-anything <link> --share
```

### Hoặc nhờ Claude làm giúp

Nếu bạn dùng Claude Code (hoặc Cursor, Codex), dùng lời nhắc dưới (Try this prompt): chép, thay link của bạn vào, rồi gửi.

```text
Chạy giúp tôi trang này để nó nhớ những gì tôi nhập: <link>
Dùng npx @bizcity/html-to-anything. Đừng hỏi lại tôi.
```

### Trên web, ở `<tên>.bizcity.vn` (sắp có)

Dán link vào Claude hoặc vào bizcity.vn, nhận lại một địa chỉ như `https://bangdiem.bizcity.vn`. Địa chỉ này mở được trên điện thoại, máy tính, gửi cho ai cũng được, và không cần để máy bạn bật. Đang chuẩn bị: ở cửa sổ lệnh sẽ là `npx @bizcity/html-to-anything <link> --web` (đăng nhập bizcity.vn một lần trên trình duyệt), ở claude.ai là connector BizCity.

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
Chạy `npx @bizcity/html-to-anything promote <tên-thư-mục>`. Lệnh này viết sẵn bản mô tả công việc để [Clone Everything](https://github.com/hoanganh8389/clone-everything) dựng thành phần mềm đầy đủ trên [Open Backend](https://github.com/hoanganh8389/open-silk), có đăng nhập, phân quyền, báo cáo.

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
- Trang chạy trong vùng cách ly: địa chỉ mở ra là một khung không có script nào của khách, artifact chạy bên trong ở "gốc rỗng" (không có cookie, chỉ gửi dữ liệu về máy chủ của chính nó), giống hệt bản web ở `<tên>.bizcity.vn` sau này. Đã thử trên Chrome và Edge với một trang cố tình phá.
- Giới hạn: Node ≥ 22.13; artifact chỉ gửi dữ liệu về máy chủ của chính nó (gọi API bên ngoài bị chặn, như trong Claude); `sessionStorage` mất khi tải lại trang; không có `indexedDB`; `window.claude.complete` chỉ chạy trong Claude; chưa hỗ trợ shadcn/ui (`@/components/ui/...`); dữ liệu chung theo kiểu ghi sau thắng, người khác thấy thay đổi khi tải lại trang.
- Bản web: `html-to-anything host` phục vụ nhiều app theo tên miền và làm đúng hợp đồng nhà máy `bizcity_site_provisioning@1` (tạo, khoá, sao lưu, xoá, xuất dữ liệu). Cho người vận hành máy chủ: [docs/HOST.md](docs/HOST.md).
- Luật cho AI agent: [SKILL.md](SKILL.md) (dán link là chạy, không hỏi "cài máy hay web").

```bash
npm test                                           # máy chủ, lưu trữ, nhập link, promote
npm i -D playwright-core && npm run test:browser   # Chrome / Edge: tải lại trang, hai người, React
npm run test:browser:host                          # như trên, ở <tên>.localhost qua html-host
```

Giấy phép MIT.

<!-- opensilk:campaign:start -->
<p align="center"><a href="https://github.com/hoanganh8389/awesome-kill-saas"><img src="https://raw.githubusercontent.com/hoanganh8389/opensilk-growth/main/brand/kill-saas-now.vi.svg" alt="Bỏ SaaS chỉ trong 10 phút, 90% đã xong, nếu bạn muốn." width="720"></a></p>

**Bỏ SaaS chỉ trong 10 phút, 90% đã xong, nếu bạn muốn.**

**Bỏ một SaaS. Làm chủ doanh nghiệp của bạn.**

- **Sở hữu khách hàng** — [Open Cake](https://github.com/hoanganh8389/open-cake).
- **Sở hữu bán hàng** — [Open-Kiot](https://github.com/hoanganh8389/open-kiot) & [Open POS](https://github.com/hoanganh8389/open-pos).
- **Sở hữu số liệu** — [Open-Kế toán](https://github.com/hoanganh8389/open-ketoan).
- **Sở hữu công nghệ** — [Open Backend](https://github.com/hoanganh8389/open-backend).

**Repo này: HTML của bạn. Ứng dụng của bạn.**

<sub>Bỏ nghĩa là tự chọn dừng thuê bao, sau khi đã chuyển dữ liệu, sao lưu và nghiệm thu. Thấy SaaS vẫn hợp thì cứ giữ.</sub>
<!-- opensilk:campaign:end -->

<!-- opensilk:value:start -->
> **AI có trí thông minh. Silks trao cho AI kinh nghiệm.**
>
> **Agent Less. Build More.** Tại sao phải trả tiền cho AI để giải quyết lại một vấn đề đã được giải quyết?
>
> - **Less Rebuilding:** dùng lại nền tảng Open Backend.
> - **Less Rewriting:** dùng lại năng lực đã có trong Open BA.
> - **Less Rediscovery:** dùng lại tri thức nghiệp vụ qua Silk Thread.
>
> **Repo này — Less Rewriting:** trang đã có được giữ nguyên, thêm lưu và chia sẻ.
>
> [Thử AgentLess Skill](https://github.com/hoanganh8389/agentless-skill#quick-start) · [Open Backend](https://github.com/hoanganh8389/open-backend) · [Open BA](https://bizcity.vn/open-library/) · [Xem benchmark](https://github.com/hoanganh8389/opensilk-benchmarks/blob/main/BENCHMARKS.md)
>
> **Open Backend — Nền tảng backend mã nguồn mở, tự host được, dẫn dắt bằng kinh nghiệm, cho lập trình viên và AI Agent.** Open Neuralese, chuẩn ngữ nghĩa mở giúp agent AI tìm và dùng lại tri thức, năng lực nghiệp vụ, hiện là bản nháp. Sổ đúng. Dữ liệu của mình.
<!-- opensilk:value:end -->

<!-- opensilk:footer:start -->
---

## [Bỏ SaaS chỉ trong 10 phút](https://github.com/hoanganh8389/awesome-kill-saas)

**90% đã xong, nếu bạn muốn.**

Bỏ một SaaS. Làm chủ doanh nghiệp của bạn.

- **Sở hữu khách hàng** — [Open Cake](https://github.com/hoanganh8389/open-cake).
- **Sở hữu bán hàng** — [Open-Kiot](https://github.com/hoanganh8389/open-kiot) & [Open POS](https://github.com/hoanganh8389/open-pos).
- **Sở hữu số liệu** — [Open-Kế toán](https://github.com/hoanganh8389/open-ketoan).
- **Sở hữu công nghệ** — [Open Backend](https://github.com/hoanganh8389/open-backend).

Bắt đầu với 90% đã làm sẵn. Hướng tới giảm đến 90% token AI.

Công cụ của chiến dịch: [Clone Everything](https://github.com/hoanganh8389/clone-everything) · [Excel to Anything](https://github.com/hoanganh8389/excel-to-anything) · [Screenshot to Anything](https://github.com/hoanganh8389/screenshot-to-anything) · [HTML to Anything](https://github.com/hoanganh8389/html-to-anything) · [AgentLess](https://github.com/hoanganh8389/agentless-skill).

**[Powered by Open Backend](https://github.com/hoanganh8389/open-backend).**

⭐ [Star Open Backend trên GitHub](https://github.com/hoanganh8389/open-backend) · [Báo lỗi](https://github.com/hoanganh8389/html-to-anything/issues) — Được xây dựng công khai bởi nhóm Open Backend.
<!-- opensilk:footer:end -->

<!-- opensilk:scoreboard:start -->
## Tầm nhìn và bảng chỉ số cho ứng dụng doanh nghiệp do AI xây dựng

**Tầm nhìn:** Bất kỳ ai cũng có thể dùng AI để tự xây dựng và sở hữu phần mềm tin cậy.

**Sứ mệnh:** Dân chủ hoá quyền làm chủ công nghệ, dữ liệu và nghiệp vụ, để con người và AI xây, dùng, thay thế và nâng cấp ứng dụng độc lập như một hệ thống xuyên suốt, tin cậy, tự chủ.

**North Star:** Thời gian và chi phí để biến một ý định nghiệp vụ thành kết quả đúng, an toàn, kiểm chứng được và duy trì được, không phải số dòng code sinh ra.

| Chỉ số North Star | Mục tiêu D90 | Mục tiêu D365 |
| --- | ---: | ---: |
| PE03 · Cost per accepted app reduction | ≥ 40 % | ≥ 60 % |
| PE04 · Time to trusted app reduction | ≥ 50 % | ≥ 70 % |
| AD11 · Organic agent selection rate | ≥ 15 % | ≥ 35 % |
| BR03 · Business reuse rate | ≥ 40 % | ≥ 65 % |
| FW01 · Verified learning conversion | ≥ 75 % | ≥ 95 % |
| FW03 · Known error recurrence | ≤ 15 / 1000 runs | ≤ 4 / 1000 runs |
| TR08 · Context continuity task success | ≥ 90 % | ≥ 98 % |
| AP01 · Repeat adoption | ≥ 35 % | ≥ 60 % |
| AP03 · Verified cross-app agent task rate | ≥ 90 % | ≥ 98 % |

<sub>Mục tiêu D90 và D365. Trạng thái sống, bằng chứng và cả 59 chỉ số: [Bảng chỉ số áp dụng Open Backend](https://github.com/hoanganh8389/opensilk-growth/blob/main/reports/scoreboard.vi.md) · chiến lược: [Bizcity Agent-Centric](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/strategy/BIZCITY-AGENT-CENTRIC-STRATEGY.md).</sub>
<!-- opensilk:scoreboard:end -->

<!-- opensilk:ecosystem:start -->
## Hệ sinh thái Open Backend

| Repo | Vai trò | Giảm việc gì |
| --- | --- | --- |
| [opensilk-skills](https://github.com/hoanganh8389/opensilk-skills) | Danh mục Agent Skills và plugin marketplace cho Claude Code | Less Rewriting |
| [opensilk-benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks) | Bằng chứng: benchmark token và chi phí tái lập được | Less Rediscovery |
| [opensilk-growth](https://github.com/hoanganh8389/opensilk-growth) | Phân phối: tuyên bố giá trị, từ khoá, audit SEO | Less Rewriting |
| [open-agent](https://github.com/hoanganh8389/open-agent) | Cầu nối mỏng cho agent AI: danh tính trên máy và biên nhận có chữ ký, không tài khoản, không gửi dữ liệu (thử nghiệm) | Less Rewriting |
| [awesome-ke-toan](https://github.com/hoanganh8389/awesome-ke-toan) | AI skill cho kế toán Việt Nam (trọng tâm bán lẻ), có kiểm thử và bằng chứng | — |
| [awesome-kill-saas](https://github.com/hoanganh8389/awesome-kill-saas) | Danh sách chạy được: phần mềm mã nguồn mở thay thế và công thức để tự làm chủ một quy trình SaaS | Less Rediscovery |
| [opensilk-agent-kit](https://github.com/hoanganh8389/opensilk-agent-kit) | Bắt đầu ở đây: skill + lõi ghim + công cụ `plan/fetch/verify` | Less Rebuilding |
| [opensilk-erp-kit](https://github.com/hoanganh8389/opensilk-erp-kit) | ERP: bán hàng, mua hàng, kho, kế toán, khách hàng | Less Rebuilding |
| [opensilk-accounting-kit](https://github.com/hoanganh8389/opensilk-accounting-kit) | Phần mềm kế toán, hoặc ghi sổ mọi ứng dụng vào sổ cái thật | Less Rediscovery |
| [opensilk-crm-kit](https://github.com/hoanganh8389/opensilk-crm-kit) | CRM: một contact_id xuyên kênh, hộp thư | Less Rebuilding |
| [clone-everything](https://github.com/hoanganh8389/clone-everything) | Một tài liệu nghiệp vụ → một ứng dụng trong 10 phút | Less Rebuilding |
| [excel-to-anything](https://github.com/hoanganh8389/excel-to-anything) | Một file Excel → một ứng dụng chạy được | Less Rediscovery |
| [screenshot-to-anything](https://github.com/hoanganh8389/screenshot-to-anything) | Ảnh chụp phần mềm đang thuê → ứng dụng của bạn | Less Rebuilding |
| **html-to-anything** (repo này) | Link artifact Claude → trang web nhớ dữ liệu, gửi được bạn bè | Less Rewriting |
| [vibe-to-production](https://github.com/hoanganh8389/vibe-to-production) | Ứng dụng bạn đã làm cùng AI → bằng chứng sẵn sàng đưa vào sử dụng | Less Rebuilding |
| [agentless-skill](https://github.com/hoanganh8389/agentless-skill) | Skill ra quyết định: chọn đường đơn giản mà an toàn trước, cần mới dùng Open Backend (thử nghiệm) | — |
| [open-backend](https://github.com/hoanganh8389/open-backend) | Open Backend: backend tự host được cho lập trình viên và AI Agent, kèm business framework cho phần mềm liên thông kế toán (`@bizcity/*`) | Less Rebuilding |
| [open-ketoan](https://github.com/hoanganh8389/open-ketoan) | Lõi kế toán (Việt Nam, sổ kép) | Less Rediscovery |
| [open-cake](https://github.com/hoanganh8389/open-cake) | Khung khách hàng (CRM web) | Less Rediscovery |
| [open-kiot](https://github.com/hoanganh8389/open-kiot) | POS bán lẻ cho chuỗi cửa hàng (đã có khung API, máy tính giá; màn bán hàng dự kiến) | Less Rediscovery |
| [open-ba](https://github.com/hoanganh8389/open-ba) | Open BA: thư viện BA mã nguồn mở (bản đồ nghiệp vụ, playbook, tra Silk, scoreboard hằng ngày) | Less Rediscovery |
| [tracking-open-library](https://github.com/hoanganh8389/tracking-open-library) | Website Open BA: plugin WordPress cho bizcity.vn (nhận chỉ đọc, đồng bộ có kiểm, API cho agent) | Less Rewriting |
| [opensilk-pilot](https://github.com/hoanganh8389/opensilk-pilot) | Pilot: điều chuyển hàng giữa hai cửa hàng, dựng bằng Business App Starter | Less Rebuilding |

_Càng nhiều dự án. Càng nhiều Silk. Càng nhiều kinh nghiệm để kế thừa._
<!-- opensilk:ecosystem:end -->

<!-- opensilk:contact:start -->
**Liên hệ:** Johnny Chu (Chu Hoàng Anh)

📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com) · [x.com/hlvchu](https://x.com/hlvchu) · [x.com/johnnychubiz](https://x.com/johnnychubiz) · [bizcity.vn](https://bizcity.vn)
<!-- opensilk:contact:end -->

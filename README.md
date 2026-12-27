# HTML to Anything — Paste a link. Get a web page that works.

**English** · [Tiếng Việt](README.vi.md)

Claude made you a useful page: a scoring sheet, a tracker, a list for your team. But it lives inside Claude. Close it and what you typed is gone, and there is no easy way to send it to anyone.

**HTML to Anything turns that page into a real web page:**

- it opens at an address, like any website;
- it **remembers** what you type, tomorrow too;
- you can **send it to friends**, and they can use it.

You only paste the link. No choices to make, no questions to answer.

## How to use it

### On your computer (works today)

**Step 1, once only:** go to [nodejs.org](https://nodejs.org), click the big download button, and install it like any other program.

**Step 2:** open the command window.

- Windows: press the Windows key, type `cmd`, press Enter.
- Mac: press ⌘ + Space, type `Terminal`, press Enter.

Paste this line, put your artifact's link in place of `<link>`, and press Enter:

```
npx @bizcity/html-to-anything <link>
```

Your page opens in the browser. Done. Next time, run the same line again.

**Send it to friends:** add `--share` at the end, then copy the link it shows and send it. The link works while the command window stays open.

```
npx @bizcity/html-to-anything <link> --share
```

### Or ask Claude to do it

If you use Claude Code (or Cursor, Codex), try this prompt: paste it, put your link in, and send.

```text
Run this page for me so it remembers what I type: <link>
Use npx @bizcity/html-to-anything. Do not ask me questions.
```

### On the web, at `<name>.bizcity.vn` (coming)

Paste the link into Claude or into bizcity.vn and get back an address like `https://scores.bizcity.vn`. It opens on any phone or computer, you can send it to anyone, and your computer does not need to stay on. In preparation: from a terminal it will be `npx @bizcity/html-to-anything <link> --web` (sign in to bizcity.vn once in the browser), from claude.ai the BizCity connector.

## Questions

**Which links work?**
A Claude artifact link set to public (in Claude: **Share → Publish**, then copy the link). Any link to a one-file web page. Or a file you downloaded (in Claude: **⋯ → Download**).

**Where is my data?**
On your computer, in a folder named after the page (for example `team-notes`), next to where you ran the line. To back it up, copy that folder.

**Can my friends see my data?**
No. By default each person keeps their own data. For a team that works on one set of data, add `--data shared`.

**If Claude changes the page, do I lose my data?**
No. Run the line again with the new link: the new page replaces the old one and the data stays.

**Can strangers open it?**
Every link ends with its own code (`?k=…`). Without it, the page only says "Ask for the link". Only people you send the link to can open it.

**Should I share health or money records with `--share`?**
No. The temporary link passes through an outside service. Keep sensitive data on your computer, or wait for the web version at bizcity.vn.

**My page is turning into real business software. Now what?**
Run `npx @bizcity/html-to-anything promote <folder>`. It drafts the description that [Clone Everything](https://github.com/hoanganh8389/clone-everything) uses to build full software on [Open Backend](https://github.com/hoanganh8389/open-silk), with sign-in, roles and reports.

## For technical people

| Option | Does |
| --- | --- |
| `--share` | temporary https link (cloudflared when installed, otherwise `ssh` to localhost.run) |
| `--lan` | devices on the same Wi-Fi can open it |
| `--data personal\|shared` | `localStorage` per visitor (default) or one set for everyone |
| `--name <name>` | app folder name |
| `--port <n>` | first port to try (default 4321) |
| `--no-open` | do not open the browser |
| `--lang en\|vi` | message language (default: from the system) |
| `export <folder>` | all data as `export.json` |
| `promote <folder>` | draft `business-doc.md` for Clone Everything (names and shapes only, never values) |

- Accepts: public claude.ai links, any link to one `.html` page or `.jsx` file, `.html` / `.jsx` / `.tsx` files, an app folder made earlier.
- The artifact is not rewritten. A shim injected right after `<head>` moves `localStorage` and Claude's `window.storage` (personal / shared) to the server. Everything is in `data.db`, the SQLite built into Node. The storage contract is `html_app_storage@1` (open-setup PHASE-004 §3.2), shared by the local and the web version.
- React artifacts are compiled in the browser: React 18, Tailwind, lucide-react, recharts, lodash, d3, papaparse, mathjs, three, chart.js, xlsx.
- Every request needs the app key. Coming from 127.0.0.1 is not proof of the owner, because tunnels arrive from there too.
- The page runs sandboxed: the address shows a frame with no script of its own, and the artifact runs inside it in an opaque origin (no cookies, data only to its own server), the same as the web version at `<name>.bizcity.vn` will. Checked in Chrome and Edge with a hostile test page.
- Limits: Node ≥ 22.13; the artifact can only send data to its own server (calls to outside APIs are blocked, as in Claude); `sessionStorage` lasts until reload; `indexedDB` is not available; `window.claude.complete` only works in Claude; shadcn/ui (`@/components/ui/...`) not supported yet; shared data is last write wins, and others see changes when the page loads.
- The web version: `html-to-anything host` serves many apps by host name and speaks the app-factory contract `bizcity_site_provisioning@1` (create, suspend, back up, delete, export). For the people who run the server: [docs/HOST.md](docs/HOST.md).
- Rules for AI agents: [SKILL.md](SKILL.md) (paste a link, it runs; never ask "local or web").

```bash
npm test                                           # server, storage, link import, promote
npm i -D playwright-core && npm run test:browser   # Chrome / Edge: reload, two people, React
npm run test:browser:host                          # the same at <name>.localhost through html-host
```

MIT License.

<!-- opensilk:campaign:start -->
<p align="center"><a href="https://github.com/hoanganh8389/awesome-kill-saas"><img src="https://raw.githubusercontent.com/hoanganh8389/opensilk-growth/main/brand/kill-saas-now.svg" alt="KILL SAAS NOW. 10 minutes. 90% done. If you want." width="720"></a></p>

**KILL SAAS NOW. 10 minutes. 90% done. If you want.**

**Kill one SaaS. Own your business.**

- **Own your customers** — [Open Cake](https://github.com/hoanganh8389/open-cake).
- **Own your sales** — [Open-Kiot](https://github.com/hoanganh8389/open-kiot) & [Open POS](https://github.com/hoanganh8389/open-pos).
- **Own your numbers** — [Open-Kế toán](https://github.com/hoanganh8389/open-ketoan).
- **Own your technology** — [Open Backend](https://github.com/hoanganh8389/open-backend).

**This repo: Your HTML. Your App.**

<sub>Kill means ending a subscription by choice, after you migrate, back up and accept the result. Keep your SaaS if it is the right choice.</sub>
<!-- opensilk:campaign:end -->

<!-- opensilk:value:start -->
> **AI has intelligence. Silks give it experience.**
>
> **Agent Less. Build More.** Why pay AI to solve the same problem twice?
>
> - **Less Rebuilding:** reuse the Open Backend foundation.
> - **Less Rewriting:** reuse capabilities from Open BA.
> - **Less Rediscovery:** reuse business knowledge through Silk Threads.
>
> **This repo — Less Rewriting:** a page you already have keeps working and gains storage and sharing.
>
> [Try AgentLess Skill](https://github.com/hoanganh8389/agentless-skill#quick-start) · [Open Backend](https://github.com/hoanganh8389/open-backend) · [Open BA](https://bizcity.vn/open-library/) · [See the benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks/blob/main/BENCHMARKS.md)
>
> **Open Backend — An open-source, self-hostable, experience-driven backend for developers and AI agents.** Open Neuralese, our open semantic standard for helping AI agents find and reuse business knowledge and capabilities, is a draft today. Correct books. Your own data.
<!-- opensilk:value:end -->

<!-- opensilk:footer:start -->
---

## [KILL SAAS NOW](https://github.com/hoanganh8389/awesome-kill-saas)

**10 minutes. 90% done. If you want.**

Kill one SaaS. Own your business.

- **Own your customers** — [Open Cake](https://github.com/hoanganh8389/open-cake).
- **Own your sales** — [Open-Kiot](https://github.com/hoanganh8389/open-kiot) & [Open POS](https://github.com/hoanganh8389/open-pos).
- **Own your numbers** — [Open-Kế toán](https://github.com/hoanganh8389/open-ketoan).
- **Own your technology** — [Open Backend](https://github.com/hoanganh8389/open-backend).

Start with 90% done. Aim for up to 90% fewer AI tokens.

Tools of the campaign: [Clone Everything](https://github.com/hoanganh8389/clone-everything) · [Excel to Anything](https://github.com/hoanganh8389/excel-to-anything) · [Screenshot to Anything](https://github.com/hoanganh8389/screenshot-to-anything) · [HTML to Anything](https://github.com/hoanganh8389/html-to-anything) · [AgentLess](https://github.com/hoanganh8389/agentless-skill).

**[Powered by Open Backend](https://github.com/hoanganh8389/open-backend).**

⭐ [Star Open Backend on GitHub](https://github.com/hoanganh8389/open-backend) · [Report an issue](https://github.com/hoanganh8389/html-to-anything/issues) — Built in the open by the Open Backend maintainers.
<!-- opensilk:footer:end -->

<!-- opensilk:scoreboard:start -->
## Vision and scoreboard for AI-built business applications

**Vision:** Anyone can build and own trustworthy software with AI.

**Mission:** Democratize ownership of technology, data and business operations, so people and AI can build, use, replace and upgrade applications independently as one continuous, trusted, self-owned system.

**North Star:** Time and cost to turn a business intent into a correct, safe, verifiable and maintainable result, not lines of code generated.

| North Star metric | D90 target | D365 target |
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

<sub>D90 and D365 targets. Live status, evidence and all 59 metrics: [Open Backend Agent Adoption Scoreboard](https://github.com/hoanganh8389/opensilk-growth/blob/main/reports/scoreboard.md) · strategy: [Bizcity Agent-Centric](https://github.com/hoanganh8389/bizcity-platform/blob/main/docs/strategy/BIZCITY-AGENT-CENTRIC-STRATEGY.md).</sub>
<!-- opensilk:scoreboard:end -->

<!-- opensilk:ecosystem:start -->
## Open Backend ecosystem

| Repo | Role | Reduces |
| --- | --- | --- |
| [opensilk-skills](https://github.com/hoanganh8389/opensilk-skills) | Agent Skills catalog and Claude Code plugin marketplace | Less Rewriting |
| [opensilk-benchmarks](https://github.com/hoanganh8389/opensilk-benchmarks) | Proof: reproducible token and cost benchmarks | Less Rediscovery |
| [opensilk-growth](https://github.com/hoanganh8389/opensilk-growth) | Distribution: value statement, keywords, SEO audit | Less Rewriting |
| [open-agent](https://github.com/hoanganh8389/open-agent) | Thin bridge for AI agents: local identity and signed work receipts, no account, no telemetry (experimental) | Less Rewriting |
| [awesome-ke-toan](https://github.com/hoanganh8389/awesome-ke-toan) | AI skills for Vietnamese accounting (retail focus), with tests and evidence | — |
| [awesome-kill-saas](https://github.com/hoanganh8389/awesome-kill-saas) | Executable list: open-source alternatives and recipes to own one SaaS workflow | Less Rediscovery |
| [opensilk-agent-kit](https://github.com/hoanganh8389/opensilk-agent-kit) | Start here: skills + pinned core + `plan/fetch/verify` tool | Less Rebuilding |
| [opensilk-erp-kit](https://github.com/hoanganh8389/opensilk-erp-kit) | ERP: sales, purchasing, inventory, accounting, customers | Less Rebuilding |
| [opensilk-accounting-kit](https://github.com/hoanganh8389/opensilk-accounting-kit) | Accounting software, or post any app to a real ledger | Less Rediscovery |
| [opensilk-crm-kit](https://github.com/hoanganh8389/opensilk-crm-kit) | CRM: one contact_id across channels, inbox | Less Rebuilding |
| [clone-everything](https://github.com/hoanganh8389/clone-everything) | One business document → one app in 10 minutes | Less Rebuilding |
| [excel-to-anything](https://github.com/hoanganh8389/excel-to-anything) | One Excel → one working app | Less Rediscovery |
| [screenshot-to-anything](https://github.com/hoanganh8389/screenshot-to-anything) | Screenshots of rented software → your own app | Less Rebuilding |
| **html-to-anything** (this repo) | A Claude artifact link → a web page that remembers and shares | Less Rewriting |
| [vibe-to-production](https://github.com/hoanganh8389/vibe-to-production) | The app you built with AI → evidence it is ready for production | Less Rebuilding |
| [agentless-skill](https://github.com/hoanganh8389/agentless-skill) | Decision skill: the simplest safe route first, Open Backend only when needed (experimental) | — |
| [open-backend](https://github.com/hoanganh8389/open-backend) | Open Backend: self-hostable backend for developers and AI agents, with a business framework for accounting-connected business software (`@bizcity/*`) | Less Rebuilding |
| [open-ketoan](https://github.com/hoanganh8389/open-ketoan) | Accounting engine (Vietnam, double-entry ledger) | Less Rediscovery |
| [open-cake](https://github.com/hoanganh8389/open-cake) | Customer framework (web CRM) | Less Rediscovery |
| [open-kiot](https://github.com/hoanganh8389/open-kiot) | Retail POS for store chains (API skeleton and pricing engine; checkout planned) | Less Rediscovery |
| [open-ba](https://github.com/hoanganh8389/open-ba) | Open BA: open-source business analysis library (business map, playbooks, Silk lookup, daily scoreboard) | Less Rediscovery |
| [tracking-open-library](https://github.com/hoanganh8389/tracking-open-library) | Open BA website: WordPress plugin for bizcity.vn (read-only intake, verified sync, agent API) | Less Rewriting |
| [opensilk-pilot](https://github.com/hoanganh8389/opensilk-pilot) | Pilot: stock transfer between two stores, built with the Business App Starter | Less Rebuilding |

_More projects. More Silks. More experience to inherit._
<!-- opensilk:ecosystem:end -->

<!-- opensilk:contact:start -->
**Contact:** Johnny Chu (Chu Hoàng Anh)

📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com) · [x.com/hlvchu](https://x.com/hlvchu) · [x.com/johnnychubiz](https://x.com/johnnychubiz) · [bizcity.vn](https://bizcity.vn)
<!-- opensilk:contact:end -->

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
npx html-to-anything <link>
```

Your page opens in the browser. Done. Next time, run the same line again.

**Send it to friends:** add `--share` at the end, then copy the link it shows and send it. The link works while the command window stays open.

```
npx html-to-anything <link> --share
```

### On the web, at `<name>.bizcity.vn` (coming)

Paste the link into Claude or into bizcity.vn and get back an address like `https://scores.bizcity.vn`. It opens on any phone or computer, you can send it to anyone, and your computer does not need to stay on. In preparation.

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
Run `npx html-to-anything promote <folder>`. It drafts the description that [Clone Everything](https://github.com/hoanganh8389/clone-everything) uses to build full software on [OpenSilk](https://github.com/hoanganh8389/open-silk), with sign-in, roles and reports.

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
- Limits: Node ≥ 22.13; `window.claude.complete` only works in Claude; shadcn/ui (`@/components/ui/...`) not supported yet; shared data is last write wins, and others see changes when the page loads.
- Rules for AI agents: [SKILL.md](SKILL.md) (paste a link, it runs; never ask "local or web").

```bash
npm test                                           # server, storage, link import, promote
npm i -D playwright-core && npm run test:browser   # Chrome / Edge: reload, two people, React
```

MIT License.

<!-- opensilk:contact:start -->
**Contact:** Johnny Chu (Chu Hoàng Anh)

📞 0931576886 · ✉️ [hoanganh.itm@gmail.com](mailto:hoanganh.itm@gmail.com) · [x.com/hlvchu](https://x.com/hlvchu) · [x.com/johnnychubiz](https://x.com/johnnychubiz) · [bizcity.vn](https://bizcity.vn)
<!-- opensilk:contact:end -->

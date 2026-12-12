---
name: html-to-anything
description: Run a web page someone pasted (a Claude artifact link, a link to one .html page, or an .html / .jsx file) as a real web app that keeps its data and can be shared. Use when a user pastes such a link or file and wants to "run it", "open it", "use it", "save my data", "send it to friends" or "put it online". Never ask whether to install locally or run on the web. When the page grows into business software, it hands over to Clone Everything on OpenSilk.
---

# HTML to Anything

The people who use this are usually not technical. They paste a link and expect it to work.

## Do not ask, act (R-LINK-1, R-NOASK-1..3, R-PLAIN-1 — open-setup PHASE-004 §1)

1. **Never ask "local or web?", "which port?", "which name?" or "personal or shared data?".** Everything has a default.
2. Decide from where you are running:

   | You are | Do now |
   | --- | --- |
   | In a chat without a terminal (claude.ai, Claude app) | Web: call the BizCity connector's `apps.publish_html` (shown as `publish_html`) with the link, and answer with the `url` it returns. While it says `running`, call `apps.publish_status` with its `job`. If the connector is not available yet, say in one sentence that the web version is coming, and give the two steps "On your computer" from README. |
   | In an agent with a terminal (Claude Code, Cursor, Codex, Gemini CLI) | On the computer: run `npx @bizcity/html-to-anything <link>` (add `--lang vi` when the user writes Vietnamese). Then say: "It is open on your computer. To get an online address to send to friends, say: *put it on the web*." |
   | The user said "web", "online", "send to friends", "on my phone", "give me a link" (or "gửi bạn bè", "lên web", "mở trên điện thoại", "cho link") | Web, wherever you are: `apps.publish_html`, or with a terminal `npx @bizcity/html-to-anything <link> --web`. The first time, it prints a sign-in address for bizcity.vn: give it to the user as a link to click ("Cho phép"), nothing else to do. If it says the web version is not open yet, run `--share` instead and say the link works while the window stays open. |

   Run it straight away. Do not open or read the page first: the command prints its title, and that is enough. Start it in the background, since it keeps running. Within a few seconds it prints a line with `http://127.0.0.1:…/?k=…`: give the user that address. A line starting with `✖` is an error already written for people: show it as it is.

3. The only question allowed on the web path is signing in to bizcity.vn, and only when the user is not signed in. Show it as a button or link, not as a choice.
4. When the user did choose web after a question, create the web version right away. Name it from the page title; personal data by default.

## When the user wants more than this page <!-- [2026-12-12 10:18 PM Johnny Chu - Chu Hoàng Anh] AGENTLESS-PILOT -->

Everything above stays as it is: run the page first, and do not read anything else to do it. Only when the user then asks for something this tool does not do (several roles, approval, stock, accounting…), choose the route with AgentLess: use the installed `agentless` skill, or read https://raw.githubusercontent.com/hoanganh8389/agentless-skill/be82c721fc20c548cafa5cca35eb86967070e749/skills/agentless/SKILL.md once. `promote` is one possible route, not the only one; an existing app may be enough. If neither is available, take the simplest route that protects their data, money and access. Offer one next step in plain words, and let them stop.

## Say it plainly

- Do not use words like localStorage, SQLite, npx, terminal, deploy, port or tunnel in what you tell the user. Say "the page remembers what you type", "the command window", "the link works while this window is open".
- Give the address first, then at most two short sentences.
- If the data looks sensitive (health, money, personal records), do not use `--share`. Keep it on the computer, and say why in one sentence.

## Commands

```
npx @bizcity/html-to-anything <link | file | folder> [--share] [--lan] [--data personal|shared] [--name <name>] [--lang vi|en] [--no-open]
npx @bizcity/html-to-anything export <folder>
npx @bizcity/html-to-anything promote <folder>     # when the page grows into business software → Clone Everything
```

Errors are already written for people: show them as they are.

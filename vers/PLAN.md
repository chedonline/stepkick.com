# Vers — PLAN

> 🆕 Kickoff 2026-11-28. Lives at **stepkick.com/vers**. Built on the rig, deployed with the rest of StepKick (push to `main` → gh-pages).
> This folder holds the plan only. The page itself will be `public/vers/index.html`, a standalone voice app like Mots (`public/french/`) and Riddles (`public/riddles/`).

## Goal

A **spoken French conversation buddy for Elvi** (8, Grade 3, French school). She talks, in English or French, and Vers **always answers in French**, out loud, in the Jeanne Mance voice she already knows from Mots. It's a real back-and-forth chat, not a quiz. The French starts simple and gets harder as she does well. Think Duolingo, but as a conversation that adjusts to her instead of fixed lessons.

**Why "Vers":** *vers* ("toward") is the most common of the /vɛʁ/ homophones (47% of spoken uses, 71% of written ones, per Lexique 3.83). Vers = moving *toward* French. Possible mascot: **le ver vert**, a little green worm ("Un ver vert va vers un verre vert").

## How it differs from Mots

| | Mots (`/french`) | Vers (`/vers`) |
|---|---|---|
| Audio | Pre-recorded clips (`scripts/french-voice.mjs`) | **Live**: every reply is new |
| Content | 384 picture words + dictée Listes | Open conversation that uses those words |
| Backend | None (static) | **Needs a tiny backend** to hold API keys (Cloudflare Worker) |
| Cost | Paid once, when recording | **Per minute of conversation** |

## Architecture (decide in M0)

**Option A: ElevenLabs Agents (Conversational AI). Recommended.**
- ElevenLabs runs the whole loop: hearing her, turn-taking, interruptions, low-latency speech. Set it up with the **Jeanne Mance voice** (`K7gx0ylJdff0yjM2uVQS`) and **Claude** as the LLM.
- The page uses their web SDK. A **Cloudflare Worker** mints a short-lived signed URL, so the agent is private and the key never reaches the page.
- Her level and known words go to the agent as **dynamic variables** when each chat starts.
- To confirm in M0: Claude is selectable as the agent's LLM, latency feels natural for a kid, and the cost per minute.

**Option B: build the loop ourselves.**
- Browser speech recognition (or ElevenLabs Scribe) → Worker → Claude API → ElevenLabs streaming TTS.
- More control and maybe cheaper, but we'd have to build turn-taking, barge-in and latency ourselves. Fallback only if A disappoints.

## The tutor (system prompt rules)

- **Always reply in French**, whatever language she uses. Never lecture.
- **Short turns:** 1–2 sentences, then hand the turn back to her, usually with a question.
- **Levels 1–5**, kid-sized rather than CEFR:
  1. Present tense, very common words, *oui/non* and either/or questions ("Tu préfères les chats ou les chiens ?").
  2. Short open questions, Listes vocabulary, *j'aime / je veux / il y a*.
  3. Passé composé ("Qu'est-ce que tu as fait aujourd'hui ?"), short stories.
  4. Futur proche, reasons (*parce que*), simple jokes and riddles.
  5. Natural speed, idioms, playing pretend together.
- **Moving up:** several good French replies in a row.
- **Moving down:** she says "quoi ?" / "je ne comprends pas", goes quiet, or switches to English. Vers then repeats more slowly and simply, with at most one English word as a hint.
- **Corrections are recasts**, never "wrong". She says *"j'ai allé au parc"*, Vers says *"Ah, tu es allé au parc ! C'était bien ?"*
- **Vocabulary:** mix in the current dictée Liste words and Mots themes so the chat reinforces school.
- **Kid-safe:** stays on kid topics, never asks for personal details (full name, school, address), steers away gently, and has no links or outside content.

## Memory (per device, like Mots)

- `localStorage` keys `vers.level`, `vers.words` (words she's used and heard), `vers.slips` (mistakes she repeats).
- At the end of a chat, the agent returns a short summary (new level, new words) and the page saves it.
- Stars → the shared `stepkick.inbox` → StepKick's Sticker Book (same mechanism as Mots/Riddles).

## Parent controls

- A **daily minute cap** (e.g. 10 min), enforced in the Worker as well as on the page.
- A **cost cap** on the ElevenLabs account.
- **Privacy:** her voice goes to ElevenLabs and the text goes to the LLM. Check ElevenLabs' data-retention / zero-retention settings for the agent before she uses it.

## Status (2026-11-29)

Built on the `vers` branch (not live yet):
- **Agent** `agent_5701m8j7jrr1fqh9arzcxjq877rj`: Jeanne Mance + Claude Haiku 5.5, tutor rules in `vers/prompt.md`, Listes 5–9 in `vers/listes.json`, four voice games, `save_progress` client tool, `skip_turn` + `end_call`, kid privacy (no voice recording, 30-day transcripts), caps (2 at once, 30/day). Apply changes: `node scripts/vers-agent.mjs --go`.
- **Page** `public/vers/index.html`: talk button, game chips, chat bubbles, daily minutes cap, stars → Français sticker page, parent panel (Liste picker, level, minutes, this week's Liste words + Vers' notes). Bundled client `elevenlabs-client-1.36.1.js` (no CDN). WebRTC first, WebSocket fallback.
- **StepKick**: Vers card on home, `vers` in the star inbox + Français page, service worker ignores `/vers`.
- **Dictée photo check** → `skills/dictee/results.json` → missed words first in the games.
- Not verified yet: a real call **through the page** (the cloud sandbox can't reach the audio servers). The agent itself was tested on the ElevenLabs talk-to page.

## Go-live checklist (on the rig)

1. `git fetch origin vers` → `git switch vers` → `npm install` → `npm run build` → `npm run preview` → open `http://localhost:4173/vers/` (the dev server doesn't serve `/vers/`; use preview or `/vers/index.html`).
2. Have a real call on the PC, then on the iPhone (same Wi-Fi, `http://<rig-ip>:4173/vers/` won't get the mic without HTTPS; test the iPhone after deploy instead).
3. `npm run smoke` (uses the rig's puppeteer).
4. Merge `vers` → `main` and push (deploys). Check `https://stepkick.com/vers/` renders + a call works on the iPhone.
5. Lock the agent to the site: set `allowedHosts` in `vers/agent.json` to `["stepkick.com", "www.stepkick.com", "localhost"]`, run `node scripts/vers-agent.mjs --go`.
6. Delete the full-access "Vers" API key in ElevenLabs (it was pasted in a chat). The rig's own key file keeps the scripts working.

## Milestones

- **M0, spike on the rig (no code):** create the ElevenLabs agent (Jeanne Mance + Claude + the tutor prompt) and test it in the ElevenLabs dashboard with Elvi for 5 minutes. Decide A vs B. Note latency, cost per minute and how she reacts.
- **M1, the page:** `public/vers/index.html`, with one big talk button, live transcript bubbles (tap a French bubble to see the English), and a Cloudflare Worker for the signed URL. PWA icons like Mots.
- **M2, levels + memory:** the level ladder, dynamic variables in, summary out, `localStorage`.
- **M3, StepKick hooks:** stars → Sticker Book, Listes vocabulary feed, a Vers tile on the StepKick home screen.
- **M4, parent controls:** minute cap, cost cap, retention settings verified.

## Gotchas (from Mots/Riddles)

- **Service worker:** add `**/vers/**` to `globIgnores` and `/^\/vers(\/|$)/` to `navigateFallbackDenylist` in `vite.config.ts`, or the StepKick app shell will answer `/vers`.
- **iPhone audio:** any web mic triggers the iOS audio-mode switch (loud-then-fade / crackle). Reuse what the "keep the mic open" test finds.
- **Keys:** `C:\Users\chedo\.secrets\elevenlabs.key` stays on the rig and in the Worker's secrets, never in the page or the repo.
- Local builds go outside Dropbox (`vite.config.ts` already does this).

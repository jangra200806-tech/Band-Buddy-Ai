# BandBuddy AI 🎧

A simple, mobile-friendly practice tool for **IELTS** and **PTE Academic** built with plain HTML, CSS and JavaScript, plus one Vercel serverless function that talks to the **Groq API**.

> **Ye practice tool hai, official nahi. Score sirf andaaza hai.**
> (This is a practice tool, not official. Scores are only an estimate.)

## Features

- **🤖 Daily AI Assistant** — a separate assistant area on the home page with four real-AI tools (all powered by Groq through `/api/generate`, each with loading indicators, friendly errors, a **Try again** option and safe escaped output):
  - **💬 AI Chat Assistant** — ask anything in English or Hinglish; supports multi-turn conversation, Enter-to-send (Shift+Enter for a new line), sample prompt chips, and Clear chat.
  - **📝 Text Summarizer** — paste up to 12,000 characters and get a Short / Medium / Detailed summary plus 3–5 key points.
  - **🗓️ Daily Task Planner** — add your tasks (one per line), start time and available time; get a time-blocked schedule with focus blocks, breaks, priority tasks, carry-over tasks and tips.
  - **🎓 Study Helper** — ask for any topic at Simple / Standard / Advanced level; get an explanation, key points, examples, check-your-understanding practice questions (with hidden answers) and a study tip.
- **⏱️ Mock Test** — a mini exam with **1 Writing + 1 Speaking question** generated fresh for your exam, each with a countdown timer (IELTS: 30 min Writing / 3 min Speaking; PTE: 20 min Writing / 3 min Speaking). When a timer ends, the answer is submitted automatically; an empty or too-short answer is marked as skipped. At the end you get a **report card** with an estimated band/score, section-wise details, strong points, weak points and a **7-day plan**. If the AI service fails mid-test, you can **Try again** or skip that section. Leaving the tab keeps the timer running; starting over resets it.
- **🧭 Kaise use karein** — a short 3-step guide at the top of the page (choose exam/section, answer the question, practice daily) so new users know where to start.
- **🔥 Daily Challenge + practice streak** — the home dashboard shows one fresh AI task every day for your selected exam (IELTS/PTE), alternating between Writing and Speaking tasks. It is cached per day so it stays the same all day, and **▶ Start challenge** opens it in the right section with the prompt filled in. Your practice streak (days in a row with at least one checked writing answer, speaking feedback, mock test section evaluation or study plan) is saved in `localStorage` and shown next to the challenge. Completing today's challenge shows a "Done today" badge.
- **📚 Word Coach + My Words** — every writing and speaking feedback includes 5 better words for simple words from your answer, each with its meaning and an example sentence. Tap **Save** to add a word to **My Words** on the home dashboard (stored in `localStorage`); you can expand the list and remove words anytime.
- **🗣️ Hinglish mein samjhao** — on writing and speaking feedback, this button asks the AI to explain the same feedback (criteria, strengths, improvements, tip/sample answer) in easy Hinglish, with the same scores. You can switch back to English without reloading; the Hinglish version is reused until new feedback arrives.
- **IELTS / PTE switch** — tasks, question banks and score scales change with your exam.
- **✍️ Writing Check** — a fresh, original AI practice question is generated automatically when the page loads and whenever you change the exam or task, or tap **🔄 Naya Sawaal**. The question appears in the "Question / task prompt" box; you only write your answer. If you've already typed an answer, you're asked to confirm before the question is replaced. For tasks that would normally need a chart or image (IELTS Task 1), all data is given as plain text/table instead. You then get an estimated band/score, criterion-by-criterion feedback, strengths, improvements, a rewrite tip and Word Coach.
  - IELTS: Task 1 (Academic), Task 2 (Essay)
  - PTE: Summarize Written Text (SWT), Write Essay (WE)
- **🎤 Speaking Practice** — practice question bank with a **🔄 Naya Sawaal** button that shows a new question automatically, "Read aloud" (browser text-to-speech), optional voice input via the Web Speech API with a typing fallback, then estimated feedback and a sample answer.
  - IELTS: Part 1, Part 2 Cue Card, Part 3
  - PTE: Read Aloud, Answer Short Question
- **🗓️ Study Planner** — enter your level, target, exam date, daily study time, days per week and weak areas; get milestones, a day-by-day plan for the week and quick tips.
- Loading states (action buttons disabled with a spinner, plus a mascot loading animation) and friendly error messages with a **🔄 Try again** button for rate limits or temporary AI-service errors, plus input validation on both the browser and the server.
- **🎨 Premium mobile-first design** — self-hosted Poppins font, purple-to-blue gradient header with mascot, sliding IELTS/PTE toggle, four colorful practice cards (one row on laptop, 2×2 on phone), separate colorful Streak / Daily Challenge / My Words cards, circular score rings and a **dark mode** toggle that remembers your choice.
- The Groq API key **never** reaches the browser — all AI calls go through `/api/generate`.

## Project structure

```
BandBuddy/
├── index.html          # Page markup (hero, guide, home dashboard, Daily AI Assistant, 4 section tabs + panels)
├── styles.css          # Base responsive styles (earlier theme layers)
├── premium.css         # Theme 3.0 premium lavender design + dark mode (loaded after styles.css)
├── assistant.css       # Daily AI Assistant styles (loaded after premium.css)
├── assets/fonts/       # Self-hosted Poppins woff2 files
├── app.js              # Frontend logic (no API keys here)
├── api/
│   └── generate.js     # Vercel serverless function → Groq API
├── .env.example        # Copy to .env for local development
├── .gitignore          # Ignores .env and other secrets
├── package.json
├── vercel.json         # Function config (maxDuration)
└── README.md
```

## How it works

```
Browser (index.html + app.js)
        │  POST /api/generate  { section, exam, ... }
        ▼
api/generate.js  (Vercel serverless function)
        │  validates input, builds the prompt, reads env vars
        │  POST https://api.groq.com/openai/v1/chat/completions
        ▼
Groq API  ──►  JSON result  ──►  normalised & returned to browser
```

## Environment variables

| Variable       | Required | Description                                              |
| -------------- | -------- | -------------------------------------------------------- |
| `GROQ_API_KEY` | Yes      | API key from <https://console.groq.com/keys>             |
| `GROQ_MODEL`   | Yes      | Groq model ID, e.g. `openai/gpt-oss-120b`. The model name is read only from this variable. |

For local development, copy `.env.example` to `.env` and fill in your key. `.env` is listed in `.gitignore` and must never be committed.

## Run locally

The `/api/generate` function needs a serverless runtime, so use the Vercel CLI:

```bash
npm install -g vercel     # once
vercel dev                # then open http://localhost:3000
```

`vercel dev` reads `.env` automatically. (Opening `index.html` directly with a static server will show the UI, but AI calls will fail because there is no `/api/generate`.)

## Deploy to Vercel

1. Push this repository to GitHub.
2. In [Vercel](https://vercel.com/new), import the repository (no build step or framework preset needed).
3. In **Project → Settings → Environment Variables**, add:
   - `GROQ_API_KEY` = your Groq key
   - `GROQ_MODEL` = `openai/gpt-oss-120b` (or another Groq model ID)
4. Deploy. The static files are served from the root and `/api/generate` runs as a serverless function.

## Notes

- Speaking **pronunciation** cannot be judged from a transcript, so the AI is instructed not to score it.
- Scores and plans are AI estimates for practice only, not official IELTS/PTE results.
- Voice input uses the browser's Web Speech API (best support in Chrome / Edge). Where it is unavailable — or if microphone permission is denied — the app shows a clear message and falls back to typing. This applies to both Speaking Practice and the Speaking section of the Mock Test.
- The Mock Test report is an **estimate** for practice only, not an official IELTS band or PTE score. Its 7-day plan is generated by the AI and always padded/trimmed to 7 days on the server.
- Manual timers run in the browser tab; if the tab is closed or refreshed, an in-progress mock test is lost. Switching the exam or leaving the page mid-test asks for confirmation.
- Streak and saved words live only in this browser's `localStorage` (`bandbuddy_streak_v1`, `bandbuddy_words_v1`, `bandbuddy_daily_v1`); clearing browser data resets them. The dark-mode choice is saved separately in `bandbuddy_theme_v1` (if unset, the device colour preference is used). AI calls use `section`: `writing`, `speaking`, `planner`, `question`, `challenge`, `hinglish`, `mock_questions`, `mock_report`, `assistant_chat`, `assistant_summarize`, `assistant_tasks` or `assistant_study`.
  - `mock_questions` → `{ section, exam }` returns one Writing + one Speaking question for the mock test.
  - `mock_report` → `{ section, exam, parts: { writing, speaking } }` returns the end-of-test report card and 7-day plan (requires at least one attempted section).
  - `assistant_chat` → `{ section, exam, messages: [{ role: 'user' | 'assistant', content }] }` returns `{ reply }`. The server keeps the most recent turns and caps total history size; only `user`/`assistant` roles from the client are accepted.
  - `assistant_summarize` → `{ section, exam, text, length: 'short' | 'medium' | 'detailed' }` returns `{ summary, key_points }` (text: 100–12,000 characters).
  - `assistant_tasks` → `{ section, exam, tasks: [string] | string, startTime: 'HH:MM', durationMinutes }` returns `{ title, summary, schedule: [{ start, end, task, type: 'focus' | 'break' }], priority_tasks, carry_over, tips }` (1–30 tasks, 30–960 minutes).
  - `assistant_study` → `{ section, exam, topic, level: 'simple' | 'standard' | 'advanced' }` returns `{ title, explanation, key_points, examples, practice: [{ question, answer }], tip }`.

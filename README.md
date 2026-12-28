BandBuddy AI

A simple, mobile-friendly practice tool for **IELTS** and **PTE Academic**, built with HTML, CSS, JavaScript and a Vercel serverless function that uses the **Groq API**.

> This is a practice tool, not an official one. All scores are AI estimates.

## Contents

- [Features](#features)
- [Tech Stack](#tech-stack)
- [Project Structure](#project-structure)
- [Getting Started](#getting-started)
- [Deploy on Vercel](#deploy-on-vercel)
- [Notes](#notes)

## Features

### Writing Check

A fresh practice question is generated when the page loads, when you change the exam or task, or when you click **Naya Sawaal**. If you have already typed an answer, the app asks before replacing the question.

| Exam  | Tasks                                        |
| ----- | -------------------------------------------- |
| IELTS | Task 1 (Academic), Task 2 (Essay)            |
| PTE   | Summarize Written Text (SWT), Write Essay (WE) |

You get an estimated score, criterion-wise feedback, strengths, improvements and a rewrite tip. Data for chart-based tasks is shown as text or tables.

### Speaking Practice

| Exam  | Parts                                |
| ----- | ------------------------------------ |
| IELTS | Part 1, Part 2 Cue Card, Part 3      |
| PTE   | Read Aloud, Answer Short Question    |

Includes read aloud, optional voice input with a typing fallback, estimated feedback and a sample answer.

### Mock Test

One Writing and one Speaking question with countdown timers.

| Exam  | Writing | Speaking |
| ----- | ------- | -------- |
| IELTS | 30 min  | 3 min    |
| PTE   | 20 min  | 3 min    |

- Answers are submitted automatically when time ends.
- Empty or very short answers are marked as skipped.
- The report card shows your estimated score, strong and weak points and a 7-day plan.
- If the AI service fails, you can try again or skip that section.

### Study Planner

Enter your level, target, exam date, study time, days per week and weak areas to get milestones, a weekly day-by-day plan and quick tips.

### Daily AI Assistant

| Tool               | What it does |
| ------------------ | ------------ |
| AI Chat Assistant  | Multi-turn chat in English or Hinglish, with sample prompts and Clear chat |
| Text Summarizer    | Summarizes up to 12,000 characters (Short, Medium or Detailed) with 3 to 5 key points |
| Daily Task Planner | Builds a time-blocked schedule with breaks, priorities, carry-over tasks and tips |
| Study Helper       | Explains any topic (Simple, Standard or Advanced) with examples, practice questions and a study tip |

### Learning Tools

- **Daily Challenge:** One new task every day, alternating between Writing and Speaking.
- **Practice Streak:** Counts the days in a row that you practise.
- **Word Coach:** Suggests 5 better words with meanings and example sentences.
- **My Words:** Save useful words and remove them anytime.
- **Hinglish Explanation:** Read your writing or speaking feedback in easy Hinglish, with the same scores.
- **Kaise use karein:** A 3-step guide for new users.

### Design and Reliability

- Mobile-first layout with a dark mode that remembers your choice
- Loading animations and friendly error messages with **Try again**
- Input validation in the browser and on the server
- The Groq API key never reaches the browser

## Tech Stack

| Part      | Technology                   |
| --------- | ---------------------------- |
| Frontend  | HTML, CSS, JavaScript        |
| Backend   | Vercel Serverless Function   |
| AI        | Groq API                     |
| Storage   | Browser `localStorage`       |

## Project Structure

```
Band-Buddy-Ai/
├── api/
│   └── generate.js      # Serverless function that calls Groq
├── assets/fonts/        # Poppins font files
├── index.html           # Page markup
├── app.js               # Frontend logic
├── styles.css           # Base styles
├── premium.css          # Theme and dark mode
├── assistant.css        # Daily AI Assistant styles
├── .env.example         # Sample environment variables
├── package.json
└── vercel.json
```

## Getting Started

You need Node.js 18 or higher and a Groq API key from [console.groq.com](https://console.groq.com/keys).

1. Clone the repository:

   ```bash
   git clone https://github.com/jangra200806-tech/Band-Buddy-Ai.git
   cd Band-Buddy-Ai
   ```

2. Copy `.env.example` to `.env` and add your values:

   ```
   GROQ_API_KEY=your_groq_api_key_here
   GROQ_MODEL=openai/gpt-oss-120b
   ```

3. Run the project:

   ```bash
   npm install -g vercel
   vercel dev
   ```

4. Open `http://localhost:3000`.

Opening `index.html` directly will show the interface, but the AI features will not work.

## Deploy on Vercel

1. Import this repository in [Vercel](https://vercel.com/new).
2. Add `GROQ_API_KEY` and `GROQ_MODEL` under **Settings > Environment Variables**.
3. Click **Deploy**. No build step is needed.

## Notes

- The API key stays on the server and is never sent to the browser. Do not commit your `.env` file.
- Pronunciation is not scored.
- Voice input works best in Chrome and Edge. You can type if it is unavailable.
- Streak, saved words and theme are stored only in your browser.
- Refreshing or closing the tab ends a running mock test.

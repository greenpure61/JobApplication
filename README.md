# JobEz

> Generate tailored cover letters and CVs/résumés from a job posting and your background — powered by Claude.

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Express](https://img.shields.io/badge/Express-5-000000?logo=express&logoColor=white)
![Claude](https://img.shields.io/badge/Claude-Sonnet%204.6-D97757)

A local app that writes cover letters and CVs/résumés from a job posting and your background, using Claude. Pick a mode, choose a tone, and get a ready-to-send result — your background is saved locally between visits.

## ✨ Features

- **Two modes** — Cover Letter writer and CV / Résumé builder
- **Tone control** for cover letters: Professional, Confident & Direct, Warm & Enthusiastic, Concise & Punchy, Formal
- **Live streaming output** — responses render token-by-token as Claude writes them
- **Markdown-rendered CVs** — clean section headings and bullet points, structured for copy-paste
- **No invented details** — the CV builder only uses information you provide, never fabricated employers, dates, or numbers
- **Local persistence** — your background, tone, and mode are remembered between visits via `localStorage`

## 🚀 Setup

1. Add your Anthropic API key to `.env` (already gitignored):
   ```
   ANTHROPIC_API_KEY=sk-ant-...
   ```
   Get a key and credits at [console.anthropic.com](https://console.anthropic.com).

2. Install dependencies:
   ```
   npm install
   ```

## ▶️ Run it

```
npm run app
```

This starts both pieces at once:
- **Frontend** (Vite + React) at http://localhost:5173
- **Backend** (Express) at http://localhost:3001 — holds the API key and proxies requests to Claude with real token streaming

Open http://localhost:5173 in your browser.

You can also run them separately with `npm run dev` (frontend only) and `npm run server` (backend only).

## 🧠 How it works

```
React (browser)  ──fetch──▶  Express (/api/generate)  ──▶  Anthropic API (claude-sonnet-4-6)
                                  ↑ holds ANTHROPIC_API_KEY (.env, never sent to the browser)
```

The backend streams the response back as plain text chunks; the React app reads the stream and renders it live.

# JobEz

A local app that writes cover letters and CVs/résumés from a job posting and your background, using Claude. Two-mode tool (Cover Letter / CV), tone & language controls, your background is saved locally between visits.

## Setup

1. Add your Anthropic API key to `.env` (already gitignored):
   ```
   ANTHROPIC_API_KEY=sk-ant-...
   ```
   Get a key and credits at [console.anthropic.com](https://console.anthropic.com).

2. Install dependencies (already done if you're reading this after setup):
   ```
   npm install
   ```

## Run it

```
npm run app
```

This starts both pieces at once:
- **Frontend** (Vite + React) at http://localhost:5173
- **Backend** (Express) at http://localhost:3001 — holds the API key and proxies requests to Claude with real token streaming

Open http://localhost:5173 in your browser.

You can also run them separately with `npm run dev` (frontend only) and `npm run server` (backend only).

## How it works

```
React (browser)  ──fetch──▶  Express (/api/generate)  ──▶  Anthropic API (claude-sonnet-4-6)
                                  ↑ holds ANTHROPIC_API_KEY (.env, never sent to the browser)
```

The backend streams the response back as plain text chunks; the React app reads the stream and renders it live.

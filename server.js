import 'dotenv/config'
import express from 'express'
import cors from 'cors'
import Anthropic from '@anthropic-ai/sdk'

const apiKey = process.env.ANTHROPIC_API_KEY
const anthropic = apiKey ? new Anthropic({ apiKey }) : null

const app = express()
app.use(cors())
app.use(express.json({ limit: '1mb' }))

app.post('/api/generate', async (req, res) => {
  const { system, message } = req.body || {}
  if (typeof system !== 'string' || typeof message !== 'string' || !system || !message) {
    return res.status(400).json({ error: 'Request must include "system" and "message" strings.' })
  }
  if (!anthropic) {
    return res.status(500).json({ error: 'ANTHROPIC_API_KEY is not set. Add it to jobez/.env and restart the server.' })
  }

  res.setHeader('Content-Type', 'text/plain; charset=utf-8')
  res.setHeader('Cache-Control', 'no-cache')

  try {
    const stream = anthropic.messages.stream({
      model: 'claude-sonnet-4-6',
      max_tokens: 2048,
      system,
      messages: [{ role: 'user', content: message }],
    })

    stream.on('text', (delta) => res.write(delta))
    await stream.finalMessage()
    res.end()
  } catch (err) {
    console.error('Anthropic generation failed:', err)
    if (!res.headersSent) {
      res.status(502).json({ error: 'Generation failed. Check the server logs and your API key.' })
    } else {
      res.end()
    }
  }
})

const GITHUB_USERNAME_RE = /^[A-Za-z0-9](?:[A-Za-z0-9-]{0,37}[A-Za-z0-9])?$/

app.get('/api/github/:username', async (req, res) => {
  const username = (req.params.username || '').trim()
  if (!GITHUB_USERNAME_RE.test(username)) {
    return res.status(400).json({ error: 'That doesn’t look like a valid GitHub username.' })
  }

  const headers = {
    'User-Agent': 'jobez-app',
    'Accept': 'application/vnd.github+json',
  }
  if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`

  try {
    const [profileRes, reposRes] = await Promise.all([
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}`, { headers }),
      fetch(`https://api.github.com/users/${encodeURIComponent(username)}/repos?type=owner&sort=pushed&per_page=100`, { headers }),
    ])

    if (profileRes.status === 404) {
      return res.status(404).json({ error: `No GitHub user found for "${username}".` })
    }
    if (!profileRes.ok) {
      return res.status(502).json({ error: 'GitHub did not respond as expected. Try again shortly.' })
    }

    const profile = await profileRes.json()
    const repos = reposRes.ok ? await reposRes.json() : []

    const top = (Array.isArray(repos) ? repos : [])
      .filter((r) => !r.fork && !r.private)
      .sort((a, b) => b.stargazers_count - a.stargazers_count)
      .slice(0, 6)

    const lines = []
    lines.push(`GitHub — @${profile.login}${profile.name ? ' (' + profile.name + ')' : ''}`)
    if (profile.bio) lines.push(profile.bio)
    const meta = [profile.company, profile.location].filter(Boolean).join(' · ')
    if (meta) lines.push(meta)
    if (profile.blog) lines.push(profile.blog)
    lines.push(`${profile.public_repos} public repos · ${profile.followers} followers`)

    if (top.length) {
      lines.push('')
      lines.push('Notable repositories:')
      for (const r of top) {
        const bits = [r.language, r.stargazers_count ? `★ ${r.stargazers_count}` : null].filter(Boolean).join(', ')
        lines.push(`- ${r.name}${bits ? ' (' + bits + ')' : ''}${r.description ? ' — ' + r.description : ''}`)
      }
    }

    res.json({ login: profile.login, summary: lines.join('\n') })
  } catch (err) {
    console.error('GitHub import failed:', err)
    res.status(502).json({ error: 'Could not reach GitHub. Try again shortly.' })
  }
})

const PORT = process.env.PORT || 3001
app.listen(PORT, () => {
  console.log(`JobEz backend listening on http://localhost:${PORT}`)
  if (!apiKey) {
    console.warn('ANTHROPIC_API_KEY is not set — add it to jobez/.env to enable generation.')
  }
})

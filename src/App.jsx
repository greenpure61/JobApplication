import { useState, useRef, useEffect, useCallback } from 'react'
import './index.css'

const TONES = [
  { value: 'professional', label: 'Professional' },
  { value: 'confident & direct', label: 'Confident & Direct' },
  { value: 'warm & enthusiastic', label: 'Warm & Enthusiastic' },
  { value: 'concise & punchy', label: 'Concise & Punchy' },
  { value: 'formal', label: 'Formal' },
]

const LETTER_SYSTEM =
  "You are an expert job application writer. Write a compelling, ready-to-send cover letter that matches the applicant's experience to the specific job requirements. Keep it 3–4 paragraphs, avoid generic filler phrases, and end with a confident call to action. Output only the cover letter text."

const CV_SYSTEM =
  "You are an expert CV / résumé writer. Build a clean, professional, ready-to-use CV using ONLY the details the applicant provides — never invent employers, job titles, dates, degrees, metrics, or contact information. If a target role or job posting is supplied, prioritize and phrase the experience to match it. Structure the CV with clear markdown section headings (use '##' for sections such as Summary, Experience, Skills, Education) and concise, achievement-focused bullet points (start each with '- ') led by strong action verbs; quantify impact only where the applicant gave numbers. Put the applicant's name as a single '# ' heading at the top only if they provided it, followed by any contact details they gave on one line. Never use bracketed placeholders like [Your Name]. Output the CV as plain markdown only."

const MODES = {
  letter: {
    title: 'Cover Letter', emph: 'Writer',
    sub: 'Paste a posting and your background. Pick a tone. Get a ready-to-send letter.',
    leftName: 'Job Posting', leftReq: true,
    leftPlaceholder: 'Paste the full job description here — title, responsibilities, requirements, company details…',
    button: 'Generate Letter', busy: 'Writing…',
    outName: 'Your Cover Letter',
    empty: 'Your generated letter will appear here, streamed line by line.',
    system: LETTER_SYSTEM, formatted: false,
  },
  cv: {
    title: 'CV / Résumé', emph: 'Builder',
    sub: 'Drop in your background. Optionally target a role. Get a structured, ready-to-use CV.',
    leftName: 'Target Role · optional', leftReq: false,
    leftPlaceholder: 'Optional — paste a job posting or role to tailor your CV toward. Leave blank for a general CV.',
    button: 'Build CV', busy: 'Building…',
    outName: 'Your CV / Résumé',
    empty: 'Your structured CV will appear here, section by section.',
    system: CV_SYSTEM, formatted: true,
  },
}

// Minimal markdown renderer for CV output (headings, bullets, bold, paragraphs)
function renderInline(text, keyBase) {
  const parts = text.split(/(\*\*[^*]+\*\*)/g)
  return parts.map((p, i) => {
    if (/^\*\*[^*]+\*\*$/.test(p)) {
      return <strong key={keyBase + '-' + i}>{p.slice(2, -2)}</strong>
    }
    return p
  })
}

function renderMarkdown(src) {
  const lines = src.split('\n')
  const out = []
  let bullets = null
  const flush = () => {
    if (bullets && bullets.length) {
      out.push(<ul className="cv-list" key={'ul-' + out.length}>{bullets}</ul>)
    }
    bullets = null
  }
  lines.forEach((raw, idx) => {
    const line = raw.replace(/\s+$/, '')
    if (/^#\s+/.test(line)) {
      flush()
      out.push(<h2 className="cv-name" key={idx}>{renderInline(line.replace(/^#\s+/, ''), idx)}</h2>)
    } else if (/^##\s+/.test(line)) {
      flush()
      out.push(<h3 className="cv-section" key={idx}>{renderInline(line.replace(/^##\s+/, ''), idx)}</h3>)
    } else if (/^###\s+/.test(line)) {
      flush()
      out.push(<h4 className="cv-sub" key={idx}>{renderInline(line.replace(/^###\s+/, ''), idx)}</h4>)
    } else if (/^\s*[-*•]\s+/.test(line)) {
      if (!bullets) bullets = []
      bullets.push(<li key={idx}>{renderInline(line.replace(/^\s*[-*•]\s+/, ''), idx)}</li>)
    } else if (line.trim() === '') {
      flush()
    } else {
      flush()
      out.push(<p className="cv-p" key={idx}>{renderInline(line, idx)}</p>)
    }
  })
  flush()
  return out
}

const BG_KEY = 'jobez.background'
const TONE_KEY = 'jobez.tone'
const MODE_KEY = 'jobez.mode'
const LANG_KEY = 'jobez.lang'

const LANGS = {
  en: { code: 'en', label: 'EN', name: 'English' },
  da: { code: 'da', label: 'DA', name: 'Danish (Dansk)' },
}

function App() {
  const [job, setJob] = useState('')
  const [background, setBackground] = useState(() => {
    try { return localStorage.getItem(BG_KEY) || '' } catch { return '' }
  })
  const [tone, setTone] = useState(() => {
    try { return localStorage.getItem(TONE_KEY) || 'professional' } catch { return 'professional' }
  })
  const [bgSaved, setBgSaved] = useState(() => {
    try { return !!(localStorage.getItem(BG_KEY) || '').trim() } catch { return false }
  })
  const [mode, setMode] = useState(() => {
    try { return localStorage.getItem(MODE_KEY) === 'cv' ? 'cv' : 'letter' } catch { return 'letter' }
  })
  const [lang, setLang] = useState(() => {
    try { return localStorage.getItem(LANG_KEY) === 'da' ? 'da' : 'en' } catch { return 'en' }
  })
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [text, setText] = useState('')        // accumulated streamed output
  const [streaming, setStreaming] = useState(false)
  const [copied, setCopied] = useState(false)

  const [importOpen, setImportOpen] = useState(false)
  const [ghUsername, setGhUsername] = useState('')
  const [ghLoading, setGhLoading] = useState(false)
  const [ghError, setGhError] = useState('')
  const [ghDone, setGhDone] = useState('')
  const [liText, setLiText] = useState('')

  const abortRef = useRef(null)
  const saveTimer = useRef(null)
  const firstBg = useRef(true)

  // Persist background (debounced) — write once typed the first time, restore on return
  useEffect(() => {
    if (firstBg.current) { firstBg.current = false; return }
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => {
      try {
        if (background.trim()) {
          localStorage.setItem(BG_KEY, background)
          setBgSaved(true)
        } else {
          localStorage.removeItem(BG_KEY)
          setBgSaved(false)
        }
      } catch { /* ignore storage errors */ }
    }, 500)
    return () => clearTimeout(saveTimer.current)
  }, [background])

  // Persist tone choice
  useEffect(() => {
    try { localStorage.setItem(TONE_KEY, tone) } catch { /* ignore storage errors */ }
  }, [tone])

  // Persist mode
  useEffect(() => {
    try { localStorage.setItem(MODE_KEY, mode) } catch { /* ignore storage errors */ }
  }, [mode])

  // Persist language
  useEffect(() => {
    try { localStorage.setItem(LANG_KEY, lang) } catch { /* ignore storage errors */ }
  }, [lang])

  const switchMode = useCallback((next) => {
    if (next === mode) return
    if (abortRef.current) abortRef.current.abort()
    setMode(next)
    setText(''); setStreaming(false); setLoading(false)
    setError(''); setCopied(false)
  }, [mode])

  const clearSavedBg = useCallback(() => {
    try { localStorage.removeItem(BG_KEY) } catch { /* ignore storage errors */ }
    setBackground('')
    setBgSaved(false)
  }, [])

  const appendToBackground = useCallback((block) => {
    setBackground((prev) => {
      const trimmed = prev.trimEnd()
      return trimmed ? trimmed + '\n\n' + block : block
    })
  }, [])

  const importGithub = useCallback(async () => {
    const username = ghUsername.trim().replace(/^@/, '').replace(/^https?:\/\/(www\.)?github\.com\//i, '').replace(/\/.*$/, '')
    if (!username) {
      setGhError('Enter a GitHub username.')
      return
    }
    setGhLoading(true)
    setGhError('')
    setGhDone('')
    try {
      const res = await fetch('/api/github/' + encodeURIComponent(username))
      const data = await res.json().catch(() => null)
      if (!res.ok) {
        setGhError((data && data.error) || 'Could not fetch that GitHub profile.')
        return
      }
      appendToBackground(data.summary)
      setGhDone(data.login || username)
      setGhUsername('')
    } catch {
      setGhError('Could not reach GitHub. Try again.')
    } finally {
      setGhLoading(false)
    }
  }, [ghUsername, appendToBackground])

  const addLinkedIn = useCallback(() => {
    const trimmed = liText.trim()
    if (!trimmed) return
    appendToBackground('LinkedIn profile (exported):\n' + trimmed)
    setLiText('')
  }, [liText, appendToBackground])

  const generate = useCallback(async () => {
    if (loading || streaming) return
    setError('')
    setCopied(false)
    const cfg = MODES[mode]

    if (!background.trim()) {
      setError('Add your background & skills on the right to continue.')
      return
    }
    if (cfg.leftReq && !job.trim()) {
      setError('Add the job posting on the left to continue.')
      return
    }

    let userMessage
    const langName = LANGS[lang].name
    const langLine = '\n\nIMPORTANT: Write the entire output in ' + langName + '. Use natural, fluent, native-level ' + langName + ' — do not translate literally. Keep proper nouns (names, companies, technologies) as given.'
    if (mode === 'letter') {
      const toneLabel = (TONES.find(t => t.value === tone) || {}).label || tone
      userMessage =
        'Tone: ' + toneLabel + '\n\n' +
        '=== JOB POSTING ===\n' + job.trim() + '\n\n' +
        '=== APPLICANT BACKGROUND & SKILLS ===\n' + background.trim() + '\n\n' +
        'Write the cover letter now in a ' + tone + ' tone. Do not use bracketed placeholders such as [Your Name] or [Company]; if a detail is unknown, write naturally around it.' + langLine
    } else {
      userMessage =
        (job.trim()
          ? '=== TARGET ROLE / JOB POSTING ===\n' + job.trim() + '\n\n'
          : 'No specific target role provided — produce a strong general-purpose CV.\n\n') +
        '=== APPLICANT BACKGROUND & SKILLS ===\n' + background.trim() + '\n\n' +
        'Build the CV now as plain markdown. Use only the details above; do not invent any facts, dates, or contact info.' + langLine
    }

    setLoading(true)
    setText('')

    const controller = new AbortController()
    abortRef.current = controller

    try {
      const res = await fetch('/api/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ system: cfg.system, message: userMessage }),
        signal: controller.signal,
      })

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null)
        setError((data && data.error) || 'Something went wrong. Try again.')
        setLoading(false)
        return
      }

      setLoading(false)
      setStreaming(true)

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      let acc = ''
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        acc += decoder.decode(value, { stream: true })
        setText(acc)
      }
      acc += decoder.decode()
      setText(acc)

      if (!acc.trim()) {
        setError('Nothing came back — try again in a moment.')
      }
    } catch (e) {
      if (e.name !== 'AbortError') {
        setError('Something went wrong. Try again.')
      }
    } finally {
      setLoading(false)
      setStreaming(false)
      abortRef.current = null
    }
  }, [job, background, tone, loading, streaming, mode, lang])

  const copy = useCallback(async () => {
    if (!text) return
    try {
      await navigator.clipboard.writeText(text)
    } catch {
      const ta = document.createElement('textarea')
      ta.value = text; document.body.appendChild(ta); ta.select()
      try { document.execCommand('copy') } catch { /* ignore copy fallback errors */ }
      document.body.removeChild(ta)
    }
    setCopied(true)
    setTimeout(() => setCopied(false), 1800)
  }, [text])

  const hasOutput = text.length > 0 || streaming
  const cfg = MODES[mode]
  const busy = loading || streaming

  return (
    <div className="wrap">
      <header className="head">
        <div>
          <p className="mark">JobEz · Application Studio</p>
          <h1>{cfg.title} <em>{cfg.emph}</em></h1>
        </div>
        <p className="sub">{cfg.sub}</p>
      </header>

      <div className="modebar-row">
        <div className="modebar" role="tablist" aria-label="Output type">
          <button
            role="tab"
            aria-selected={mode === 'letter'}
            className={'mode-tab' + (mode === 'letter' ? ' on' : '')}
            onClick={() => switchMode('letter')}
          >Cover Letter</button>
          <button
            role="tab"
            aria-selected={mode === 'cv'}
            className={'mode-tab' + (mode === 'cv' ? ' on' : '')}
            onClick={() => switchMode('cv')}
          >CV / Résumé</button>
        </div>

        <div className="langbar" aria-label="Output language">
          <span className="lang-label">Output</span>
          <div className="lang-toggle">
            <button
              className={'lang-opt' + (lang === 'en' ? ' on' : '')}
              aria-pressed={lang === 'en'}
              onClick={() => setLang('en')}
            >EN</button>
            <button
              className={'lang-opt' + (lang === 'da' ? ' on' : '')}
              aria-pressed={lang === 'da'}
              onClick={() => setLang('da')}
            >DA</button>
          </div>
        </div>
      </div>

      <div className="panels">
        <div className="field">
          <div className="field-label">
            <span className="name">{cfg.leftName}</span>
            <span className="idx">01</span>
          </div>
          <textarea
            value={job}
            onChange={(e) => setJob(e.target.value)}
            placeholder={cfg.leftPlaceholder}
          />
        </div>

        <div className="field">
          <div className="field-label">
            <span className="name">Your Background &amp; Skills</span>
            <span className="field-label-right">
              <button
                type="button"
                className={'import-toggle' + (importOpen ? ' on' : '')}
                aria-expanded={importOpen}
                onClick={() => setImportOpen((o) => !o)}
              >{importOpen ? 'Close import' : '+ Import'}</button>
              {bgSaved ? (
                <span className="saved-tag">
                  <span className="saved-dot" />Saved
                  <button type="button" className="clear-link" onClick={clearSavedBg}>Clear</button>
                </span>
              ) : (
                <span className="idx">02</span>
              )}
            </span>
          </div>

          {importOpen ? (
            <div className="import-panel">
              <p className="import-hint">Pull in details from GitHub or LinkedIn — they're appended to your background below, so you can edit or trim anything before generating.</p>

              <div className="import-row">
                <span className="import-label">GitHub</span>
                <input
                  className="import-input"
                  type="text"
                  value={ghUsername}
                  onChange={(e) => { setGhUsername(e.target.value); setGhError(''); setGhDone('') }}
                  placeholder="username, e.g. octocat"
                  onKeyDown={(e) => { if (e.key === 'Enter') importGithub() }}
                />
                <button type="button" className="import-btn" onClick={importGithub} disabled={ghLoading}>
                  {ghLoading ? <span className="spinner spinner-dark" /> : null}
                  {ghLoading ? 'Fetching…' : 'Fetch'}
                </button>
              </div>
              {ghError ? <p className="import-msg err">{ghError}</p> : null}
              {ghDone && !ghError ? <p className="import-msg ok">Imported @{ghDone} from GitHub — added to your background.</p> : null}

              <div className="import-row import-row-li">
                <span className="import-label">LinkedIn</span>
                <textarea
                  className="import-textarea"
                  value={liText}
                  onChange={(e) => setLiText(e.target.value)}
                  placeholder="LinkedIn has no public API — open your profile → “Resources” → “Save to PDF” (or Settings → “Get a copy of your data”), then paste the text here."
                />
              </div>
              <div className="import-row-actions">
                <button type="button" className="import-btn" onClick={addLinkedIn} disabled={!liText.trim()}>Add to background</button>
              </div>
            </div>
          ) : null}

          <textarea
            value={background}
            onChange={(e) => setBackground(e.target.value)}
            placeholder="Your experience, key skills, achievements, years in the field, anything relevant…"
          />
        </div>
      </div>

      <div className="controls">
        {mode === 'letter' ? (
          <div className="tone">
            <label htmlFor="tone-select">Tone</label>
            <div className="select-shell">
              <select id="tone-select" value={tone} onChange={(e) => setTone(e.target.value)}>
                {TONES.map(t => (
                  <option key={t.value} value={t.value}>{t.label}</option>
                ))}
              </select>
              <span className="chev">▼</span>
            </div>
          </div>
        ) : (
          <div className="tone">
            <label>Source</label>
            <p className="src-note">Built from your saved background{job.trim() ? ', tailored to the role on the left' : ''}.</p>
          </div>
        )}

        <button className="btn" onClick={generate} disabled={busy}>
          {busy ? <span className="spinner" /> : null}
          {busy ? cfg.busy : cfg.button}
        </button>
      </div>

      {error ? (
        <div className="error"><span className="dot" />{error}</div>
      ) : null}

      <section className="output-wrap">
        <div className="output-head">
          <span className="name">{cfg.outName}</span>
          {text && !streaming ? (
            <button className={'copy-btn' + (copied ? ' done' : '')} onClick={copy}>
              {copied ? '✓ Copied' : 'Copy'}
            </button>
          ) : null}
        </div>
        <div className="output-body">
          {hasOutput ? (
            cfg.formatted ? (
              <div className="cv">
                {renderMarkdown(text)}
                {streaming ? <span className="caret" /> : null}
              </div>
            ) : (
              <p className="letter">
                {text}
                {streaming ? <span className="caret" /> : null}
              </p>
            )
          ) : (
            <p className="empty">
              <span className="pill">Awaiting input.</span> {cfg.empty}
            </p>
          )}
        </div>
      </section>
    </div>
  )
}

export default App

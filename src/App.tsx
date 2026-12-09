import { useDeferredValue, useMemo, useState } from 'react'
import { CODE_CLOSE, CODE_OPEN, explain, type Lang } from './explain'
import { Guide } from './guide/Guide'
import { SAMPLES } from './samples'

const CODE_KEY = 'linewise:code'
const LANG_KEY = 'linewise:lang'
const MAX = 400 // lines; past this the list gets long enough to stop being useful

const UI = {
  en: {
    title: 'Every line of code, in plain words.',
    lede: 'Paste JavaScript or TypeScript (React too) and read what each line does, in English or Egyptian Arabic. No AI: the explanations come from rules, and your code never leaves this page.',
    label: 'Your code',
    placeholder: 'Paste some JavaScript or TypeScript here…',
    try: 'Try:',
    clear: 'Clear',
    lang: 'Explain in',
    out: 'Line by line',
    empty: 'Paste code above, or pick an example, and the explanation shows up here as you type.',
    too: `Only the first ${MAX} lines are explained.`,
    blank: 'blank',
  },
  ar: {
    title: 'كل سطر في الكود، بكلام عادي.',
    lede: 'حط كود JavaScript أو TypeScript (و React كمان) واقرا كل سطر بيعمل إيه، بالإنجليزي أو بالمصري. من غير AI: الشرح جاي من قواعد، والكود بتاعك مش بيخرج من الصفحة دي.',
    label: 'الكود بتاعك',
    placeholder: 'حط هنا كود JavaScript أو TypeScript…',
    try: 'جرّب:',
    clear: 'امسح',
    lang: 'اشرح بـ',
    out: 'سطر سطر',
    empty: 'حط كود فوق أو اختار مثال، والشرح هيظهر هنا وإنت بتكتب.',
    too: `أول ${MAX} سطر بس اللي بيتشرحوا.`,
    blank: 'فاضي',
  },
} as const

/** turns the explainer's code markers into <code> */
function Note({ text }: { text: string }) {
  const parts = text.split(new RegExp(`${CODE_OPEN}|${CODE_CLOSE}`))
  return <>{parts.map((p, i) => (i % 2 ? <code key={i} dir="ltr">{p}</code> : p))}</>
}

export default function App() {
  const [source, setSource] = useState(() => localStorage.getItem(CODE_KEY) ?? SAMPLES[0].code)
  const [lang, setLang] = useState<Lang>(() => (localStorage.getItem(LANG_KEY) === 'ar' ? 'ar' : 'en'))
  const deferred = useDeferredValue(source)
  const t = UI[lang]

  const result = useMemo(() => {
    const lines = deferred.split('\n')
    return explain(lines.slice(0, MAX).join('\n'), lang)
  }, [deferred, lang])
  const truncated = deferred.split('\n').length > MAX

  const edit = (v: string) => {
    setSource(v)
    localStorage.setItem(CODE_KEY, v)
  }
  const pickLang = (l: Lang) => {
    setLang(l)
    localStorage.setItem(LANG_KEY, l)
  }

  return (
    <div className="page" lang={lang === 'ar' ? 'ar-EG' : 'en'} dir={lang === 'ar' ? 'rtl' : 'ltr'}>
      <header className="top">
        <a className="brand" href="/" dir="ltr">
          <img src="/favicon.svg" alt="" width="26" height="26" />
          Linewise
        </a>
        <a className="gh" href="https://github.com/odxdx/linewise" dir="ltr">
          Source on GitHub
        </a>
      </header>

      <section className="hero">
        <h1>{t.title}</h1>
        <p>{t.lede}</p>
      </section>

      <section className="input" aria-label={t.label}>
        <div className="bar">
          <div className="samples">
            <span>{t.try}</span>
            {SAMPLES.map((s) => (
              <button key={s.name} type="button" className="chip" onClick={() => edit(s.code)} aria-pressed={source === s.code} dir="ltr">
                {s.name}
              </button>
            ))}
          </div>
          <div className="lang" role="group" aria-label={t.lang}>
            <span>{t.lang}</span>
            <button type="button" aria-pressed={lang === 'en'} onClick={() => pickLang('en')}>
              English
            </button>
            <button type="button" aria-pressed={lang === 'ar'} onClick={() => pickLang('ar')} lang="ar-EG">
              مصري
            </button>
          </div>
        </div>
        <label className="sr-only" htmlFor="code">
          {t.label}
        </label>
        <textarea
          id="code"
          dir="ltr"
          spellCheck={false}
          autoCapitalize="off"
          autoComplete="off"
          value={source}
          placeholder={t.placeholder}
          onChange={(e) => edit(e.target.value)}
          rows={Math.min(18, Math.max(8, source.split('\n').length + 1))}
        />
        {source && (
          <button type="button" className="clear" onClick={() => edit('')}>
            {t.clear}
          </button>
        )}
      </section>

      <section className="output" aria-labelledby="out-title" aria-live="polite">
        <h2 id="out-title">{t.out}</h2>
        {result.error && <p className="error">{result.error}</p>}
        {truncated && <p className="error">{t.too}</p>}
        {!source.trim() ? (
          <p className="empty">{t.empty}</p>
        ) : (
          <ol className="lines">
            {result.lines.map((l) =>
              l.kind === 'blank' ? (
                <li key={l.n} className="row blank" aria-label={`${l.n}: ${t.blank}`}>
                  <span className="num">{l.n}</span>
                </li>
              ) : (
                <li key={l.n} className={`row ${l.kind}`}>
                  <span className="num" aria-hidden="true">
                    {l.n}
                  </span>
                  <pre className="src" dir="ltr">
                    <code>{l.code}</code>
                  </pre>
                  <p className="note" dir="auto">
                    {l.notes.length ? l.notes.map((n, i) => <span key={i}><Note text={n} /> </span>) : '—'}
                  </p>
                </li>
              ),
            )}
          </ol>
        )}
      </section>

      <footer className="foot" dir="ltr">
        Built by <a href="https://omar-walied-portfolio.vercel.app">Omar Waleed</a>. Linewise runs in your browser and never sends your code anywhere.
      </footer>
      <Guide />
    </div>
  )
}

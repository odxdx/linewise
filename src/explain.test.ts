// Self-check for the explainer: `npm test`. Prints the sample in both languages and asserts the basics.
import assert from 'node:assert/strict'
import { CODE_CLOSE, CODE_OPEN, explain } from './explain.ts'
import { SAMPLES } from './samples.ts'

const plain = (s: string) => s.replaceAll(CODE_OPEN, '`').replaceAll(CODE_CLOSE, '`')
for (const s of SAMPLES) {
  for (const lang of ['en', 'ar'] as const) {
    const { lines, error } = explain(s.code, lang)
    assert.equal(error, undefined, `${s.name} should parse`)
    assert.equal(lines.length, s.code.split('\n').length)
    for (const l of lines) if (l.kind !== 'blank' && l.kind !== 'comment') assert.ok(l.notes.length, `${s.name} line ${l.n} has a note`)
    if (process.argv.includes('--print')) for (const l of lines) console.log(String(l.n).padStart(3), l.code.padEnd(50).slice(0, 50), '│', plain(l.notes.join(' ')))
  }
}

const r0 = explain('const a = 1\nif (a > 0) {\n  console.log("hi")\n} else {\n  a++\n}', 'en')
const r = { lines: r0.lines.map((l) => ({ ...l, notes: l.notes.map(plain) })) }
assert.match(r.lines[0].notes[0], /constant `a`.*`1`/)
assert.match(r.lines[1].notes[0], /Checks if `a` is greater than `0`/)
assert.match(r.lines[2].notes[0], /Prints the text `"hi"` to the console/)
assert.match(r.lines[3].notes.join(' '), /Otherwise/)
assert.match(r.lines[5].notes[0], /Closes what started on line 2/)
assert.ok(explain('const = ;', 'en').error, 'broken code reports an error')
console.log('explain: all checks passed')

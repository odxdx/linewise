# Linewise

Every line of code, in plain words. Paste JavaScript or TypeScript (React and JSX too) and Linewise writes a short note for each line explaining what it does, in English or Egyptian Arabic.

## Features

- One note per line: declarations, functions, calls, conditions, loops, returns, imports, classes, types and JSX
- Common calls get real explanations: `fetch`, `map`, `filter`, `useState`, `useEffect`, `setTimeout`, `JSON.parse` and more
- Closing lines point back to the line they close
- English or Egyptian Arabic (مصري), switchable at any time
- Four examples to try, and your last code is kept in the browser
- No AI and no server: the code never leaves the page

**Lino, the guide**
- A small 3D highlighter pen in the bottom-left corner: it follows the pointer, blinks, and pops its cap to swipe a highlight when clicked
- Short lines in English and Egyptian Arabic (`src/guide/lines.ts`)
- No voice: soft typewriter ticks made with Web Audio, silent until you interact, with a mute button
- The 3D loads only once the page is idle, and holds still with `prefers-reduced-motion`

## How it works

[`@babel/parser`](https://babeljs.io/docs/babel-parser) turns the code into a syntax tree in the browser. `src/explain.ts` walks the tree and writes one sentence per statement from fixed rules, then fills in lines that only hold part of a bigger expression (object keys, JSX children) and lines that only close a block. The same code always gets the same explanation.

## Run it locally

```bash
npm install
npm run dev     # http://localhost:5173
npm test        # explainer self-check (add --print to see the notes)
npm run build   # type-check and build to dist/
```

## Limits

- JavaScript and TypeScript only. Other languages show an error.
- The notes describe what the code says, not why. Unusual patterns fall back to quoting the code.
- Only the first 400 lines are explained.

## Credits

Lino is modelled in code from three.js primitives (`src/guide/lino3d.ts`): no third-party model, texture or sound files. [three.js](https://threejs.org) is MIT licensed.

## License

[MIT](LICENSE) © Omar Waleed

---

Built by [Omar Waleed](https://omar-walied-portfolio.vercel.app).

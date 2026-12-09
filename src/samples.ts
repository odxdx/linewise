/** Example code visitors can load with one click. */
export const SAMPLES: { name: string; code: string }[] = [
  {
    name: 'Fetch and filter',
    code: `// Load the users and keep the active ones
async function getActiveUsers(limit = 10) {
  const res = await fetch('/api/users')
  if (!res.ok) {
    throw new Error('Could not load users')
  }
  const users = await res.json()
  const active = users.filter((u) => u.active)
  return active.slice(0, limit)
}`,
  },
  {
    name: 'React counter',
    code: `import { useState } from 'react'

export default function Counter() {
  const [count, setCount] = useState(0)

  return (
    <button onClick={() => setCount(count + 1)}>
      Clicked {count} times
    </button>
  )
}`,
  },
  {
    name: 'Loop and total',
    code: `const prices = [120, 80, 45]
let total = 0

for (const price of prices) {
  if (price > 100) continue
  total += price
}

console.log(\`Total: \${total}\`)`,
  },
  {
    name: 'TypeScript class',
    code: `interface Point {
  x: number
  y: number
}

class Vector implements Point {
  constructor(public x: number, public y: number) {}

  length(): number {
    return Math.sqrt(this.x ** 2 + this.y ** 2)
  }
}`,
  },
]

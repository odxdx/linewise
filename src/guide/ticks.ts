/**
 * Lino has no voice: each line plays a few soft typewriter ticks made on the spot with Web Audio
 * (no audio files). Silent until the visitor has clicked, tapped or pressed a key, and when muted.
 */
const MUTE_KEY = 'linewise-guide-muted'

let unlocked = false
const UNLOCK = ['pointerdown', 'keydown', 'touchstart'] as const
const unlock = () => {
  unlocked = true
  for (const e of UNLOCK) window.removeEventListener(e, unlock, true)
}
for (const e of UNLOCK) window.addEventListener(e, unlock, { capture: true, passive: true })

export const isMuted = () => localStorage.getItem(MUTE_KEY) === '1'
export function setMuted(m: boolean) {
  if (m) localStorage.setItem(MUTE_KEY, '1')
  else localStorage.removeItem(MUTE_KEY)
}

let ctx: AudioContext | null = null
let noise: AudioBuffer | null = null
export function tick(text: string) {
  if (!unlocked || isMuted()) return
  try {
    ctx ??= new AudioContext()
  } catch {
    return
  }
  void ctx.resume()
  if (!noise) {
    noise = ctx.createBuffer(1, Math.floor(ctx.sampleRate * 0.03), ctx.sampleRate)
    const d = noise.getChannelData(0)
    for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length)
  }
  const n = Math.min(7, Math.max(3, Math.ceil(text.split(/\s+/).length / 2)))
  let t = ctx.currentTime + 0.02
  for (let i = 0; i < n; i++) {
    // a key tick: a short burst of filtered noise; the last one rings like the carriage bell
    const src = ctx.createBufferSource()
    src.buffer = noise
    const band = ctx.createBiquadFilter()
    band.type = 'bandpass'
    band.frequency.value = 2200 + Math.random() * 1400
    band.Q.value = 3
    const env = ctx.createGain()
    env.gain.setValueAtTime(0.35, t)
    env.gain.exponentialRampToValueAtTime(0.0001, t + 0.03)
    src.connect(band).connect(env).connect(ctx.destination)
    src.start(t)
    t += 0.07 + Math.random() * 0.05
  }
  const bell = ctx.createOscillator()
  const ring = ctx.createGain()
  bell.type = 'sine'
  bell.frequency.value = 1760
  ring.gain.setValueAtTime(0.0001, t)
  ring.gain.exponentialRampToValueAtTime(0.05, t + 0.005)
  ring.gain.exponentialRampToValueAtTime(0.0001, t + 0.35)
  bell.connect(ring).connect(ctx.destination)
  bell.start(t)
  bell.stop(t + 0.36)
}

/**
 * Lino, Linewise's guide: a chunky orange highlighter pen with big eyes, built in code from three.js
 * primitives. No model files, nothing to license.
 *
 * Loaded lazily by Guide.tsx. It looks toward the pointer, sways and blinks; poke() pops its cap off
 * and swipes a highlight stripe across, the way you'd mark a line you finally understood. With reduced
 * motion it holds still and only redraws when something changes.
 */
import {
  AmbientLight,
  BoxGeometry,
  CapsuleGeometry,
  CylinderGeometry,
  DirectionalLight,
  Group,
  HemisphereLight,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  PlaneGeometry,
  Scene,
  SphereGeometry,
  WebGLRenderer,
} from 'three'

type Options = {
  canvas: HTMLCanvasElement
  /** element the gaze is measured from */
  anchor: HTMLElement
  reducedMotion: boolean
  /** 0..1, how open the mouth is right now (read each frame) */
  mouth: () => number
}

export type Lino = { poke: () => void; dispose: () => void }

const mat = (color: string, roughness = 0.5, metalness = 0) => new MeshStandardMaterial({ color, roughness, metalness })
const clamp = (v: number, a: number, b: number) => Math.min(b, Math.max(a, v))

export function startLino({ canvas, anchor, reducedMotion, mouth }: Options): Lino {
  const renderer = new WebGLRenderer({ canvas, alpha: true, antialias: true, powerPreference: 'low-power' })
  renderer.setPixelRatio(Math.min(2, window.devicePixelRatio || 1))
  const scene = new Scene()
  const camera = new PerspectiveCamera(30, 1, 0.1, 50)
  camera.position.set(0, 0.3, 7)
  camera.lookAt(0, 0.15, 0)

  scene.add(new HemisphereLight('#fff6ea', '#3a2c24', 1.5))
  scene.add(new AmbientLight('#ffffff', 0.3))
  const key = new DirectionalLight('#ffffff', 2.2)
  key.position.set(2.5, 3.5, 4)
  scene.add(key)

  const orange = mat('#e0662b', 0.45)
  const orangeDark = mat('#a8431a', 0.55)
  const label = mat('#f8f6f0', 0.6)
  const ink = mat('#17181c', 0.5)
  const white = mat('#ffffff', 0.3)
  const tipMat = mat('#ffd23f', 0.4)
  const glow = new MeshStandardMaterial({ color: '#ffe066', transparent: true, opacity: 0.75, roughness: 1, emissive: '#ffcc33', emissiveIntensity: 0.4 })
  const mats = [orange, orangeDark, label, ink, white, tipMat, glow]

  const lino = new Group()
  scene.add(lino)
  const body = new Group()
  lino.add(body)

  /* ---- the pen: a fat capsule body with a paper label ---- */
  const barrel = new Mesh(new CapsuleGeometry(0.62, 1.5, 8, 32), orange)
  body.add(barrel)
  const band = new Mesh(new CylinderGeometry(0.635, 0.635, 0.7, 32, 1, true), label)
  band.position.y = -0.25
  body.add(band)
  // three "lines of text" printed on the label, the middle one highlighted
  for (const [i, w] of [0.5, 0.7, 0.4].entries()) {
    const stroke = new Mesh(new BoxGeometry(w, 0.05, 0.02), i === 1 ? tipMat : ink)
    stroke.position.set(0, -0.08 - i * 0.16, 0.64)
    body.add(stroke)
  }
  // the end plug at the bottom
  const plug = new Mesh(new CylinderGeometry(0.4, 0.5, 0.14, 24), orangeDark)
  plug.position.y = -1.36
  body.add(plug)

  /* ---- the cap with its chisel tip underneath ---- */
  const tip = new Mesh(new BoxGeometry(0.34, 0.34, 0.14), tipMat)
  tip.position.y = 1.4
  tip.rotation.x = 0.35
  body.add(tip)
  const cap = new Group()
  cap.position.y = 1.2
  body.add(cap)
  const capShell = new Mesh(new CapsuleGeometry(0.66, 0.45, 8, 32), orangeDark)
  capShell.position.y = 0.3
  const clip = new Mesh(new BoxGeometry(0.12, 0.75, 0.08), orangeDark)
  clip.position.set(0, 0.1, -0.7)
  cap.add(capShell, clip)

  /* ---- the face on the barrel ---- */
  const face = new Group()
  face.position.set(0, 0.5, 0.55)
  body.add(face)
  const pupils: Mesh[] = []
  const lids: Mesh[] = []
  for (const s of [-1, 1]) {
    const ball = new Mesh(new SphereGeometry(0.2, 24, 16), white)
    ball.position.set(s * 0.25, 0, 0)
    ball.scale.z = 0.55
    const pupil = new Mesh(new SphereGeometry(0.09, 16, 12), ink)
    pupil.position.set(s * 0.25, 0, 0.1)
    const lid = new Mesh(new SphereGeometry(0.205, 24, 12, 0, Math.PI * 2, 0, Math.PI / 2), orange)
    lid.position.set(s * 0.25, 0.02, 0)
    lid.scale.set(1, 0.02, 0.6)
    face.add(ball, pupil, lid)
    pupils.push(pupil)
    lids.push(lid)
  }
  const mouthMesh = new Mesh(new BoxGeometry(0.2, 0.04, 0.04), ink)
  mouthMesh.position.set(0, -0.3, 0.07)
  face.add(mouthMesh)

  /* ---- little arms and feet ---- */
  const arms: Group[] = []
  for (const s of [-1, 1]) {
    const arm = new Group()
    arm.position.set(s * 0.66, -0.1, 0)
    const limb = new Mesh(new CylinderGeometry(0.045, 0.045, 0.5, 10), ink)
    limb.position.y = -0.25
    const hand = new Mesh(new SphereGeometry(0.08, 12, 10), ink)
    hand.position.y = -0.52
    arm.add(limb, hand)
    arm.rotation.z = s * 0.3
    body.add(arm)
    arms.push(arm)
  }
  const feet: Mesh[] = []
  for (const s of [-1, 1]) {
    const foot = new Mesh(new SphereGeometry(0.18, 16, 10), ink)
    foot.scale.set(1.2, 0.5, 1.5)
    foot.position.set(s * 0.28, -1.52, 0.05)
    lino.add(foot)
    feet.push(foot)
  }

  /* ---- the highlight stripe it swipes on poke ---- */
  const stripe = new Mesh(new PlaneGeometry(1.8, 0.28), glow)
  stripe.position.set(0, -1.1, 0.75)
  stripe.scale.x = 0.001
  stripe.visible = false
  scene.add(stripe)

  lino.position.y = 0.1
  lino.scale.setScalar(0.92)

  /* ---- pointer gaze ---- */
  let gx = 0
  let gy = 0
  let tx = 0
  let ty = 0
  const onPointer = (e: PointerEvent) => {
    const r = anchor.getBoundingClientRect()
    tx = clamp((e.clientX - (r.left + r.width / 2)) / 500, -1, 1)
    ty = clamp((e.clientY - (r.top + r.height / 2)) / 400, -1, 1)
    if (reducedMotion) draw(performance.now())
  }
  window.addEventListener('pointermove', onPointer, { passive: true })

  /* ---- size ---- */
  const resize = () => {
    const w = canvas.clientWidth
    const h = canvas.clientHeight
    if (!w || !h) return
    renderer.setSize(w, h, false)
    camera.aspect = w / h
    camera.updateProjectionMatrix()
  }
  const ro = new ResizeObserver(() => {
    resize()
    draw(performance.now())
  })
  ro.observe(canvas)
  resize()

  /* ---- animation ---- */
  let pokeAt = -1e9
  let nextBlink = 1600
  const POKE_MS = 1500

  function draw(now: number) {
    const k = reducedMotion ? 1 : 0.12
    gx += (tx - gx) * k
    gy += (ty - gy) * k
    body.rotation.y = gx * 0.5
    face.rotation.x = gy * 0.2
    for (const [i, p] of pupils.entries()) p.position.set((i ? 1 : -1) * 0.25 + gx * 0.06, -gy * 0.05, 0.1)

    const t = now / 1000
    const p = reducedMotion ? 0 : clamp((now - pokeAt) / POKE_MS, 0, 1)
    const active = p > 0 && p < 1
    const up = active ? Math.sin(p * Math.PI) : 0

    // idle sway; on poke a hop
    lino.rotation.z = reducedMotion ? 0 : Math.sin(t * 1.4) * 0.05
    lino.position.y = 0.1 + (reducedMotion ? 0 : Math.sin(t * 2.2) * 0.03) + up * 0.2
    for (const [i, f] of feet.entries()) f.position.y = -1.52 - lino.position.y + 0.1 + (active ? Math.max(0, Math.sin(p * Math.PI * 4 + i * Math.PI)) * 0.08 : 0)

    // cap pops off and spins, then lands back
    cap.position.y = 1.2 + up * 0.9
    cap.rotation.y = active ? p * Math.PI * 4 : 0
    cap.rotation.z = up * 0.4

    // the highlight stripe swipes across, then fades
    stripe.visible = active
    if (active) {
      stripe.scale.x = Math.min(1, p * 2.2)
      glow.opacity = 0.75 * (p < 0.6 ? 1 : 1 - (p - 0.6) / 0.4)
    }
    arms[1].rotation.z = -0.3 - (active ? up * 1.6 : 0) - (reducedMotion ? 0 : Math.sin(t * 1.3) * 0.05)
    arms[0].rotation.z = 0.3 + (reducedMotion ? 0 : Math.sin(t * 1.3 + 1) * 0.05)

    // blink: shut for 120 ms every few seconds
    let lid = 0.02
    if (!reducedMotion) {
      if (now > nextBlink + 120) nextBlink = now + 2500 + Math.random() * 3000
      if (now > nextBlink) lid = 1
    }
    for (const l of lids) l.scale.y = lid

    mouthMesh.scale.y = 1 + mouth() * 3.5
    renderer.render(scene, camera)
  }

  let raf = 0
  let visible = true
  const loop = (now: number) => {
    raf = requestAnimationFrame(loop)
    if (visible) draw(now)
  }
  const onVis = () => (visible = document.visibilityState === 'visible')
  document.addEventListener('visibilitychange', onVis)
  if (reducedMotion) draw(performance.now())
  else raf = requestAnimationFrame(loop)

  // while talking under reduced motion, redraw a few times a second
  let talkTimer = 0
  if (reducedMotion) talkTimer = window.setInterval(() => mouth() > 0 && draw(performance.now()), 120)

  return {
    poke() {
      pokeAt = performance.now()
      if (reducedMotion) draw(pokeAt)
    },
    dispose() {
      cancelAnimationFrame(raf)
      clearInterval(talkTimer)
      ro.disconnect()
      window.removeEventListener('pointermove', onPointer)
      document.removeEventListener('visibilitychange', onVis)
      scene.traverse((o) => {
        if (o instanceof Mesh) o.geometry.dispose()
      })
      for (const m of mats) m.dispose()
      renderer.dispose()
    },
  }
}

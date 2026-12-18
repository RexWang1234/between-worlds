import * as T from 'three/webgpu'
import { loadCourier } from './courier'
import { createHero } from './heroes'
import { DEFAULT_LAB, Locomotion } from './locomotion'

const $ = <E extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as E
const query = new URLSearchParams(location.search)
const tau = Math.PI * 2
const lab = { ...DEFAULT_LAB }
function param(key: string, fallback = 0) {
  const raw = query.get(key)
  return raw !== null && Number.isFinite(Number(raw)) ? Number(raw) : fallback
}

lab.capture = T.MathUtils.clamp(param('capture', lab.capture), 0, 1)
$('level').textContent = Math.round(lab.capture * 100) + '%'
if (query.has('capture')) {
  for (const link of document.querySelectorAll<HTMLAnchorElement>('header a')) {
    const target = new URL(link.href)
    target.searchParams.set('capture', String(lab.capture))
    link.href = target.href
  }
}
// Both rigs consume the exact same locomotion sample, including start/stop
// transients. Keep the travel in world space and move the ground past the camera.
const gait = new Locomotion()
const distance = new T.Vector3(),
  forward = new T.Vector3(1, 0, 0),
  still = new T.Vector3()
const slide = (delta: T.Vector3) => {
  distance.add(delta)
  return delta
}
let pace: 'walk' | 'run' = query.get('pace') === 'walk' ? 'walk' : 'run'
let rate = [0.25, 0.5, 1].find((n) => n === Number(query.get('rate'))) ?? 0.5
let playing = !query.has('pose') && !matchMedia('(prefers-reduced-motion: reduce)').matches
let braking = false
let time = 0
let yaw = param('yaw')
let elevation = T.MathUtils.clamp(param('tilt'), 0, 1.23)
let compare = query.has('compare')
let mark = query.has('hip')
let dirty = true

function advance(dt: number) {
  gait.advance(distance, braking ? still : forward, pace, dt, lab, slide)
  time += dt
}

// Find the requested phase by measuring the settled cadence, so changing
// stride length in the game never invalidates a saved pose.
function seek(fraction: number) {
  braking = false
  gait.reset(Math.PI / 2)
  time = 0
  distance.setScalar(0)
  advance(1.5)
  const before = gait.phase
  advance(0.02)
  const velocity = T.MathUtils.euclideanModulo(gait.phase - before, tau) / 0.02
  // Start every seek at the same strike. The epsilon keeps 0% and 100%
  // distinct in the scrubber even when the simulated cycle wraps.
  const cycle = fraction === 1 ? 1 - 1e-7 : Math.max(1e-7, T.MathUtils.euclideanModulo(fraction, 1))
  advance((tau - gait.phase + cycle * tau) / velocity)
  dirty = true
}
function press(button: HTMLElement, on: boolean) {
  button.setAttribute('aria-pressed', String(on))
}
function select(id: string, value: string) {
  for (const node of $(id).querySelectorAll('button')) press(node, node.dataset.value === value)
}
const phase = $<HTMLInputElement>('phase')
function display() {
  const x = Math.round((gait.phase / tau) * 1000)
  phase.value = String(x)
  const label = (x / 10).toFixed(1) + '%'
  phase.setAttribute('aria-valuetext', label)
  phase.style.setProperty('--value', label)
  $('percentage').textContent = label
  $('state').textContent = gait.state
  $('velocity').textContent = gait.speed.toFixed(2) + ' m/s'
}

function sync() {
  dirty = true
  $('base').hidden = !compare
  press($('compare'), compare)
  press($('hip'), mark)
  for (const dot of document.querySelectorAll('main i')) dot.toggleAttribute('hidden', !mark)
  const verb = playing ? '暂停' : '播放'
  const toggle = $('play')
  toggle.setAttribute('aria-label', verb)
  toggle.title = verb + ' (空格)'
  toggle.querySelector('path')!.setAttribute('d', playing ? 'M6 4h4v16H6zm8 0h4v16h-4z' : 'M6 4 19 12 6 20z')
  $('stop').textContent = braking ? '起步' : '收步'
  select('pace', pace)
  select('rate', String(rate))
  select('angle', elevation === 0 ? String((yaw * 2) / Math.PI) : '')
}

// Bookmark a paused step including its camera and overlays.
function bookmark() {
  const route = new URL(location.href)
  const params = route.searchParams
  for (const k of ['pose', 'rate', 'pace', 'compare', 'hip', 'yaw', 'tilt']) params.delete(k)
  if (!playing && !braking) params.set('pose', (gait.phase / tau).toFixed(4))
  if (compare) params.set('compare', '')
  if (mark) params.set('hip', '')
  if (pace === 'walk') params.set('pace', pace)
  if (rate !== 0.5) params.set('rate', String(rate))
  if (yaw) params.set('yaw', String(yaw))
  if (elevation) params.set('tilt', String(elevation))
  if (location.protocol !== 'file:') history.replaceState(null, '', route)
}

function bind() {
  function change(action: () => void) {
    action()
    sync()
    bookmark()
  }
  $('play').onclick = () => change(() => (playing = !playing))
  $('stop').onclick = () =>
    change(() => {
      braking = !braking
      playing = true
    })
  $('compare').onclick = () => change(() => (compare = !compare))
  $('hip').onclick = () => change(() => (mark = !mark))
  for (const button of document.querySelectorAll<HTMLButtonElement>('[data-value]')) {
    button.onclick = () =>
      change(() => {
        const v = button.dataset.value!
        switch (button.parentElement!.id) {
          case 'angle':
            yaw = (Number(v) * Math.PI) / 2
            elevation = 0
            break
          case 'pace':
            pace = v === 'walk' ? 'walk' : 'run'
            if (!playing) seek(gait.phase / tau)
            braking = false
            break
          case 'rate':
            rate = Number(v)
            break
        }
      })
  }
  phase.oninput = () => {
    playing = false
    seek(phase.valueAsNumber / 1000)
    sync()
  }
  phase.onchange = bookmark

  window.onkeydown = (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code === 'Space') {
      if (e.target instanceof HTMLButtonElement && e.target.matches(':focus-visible') && e.target.id !== 'play')
        return
      e.preventDefault()
      if (!e.repeat) $('play').click()
    } else if (e.code === 'KeyC' && !e.repeat) $('compare').click()
    else if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') {
      e.preventDefault()
      playing = false
      seek(gait.phase / tau + (e.code === 'ArrowLeft' ? -1 : 1) / 60)
      sync()
    }
  }
  window.onkeyup = (e) => {
    if (e.code === 'ArrowLeft' || e.code === 'ArrowRight') bookmark()
  }
  const canvas = $('model')
  let drag: { x: number; y: number; from: number; start: number; id: number } | null = null
  canvas.onpointerdown = (e) => {
    if (!e.isPrimary || e.button !== 0) return
    canvas.setPointerCapture(e.pointerId)
    drag = { x: e.clientX, y: e.clientY, from: yaw, start: elevation, id: e.pointerId }
  }
  canvas.onpointermove = (e) => {
    if (!drag || e.pointerId !== drag.id) return
    yaw = drag.from + (e.clientX - drag.x) * 0.009
    elevation = T.MathUtils.clamp(drag.start + (e.clientY - drag.y) * 0.006, 0, 1.23)
    select('angle', '')
    dirty = true
  }
  canvas.onlostpointercapture = () => {
    drag = null
    bookmark()
  }
}

// Thin moving runway divisions give the planted foot a visible reference.
function track() {
  const points: number[] = []
  for (let i = -12; i <= 12; i++) {
    const z = i % 5 === 0 ? 0.35 : 0.14
    points.push(i * 0.1, 0.002, -z, i * 0.1, 0.002, z)
  }
  return new T.LineSegments(
    new T.BufferGeometry().setAttribute('position', new T.Float32BufferAttribute(points, 3)),
    new T.LineBasicMaterial({ color: 0xa2d5ec, transparent: true, opacity: 0.32 }),
  )
}
async function start() {
  const canvas = $<HTMLCanvasElement>('model')
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, alpha: true, forceWebGL: query.has('webgl') })
  const [courier] = await Promise.all([loadCourier(), renderer.init()])
  renderer.setClearColor(0x000000, 0)
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene()
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 50)
  const key = new T.DirectionalLight('#ffe3d1', 3.5)
  key.position.set(3, 6, 4)
  key.castShadow = true
  Object.assign(key.shadow.camera, { left: -5, right: 5, top: 5, bottom: -5, near: 0.1, far: 15 })
  key.shadow.camera.updateProjectionMatrix()
  key.shadow.mapSize.set(1024, 1024)
  key.shadow.normalBias = 0.009
  key.shadow.bias = -0.0003
  const rim = new T.DirectionalLight('#88ebff', 4)
  rim.position.set(-2, 4, -4)
  scene.add(key, rim, new T.HemisphereLight(0xfff6eb, 0xd3bcad, 1.42))
  const views = [createHero(true), courier].map((hero, i) => {
    const group = new T.Group()
    const ground = new T.Mesh(
      new T.PlaneGeometry(3, 1.9),
      new T.ShadowMaterial({ color: 0x050c15, opacity: 0.62, depthWrite: false }),
    )
    ground.rotation.x = -Math.PI / 2
    ground.receiveShadow = true
    const marks = track()
    const baseline = new T.Line(
      new T.BufferGeometry().setFromPoints([new T.Vector3(-1.47, 0.001, 0), new T.Vector3(1.47, 0.001, 0)]),
      marks.material,
    )
    hero.root.rotation.y = Math.PI / 2
    group.add(hero.root, ground, baseline, marks)
    scene.add(group)
    const dot = $(i ? 'rig' : 'base').querySelector('i')!
    return { hero, group, marks, dot }
  })
  const resolved = new T.Vector3()
  const stage = $('stage')
  const resize = new ResizeObserver(() => (dirty = true))
  resize.observe(stage)
  let width = 0,
    height = 0
  function draw() {
    const w = stage.clientWidth,
      h = stage.clientHeight
    if (!h || !w) return
    if (width !== w || height !== h) {
      width = w
      height = h
      renderer.setPixelRatio(Math.min(2, devicePixelRatio, Math.sqrt(4_000_000 / (w * h))))
      renderer.setSize(w, h, false)
    }
    const stack = compare && matchMedia('(max-width:640px)').matches
    stage.classList.toggle('stack', stack)
    const cols = compare && !stack ? 2 : 1,
      rows = stack ? 2 : 1
    const scale = Math.min(w / (cols * 3.14), h / (rows * 2.32))
    camera.right = w / (2 * scale)
    camera.left = -camera.right
    camera.top = h / (2 * scale)
    camera.bottom = -camera.top
    // Keep a sliver of floor visible even in the side preset.
    const pitch = elevation + 0.085
    camera.position.set(0, 10 * Math.sin(pitch), 10 * Math.cos(pitch))
    camera.lookAt(0, 0, 0)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    for (const [i, { hero, group, marks, dot }] of views.entries()) {
      group.visible = compare || i === 1
      if (!group.visible) continue
      const cx = cols === 2 ? (i - 0.5) * camera.right : 0
      const cy = rows === 2 ? (0.5 - i) * camera.top : 0
      group.position.set(cx, cy * Math.cos(pitch) - 0.94, -cy * Math.sin(pitch))
      group.rotation.y = yaw
      hero.update(time, gait, 1, lab)
      marks.position.x = 0.25 - (distance.x % 0.5)
      if (mark) {
        hero.joints[0].getWorldPosition(resolved).project(camera)
        dot.style.left = (0.5 + (resolved.x * cols) / 2 - (cols === 2 ? i - 0.5 : 0)) * 100 + '%'
        dot.style.top = (0.5 - (resolved.y * rows) / 2 - (rows === 2 ? i - 0.5 : 0)) * 100 + '%'
      }
    }
    renderer.render(scene, camera)
    display()
    dirty = false
  }
  seek(param('pose', 0.268))
  bind()
  sync()
  draw()
  $('waiting').hidden = true
  let last = performance.now(),
    id = 0
  function frame(now: number) {
    if (!document.hidden) {
      if (playing) advance(T.MathUtils.clamp((now - last) / 1000, 0, 0.065) * rate)
      if (dirty || playing) draw()
    }
    last = now
    id = requestAnimationFrame(frame)
  }
  id = requestAnimationFrame(frame)
  window.addEventListener('pagehide', (event) => {
    if (event.persisted) return
    cancelAnimationFrame(id)
    resize.disconnect()
    scene.traverse((node) => {
      if (node instanceof T.Mesh || node instanceof T.Line) {
        node.geometry.dispose()
        for (const m of [node.material].flat()) m.dispose()
        if (node instanceof T.SkinnedMesh) node.skeleton.dispose()
      }
    })
    key.shadow.dispose()
    renderer.dispose()
  })
}
start().catch((error) => {
  console.error(error)
  $('waiting').textContent = '未能打开角色，请刷新后重试'
})

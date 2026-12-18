import { createLab } from './lab'
import { DEFAULT_LAB, Locomotion } from './locomotion'
import { MathUtils, Vector2, Vector3 } from 'three/webgpu'
import { floorPoint, defaultElevation } from './region-view'
import { createMotion, groundPoint, project } from './bridge'
import { activeRealm, startScene, type Pose } from './scene'
import { Journey, obstaclesFor } from './journey'
import { Market } from './market'
import { sites, nameOf, entry, isArea, type Area } from './world'
import { explore } from './exploration'
import { BridgeAudio } from './sound'
import { Combat } from './combat'
import { trialHUD } from './duel'

const $ = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const canvas = $<HTMLCanvasElement>('scene')
const dialog = $<HTMLDialogElement>('settings')
const reducedByDefault = matchMedia('(prefers-reduced-motion: reduce)').matches
const savedKey = 'between-worlds.bridge.v1'
const audio = new BridgeAudio()
const keyMap: Record<string, string> = {
  KeyW: 'W',
  ArrowUp: 'W',
  KeyA: 'A',
  ArrowLeft: 'A',
  KeyS: 'S',
  ArrowDown: 'S',
  KeyD: 'D',
  ArrowRight: 'D',
}
const labSettings = { ...DEFAULT_LAB }
const lab = createLab(labSettings, message)
const gait = new Locomotion()
const fight = new Combat()
const journey = new Journey()
let busy = false
let world: ReturnType<typeof explore>
const hud = trialHUD(fight)
fight.onCue = (cue) => audio.combat(cue, future)
let attackPointer: number | undefined
let slow = false
const keys = new Set<string>()
const held = new Set<string>()
function slowWalk(value: boolean) {
  slow = value
  $('slow').setAttribute('aria-pressed', String(value))
  $('slow').textContent = value ? '恢复行走' : '缓步'
  message(value ? '缓步' : '正常行走')
}
let pointer: number | undefined,
  target: Vector3 | null = null
const settings = { elevation: defaultElevation, zoom: 1.03, wind: 1, mist: 0.14, reduced: reducedByDefault }
const defaults = { ...settings }
let sound = false,
  future = false
let noticeTimer = 0
function message(text: string) {
  $('notice').textContent = text
  clearTimeout(noticeTimer)
  noticeTimer = window.setTimeout(() => ($('notice').textContent = ''), 1550)
}
function setRealm(night: boolean) {
  document.body.classList.toggle('future', night)
  $('title').textContent = nameOf(journey.area, night)
  const flight = $<HTMLAnchorElement>('flight')
  const url = new URL(flight.href)
  url.searchParams.set('from', journey.area)
  url.searchParams.set('realm', night ? 'neon' : 'jade')
  flight.href = url.href
  $('english').textContent = sites[journey.area].titles[2 + Number(night)]
  document.title = '两界 · ' + $('title').textContent
}
function toggle() {
  future = !future
  setRealm(future)
}
function setAudio(enabled: boolean) {
  sound = enabled
  const label = enabled ? '关闭声音' : '开启声音'
  $('sound').setAttribute('aria-pressed', String(enabled))
  $('sound').setAttribute('aria-label', label)
  $('sound').title = label + ' (M)'
  audio.setEnabled(enabled).catch(() => message('声音暂时不可用'))
}
function clearInputs() {
  world?.cancel()
  held.clear()
  attackPointer = undefined
  fight.clearInput()
  keys.clear()
  target = null
  pointer = undefined
  document.querySelectorAll('.down').forEach((el) => el.classList.remove('down'))
}
function showKey(k: string) {
  document.querySelectorAll('kbd').forEach((el) => {
    if (el.textContent === k) el.classList.toggle('down', keys.has(k))
  })
}
function controls() {
  $('switch').onclick = toggle
  const attack = $('attack')
  attack.onpointerdown = (e) => {
    if (e.button !== 0) return
    attackPointer = e.pointerId
    attack.setPointerCapture(e.pointerId)
    fight.attack()
  }
  attack.onlostpointercapture = () => (attackPointer = undefined)
  attack.onclick = (e) => {
    if (!e.detail) fight.attack()
  }
  $('dodge').onclick = () => fight.dodge()
  $('labButton').onclick = () => lab.toggle()
  $('slow').onclick = () => slowWalk(!slow)
  $('sound').onclick = () => setAudio(!sound)
  $('full').hidden = !document.fullscreenEnabled
  $('full').onclick = () =>
    void (
      document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen()
    ).catch(() => message('浏览器未允许全屏'))
  document.onfullscreenchange = () => {
    const label = document.fullscreenElement ? '退出全屏' : '全屏'
    $('full').title = label + ' (F)'
    $('full').setAttribute('aria-label', label)
  }
  $('tune').onclick = () => {
    clearInputs()
    lab.close()
    dialog.showModal()
    $('tune').setAttribute('aria-expanded', 'true')
  }
  dialog.onclose = () => $('tune').setAttribute('aria-expanded', 'false')
  $('close').onclick = () => dialog.close()
  dialog.onclick = (e) => {
    const rect = dialog.getBoundingClientRect()
    if (e.clientX < rect.left || e.clientX > rect.right || e.clientY < rect.top || e.clientY > rect.bottom)
      dialog.close()
  }
  window.addEventListener('keydown', (e) => {
    if (e.defaultPrevented || busy || world.open() || dialog.open || e.metaKey || e.ctrlKey || e.altKey) return
    if (e.code === 'F2' || (e.code === 'Escape' && lab.open)) {
      e.preventDefault()
      if (!e.repeat) {
        document.body.classList.remove('clean')
        lab.toggle()
      }
      return
    }
    if (e.code.startsWith('Shift')) {
      held.add(e.code)
      keys.add('Shift')
      showKey('Shift')
      return
    }
    if (lab.open && e.target instanceof HTMLElement && e.target.closest('#characterLab,#labButton')) {
      if (e.code === 'Tab' && !e.shiftKey && !keys.size) return
      if (e.code === 'Tab' && e.shiftKey && keys.size <= 1) return
      if (e.code.startsWith('Arrow') && e.target instanceof HTMLInputElement) return
    }
    if (e.code === 'Space' && e.target instanceof HTMLElement && e.target.closest('#characterLab')) return
    if (e.code === 'Space' || e.code === 'KeyJ' || e.code === 'KeyE') {
      e.preventDefault()
      if (e.repeat) return
      const shortcut = e.code === 'Space' ? 'Space' : e.code.slice(3)
      if (e.code === 'KeyE') $('trial').click()
      if (e.code === 'KeyJ') fight.attack()
      if (e.code === 'Space') fight.dodge()
      keys.add(shortcut)
      showKey(shortcut)
      return
    }
    const k = keyMap[e.code]
    if (k) {
      e.preventDefault()
      world.cancel()
      target = null
      held.add(e.code)
      keys.add(k)
      showKey(k)
    } else if (e.code === 'Tab') {
      e.preventDefault()
      if (!e.repeat) toggle()
    } else if (!e.repeat) {
      if (e.code === 'KeyB') $('satchel').click()
      if (e.code === 'KeyP') $('atlasButton').click()
      if (e.code === 'KeyN') $('quest').click()
      if (e.code === 'KeyQ') $('heal').click()
      if (e.code === 'KeyC') slowWalk(!slow)
      if (e.code === 'KeyM') $('sound').click()
      if (e.code === 'KeyF') $('full').click()
      if (e.code === 'Escape') {
        e.preventDefault()
        $('tune').click()
      }
      if (e.code === 'KeyH') {
        lab.close()
        document.body.classList.toggle('clean')
      }
      if (e.code === 'KeyR') $('reset').click()
    }
  })
  window.addEventListener('keyup', (e) => {
    held.delete(e.code)
    const k = e.code.startsWith('Shift')
      ? 'Shift'
      : e.code === 'Space'
        ? 'Space'
        : e.code === 'KeyE' || e.code === 'KeyJ'
          ? e.code.slice(3)
          : keyMap[e.code]
    if (!k || Array.from(held).some((code) => (code.startsWith('Shift') ? 'Shift' : keyMap[code]) === k)) return
    keys.delete(k)
    showKey(k)
  })
  window.addEventListener('blur', clearInputs)
  document.addEventListener('visibilitychange', () => {
    clearInputs()
    if (sound) void audio.setEnabled(!document.hidden)
  })
}
function syncSettings() {
  for (const id of ['zoom', 'elevation', 'wind', 'mist'] as const) {
    const input = $<HTMLInputElement>(id)
    input.value = String(settings[id])
    const update = () => {
      settings[id] = input.valueAsNumber
      $(id + 'Value').textContent =
        id === 'elevation'
          ? settings[id] + '°'
          : id === 'mist'
            ? Math.round(settings[id] * 100) + '%'
            : settings[id].toFixed(2) + '×'
    }
    input.oninput = update
    update()
  }
  const check = $<HTMLInputElement>('reduced')
  check.checked = settings.reduced
  check.onchange = () => (settings.reduced = check.checked)
}

async function main() {
  const spawn = groundPoint(836, 579)
  const [stage, bridgePlayer] = await Promise.all([
    startScene(canvas, location.search.includes('webgl')),
    createMotion(spawn),
  ])
  let player = bridgePlayer
  const market = new Market(message)
  if (market.hp <= 0) market.hp = 100
  $('engine').textContent = stage.backend
  future = new URLSearchParams(location.search).get('realm') === 'neon'
  const blend = new URLSearchParams(location.search).get('capture')
  if (blend !== null && Number.isFinite(Number(blend))) labSettings.capture = MathUtils.clamp(Number(blend), 0, 1)
  setRealm(future)
  const input = new Vector2()
  const p: Pose = {
    position: player.position,
    fight,
    journey,
    market,
    future,
    transition: 1,
    gait,
    lab: labSettings,
    labOpen: false,
    time: 0,
    ...settings,
  }
  let intro = 0
  controls()
  syncSettings()
  let snapCamera = false,
    stalled = 0
  async function travel(area: Area, direct = false, restore?: { point: Vector3; angle: number }) {
    if (busy) return
    busy = true
    const origin = journey.area
    const site = sites[area]
    const to = restore?.point ?? entry(area, direct ? undefined : origin)
    const angle =
      restore?.angle ?? (to.equals(site.home) ? -1.73 : Math.atan2(site.home.x - to.x, site.home.z - to.z))
    $('arrival').textContent = nameOf(area, future)
    const dissolve = !direct && !settings.reduced && Boolean(document.startViewTransition)
    if (!dissolve) document.body.classList.add('travelling')
    if (direct) clearInputs()
    target = null
    world.cancel()
    lab.close()
    try {
      const [next] = await Promise.all([
        area === 'bridge' ? bridgePlayer : createMotion(site.home, site.bounds, obstaclesFor(area)),
        stage.prepare(area),
        dissolve || settings.reduced ? null : new Promise((resolve) => setTimeout(resolve, 185)),
      ])
      const cross = async () => {
        await stage.change(area)
        if (player !== bridgePlayer) player.dispose()
        player = next
        player.reset(to)
        p.position = player.position
        fight.reset()
        journey.setArea(area)
        world.init()
        if (direct) gait.reset(angle)
        else gait.angle = angle
        setRealm(future)
        snapCamera = true
        intro = 10
        if (dissolve) {
          stage.render(p, 0, true)
          world.draw()
        }
      }
      if (dissolve) {
        // Take the old view after the next street is ready. Keep the same
        // animation phase and movement keys across a walking transition.
        const transition = document.startViewTransition(cross)
        await transition.updateCallbackDone
      } else await cross()
    } catch (e) {
      console.error(e)
      message('道路暂时无法载入，请重试')
    } finally {
      document.body.classList.remove('travelling')
      busy = false
    }
  }
  world = explore(
    p,
    stage,
    travel,
    (point) => (target = point),
    clearInputs,
    message,
    (bell) => audio.signal(bell),
  )
  const initial = new URLSearchParams(location.search).get('area')
  if (isArea(initial) && initial !== 'bridge') await travel(initial, true)
  if (new URLSearchParams(location.search).has('trial')) $('trial').click()
  canvas.onpointerdown = (e) => {
    if (e.button !== 0 || busy) return
    world.cancel()
    pointer = e.pointerId
    canvas.setPointerCapture(pointer)
    target = stage.groundAt(e.clientX, e.clientY)
  }
  canvas.onpointermove = (e) => {
    if (pointer === e.pointerId) target = stage.groundAt(e.clientX, e.clientY)
  }
  canvas.onpointerup = () => {
    pointer = undefined
  }
  canvas.onpointercancel = clearInputs
  $('reset').onclick = () => {
    fight.reset()
    if (journey.area !== 'bridge') void travel('bridge', true)
    else player.reset()
    gait.reset()
    if (slow) slowWalk(false)
    clearInputs()
    intro = 0
    Object.assign(settings, defaults)
    Object.assign(p, { time: 0, future: false, transition: 1 })
    future = false
    setRealm(false)
    syncSettings()
    dialog.close()
  }
  try {
    $('restore').hidden = !localStorage.getItem(savedKey)
  } catch {
    $('restore').hidden = true
  }
  $('save').onclick = () => {
    try {
      localStorage.setItem(
        savedKey,
        JSON.stringify({
          area: journey.area,
          settings,
          floorVersion: 2,
          future,
          angle: gait.angle,
          x: p.position.x,
          z: p.position.z,
          time: p.time,
        }),
      )
      $('restore').hidden = false
      message('已收藏当前位置和场景设置')
      dialog.close()
    } catch {
      message('请允许浏览器本地存储')
    }
  }
  $('restore').onclick = () => {
    let saved
    try {
      saved = JSON.parse(localStorage.getItem(savedKey)!)
      if (
        !saved ||
        ![
          saved.x,
          saved.z,
          saved.angle,
          saved.time,
          saved.settings?.zoom,
          saved.settings?.mist,
          saved.settings?.wind,
        ].every(Number.isFinite)
      )
        throw Error('Invalid scene')
    } catch {
      $('restore').hidden = true
      dialog.close()
      message('收藏已失效，请重新收藏')
      return
    }
    fight.reset()
    const area: Area = isArea(saved.area) ? saved.area : 'bridge'
    const point = new Vector3(saved.x, 0, saved.z)
    if (area !== 'bridge' && saved.floorVersion !== 2) {
      const scale = sites[area].scale
      const pixel = project(point, scale)
      point.copy(floorPoint(pixel.x, pixel.y)).multiplyScalar(scale)
    }
    void travel(area, true, { point, angle: saved.angle })
    Object.assign(settings, defaults, saved.settings)
    future = saved.future
    intro = 10
    gait.reset(saved.angle)
    Object.assign(p, { time: saved.time, transition: 1, future })
    setRealm(future)
    syncSettings()
    dialog.close()
  }
  let last = 0,
    frames = 0,
    fpsStart = 0,
    raf = 0
  function frame(now: number) {
    const dt = last ? Math.min(0.065, (now - last) * 0.001) : 0
    if (!document.hidden) {
      intro += dt
      input.set(Number(keys.has('D')) - Number(keys.has('A')), Number(keys.has('S')) - Number(keys.has('W')))
      const direction = journey.area === 'bridge' ? player.direction(input) : stage.direction(input)
      const pace = keys.has('Shift') ? 'run' : slow ? 'slow' : 'walk'
      if (target) {
        const remaining = target.distanceTo(p.position)
        const speedLimit = pace === 'slow' ? 1.3 : labSettings[pace]
        // Start slowing down early enough to reach a tapped spot even
        // with sprint held. Use the world direction to avoid perspective drift.
        const arrival = Math.min(
          1,
          Math.sqrt(2 * 11 * labSettings.accel * remaining) / speedLimit,
          remaining * 5.5,
        )
        direction.subVectors(target, p.position).setLength(arrival)
        if (remaining < 0.035) {
          target = null
          direction.setScalar(0)
        }
      }
      if (p.future !== future && (p.transition >= 1 || settings.reduced)) {
        p.future = future
        p.transition = 0
        audio.shift(future)
      }
      p.transition = settings.reduced ? 1 : Math.min(1, p.transition + dt * 2.68)
      const visibleRealm = activeRealm(p)
      const paused = dialog.open || world.open() || busy
      if (paused) gait.struck = false
      else {
        fight.advance(
          p.position,
          direction,
          pace,
          dt,
          labSettings,
          gait,
          player.slide,
          keys.has('J') || attackPointer !== undefined,
          visibleRealm,
        )
        world.step(dt, visibleRealm)
      }
      hud(visibleRealm)
      stalled = target && pointer === undefined && !paused && gait.speed < 0.04 ? stalled + dt : 0
      if (stalled > 0.4) {
        target = null
        world.cancel()
        stalled = 0
      }
      p.labOpen = lab.open
      lab.update(
        fight.actionName || gait.state,
        gait.speed,
        visibleRealm,
        gait.feet[1].contact,
        gait.feet[0].contact,
      )
      p.reduced = settings.reduced
      p.wind = settings.reduced ? 0.3 : settings.wind
      p.zoom = settings.zoom
      p.elevation = settings.elevation
      p.mist =
        settings.mist +
        (settings.reduced || future ? 0 : (0.93 - settings.mist) * (1 - MathUtils.smoothstep(intro, 0.3, 3.8)))
      if (!p.reduced && !paused) p.time += dt
      audio.update(p.future ? p.transition : 1 - p.transition, gait.speed, dt, gait.struck)
      stage.render(p, paused ? 0 : dt, !last || snapCamera)
      snapCamera = false
      world.draw()
      if (!last) {
        document.body.classList.add('loaded')
        $('loading').setAttribute('aria-hidden', 'true')
      }
      if (now - fpsStart > 750) {
        $('fps').textContent = Math.round((frames * 1000) / (now - fpsStart)) + ' FPS'
        frames = 0
        fpsStart = now
      }
      frames++
    }
    last = now
    raf = requestAnimationFrame(frame)
  }
  frame(performance.now())
  window.addEventListener('pagehide', (event) => {
    if (event.persisted) return
    cancelAnimationFrame(raf)
    if (player !== bridgePlayer) player.dispose()
    bridgePlayer.dispose()
    stage.dispose()
    audio.dispose()
  })
}
main().catch((e) => {
  console.error(e)
  $('loading').innerHTML = '<strong>两界</strong><span>无法启动三维场景</span><button>重试 WebGL 2</button>'
  $('loading').querySelector('button')!.onclick = () => (location.search = '?webgl')
})

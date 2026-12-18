import { skillDefs, type Command } from './city-skills'
import { CityGame, neutral, trickCount, type Lens } from './city-game'
import { routes, distance } from './city-tours'
import { flowMoves, streetMoves } from './city-motion'
import {
  Guide,
  chapter,
  categories,
  title,
  marker,
  done,
  summary,
  paintMap,
  mapSpots,
  pointerPosition,
} from './city-atlas'
import { cityView } from './city-view'
import { BridgeAudio } from './sound'
import { hud, el } from './city-hud'
import type { Cue } from './combat'

const game = new CityGame(),
  audio = new BridgeAudio(),
  params = new URLSearchParams(location.search)
const keys = new Set<string>(),
  inputs = neutral()
const canvas = el('world') as HTMLCanvasElement
const menu = el('menu') as HTMLDialogElement,
  reduce = el('reduced') as HTMLInputElement
reduce.checked = matchMedia('(prefers-reduced-motion: reduce)').matches
let enabled = false
const clean = el('clean') as HTMLInputElement
function simplify() {
  document.body.classList.toggle('clean', clean.checked)
}
clean.onchange = simplify
simplify()
game.night = params.get('realm') === 'neon'
game.tech = game.night
game.street.practice = params.get('practice') === 'boss'
game.travel(game.street.practice ? 3 : Number(params.get('spot') ?? 21))
const guide = new Guide(game)
const lensButtons = document.querySelectorAll<HTMLButtonElement>('[data-lens]')
function setLens(value: string | null) {
  game.lens = ['A', 'B', 'C'].includes(value || '') ? (value as Lens) : 'B'
  lensButtons.forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.lens === game.lens)))
  el('turn').hidden = game.lens !== 'C'
  canvas.style.cursor = game.lens === 'C' ? 'grab' : 'default'
  game.zoom = 1
}
setLens(params.get('camera'))
lensButtons.forEach(
  (b) =>
    (b.onclick = () => {
      setLens(b.dataset.lens!)
      b.blur()
    }),
)

const inspection = el('frame')
let steps = 0,
  inspected = 0,
  savedZoom = 1,
  redraw = false
function inspect(enabled: boolean) {
  if (enabled) savedZoom = game.zoom
  else if (!inspection.hidden) game.zoom = savedZoom
  inspection.hidden = !enabled
  inspected = steps = 0
  redraw = enabled
}
function poseLabel() {
  const p = game.player,
    a = game.fight.pose,
    gun = game.street.pistol
  if (a.hurt >= 0) return '受击'
  const action = game.skills.action
  if (action)
    return (
      skillDefs[action.kind].names[+action.tech] +
      ' · ' +
      (action.age < action.contact ? '蓄势' : action.age < action.contact + 0.09 ? '释放' : '收势')
    )
  if (p.roll >= 0) return p.roll < 0.25 ? '屈膝' : p.roll < 0.48 ? '肩滚' : p.roll < 0.72 ? '收腿' : '起身'
  if (p.dash >= 0) return '冲刺'
  if (p.diving) return '下劈'
  if (game.pursuit) return '腾空追击'
  if (!p.grounded) return game.street.cutLeft ? '空斩' : p.ability || (p.vy > 0 ? '起跳' : '下落')
  if (game.tech) {
    if (gun.age < 0.16) return gun.age < 0.035 ? '出膛' : '回弹'
    if (gun.aiming) return '瞄准'
    if (gun.aim > 0) return '收枪'
  }
  if (a.strike >= 0)
    return (
      ['横斩', '回锋', '破势'][a.combo] +
      ' · ' +
      (a.strike < 0.38 ? '起手' : a.strike < 0.49 ? '出刃' : '收势')
    )
  return p.gait.state
}
const sequence: Command[] = []
function release() {
  sequence.length = 0
  keys.clear()
  Object.assign(inputs, neutral())
}
const moves = [
  ['水上漂', '喷射掠水', 2, 'Shift + W 疾跑过水'],
  ['云中飘', '矢量推进', 0, '疾跑起跳，长按 K 到下落'],
  ['踏索', '磁轨滑行', 5, '沿索前行，跟随按 W，斜俯和透视按 A'],
  ['借檐', '斜面增压', 6, 'Shift + W 掠过屋脊'],
  ['凌空回身', '轴旋跃迁', 6, '在屋脊上助跑后按 K'],
  ['踏鼓腾空', '脉冲起飞', 7, '按 W 踩上发光的鼓面'],
  [...flowMoves.flip, 0, 'K 起跳，空中按 Space 随即再按 K'],
  [...flowMoves.wall, 23, '按住 W 朝墙，连续按三次 K'],
  [...streetMoves.traverse, 23, '按住 Shift + W + D，按 K 斜跳上墙'],
  [...streetMoves.rebound, 23, '沿墙横跑时再按 K，向后蹬离墙面'],
  [...streetMoves.lantern, 17, '面向灯笼按住 W，起跳后靠近灯笼再按 K'],
  [...flowMoves.water, 2, 'Shift + W，掠过水面时按 K'],
] as const
function showMoves(open: boolean, options = false) {
  el('settings').hidden = !options
  el('optionsTab').setAttribute('aria-pressed', String(options))
  el('guide').hidden = !open
  el('places').hidden = open || options
  el('moves').setAttribute('aria-pressed', String(open))
  el('districts').setAttribute('aria-pressed', String(!open && !options))
}
el('optionsTab').onclick = () => showMoves(false, true)
el('moves').onclick = () => showMoves(true)
el('districts').onclick = () => showMoves(false)
el('canal').onclick = () => {
  game.travel(2)
  guide.select(game, 2)
  resume()
}
function fillGuide() {
  const list = el('techniques')
  list.replaceChildren()
  for (const title of ['陆舟 · 轻功', '岑七 · 机动', '怎样触发']) {
    const h = document.createElement('strong')
    h.textContent = title
    list.appendChild(h)
  }
  for (const [a, b, spot, hint] of moves) {
    for (const name of [a, b]) {
      const node = document.createElement('button')
      node.textContent = name
      node.classList.toggle('done', game.tricks.has(name))
      node.onclick = () => {
        const next = name === b
        if (game.tech !== next) {
          game.tech = next
          game.night = !game.night
          audio.shift(game.night)
        }
        game.travel(spot)
        guide.select(game, spot)
        game.say(name, spot === 5 && game.lens === 'C' ? 'W 沿索前进' : hint, 1.65)
        resume()
      }
      list.appendChild(node)
    }
    const how = document.createElement('span')
    how.textContent = hint
    list.appendChild(how)
  }
  el('count').textContent = game.tricks.size + ' / ' + trickCount
  el('shared').textContent =
    (game.tricks.has('空中切界') ? '◆' : '◇') + '  共通 · 空中切界　 跳起后按 Tab，重置一次冲刺。'
}
const atlas = el('atlas') as HTMLCanvasElement
let group = 0,
  selected = 21
function selectSpot(id: number) {
  selected = id
  for (const row of Array.from(el('locations').children)) {
    row.setAttribute('aria-pressed', String(row.getAttribute('data-spot') === String(id)))
  }
  paintMap(atlas, game, id, group)
}
function showGroup(index: number, id?: number) {
  group = index
  const { tip, spots } = categories[index]
  for (const [i, btn] of Array.from(el('categories').children).entries())
    btn.setAttribute('aria-pressed', String(i === index))
  el('advice').textContent = tip
  const list = el('locations')
  list.replaceChildren()
  spots.forEach((place, i) => {
    const b = document.createElement('button')
    b.dataset.spot = String(place)
    const r = Math.round(distance(game.player.position, marker(place)))
    b.innerHTML =
      '<span>' +
      (done(game, place) ? '✓' : i + 1) +
      '</span><b>' +
      title(game, place) +
      '</b><small>' +
      summary(game, place) +
      '</small><em>' +
      r +
      ' m</em>'
    b.onclick = () => selectSpot(place)
    list.appendChild(b)
  })
  selectSpot(id !== undefined && spots.includes(id) ? id : (spots.find((p) => !done(game, p)) ?? spots[0]))
}
categories.forEach((cat, index) => {
  const btn = document.createElement('button')
  btn.textContent = cat.title
  btn.onclick = () => showGroup(index)
  el('categories').appendChild(btn)
})
atlas.onclick = (e) => {
  const pos = pointerPosition(atlas, e)
  const hit = mapSpots(group).find((point) => distance(point, pos) < 6)
  if (hit) selectSpot(hit.id)
}
function follow(travel: boolean) {
  guide.select(game, selected)
  if (travel) game.travel(selected)
  else game.say(title(game, selected), '沿小地图虚线前往', 1.3)
  resume()
}
el('visit').onclick = () => follow(true)
el('walk').onclick = () => follow(false)
function pause() {
  if (menu.open) return
  inspect(false)
  release()
  showMoves(false)
  fillGuide()
  const target = guide.target(game)
  showGroup(Math.max(0, chapter(target)), target)
  const t = game.tours
  el('tally').textContent = [
    game.combo.best ? '最高连招 ' + game.combo.best.toLocaleString('en-US') + ' 分' : '',
    game.street.practice ? '首领练习' : '守街 ' + game.street.cleared.size + '/3',
    '飞檐 ' + t.completed.size + '/' + routes.length,
    '寻灯 ' + t.lit.size + '/4',
    '灯芯 ' + t.balance,
    t.best ? '最快 ' + t.best.toFixed(1) + ' 秒' : '',
    t.lit.size && t.lit.size < 4 && !t.assisted ? '直接前往会结束计时' : '',
  ]
    .filter(Boolean)
    .join('　　')
  menu.showModal()
  if (enabled) void audio.setEnabled(false)
}
function resume() {
  menu.close()
}
menu.onclose = () => {
  if (enabled) void audio.setEnabled(true)
}
el('compass').onclick = pause
el('map').onclick = el('pause').onclick = pause
el('resume').onclick = el('close').onclick = resume
async function sound() {
  try {
    await audio.setEnabled(!enabled)
    enabled = !enabled
  } catch {
    enabled = false
  }
  el('sound').setAttribute('aria-pressed', String(enabled))
  el('sound').blur()
}
el('sound').onclick = sound
const arrows: Record<string, string> = {
  ArrowLeft: 'KeyA',
  ArrowRight: 'KeyD',
  ArrowUp: 'KeyW',
  ArrowDown: 'KeyS',
}
const keyList = [
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyQ',
  'KeyE',
  'ShiftLeft',
  'ShiftRight',
  'KeyK',
  'KeyF',
  'KeyJ',
  'KeyL',
  'KeyU',
  'KeyO',
  'Space',
  'Tab',
]
function bind() {
  window.addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey) return
    const code = arrows[e.code] || e.code
    if (code === 'Escape' || code === 'KeyP') {
      e.preventDefault()
      if (!e.repeat) {
        if (menu.open) resume()
        else pause()
      }
      return
    }
    if (menu.open) return
    if (code === 'KeyI' || (!inspection.hidden && code === 'Period')) {
      e.preventDefault()
      if (code === 'Period') steps++
      else if (!e.repeat) inspect(!!inspection.hidden)
      return
    }
    if (!inspection.hidden && /^(Digit[123]|Key[HRXTM])$/.test(code)) redraw = true
    if (!e.repeat) {
      if (code === 'KeyX') game.tours.cycle(game)
      if (code === 'KeyM') void sound()
      if (code === 'KeyH') {
        clean.checked = !clean.checked
        simplify()
      }
      if (code === 'KeyT') {
        game.tours.restart(game.player.position)
        guide.select(game, 8 + game.tours.target)
        game.say('四方寻灯', '从任一盏灯开始计时')
      }
      if (code === 'KeyR') {
        game.travel(game.spot)
        release()
      }
      if (/^Digit[123]$/.test(code)) setLens('ABC'[Number(code[5]) - 1])
    }
    if (!keyList.includes(code)) return
    e.preventDefault()
    if (e.repeat) return
    if (code === 'KeyK') inputs.jump = true
    if (code === 'KeyF') inputs.interact = true
    if (code === 'KeyU') {
      inputs.pierce = true
      sequence.push('pierce')
    }
    if (code === 'KeyO') {
      inputs.drop = true
      sequence.push('drop')
    }
    if (code === 'KeyL') {
      inputs.airCut = true
      sequence.push('spin')
    }
    if (code === 'KeyJ') {
      inputs.press = true
      sequence.push('basic')
    }
    if (code === 'Tab') inputs.swap = true
    if (code === 'Space') inputs.dash = true
    keys.add(code)
  })
  window.addEventListener('keyup', (e) => keys.delete(arrows[e.code] || e.code))
  window.addEventListener('blur', release)
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) pause()
  })
  canvas.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault()
      const maxZoom = inspection.hidden ? 1.24 : game.lens === 'C' ? 1.42 : 1.84
      if (!menu.open) game.zoom = Math.max(0.74, Math.min(maxZoom, game.zoom - e.deltaY * 0.001))
      if (!inspection.hidden) redraw = true
    },
    { passive: false },
  )
  canvas.onpointerdown = (e) => {
    if (game.lens !== 'C') return
    canvas.setPointerCapture(e.pointerId)
    canvas.style.cursor = 'grabbing'
  }
  canvas.onpointermove = (e) => {
    if (canvas.hasPointerCapture(e.pointerId) && game.lens === 'C') {
      game.viewAngle -= e.movementX * 0.006
      if (!inspection.hidden) redraw = true
    }
  }
  canvas.onlostpointercapture = () => {
    canvas.style.cursor = game.lens === 'C' ? 'grab' : 'default'
  }
}
const sounds: Record<string, Cue> = {
  jump: 'slash',
  double: 'evade',
  spring: 'level',
  hit: 'hit',
  kill: 'level',
  dash: 'dash',
  slash: 'slash',
  shot: 'shot',
  'finish-chief': 'finale',
  charge: 'charge',
  spin: 'spin',
  pierce: 'pierce',
  drop: 'drop',
  windup: 'windup',
  slamHit: 'hit',
  hurt: 'hurt',
  gate: 'win',
  dodge: 'evade',
  relay: 'relay',
  airSwap: 'relay',
  clash: 'hit',
  light: 'level',
}
async function start(webgl: boolean) {
  const view = await cityView(canvas, game, webgl)
  game.cue = (kind, p) => {
    if (!reduce.checked) view.cue(kind, p)
    if (kind === 'shift') audio.shift(game.night)
    else if (sounds[kind]) audio.combat(sounds[kind], game.tech)
  }
  view.draw(0, reduce.checked)
  bind()
  hud(game, reduce.checked, guide)
  el('load').hidden = true
  let now = performance.now(),
    accum = 0
  const step = 1 / 120
  const down = (n: string) => Number(keys.has('Key' + n))
  function tick(t: number) {
    const paused = !inspection.hidden
    const dt = paused ? (steps > 0 ? 2 * step : 0) : Math.min(0.1, Math.max(0, (t - now) / 1000))
    now = t
    if (!menu.open && (!paused || steps || redraw)) {
      if (paused) {
        redraw = false
        accum = 0
        if (steps > 0) {
          steps--
          inspected++
        }
      }
      inputs.x = down('D') - down('A')
      inputs.z = down('S') - down('W')
      inputs.turn = down('Q') - down('E')
      inputs.run = keys.has('ShiftLeft') || keys.has('ShiftRight')
      inputs.attack = keys.has('KeyJ')
      inputs.skill = keys.has('KeyK')
      accum += dt
      let foot = false
      const serial = game.combo.serial
      while (accum >= step) {
        // Keep a quick string of key presses in order even when multiple
        // commands arrive between renders. Only the first tick consumes it.
        inputs.sequence = sequence
        game.reduced = reduce.checked
        game.step(step, inputs)
        foot ||= game.player.gait.struck
        sequence.length = 0
        inputs.jump =
          inputs.airCut =
          inputs.dash =
          inputs.press =
          inputs.swap =
          inputs.interact =
          inputs.pierce =
          inputs.drop =
            false
        accum -= step
      }
      if (serial !== game.combo.serial && game.combo.count > 1) audio.link(game.combo.count, game.tech)
      audio.update(Number(game.night), game.player.gait.speed, dt, foot)
      view.draw(dt, reduce.checked)
      hud(game, reduce.checked, guide)
      if (paused) {
        el('frameIndex').textContent = '定格  ' + String(inspected).padStart(3, '0')
        el('framePose').textContent = poseLabel()
      }
    }
    requestAnimationFrame(tick)
  }
  requestAnimationFrame(tick)
}
const webgl = params.has('webgl')
start(webgl).catch((error) => {
  console.error(error)
  if (!webgl) {
    params.set('webgl', '1')
    location.replace(location.pathname + '?' + params)
  } else el('load').lastElementChild!.textContent = '无法启动 3D 画面，请检查浏览器硬件加速。'
})

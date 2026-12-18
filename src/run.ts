import { StreetGame, Records, emptyInput, modeList, modes, timed } from './run-game'
import { lanterns, gates, type Mode } from './run-course'
import { runView } from './run-view'
import { BridgeAudio } from './sound'
import type { Cue } from './combat'

const get = <T extends HTMLElement = HTMLElement>(id: string) => document.getElementById(id) as T
const write = (id: string, text: string) => {
  const el = get(id)
  if (el.textContent !== text) el.textContent = text
}
const params = new URLSearchParams(location.search)
const storyLink = get<HTMLAnchorElement>('story')
const destination = new URL(storyLink.href)
const from = params.get('from')
if (from) destination.searchParams.set('area', from)
if (params.get('realm') === 'neon') destination.searchParams.set('realm', 'neon')
storyLink.href = destination.href
const game = new StreetGame()
const audio = new BridgeAudio()
const panel = get<HTMLDialogElement>('panel')
let storage: Storage | undefined
try {
  storage = localStorage
} catch {}
const records = new Records(storage)
const fx: Record<string, Cue> = {
  jump: 'slash',
  double: 'evade',
  dash: 'dash',
  dive: 'slash',
  spring: 'evade',
  slam: 'hit',
  hit: 'hit',
  hurt: 'hurt',
  launch: 'relay',
  wall: 'hit',
  clash: 'hit',
  break: 'hurt',
  dodge: 'evade',
  kill: 'level',
  relay: 'relay',
  light: 'evade',
  gate: 'level',
  slash: 'slash',
  windup: 'windup',
}
const bestLabel = (mode: Mode, r: number) =>
  timed(mode) ? (r / 100).toFixed(2) + ' 秒' : r + (mode === 'sky' ? ' 处' : mode === 'survival' ? ' 击破' : ' 分')
const bestText = (m: Mode) => {
  const r = records.get(m)?.record
  return r ? '最佳 ' + bestLabel(m, r) : '最佳 —'
}
async function main() {
  const view = await runView(get('stage'), game, params.has('webgl'))
  const s = view.settings
  const controls = emptyInput(),
    held = new Set<string>()
  // Preserve sustained key presses across a retry or pause, but never replay
  // a tap (jump, dash or swap) or any input after focus leaves the tab.
  const sustained = new Map<string, string>()
  function carryInput() {
    for (const code of sustained.values()) held.add(code)
    for (const b of buttons) b.classList.toggle('held', held.has(b.dataset.key!))
  }
  let page: 'challenges' | 'settings' | 'summary' = 'challenges'
  let sound = false,
    tick = 0,
    last = 0,
    frame = 0,
    stickX = 0,
    stickZ = 0,
    stickPointer = -1
  const buttons = Array.from(document.querySelectorAll<HTMLButtonElement>('button[data-key]'))
  const bars = game.fight.foes.map(() => {
    const mark = document.createElement('i')
    mark.append(document.createElement('b'))
    get('hpLabels').append(mark)
    return mark
  })
  function release() {
    held.clear()
    stickX = stickZ = 0
    stickPointer = -1
    get('stick').firstElementChild!.removeAttribute('style')
    Object.assign(controls, emptyInput())
    buttons.forEach((b) => b.classList.remove('held'))
  }
  function soundToggle() {
    sound = !sound
    get('audio').setAttribute('aria-pressed', String(sound))
    void audio.setEnabled(sound).catch(() => {
      sound = false
      get('audio').setAttribute('aria-pressed', 'false')
    })
  }
  function reset(mode: Mode = game.mode, future?: boolean) {
    if (game.mode === 'free' && game.score) records.submit(game)
    release()
    game.reset(mode, future)
    tick = 0
    panel.close()
    carryInput()
    view.reset()
    document.title = '两界 · ' + modes[mode][0]
    const src = mode === 'lights' || mode === 'free' ? lanterns : mode === 'relay' ? gates : []
    get('route').replaceChildren(
      ...src.map(([x]) => {
        const bead = document.createElement('span')
        bead.style.left = (x / 54) * 100 + '%'
        return bead
      }),
    )
    get('track').hidden = mode === 'survival'
    get('best').textContent = bestText(mode)
    get('modeName').textContent = modes[mode][0]
    get('hud').dataset.mode = mode
  }
  function open(which: typeof page) {
    release()
    page = which
    for (const name of ['settings', 'challenges', 'summary']) get(name).hidden = name !== which
    write('switchPage', which === 'challenges' ? '按键与设置' : '选择挑战　P')
    get('close').hidden = game.complete && which === 'summary'
    write('resume', game.complete ? '再来一次' : '继续游玩')
    const resultTitle =
      game.state === 'lost'
        ? game.fight.hp <= 0
          ? '气血耗尽'
          : '时间到'
        : game.fresh
          ? '个人新纪录'
          : game.mode === 'survival'
            ? '百战 · 本轮战绩'
            : game.mode === 'free'
              ? '自由行 · 本轮战绩'
              : '挑战完成'
    write('panelTitle', which === 'settings' ? '按键与设置' : which === 'challenges' ? '长街挑战' : resultTitle)
    if (which === 'challenges') {
      get('challenges').replaceChildren(
        ...modeList.map((m, i) => {
          const b = document.createElement('button')
          b.classList.toggle('current', m === game.mode)
          b.innerHTML =
            '<span>0' +
            (i + 1) +
            '</span><strong>' +
            modes[m][0] +
            '</strong><small>' +
            bestText(m) +
            '</small><p>' +
            modes[m][1] +
            '</p>'
          b.onclick = () => reset(m, game.future)
          return b
        }),
      )
    }
    if (!panel.open) panel.showModal()
    if (which === 'summary') get('retry').focus()
  }
  function resume() {
    if (game.complete) open('summary')
    else {
      panel.close()
      carryInput()
      last = performance.now()
    }
  }
  function showModes() {
    if (page === 'challenges' && panel.open) resume()
    else open('challenges')
  }
  function pause() {
    if (panel.open) resume()
    else open('settings')
  }
  function saveOptions() {
    try {
      storage?.setItem('between-worlds.flight.settings', JSON.stringify(s))
    } catch {}
  }
  try {
    const prefs = JSON.parse(storage?.getItem('between-worlds.flight.settings') || '{}')
    if (prefs.angle >= 35 && prefs.angle <= 55) s.angle = Number(prefs.angle)
    if (prefs.zoom >= 0.86 && prefs.zoom <= 1.25) s.zoom = Number(prefs.zoom)
    for (const key of ['reduced', 'ghost'] as const) if (typeof prefs[key] === 'boolean') s[key] = prefs[key]
  } catch {}
  for (const id of ['angle', 'zoom'] as const) {
    const slider = get<HTMLInputElement>(id)
    slider.value = String(s[id])
    const update = () => {
      s[id] = slider.valueAsNumber
      write(id + 'Text', id === 'angle' ? s.angle + '°' : s.zoom.toFixed(2) + '×')
    }
    slider.oninput = () => {
      update()
      saveOptions()
    }
    update()
  }
  for (const id of ['ghost', 'reduced'] as const) {
    const box = get<HTMLInputElement>(id)
    box.checked = s[id]
    box.onchange = () => {
      s[id] = box.checked
      saveOptions()
    }
  }
  get('close').onclick = resume
  get('resume').onclick = () => (game.complete ? reset() : resume())
  panel.oncancel = (e) => {
    e.preventDefault()
    resume()
  }
  get('again').onclick = get('retry').onclick = () => reset()
  get('choose').onclick = get('list').onclick = showModes
  get('pause').onclick = pause
  get('audio').onclick = soundToggle
  get('switchPage').onclick = () => open(page === 'challenges' ? 'settings' : 'challenges')
  game.onCue = (kind, p) => {
    view.cue(kind, p)
    if (kind === 'shift') audio.shift(game.future)
    else if (fx[kind]) audio.combat(fx[kind], game.future)
  }
  game.onFinish = (ok) => {
    game.fresh = records.submit(game)
    audio.combat(ok ? 'win' : 'loss', game.future)
    write('record', ok ? bestLabel(game.mode, game.result) : game.score + ' 分')
    write(
      'stats',
      game.time.toFixed(2) +
        ' 秒　·　' +
        game.fight.kills +
        ' 击破　·　最长 ' +
        game.peak +
        ' 连　·　' +
        game.score +
        ' 分',
    )
    write(
      'advice',
      ok
        ? bestText(game.mode) + (timed(game.mode) && s.ghost ? '　下次出发可追赶最佳路线的影子。' : '')
        : modes[game.mode][1],
    )
    open('summary')
  }
  const aliases: Record<string, string> = {
    ArrowLeft: 'KeyA',
    ArrowRight: 'KeyD',
    ArrowUp: 'KeyW',
    ArrowDown: 'KeyS',
  }
  function press(code: string) {
    if (held.has(code) || panel.open) return
    held.add(code)
    if (code === 'KeyK') controls.jump = true
    if (code === 'KeyJ') controls.press = true
    if (code === 'Space') controls.dash = true
    if (code === 'Tab') controls.swap = true
    buttons.find((b) => b.dataset.key === code)?.classList.add('held')
  }
  function lift(code: string) {
    held.delete(code)
    buttons.find((b) => b.dataset.key === code)?.classList.remove('held')
  }
  window.addEventListener('keydown', (e) => {
    if (e.metaKey || e.ctrlKey || e.altKey) return
    const code = aliases[e.code] || e.code
    if (!e.repeat) {
      if (code === 'KeyM') return soundToggle()
      if (code === 'KeyR') return reset()
      if (code === 'KeyP') return showModes()
      if (panel.open && page === 'challenges' && /^Digit[1-6]$/.test(code))
        return reset(modeList[Number(code.slice(-1)) - 1], game.future)
      if (code === 'Escape' && !panel.open) {
        e.preventDefault()
        pause()
        return
      }
    }
    if (panel.open) return
    if (
      ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'KeyK', 'KeyJ', 'Space', 'ShiftRight', 'ShiftLeft', 'Tab'].includes(code)
    ) {
      e.preventDefault()
      if (!e.repeat) {
        if (!['KeyK', 'Space', 'Tab'].includes(code)) sustained.set(e.code, code)
        press(code)
      }
    }
  })
  window.addEventListener('keyup', (e) => {
    const code = aliases[e.code] || e.code
    sustained.delete(e.code)
    if (![...sustained.values()].includes(code)) lift(code)
  })
  window.addEventListener('blur', () => {
    sustained.clear()
    release()
    if (game.state === 'active' && !panel.open) open('settings')
  })
  document.addEventListener('visibilitychange', () => {
    if (document.hidden) {
      sustained.clear()
      if (!panel.open && game.state === 'active') open('settings')
      release()
    }
    if (sound) void audio.setEnabled(!document.hidden)
  })
  for (const b of buttons) {
    const key = b.dataset.key!
    b.onpointerdown = (e) => {
      e.preventDefault()
      b.setPointerCapture(e.pointerId)
      press(key)
    }
    b.onpointerup = b.onpointercancel = b.onlostpointercapture = () => lift(key)
  }
  const stick = get('stick')
  stick.onpointermove = (e) => {
    if (e.pointerId !== stickPointer) return
    const rect = stick.getBoundingClientRect()
    const x = e.clientX - rect.left - rect.width / 2,
      z = e.clientY - rect.top - rect.height / 2
    const mag = Math.max(36, Math.hypot(x, z))
    stickX = x / mag
    stickZ = z / mag
    if (Math.abs(stickX) < 0.13) stickX = 0
    if (Math.abs(stickZ) < 0.17) stickZ = 0
    ;(stick.firstElementChild as HTMLElement).style.transform =
      'translate(' + stickX * 33 + 'px,' + stickZ * 33 + 'px)'
  }
  stick.onpointerdown = (e) => {
    stickPointer = e.pointerId
    stick.setPointerCapture(e.pointerId)
    stick.onpointermove?.(e)
  }
  stick.onlostpointercapture = () => {
    stickPointer = -1
    stickX = stickZ = 0
    stick.firstElementChild!.removeAttribute('style')
  }

  function stateText() {
    const g = game,
      p = g.player
    if (g.mode === 'race') return g.turned ? '回西埠　←　冲过起点' : '沿街向东　→　再原路折返'
    if (g.mode === 'survival') return '第 ' + g.fight.wave + ' 阵　·　' + g.fight.kills + ' 击破'
    if (g.mode === 'lights') return '点灯 ' + g.flames.size + ' / 13　·　高处可二段跳'
    if (g.mode === 'sky')
      return g.ledges.size ? '已踏过 ' + g.ledges.size + ' 处　·　落地结算' : '向右起跳，踏上货箱与屋檐'
    if (g.mode === 'relay')
      return g.missedRealm
        ? '切界穿环'
        : '第 ' + Math.min(8, g.stage + 1) + ' 环　·　' + (g.target?.kind === 1 ? '青环用岑七' : '金环用陆舟')
    const touch = matchMedia('(pointer:coarse)').matches
    if (p.surface && p.surface.kind !== 'barrel' && p.cooldown <= 0 && g.show > 0 && g.last === '飞檐')
      return touch ? '踏檐恢复冲刺' : '踏檐恢复冲刺　·　Space 续冲'
    if (!p.grounded) return touch ? '下劈破箱　·　切界重置冲刺' : 'J 下劈破箱　·　Tab 重置空中冲刺'
    if (!g.time || (p.position.x < 3.5 && g.time < 10))
      return touch ? '推摇杆前进，跳上货箱' : '按 D 沿街跑，K 跳上货箱'
    if (!g.fight.kills && g.time < 14) return touch ? '出剑后切界追击' : '长按 J 连斩，命中后 Tab 追击'
    if (g.flames.size === 13) return '十三灯已亮　·　试试计时挑战'
    return '莲灯 ' + g.flames.size + ' / 13　·　' + g.fight.kills + ' 击破　·　' + g.ledges.size + ' 踏檐'
  }
  function ui() {
    const p = game.player,
      f = game.fight,
      goal = game.target
    document.body.classList.toggle('night', game.future)
    get('hud').dataset.state = game.state
    write('place', game.future ? '霓光长街' : '栖霞长街')
    write('actor', game.future ? '岑七' : '陆舟')
    write('hp', String(f.hp))
    get('health').style.transform = 'scaleX(' + f.hp / 100 + ')'
    write('score', game.score.toLocaleString('en-US'))
    write('prompt', stateText())
    write('metric', modes[game.mode][2] ? game.remaining.toFixed(1) + 's' : '')
    write('attackText', p.grounded ? '出剑' : '下劈')
    get('dashKey').parentElement!.style.opacity = p.cooldown > 0 ? '.45' : '1'
    get('here').style.left = (p.position.x / 54) * 100 + '%'
    for (const [idx, bead] of Array.from(get('route').children).entries())
      bead.classList.toggle('found', game.mode === 'relay' ? idx < game.stage : game.flames.has(idx))
    get('status').classList.toggle('show', game.chain > 0)
    if (game.chain) {
      write('mult', '×' + game.multiplier)
      write('action', game.show > 0 ? game.last + '  +' + game.bonus : game.chain + ' 连')
      get('status').querySelector('em')!.style.transform = 'scaleX(' + Math.max(0, game.streak / 3.2) + ')'
    }
    const hint = get('hint')
    hint.hidden = true
    if (goal && game.mode !== 'free' && !game.complete) {
      const at = view.project(goal.x, goal.h + 0.35, goal.z)
      const x = Math.max(54, Math.min(innerWidth - 54, at.x)),
        y = Math.max(
          innerWidth < 660 ? 174 : 140,
          Math.min(innerHeight - (matchMedia('(pointer: coarse)').matches ? 156 : 96), at.y),
        )
      if (Math.abs(x - at.x) + Math.abs(y - at.y) > 10) {
        const dist = Math.round(Math.hypot(goal.x - p.position.x, goal.z - p.position.z))
        hint.hidden = false
        hint.style.left = x + 'px'
        hint.style.top = y + 'px'
        hint.querySelector('span')!.textContent = dist + ' 米'
        hint.querySelector('svg')!.style.transform = 'rotate(' + Math.atan2(at.y - y, at.x - x) + 'rad)'
      }
    }
    bars.forEach((b, i) => {
      const e = f.foes[i]
      b.hidden = !e.visible || e.hp >= e.maxHp || e.hp <= 0
      if (b.hidden) return
      const pt = view.project(
        e.position.x,
        e.position.y + (e.kind === 'beetle' ? 1.2 : e.kind === 'boss' ? 2.54 : 1.83),
        e.position.z,
      )
      b.style.transform = 'translate(-50%,-50%) translate(' + pt.x + 'px,' + pt.y + 'px)'
      ;(b.firstChild as HTMLElement).style.transform = 'scaleX(' + e.hp / e.maxHp + ')'
    })
  }
  const mode = params.get('mode') as Mode
  reset(modeList.includes(mode) ? mode : 'free', params.get('realm') === 'neon')
  let pausedFrame = ''
  function loop(now: number) {
    const dt = last ? Math.min(0.1, (now - last) * 0.001) : 0
    last = now
    const keyframe = panel.open ? [innerWidth, innerHeight, s.angle, s.zoom, s.ghost, s.reduced].join('/') : ''
    if (document.hidden || (keyframe && pausedFrame === keyframe)) {
      frame = requestAnimationFrame(loop)
      return
    }
    pausedFrame = keyframe
    let foot = false
    if (!panel.open && !document.hidden) {
      const key = (name: string) => Number(held.has('Key' + name))
      controls.direction.set(key('D') - key('A') + stickX, 0, key('S') - key('W') + stickZ).clampLength(0, 1)
      controls.run = held.has('ShiftLeft') || held.has('ShiftRight') || Math.hypot(stickX, stickZ) > 0.77
      controls.attack = held.has('KeyJ')
      tick += dt
      while (tick >= 1 / 120 && !game.complete) {
        game.step(1 / 120, controls)
        foot ||= game.player.gait.struck
        controls.jump = controls.dash = controls.press = controls.swap = false
        tick -= 1 / 120
      }
      if (sound) audio.update(Number(game.future), game.player.gait.speed, dt, foot)
    }
    view.draw(panel.open ? 0 : dt, records.get(game.mode)?.trace)
    ui()
    document.body.classList.add('loaded')
    frame = requestAnimationFrame(loop)
  }
  window.addEventListener('pagehide', (event) => {
    if (game.mode === 'free') records.submit(game)
    if (!event.persisted) {
      cancelAnimationFrame(frame)
      audio.dispose()
      view.dispose()
    }
  })
  frame = requestAnimationFrame(loop)
}
main().catch((err) => {
  console.error(err)
  get('load').textContent = '长街未能载入。请使用近期浏览器，并重新打开页面。'
})

import { Vector3 } from 'three/webgpu'
import { Journey, type Place, type Story } from './journey'
import { sites, type Area, nameOf } from './world'
import { Market, shopNames } from './market'
import { Atlas } from './atlas'
import { Chronicle } from './chronicle'
import { walkTo } from './walk'
import { floorPixel } from './region-view'
import type { Combat } from './combat'
import type { Pose, startScene } from './scene'
import './exploration.css'

const el = (id: string) => document.getElementById(id)!
const label = (id: string, v: string) => {
  if (el(id).textContent !== v) el(id).textContent = v
}
const icons: Record<Place['kind'], string> = {
  echo: 'M3 10v4m4-8v12m5-15v18m5-15v12m4-8v4',
  shop: 'M3 10h18l-3-6H6zm2 0v10h14V10m-9 10v-6h4v6',
  gate: 'M3 10h17l-6-6m6 6-6 6M3 16h6',
  seal: 'M12 2 5 10l7 12 7-12zM5 10h14M12 2v20',
  lamp: 'M8 3h8M8 19h8M12 19v3M12 3C1 3 1 19 12 19S23 3 12 3M12 3c-5 1-5 14 0 16 5-2 5-15 0-16',
  cache: 'M3 10h18v10H3zM3 10V7q0-3 4-3h10q4 0 4 3v3m-11 0v4h4v-4',
  wheel: 'M12 2v20M2 12h20M5 5l14 14M19 5 5 19M12 3a9 9 0 1 0 .01 0Z',
  altar: 'M4 3l4 2 12 14-4-1L5 7zM20 3l-4 2-12 14 4-1L19 7zM3 13l8 8m2 0 8-8',
  spring: 'M9 3h6v6h6v6h-6v6H9v-6H3V9h6Z',
  letter: 'M3 5h18v14H3ZM3 6l9 7 9-7',
}
const near = (place: Place) => (place.kind === 'gate' ? 1.24 : place.kind === 'shop' ? 1.68 : 1.48)
export function explore(
  p: Pose,
  stage: Awaited<ReturnType<typeof startScene>>,
  travel: (area: Area, direct?: boolean) => void,
  aim: (point: Vector3 | null) => void,
  stop: () => void,
  message: (v: string) => void,
  chime: (bell: boolean) => void,
) {
  const j: Journey = p.journey,
    bag: Market = p.market,
    fight: Combat = p.fight
  const map = new Atlas((id) => travel(id, true))
  const book = new Chronicle(j, chime)
  let closest: Place | undefined, selected: Place | undefined
  let route: Vector3[] = []
  let arrivalFrom: Area | undefined
  const warming = new Set<Area>()
  let markers: { stop: Place; btn: HTMLButtonElement }[] = []
  let granted = false
  let resultTime = 0,
    cooldown = 0
  let night = p.future
  let formerArea: Area | undefined
  const story = (id: Story) => {
    stop()
    book.read(id, night)
  }
  const showMap = () => {
    stop()
    map.show(j.area, night, j.visited, fight.active, j.sealed.size, j.cleared, j.sealed, j.power)
  }
  const ferry = (d: Area) => (j.area === 'market' && d === 'marsh') || (j.area === 'marsh' && d === 'market')
  const open = () => map.opened || book.opened || bag.opened
  function showBag() {
    if (fight.active) return message('战斗中按 Q 用药')
    stop()
    bag.inventory(night)
  }
  function heal() {
    if (fight.active && fight.mode === 'trial') return message('桥上试炼不消耗随身物品')
    if (fight.active) bag.hp = fight.hp
    if (!bag.heal()) return message(bag.hp >= 100 ? '气血已满' : '药品不足，去药铺补给')
    if (fight.active) fight.hp = bag.hp
    message('已用药 · 气血 ' + bag.hp)
  }
  function activate(s: Place) {
    selected = undefined
    aim(null)
    if (fight.active) return
    switch (s.kind) {
      case 'echo':
        return story('start')
      case 'shop':
        stop()
        bag.progress = j.finished ? 'end' : j.power ? 'power' : 'start'
        bag.shop(s.id, night)
        return
      case 'gate':
        if (ferry(s.dest) && !j.power) return message('渡船停航 · 恢复长街供电后开放')
        return travel(s.dest)
      case 'cache':
        if (j.caches.has(j.area)) return message('这只宝箱已经取过了')
        bag.reward(28, 2)
        j.caches.add(j.area)
        j.save()
        message('打开宝箱 · 铜钱 +28   碎晶 +2')
        return
      case 'wheel':
        if (!j.flow && night) return message('发电机没有水流 · 切回古代转动水车')
        j.flow = true
        return story('wheel')
      case 'lamp':
        if (j.ready) {
          const step = j.light(night)
          if (step === 'needKeeper') return message('先让陆舟装上灯芯，为渡船引路')
          if (step === 'needCourier') {
            chime(false)
            return message('渡船看见灯了 · 切换到岑七敲钟')
          }
          if (step === 'rescued') bag.reward(180, 6)
          return story('end')
        }
        if (j.flow && !j.power && night) {
          // Keep the context available in the journal on an out-of-order route.
          j.read.add('lamp')
          j.power = true
          bag.reward(38, 1)
          return story('power')
        }
        if (j.flow && !j.power) return message('水车正在转动 · 切到未来接通灯网')
        return story(j.power ? 'power' : 'lamp')
      case 'letter':
        return story('letter')
      case 'spring':
        bag.hp = 100
        bag.save()
        return message('汲取清泉 · 气血已恢复')
      case 'seal': {
        const old = j.marks[j.area] || 0
        const next = old | (night ? 2 : 1)
        j.marks[j.area] = next
        j.save()
        if (next !== 3)
          return message(night ? '已记录信号 · 切回古代触碰同一印记' : '已拓下印纹 · 切到未来读取另一半')
        if (old !== 3) bag.reward(32, 2)
        return story(j.area as 'marsh' | 'mine' | 'snow')
      }
      case 'altar':
        stop()
        fight.encounter('dungeon', p.position, s.position, bag.hp)
        if (!j.read.has('battle')) story('battle')
        return
    }
  }
  function interact() {
    if (j.area === 'bridge' && (fight.state !== 'explore' || !closest)) {
      aim(null)
      fight.toggle(p.position)
    } else if (fight.active) {
      if (fight.mode === 'dungeon') {
        bag.hp = fight.hp
        bag.save()
        fight.reset()
        message('已退出挑战')
      } else heal()
    } else if (closest) activate(closest)
    else showMap()
  }
  function init() {
    arrivalFrom = formerArea
    selected = closest = undefined
    cooldown = 0.48
    resultTime = 0
    granted = false
    fight.constrain = j.area === 'bridge' ? undefined : j.constrain
    markers = j.stops.map((s) => {
      const btn = document.createElement('button')
      btn.className = 'pin ' + s.kind
      btn.innerHTML =
        '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + icons[s.kind] + '"/></svg><span></span>'
      btn.onclick = () => {
        if (fight.active || open()) return
        selected = s
        if (p.position.distanceTo(s.position) < near(s)) activate(s)
        else {
          route = walkTo(j.area, p.position, s)
          aim(route[0])
        }
      }
      return { stop: s, btn }
    })
    el('pins').replaceChildren(...markers.map((m) => m.btn))
    formerArea = j.area
  }
  function title(s: Place): string {
    switch (s.kind) {
      case 'echo':
        return night ? '未知信号' : '桥下的敲击声'
      case 'shop':
        return shopNames[s.id][+night]
      case 'gate':
        return (ferry(s.dest) ? (j.power ? '渡船 · ' : '停航 · ') : '') + nameOf(s.dest, night)
      case 'cache':
        return j.caches.has(j.area) ? '已开启' : '宝箱'
      case 'seal':
        return j.marks[j.area] === 3
          ? '已共鸣'
          : (j.marks[j.area] || 0) & (night ? 2 : 1)
            ? '切换两界'
            : '感应印记'
      case 'spring':
        return night ? '补给泉' : '灵泉'
      case 'lamp':
        return j.finished
          ? '灯火长明'
          : j.lit
            ? '敲响第二声钟'
            : j.ready
              ? '点灯'
              : j.flow && !j.power
                ? '接通灯网'
                : '第十三盏灯'
      case 'letter':
        return night ? '未送达的信' : '小满的信'
      case 'wheel':
        return j.flow ? '水车已转动' : night ? '备用发电机' : '疏通水车'
      case 'altar':
        return j.cleared ? '再战首领' : '挑战首领'
    }
  }
  function step(dt: number, visibleRealm: boolean) {
    night = visibleRealm
    if (formerArea !== j.area) init()
    cooldown = Math.max(0, cooldown - dt)
    const active = j.patrol(p.time, p.position)
    if (!fight.active && fight.state === 'explore' && active && !cooldown) {
      j.current = active.index
      active.pose.visible = false
      fight.encounter('wild', p.position, active.pose.position, bag.hp, active.kinds[0], active.kinds.slice(1))
      aim(null)
      selected = undefined
    }
    if (fight.mode !== 'trial') {
      fight.attackBonus = bag.attackBonus
      fight.defense = bag.defense
      if (fight.active) {
        if (bag.hp !== fight.hp) {
          bag.hp = fight.hp
          bag.save()
        }
        if (
          fight.mode === 'wild' &&
          fight.state === 'fight' &&
          p.position.distanceTo(fight.enemy.position) > 7.8
        ) {
          if (j.packs[j.current]) j.packs[j.current].pose.visible = true
          fight.reset()
          cooldown = 1
          message('已脱离战斗')
        }
      } else if (fight.state === 'won' || fight.state === 'lost') {
        if (!granted) {
          granted = true
          if (fight.state === 'lost') {
            bag.hp = 100
            bag.save()
          } else {
            bag.hp = fight.hp
            const dungeon = fight.mode === 'dungeon'
            if (dungeon) {
              j.cleared = true
              j.save()
            }
            const cash = dungeon ? 95 : 18 * fight.kills,
              count = dungeon ? 5 : fight.kills
            const promoted = bag.earn(fight.kills)
            bag.reward(cash, count)
            message(
              (promoted ? '升至 ' + bag.level + ' 级 · 攻击 +1　' : '') + '铜钱 +' + cash + '  ·  碎晶 +' + count,
            )
          }
        }
        resultTime += dt
        if (resultTime > 1.32) {
          const lost = fight.state === 'lost',
            boss = fight.mode === 'dungeon'
          fight.reset()
          resultTime = 0
          granted = false
          cooldown = 1
          if (lost) {
            message('在长街醒来 · 气血已恢复')
            travel('market', true)
            return
          }
          if (boss) story('cleared')
        }
      }
    }
    closest = undefined
    if (!fight.active && fight.state === 'explore') {
      for (const s of j.stops) {
        if ((s.kind === 'echo' && j.read.has('start')) || (s.kind === 'cache' && j.caches.has(j.area))) continue
        const d = p.position.distanceTo(s.position)
        if (s.kind === 'gate' && d < 3.1 && !warming.has(s.dest) && (j.power || !ferry(s.dest))) {
          warming.add(s.dest)
          stage.prepare(s.dest).catch(() => warming.delete(s.dest))
        }
        if (s.kind === 'gate' && s.dest === arrivalFrom && d > 2.35) arrivalFrom = undefined
        if (d < near(s) && (!closest || d < p.position.distanceTo(closest.position))) closest = s
      }
      if (selected && route.length > 1 && p.position.distanceTo(route[0]) < 0.11) {
        route.shift()
        aim(route[0])
      }
      if (selected && p.position.distanceTo(selected.position) < near(selected) * 0.8) activate(selected)
      else if (
        closest?.kind === 'gate' &&
        !selected &&
        closest.dest !== arrivalFrom &&
        !cooldown &&
        !ferry(closest.dest) &&
        p.gait.speed > 0.3 &&
        p.position.distanceTo(closest.position) < 0.64
      )
        activate(closest)
    }
  }
  function draw() {
    const site = sites[j.area]
    const titleIndex = Number(night)
    const pixel = floorPixel(p.position, site.scale)
    const ward = !j.inCity ? '' : pixel.x < 85 ? '西埠' : pixel.x > 1586 ? '东门' : '长街'
    label('title', site.titles[titleIndex])
    label('english', site.titles[2 + titleIndex] + (ward ? '  /  ' + ward : ''))
    label('task', j.next(night))
    label('funds', String(bag.coins))
    label('health', String(fight.active ? fight.hp : bag.hp))
    label('doses', String(bag.potions))
    const battle = fight.active || fight.state !== 'explore'
    el('pins').hidden = battle
    document.body.classList.toggle('fighting', battle)
    if (j.area !== 'bridge' || !battle) {
      label(
        'trialLabel',
        fight.active
          ? fight.mode === 'dungeon'
            ? '撤退'
            : '用药'
          : closest
            ? closest.kind === 'shop'
              ? '交易'
              : closest.kind === 'gate'
                ? '前往'
                : '互动'
            : j.area === 'bridge'
              ? '试炼'
              : '地图',
      )
    }
    if (battle) return
    const [feetX, feetY] = stage.screen(p.position, 0)
    const [, headY] = stage.screen(p.position, night && bag.boots ? 2.45 : 2.15)
    const used: { x: number; y: number }[] = []
    for (const { btn, stop: s } of markers) {
      const gate = s.kind === 'gate'
      const [x, screenY] = stage.screen(
        s.position,
        s.kind === 'shop' ? 2.04 : gate ? 0.27 : s.kind === 'wheel' ? 1.7 : s.kind === 'lamp' ? 0 : 1.26,
      )
      let y = screenY
      if (s.kind === 'lamp') y = screenY < innerHeight - 132 ? screenY + 51 : stage.screen(s.position, 2.6)[1] - 9
      const size = innerWidth < 600 ? 61 : 82
      const off = x < 0 || x > innerWidth || y < 45 || y > innerHeight - 40
      const nearPlayer = closest === s
      // A quest object can be a street-length away from an entrance.
      const wayfinder =
        off &&
        ((s.kind === 'lamp' && (!j.power || j.ready) && !j.finished) ||
          (s.kind === 'wheel' && !j.flow) ||
          (s.kind === 'altar' && !j.cleared) ||
          (s.kind === 'seal' && j.marks[j.area] !== 3))
      const hidden =
        (s.kind === 'echo' && j.read.has('start')) ||
        (off && !gate && !wayfinder) ||
        (s.kind === 'cache' && j.caches.has(j.area))
      btn.hidden = hidden
      if (hidden) continue
      const text = wayfinder ? (x < 0 ? '‹ ' : '') + title(s) + (x > innerWidth ? ' ›' : '') : title(s)
      if (btn.lastElementChild!.textContent !== text) btn.lastElementChild!.textContent = text
      btn.classList.toggle('close', nearPlayer)
      btn.classList.toggle('west', x < innerWidth / 2)
      btn.classList.toggle('edge', off)
      const X = Math.max(size, Math.min(innerWidth - size, x))
      // On larger screens a vendor sign can fit alongside the title,
      // above the task card. Keep the sign attached to that vendor.
      const titleGap = innerWidth >= 1024 && s.kind === 'shop' && x >= innerWidth * 0.031 + 249 && y < 102
      const underHUD = !titleGap && (x < Math.min(410, innerWidth * 0.55) || x > innerWidth - 320)
      const minY = underHUD ? (innerHeight < 535 ? 149 : innerWidth < 780 ? 199 : 201) : 72
      let Y = Math.max(minY, Math.min(innerHeight - 78, y))
      if (off && gate && j.area !== 'bridge')
        Y =
          j.inCity || s.dest === 'mine' || (s.dest === 'market' && j.area === 'marsh')
            ? innerHeight * 0.7
            : innerHeight * 0.47
      if (gate) Y = Math.max(minY, Y)
      if (wayfinder && (x < 0 || x > innerWidth)) Y = Math.max(minY, innerHeight * 0.59)
      // Pins are bottom-anchored. Reserve the full silhouette and stack
      // pointers sharing the same edge without reading DOM layout each frame.
      const fits = (bottom: number) =>
        bottom >= minY &&
        bottom <= innerHeight - 76 &&
        !(Math.abs(feetX - X) < (innerWidth < 600 ? 79 : 102) && bottom > headY - 13 && bottom < feetY + 56) &&
        !used.some((pin) => Math.abs(pin.x - X) < (innerWidth < 600 ? 106 : 130) && Math.abs(pin.y - bottom) < 43)
      if (!fits(Y)) {
        const candidates = [headY - 14, feetY + 57]
        for (let n = 1; n <= 5; n++) candidates.push(Y - 44 * n, Y + 44 * n)
        const match = candidates.filter(fits).sort((a, b) => Math.abs(a - Y) - Math.abs(b - Y))[0]
        if (match !== undefined) Y = match
      }
      used.push({ x: X, y: Y })
      btn.style.transform = 'translate(-50%,-100%) translate(' + Math.round(X) + 'px,' + Math.round(Y) + 'px)'
    }
  }
  el('satchel').onclick = showBag
  el('heal').onclick = heal
  el('atlasButton').onclick = showMap
  el('quest').onclick = () => {
    stop()
    book.journal(night)
  }
  el('trial').onclick = interact
  init()
  return {
    open,
    draw,
    step,
    init,
    cancel: () => {
      selected = undefined
    },
    read: story,
  }
}

import { points, sites, extent } from './city-map.ts'
import { lights, vendors, routes, distance, routeOf, type Pin } from './city-tours.ts'
import { courts, type CityGame } from './city-game.ts'

const courtSpots = courts.map((c) => c.spot)
export const categories = [
  { title: '街战', spots: [21, 20, 22, 3], tip: '三街可任选顺序。守住三处后，回城心挑战首领。' },
  { title: '飞檐', spots: routes.map((r) => r.spot), tip: '循金色菱形连踏。途中可以换人，落回街面中断。' },
  { title: '寻灯', spots: [8, 9, 10, 11], tip: '穿过第一盏灯开始计时。途中传送只算漫游。' },
  { title: '城镇', spots: [17, 18, 19, 0, 4], tip: '店前按 X 换款，F 互动。伙伴和配饰两城通用。' },
]
export const chapter = (id: number) => categories.findIndex((c) => c.spots.includes(id))
export function title(g: CityGame, id: number) {
  const n = +g.night
  const i = courtSpots.indexOf(id)
  if (i >= 0) return courts[i].names[n]
  if (id >= 8 && id <= 11) return lights[id - 8].names[n]
  if (id >= 17 && id <= 19) return vendors[id - 17].names[n]
  const route = routes.find((r) => r.spot === id)
  if (route) return route.names[n]
  return g.night ? points[id].neon : points[id].label
}
export function done(g: CityGame, id: number) {
  if (id === 3) return g.street.victory
  if (id >= 20 && id <= 22) return g.street.cleared.has(courtSpots.indexOf(id))
  if (id >= 8 && id <= 11) return g.tours.lit.has(id - 8)
  if (id === 17 || id === 18) return g.tours.owned.has(id - 17)
  return g.tours.completed.has(routes.findIndex((r) => r.spot === id))
}
export function marker(id: number): Pin {
  if (id === 3) return courts[0]
  if (id >= 20 && id <= 22) return courts[courtSpots.indexOf(id)]
  if (id >= 8 && id <= 11) return lights[id - 8]
  return points[id]
}
export function summary(g: CityGame, id: number) {
  if (done(g, id)) return id === 17 || id === 18 ? '已兑换' : '已完成'
  if (id === 3) return g.street.bossReady ? '首领现身' : '擂台切磋'
  if (id >= 20 && id <= 22) return ['双翼', '远攻', '重甲'][id - 20] + ' · 两波'
  if (id >= 8 && id <= 11) return lights[id - 8].dir + '灯'
  if (id >= 17 && id <= 19) {
    const shop = vendors[id - 17]
    return [shop.offer[+g.night], shop.alternative?.[+g.night]].filter(Boolean).join(' / ')
  }
  const r = routes.find((r) => r.spot === id)
  if (r) return '连踏 ' + r.minimum + ' 处'
  return id === 0 ? '街市漫游' : '穿越两界'
}

// Pins refer to places, not levels. Only the selected activity is
// highlighted. Mapping a route never cancels a timed run.
export class Guide {
  private pinned = -1
  private watchingLights = false
  private seen = 0
  private armed = false
  constructor(g: CityGame) {
    this.select(g, g.spot)
  }
  select(g: CityGame, id: number) {
    this.pinned = id
    this.watchingLights = id >= 8 && id <= 11
    if (this.watchingLights && !done(g, id)) g.tours.target = id - 8
    this.seen = g.tours.lit.size
    this.armed = !done(g, id)
  }
  free() {
    this.pinned = -1
    this.watchingLights = false
  }
  target(g: CityGame) {
    const s = g.street,
      pos = g.player.position
    if (this.seen !== g.tours.lit.size) {
      this.watchingLights = true
      this.seen = g.tours.lit.size
    }
    if (this.watchingLights) return g.tours.target >= 0 ? 8 + g.tours.target : -1
    if (this.pinned >= 0) {
      const place = this.pinned
      if (
        (this.armed && done(g, place)) ||
        (!this.armed && distance(pos, marker(place)) < 3.4) ||
        (chapter(place) === 3 && distance(pos, marker(place)) < 2.3) ||
        (place === 3 && !s.bossReady && distance(pos, marker(place)) < 5) ||
        (chapter(place) < 0 && distance(pos, marker(place)) < 2)
      )
        this.free()
      else return place
    }
    if (s.victory) return -1
    if (s.bossReady) return 3
    const next = categories[0].spots.slice(0, 3).filter((i) => !done(g, i))
    return next.sort((a, b) => distance(marker(a), pos) - distance(marker(b), pos))[0] ?? 3
  }
}

const mapSpan = extent * 2 + 12
const ink = '#11202a'
export function pointerPosition(canvas: HTMLCanvasElement, ev: MouseEvent) {
  const { left, top, width, height } = canvas.getBoundingClientRect(),
    s = Math.min(width, height)
  return {
    x: ((ev.clientX - left - width * 0.5) * mapSpan) / s,
    z: ((ev.clientY - top - height * 0.5) * mapSpan) / s,
  }
}
export function mapSpots(group: number) {
  const origin = categories[group].spots
  return origin.map((id, i) => {
    const p = marker(id)
    // Adjacent market stalls need separate, non-overlapping map labels.
    return { id, i, x: p.x, z: p.z + (id === 17 ? 3.7 : id === 19 ? -4 : 0) }
  })
}
export function paintMap(canvas: HTMLCanvasElement, g: CityGame, focus: number, group = -1) {
  const large = group >= 0,
    n = g.night,
    t = g.tours,
    hero = g.player.position
  const c = canvas.getContext('2d')!,
    w = canvas.width
  const accent = n ? '#88faff' : '#ffe3a0',
    water = n ? '#267a99' : '#3d797c'
  const area = large ? group : chapter(focus)
  c.resetTransform()
  c.fillStyle = n ? '#0b1724' : '#111d21'
  c.fillRect(0, 0, w, w)
  c.translate(w / 2, w / 2)
  const scale = w / (large ? mapSpan : 66)
  c.scale(scale, scale)
  if (!large) c.translate(-hero.x, -hero.z)
  function rect(x: number, z: number, a: number, b: number, tone: string) {
    c.fillStyle = tone
    c.fillRect(x - a * 0.5, z - b * 0.5, a, b)
  }
  function circle(x: number, z: number, r: number, color: string, border: string, weight = 0.42) {
    c.beginPath()
    c.arc(x, z, r, 0, Math.PI * 2)
    c.fillStyle = color
    c.fill()
    if (border) {
      c.strokeStyle = border
      c.lineWidth = weight
      c.stroke()
    }
  }
  function label(x: number, z: number, text: string, color: string, size: number) {
    c.textAlign = 'center'
    c.textBaseline = 'middle'
    c.font = 'bold ' + size + 'px sans-serif'
    c.fillStyle = color
    c.fillText(text, x, z)
  }
  const size = extent * 2
  rect(0, 0, size, size, n ? '#152f43' : '#273a39')
  const road = n ? '#254456' : '#46544b'
  rect(0, 0, 57, 57, n ? '#1c3d52' : '#34453e')
  for (const v of [-70, 0, 70]) {
    rect(v, 2, v === 0 ? 7 : 4, 148, road)
  }
  for (const z of [-70, 0, 74]) rect(0, z, 145, z === 0 ? 7 : 4, road)
  rect(0, 12.5, size, 5, water)
  rect(0, 37, 7.2, 14, '#0b171d')
  // Quieter than the local radar, the overview omits miscellaneous props.
  for (const s of sites) {
    if (!large && (Math.abs(hero.x - s.x) > 41 || Math.abs(hero.z - s.z) > 41)) continue
    if (s.kind === 'bridge') {
      rect(s.x, s.z, s.w, s.d, n ? '#7dacc4' : '#b1b8a4')
      continue
    }
    const gold = area === 1 && routeOf.has(s)
    if (large && !gold && ['crate', 'spring', 'rail', 'awning', 'stall'].includes(s.kind)) continue
    rect(
      s.x,
      s.z,
      s.w,
      s.d,
      gold
        ? accent
        : s.kind === 'arena'
          ? '#99604d'
          : n
            ? large
              ? '#436175'
              : '#557b91'
            : large
              ? '#6d7765'
              : '#958d73',
    )
  }
  const to = focus >= 0 ? marker(focus) : null
  if (to && distance(hero, to) > 3.2) {
    const path = t.directions(hero, to)
    c.beginPath()
    path.forEach(({ x, z }, i) => {
      if (!i) c.moveTo(x, z)
      else c.lineTo(x, z)
    })
    c.lineJoin = 'round'
    c.lineCap = 'round'
    c.lineWidth = 1.7
    c.strokeStyle = ink
    c.stroke()
    c.setLineDash([1.3, 1.75])
    c.strokeStyle = accent
    c.lineWidth = 0.86
    c.stroke()
    c.setLineDash([])
  }
  if (large) {
    const outline = n ? '#3f7582' : '#838674'
    c.strokeStyle = outline
    c.lineWidth = 0.36
    c.strokeRect(-extent, -extent, size, size)
    for (const [i, d] of ['北', '东', '南', '西'].entries())
      label([0, 87, 0, -87][i], [-87, 0, 87, 0][i], d, accent, 3.5)
    for (const { id, i, x, z } of mapSpots(group)) {
      const selected = id === focus,
        complete = done(g, id)
      if (selected) circle(x, z, 6.4, '#0002', accent, 0.38)
      circle(x, z, 4.8, selected ? accent : complete ? '#245d58' : ink, complete ? '#83edcd' : accent, 0.52)
      label(x, z + 0.12, complete ? '✓' : String(i + 1), selected ? ink : accent, 5.2)
    }
  } else {
    if (to) {
      const r = Math.min(1, 28 / distance(hero, to))
      circle(hero.x + (to.x - hero.x) * r, hero.z + (to.z - hero.z) * r, 1.85, accent, ink)
    }
    for (const v of vendors) if (distance(hero, v) < 17) circle(v.x, v.z, 1.2, '#4ce1b4', ink)
    for (const enemy of g.fight.foes)
      if (enemy.visible && enemy.hp > 0 && distance(hero, enemy.position) < 18)
        circle(enemy.position.x, enemy.position.z, enemy.kind === 'boss' ? 2 : 1.25, '#ff7057', '#351a16')
    label(hero.x, hero.z - 29, 'N', '#fffce9', 4.3)
  }
  c.translate(hero.x, hero.z)
  if (large) c.scale(0.91, 0.91)
  c.rotate(-g.player.gait.angle + Math.PI)
  c.fillStyle = '#fffcea'
  c.strokeStyle = ink
  c.lineWidth = 0.67
  c.beginPath()
  c.moveTo(0, -3.9)
  c.lineTo(2.35, 2.75)
  c.lineTo(0, 1.55)
  c.lineTo(-2.35, 2.75)
  c.closePath()
  c.fill()
  c.stroke()
}

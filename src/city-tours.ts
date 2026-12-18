import { sites, extent, ascent, type Site } from './city-map.ts'
import type { CityGame } from './city-game.ts'

export const lights = [
  { x: 0, z: -70, dir: '北', names: ['栖云寺', '科技总部'] },
  { x: 70, z: 0, dir: '东', names: ['烽火关', '中继区'] },
  { x: 0, z: 74, dir: '南', names: ['云上渡', '空港'] },
  { x: -70, z: 0, dir: '西', names: ['听潮港', '磁浮港'] },
]

export const vendors = [
  {
    x: -20,
    z: -0.6,
    names: ['灵兽铺', '飞行器行'],
    offer: ['纸鹤', '侦察机'],
    alternative: ['锦云鲤', '浮游鲤'],
  },
  {
    x: 9,
    z: -9,
    names: ['玉成坊', '晶核工坊'],
    offer: ['流萤剑穗', '离子尾流'],
    alternative: ['落英佩', '棱光尾迹'],
  },
  { x: -9.5, z: -0.2, names: ['听风客栈', '云栖酒店'], offer: ['回满体力', '回满体力'] },
]
function at(x: number, z: number) {
  // Resolve a point inside the footprint rather than depending on the exact art pivot.
  const s = sites.find((s) => Math.abs(s.x - x) <= s.w / 2 && Math.abs(s.z - z) <= s.d / 2)
  if (!s) throw Error('Missing course surface at ' + x + ',' + z)
  return s
}
export const routes = [
  { names: ['摘星', '天眼'], spot: 1, path: ascent, minimum: 3, tip: '向北二段跳上棚，单跳接下一顶' },
  {
    names: ['竹海穿行', '光纤穿梭'],
    spot: 12,
    path: [-54, -46, -35.5, -28, -19.8, -9.4].map((x) => at(x, -63)),
    minimum: 5,
    tip: '向东二段跳上茶棚，顺索滑向下一处屋檐',
  },
  {
    names: ['烽台纵跃', '信标攀升'],
    spot: 14,
    path: [-5, -9.4, -15.1, -24.2].map((z) => at(62, z)),
    minimum: 4,
    tip: '向北二段跳上棚，最后两段从檐边再跳',
  },
  {
    names: ['渡口双索', '双轨腾越'],
    spot: 15,
    path: [-20.4, -10, 10, 20.4].map((x) => at(x, 79.5)),
    minimum: 4,
    tip: '向东滑到索端，单跳接住另一侧',
  },
  {
    names: ['港口飞渡', '货轨穿行'],
    spot: 16,
    path: [at(-78, 4.9), at(-69, 4.9), at(-59, 5)],
    minimum: 3,
    tip: '向北二段跳上摊顶，再转向东接绞盘索',
  },
]
export const routeOf = new Map<Site, number>()
routes.forEach((r, i) => r.path.forEach((s) => routeOf.set(s, i)))

// Ground routing is optional. It never controls the character. Roof and rail
// shortcuts can skip every point along the suggested line.
export type Pin = { x: number; z: number }
export const distance = (a: Pin, b: Pin) => Math.hypot(a.x - b.x, a.z - b.z)
const offset = extent - 1,
  width = offset * 2 + 1
const key = (x: number, z: number) => (z + offset) * width + x + offset
const solid = new Uint8Array(width * width)
for (let z = -offset; z <= offset; z++)
  for (let x = -offset; x <= offset; x++) {
    const barrier = sites.some(
      (s) =>
        ['tower', 'house', 'stall', 'wall', 'crate', 'spring', 'arena'].includes(s.kind) &&
        Math.abs(x - s.x) < s.w * 0.5 + 0.49 &&
        Math.abs(z - s.z) < s.d * 0.5 + 0.49,
    )
    if (barrier || (z >= 29 && z <= 44 && Math.abs(x) < 4)) solid[key(x, z)] = 1
  }
const directions = [
  [0, 1],
  [1, 0],
  [0, -1],
  [-1, 0],
  [1, 1],
  [-1, 1],
  [1, -1],
  [-1, -1],
]
function field(to: Pin) {
  const matrix = new Int16Array(solid.length).fill(-1)
  const queue = [key(to.x, to.z)]
  matrix[queue[0]] = 0
  for (let i = 0; i < queue.length; i++) {
    const cell = queue[i],
      x = (cell % width) - offset,
      z = Math.floor(cell / width) - offset
    for (const [dx, dz] of directions) {
      if (Math.abs(x + dx) > offset || Math.abs(z + dz) > offset) continue
      const k = key(x + dx, z + dz)
      if (matrix[k] !== -1 || solid[k] || (dx && dz && (solid[key(x + dx, z)] || solid[key(x, z + dz)])))
        continue
      matrix[k] = matrix[cell] + 1
      queue.push(k)
    }
  }
  return matrix
}
// For a rooftop start or a gate use the closest walkable point for the
// ground route. The final dotted lead-in is always drawn to the real pin.
const fields = new Map<Pin, Int16Array>()
function routeField(pin: Pin) {
  const cached = fields.get(pin)
  if (cached) return cached
  const x = Math.round(pin.x),
    z = Math.round(pin.z)
  let best = Infinity,
    to = { x, z }
  for (let a = x - 8; a <= x + 8; a++)
    for (let b = z - 8; b <= z + 8; b++) {
      if (Math.abs(a) > offset || Math.abs(b) > offset || solid[key(a, b)]) continue
      const d = (pin.x - a) ** 2 + (pin.z - b) ** 2
      if (d < best) {
        best = d
        to = { x: a, z: b }
      }
    }
  const matrix = field(to)
  fields.set(pin, matrix)
  return matrix
}
export function waypoints(pos: Pin, index: number): Pin[] {
  if (index < 0) return []
  return pathTo(pos, lights[index])
}
export function pathTo(pos: Pin, to: Pin): Pin[] {
  const matrix = routeField(to)
  let x = Math.round(pos.x),
    z = Math.round(pos.z)
  const result: Pin[] = [{ x: pos.x, z: pos.z }]
  const cost = (x: number, z: number) =>
    Math.abs(x) > offset || Math.abs(z) > offset ? -1 : matrix[key(x, z)]
  if (cost(x, z) < 0) {
    let best = Infinity
    const u = x,
      v = z
    for (let a = u - 8; a <= u + 8; a++)
      for (let b = v - 8; b <= v + 8; b++) {
        const val = cost(a, b),
          priority = Math.hypot(a - pos.x, b - pos.z) + val * 0.42
        if (val >= 0 && priority < best) {
          best = priority
          x = a
          z = b
        }
      }
  }
  for (let t = 0; t < width * 2; t++) {
    const n = cost(x, z)
    if (n <= 0) break
    let bx = x,
      bz = z,
      best = Infinity
    for (const [dx, dz] of directions) {
      const a = x + dx,
        b = z + dz
      if (cost(a, b) !== n - 1 || (dx && dz && (solid[key(a, z)] || solid[key(x, b)]))) continue
      const score = Math.hypot(to.x - a, to.z - b) + (dx && dz ? 0.4 : 0)
      if (score < best) {
        best = score
        bx = a
        bz = b
      }
    }
    if (x === bx && z === bz) break
    x = bx
    z = bz
    result.push({ x, z })
  }
  if (cost(x, z) === 0 && distance(result[result.length - 1], to) > 0.01) result.push({ x: to.x, z: to.z })
  return result
}

export class CityTours {
  lit = new Set<number>()
  completed = new Set<number>()
  owned = new Set<number>()
  equipped = new Set<number>()
  // The counter is a preview. Only F changes what follows the player.
  preview = [0, 0]
  style = [0, 0]
  balance = 0
  target = 0
  timer = 0
  best = 0
  laps = 0
  assisted = false
  vendor = -1
  run = -1
  private fresh = true
  private ignore = -1
  private pathAt: Pin = { x: Infinity, z: Infinity }
  private pathTarget: Pin | undefined
  private trail: Pin[] = []
  directions(pos: Pin, target: Pin | undefined = lights[this.target]) {
    if (distance(pos, this.pathAt) > 0.7 || target !== this.pathTarget) {
      this.pathAt = { x: pos.x, z: pos.z }
      this.pathTarget = target
      this.trail = target ? pathTo(pos, target) : []
    }
    return this.trail
  }
  relocate() {
    if (this.lit.size && this.lit.size < 4) this.assisted = true
    this.vendor = -1
    this.run = -1
    this.ignore = -1
  }
  restart(pos: Pin) {
    this.lit.clear()
    this.assisted = false
    this.timer = 0
    this.fresh = true
    this.target = 0
    this.ignore = lights.findIndex((l) => distance(l, pos) < 2)
    if (this.ignore === this.target) this.target = 1
  }
  visit(game: CityGame, s: Site | null) {
    const id = s ? routeOf.get(s) : undefined
    if (id === undefined || !s) return
    if (this.run !== id) {
      this.run = id
      game.places.clear()
      game.peak = false
    }
    const path = routes[id]
    if (game.places.has(s.id)) return
    game.places.add(s.id)
    game.best = Math.max(game.best, game.places.size)
    game.cue('light', game.player.position)
    if (s === path.path.at(-1) && game.places.size >= path.minimum) {
      game.peak = true
      const reward = !this.completed.has(id)
      this.completed.add(id)
      if (reward) this.balance++
      game.say(
        path.names[+game.night] + ' · 完成',
        game.places.size + ' 处连踏' + (reward ? '  ·  灯芯 +1' : ''),
        2.5,
      )
      game.cue('gate', game.player.position)
    } else game.say(s.names[+game.night], game.places.size + ' / ' + path.minimum + ' 处连踏', 0.88)
  }
  shopInfo(realm: number) {
    const i = this.vendor,
      shop = vendors[i]
    if (!shop) return { goods: '', use: '', hint: '', worn: false, buy: false }
    if (!shop.alternative)
      return { goods: shop.offer[realm], use: '', hint: '两界共用 · 免费休息', worn: false, buy: false }
    const alt = this.preview[i] === 1
    const goods = (alt ? shop.alternative : shop.offer)[realm]
    const next = (alt ? shop.offer : shop.alternative)[realm]
    const worn = this.equipped.has(i) && this.style[i] === this.preview[i]
    const buy = !alt && !this.owned.has(i)
    const use = worn ? '收起' : buy ? '兑换' : '装备'
    const price = alt ? '免费' : this.owned.has(i) ? '已拥有' : '灯芯 × 1'
    const hint = price + '　·　X 换看' + next + (!alt ? '（免费）' : '')
    return { goods, use, hint, worn, buy }
  }
  cycle(game: CityGame) {
    if (!vendors[this.vendor]?.alternative) return
    this.preview[this.vendor] ^= 1
    game.cue('light', game.player.position)
  }
  interact(game: CityGame) {
    const i = this.vendor,
      vendor = vendors[i]
    if (!vendor) return
    const { goods, worn, buy } = this.shopInfo(+game.night)
    if (i === 2) {
      game.fight.hp = 100
      game.say('体力已满', vendor.names[+game.night])
    } else if (worn) {
      this.equipped.delete(i)
      game.say('已收起' + goods)
    } else {
      if (buy) {
        if (!this.balance) {
          game.say('还缺一枚灯芯', '守街、点灯或飞檐可得　·　X 换看免费款')
          return
        }
        this.balance--
        this.owned.add(i)
      }
      this.equipped.add(i)
      this.style[i] = this.preview[i]
      game.say(goods + ' · 已装备', '上下城共用　余 ' + this.balance + ' 枚灯芯')
    }
    game.cue('light', game.player.position)
  }
  advance(game: CityGame, dt: number, interact: boolean) {
    const pos = game.player.position
    this.vendor = pos.y < 0.6 ? vendors.findIndex((v) => distance(pos, v) < 1.95) : -1
    if (interact) this.interact(game)
    if (this.lit.size === 4) return
    if (!this.fresh) this.timer += dt
    if (this.ignore >= 0 && distance(pos, lights[this.ignore]) > 2.4) this.ignore = -1
    const i = lights.findIndex((l, i) => !this.lit.has(i) && i !== this.ignore && distance(pos, l) < 1.95)
    if (i < 0 || pos.y > 3) return
    this.fresh = false
    this.lit.add(i)
    this.balance++
    game.player.cooldown = 0
    game.cue('gate', game.player.position)
    const pin = lights[i]
    if (this.lit.size === 4) {
      if (!this.assisted && (!this.best || this.timer < this.best)) this.best = this.timer
      this.laps++
      this.target = -1
      game.say(
        '四方灯明',
        this.assisted ? '漫游完成　·　T 再来一圈' : this.timer.toFixed(1) + ' 秒　·　T 再来一圈',
        3,
      )
    } else {
      this.target = [1, 2, 3].map((n) => (i + n) % 4).find((n) => !this.lit.has(n))!
      game.say(pin.names[+game.night] + ' · 已点亮', '灯芯 +1　·　' + this.lit.size + ' / 4', 1.85)
    }
  }
}

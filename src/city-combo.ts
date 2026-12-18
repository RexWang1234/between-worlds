import type { CityRunner, MotionTrick } from './city-motion.ts'
import type { Site } from './city-map.ts'
import type { Finisher, StrikeEvent } from './run-combat.ts'

// A move has one identity across the two characters, even when its name,
// animation and momentum differ. All distances are in horizontal metres.
const points = {
  lantern: 240,
  traverse: 180,
  rebound: 230,
  wall: 260,
  flip: 210,
  water: 185,
  spin: 135,
  glide: 100,
  rail: 170,
  skim: 135,
  roof: 110,
  spring: 155,
  airSwap: 180,
  airDash: 95,
  transfer: 165,
  vault: 240,
  airCut: 260,
  launcher: 220,
  pierce: 250,
  drop: 310,
  basic: 90,
  juggle: 165,
  ascend: 250,
  follow: 300,
  dash: 170,
  plunge: 295,
  counter: 285,
  relay: 320,
  dodge: 175,
  clash: 220,
  launch: 135,
  kill: 160,
  slamHit: 150,
}
type Link = keyof typeof points
type Strike =
  | Finisher
  | 'drop'
  | 'basic'
  | 'juggle'
  | 'ascend'
  | 'follow'
  | 'launcher'
  | 'pierce'
  | 'vault'
  | 'airCut'
  | 'clash'
  | 'launch'
  | 'kill'
  | 'slamHit'
const windowSeconds = 2.6

export class CityCombo {
  count = 0
  score = 0
  gain = 0
  best = 0
  record = false
  serial = 0
  moves: string[] = []
  result = 0
  private left = 0
  private families = new Set<Link>()
  private recent: Link[] = []
  private landed = new Set<number>()
  private lastSurface: Site | null = null
  private track = ''
  private distance = 0
  private strike: Strike | '' = ''
  private title = ''
  private kills = 0
  private hurt = false

  get ratio() {
    return this.left / windowSeconds
  }
  get last() {
    return this.moves.at(-1) ?? ''
  }

  private clear() {
    this.left = this.count = this.gain = this.score = this.result = 0
    this.moves.length = this.recent.length = 0
    this.families.clear()
    this.landed.clear()
    this.record = false
  }
  relocate(site: Site | null) {
    this.clear()
    this.lastSurface = site
    this.track = ''
    this.distance = 0
  }

  // Simulation time stops with pause and hit-stop. Result and live chain
  // share the same readout until the next move or a two-second fade.
  tick(dt: number) {
    this.strike = ''
    this.kills = 0
    this.hurt = false
    if (this.left > 0) {
      this.left = Math.max(0, this.left - dt)
      if (!this.left) this.settle()
    } else if (this.result > 0) {
      this.result = Math.max(0, this.result - dt / 2)
      if (!this.result) this.clear()
    }
  }
  private settle() {
    if (this.count < 2) this.clear()
    else {
      this.left = 0
      this.landed.clear()
      this.result = 1
    }
  }

  private add(key: Link, name: string, bonus = 0) {
    if (this.result > 0) this.clear()
    // Alternating two tricks, even across realms, cannot keep a line alive.
    // Transfers are separately gated on reaching a genuinely new structure.
    if (key !== 'transfer' && this.recent.includes(key)) return
    const fresh = !this.families.has(key)
    const scale = 1 + 0.15 * Math.min(this.families.size, 8)
    const base = fresh || key === 'transfer' ? points[key] : points[key] * 0.55
    this.gain = Math.round((base * scale + bonus) / 5) * 5
    this.score += this.gain
    this.count++
    this.serial++
    this.left = windowSeconds
    this.moves.push(name)
    if (this.moves.length > 4) this.moves.shift()
    this.recent.push(key)
    if (this.recent.length > 2) this.recent.shift()
    this.families.add(key)
    if (this.count >= 2 && this.score > this.best) {
      this.record = true
      this.best = this.score
    }
  }

  trick(key: MotionTrick | 'spring' | 'airSwap', name: string) {
    if (
      key === 'spin' ||
      key === 'wall' ||
      key === 'lantern' ||
      key === 'traverse' ||
      key === 'rebound' ||
      key === 'flip' ||
      key === 'water' ||
      key === 'spring' ||
      key === 'airSwap'
    )
      this.add(key, name)
  }

  // Record actual displacement, not the press of Shift or a one-frame
  // brush with water. A continuous slide only scores at its first metre.
  motion(p: CityRunner, tech: boolean, stride: number) {
    if (p.grounded) this.lastSurface = p.surface
    const key = p.dash >= 0 ? (p.grounded ? '' : 'airDash') : p.move
    if (this.track !== key) {
      this.track = key
      this.distance = 0
    }
    if (key !== 'skim' && key !== 'glide' && key !== 'rail' && key !== 'roof' && key !== 'airDash') return
    if (this.distance >= 1) return
    this.distance += stride
    if (this.distance >= 1) this.add(key, key === 'airDash' ? (tech ? '喷射突进' : '凌空疾步') : p.ability)
  }

  land(site: Site | null, tech: boolean) {
    if (!site || site === this.lastSurface || site.h < 0.75 || this.landed.has(site.id)) return
    const name = site.kind === 'tower' ? (tech ? '登顶信标' : '登临绝顶') : tech ? '磁靴接驳' : '连檐'
    this.add('transfer', name)
    this.landed.add(site.id)
  }

  // A single swing can hit several enemies and emit kill, slam and finisher
  // events. Prefer the named technique, then credit kills as a score bonus.
  blow(key: Strike, name: string) {
    if (key === 'basic' && this.strike) return
    this.strike = key
    this.title = name
  }
  contact(kind: StrikeEvent) {
    if (kind === 'hurt') {
      this.hurt = true
      if (this.left) this.settle()
    } else if (kind === 'dodge' && !this.hurt) this.add('dodge', '擦身')
    else if (kind === 'kill') {
      this.kills++
      if (!this.strike) this.blow('kill', '击破')
    } else if (kind === 'launch') this.blow(kind, '挑飞')
    else if (kind === 'slamHit') this.blow(kind, '落斩')
    else if (kind === 'clash' && !this.strike) this.blow(kind, '连撞')
  }
  resolve() {
    if (this.strike && !this.hurt) this.add(this.strike, this.title, 80 * this.kills)
  }
}

import { Vector3 } from 'three/webgpu'
import { course, gates, lanterns, type Mode } from './run-course.ts'
import { Runner } from './run-motion.ts'
import { Skirmish } from './run-combat.ts'

export const modes = {
  free: ['自由行', '随时起跳、破箱、追击。把动作连成一串，刷新最高分。', 0],
  race: ['飞檐折返', '45 秒内跑到东门，再回到西埠。沿街奔跑，翻箱或借屋檐抄近路。', 45],
  lights: ['一剑十三灯', '120 秒内接触十三盏莲灯。高处的灯要跃起或登上屋顶。', 120],
  survival: ['百战', '同时迎战多名敌人。每过一阵恢复部分气血，尽量多击败敌人。', 0],
  sky: ['足不沾地', '60 秒内跳上不同高台，首次登高后踩到街面即结算。', 60],
  relay: ['两界接力', '75 秒内依次穿过八个光环。金环用陆舟，青环用岑七，按 Tab 切换。', 75],
} as const
export const modeList = Object.keys(modes) as Mode[]
export const timed = (mode: Mode) => mode === 'race' || mode === 'lights' || mode === 'relay'
export type Control = {
  direction: Vector3
  run: boolean
  jump: boolean
  dash: boolean
  attack: boolean
  press: boolean
  swap: boolean
}
export function emptyInput(): Control {
  return {
    direction: new Vector3(),
    run: false,
    jump: false,
    dash: false,
    attack: false,
    press: false,
    swap: false,
  }
}
export type Echo = number[] // cm in three axes, heading, stride, realm, horizontal speed
export type Best = { record: number; score: number; trace: Echo[] }
const points: Record<string, [string, number]> = {
  land: ['飞檐', 110],
  spring: ['借力', 90],
  airSwap: ['空中切界', 140],
  dodge: ['擦身', 160],
  break: ['破物', 65],
  hit: ['斩击', 30],
  kill: ['破敌', 180],
  wall: ['撞墙', 130],
  launch: ['挑空', 110],
  relay: ['两界合击', 170],
  slamHit: ['落雷', 190],
  clash: ['连撞', 145],
  light: ['点灯', 160],
  gate: ['穿环', 220],
  turn: ['折返', 300],
  secret: ['暗渡', 260],
}

export class StreetGame {
  readonly blocks = course()
  readonly player = new Runner(this.blocks)
  readonly fight = new Skirmish(this.blocks)
  future = false
  mode: Mode = 'free'
  state: 'ready' | 'active' | 'won' | 'lost' = 'ready'
  time = 0
  score = 0
  chain = 0
  peak = 0
  streak = 0
  multiplier = 1
  turned = false
  stage = 0
  missedRealm = false
  flames = new Set<number>()
  ledges = new Set<number>()
  secrets = new Set<number>()
  trace: Echo[] = []
  fresh = false
  last = ''
  bonus = 0
  show = 0
  private slamming = false
  private counts = new Map<string, number>()
  private nextFrame = 0
  private takeoff = new Vector3()
  private swapped = false
  private recentLedges: number[] = []
  private prevSurface = -1
  private startFuture = false
  onCue: (name: string, at: Vector3) => void = () => {}
  onFinish: (won: boolean) => void = () => {}
  constructor() {
    this.player.onEvent = (name, block) => {
      if (name === 'slam') this.slamming = true
      if (name === 'jump') this.takeoff.copy(this.player.position)
      if (name === 'airSwap') this.swapped = true
      if (name === 'land' || name === 'slam' || name === 'spring') {
        const pos = this.player.position
        const travel = Math.hypot(pos.x - this.takeoff.x, pos.z - this.takeoff.z)
        if (this.swapped && travel >= 1.45) this.award('airSwap')
        this.swapped = false
        this.takeoff.copy(pos)
        if (block && block.kind !== 'barrel') {
          if (this.prevSurface !== block.id && !this.recentLedges.includes(block.id)) {
            // A new landing rewards precise routes. Repeating a single
            // rooftop or bouncing between the same pair cannot refill a dash.
            this.player.cooldown = 0
            this.award(name === 'spring' ? 'spring' : 'land')
            this.recentLedges.push(block.id)
            if (this.recentLedges.length > 3) this.recentLedges.shift()
          }
          if (block.realm !== -1 && !this.secrets.has(block.id)) {
            this.secrets.add(block.id)
            this.award('secret')
          }
          this.prevSurface = block.id
          this.ledges.add(block.id)
        }
      }

      this.onCue(name, this.player.position)
    }
    this.fight.onEvent = (name, at) => {
      if (name === 'hurt') this.clearChain()
      if (name in points) this.award(name)
      this.onCue(name, at)
    }
  }
  reset(mode: Mode = this.mode, future = this.startFuture) {
    this.state = 'ready'
    this.future = this.startFuture = future
    this.mode = mode
    this.time = this.score = this.show = this.stage = this.peak = this.nextFrame = 0
    this.turned = this.fresh = this.slamming = this.missedRealm = false
    this.prevSurface = -1
    this.swapped = false
    this.recentLedges = []
    this.flames.clear()
    this.ledges.clear()
    this.secrets.clear()
    this.clearChain()
    this.trace = []
    this.blocks.forEach((b) => (b.broken = false))
    const sky = mode === 'sky'
    this.player.reset(mode === 'survival' ? 27 : sky ? 3.04 : 1.3, sky ? -1.55 : 0, future)
    this.takeoff.copy(this.player.position)
    this.fight.reset(mode)
  }
  get complete() {
    return this.state === 'lost' || this.state === 'won'
  }
  get remaining() {
    return Math.max(0, modes[this.mode][2] - this.time)
  }
  get result() {
    if (timed(this.mode)) return Math.max(1, Math.round(this.time * 100))
    if (this.mode === 'sky') return this.ledges.size
    if (this.mode === 'survival') return this.fight.kills
    return this.score
  }
  get target() {
    const { x, z } = this.player.position
    if (this.mode === 'race') return { x: this.turned ? 1.6 : 52.45, z: 0, h: 0, kind: -1 }
    if (this.mode === 'relay') {
      const gate = gates[Math.min(this.stage, gates.length - 1)]
      return { x: gate[0], z: gate[1], h: 0, kind: gate[2] }
    }
    if (this.mode === 'lights' || this.mode === 'free') {
      let nearest = Infinity,
        found
      for (const [i, [a, b, h]] of lanterns.entries()) {
        const d = (a - x) ** 2 + (b - z) ** 2
        if (!this.flames.has(i) && d < nearest) {
          nearest = d
          found = { x: a, z: b, h, kind: -1 }
        }
      }
      return found
    }
  }
  private clearChain() {
    this.chain = this.streak = 0
    this.multiplier = 1
    this.counts.clear()
  }
  private award(event: string) {
    const n = this.counts.get(event) || 0
    this.counts.set(event, n + 1)
    const [caption, value] = points[event]
    this.chain++
    this.peak = Math.max(this.chain, this.peak)
    this.multiplier = Math.min(6, 1 + Math.floor((this.counts.size - 1) / 2))
    this.bonus = Math.round(value * this.multiplier * Math.max(0.2, 1 - 0.23 * n))
    this.score += this.bonus
    this.last = caption
    this.streak = 3.2
    this.show = 1.12
  }
  private end(success: boolean) {
    this.state = success ? 'won' : 'lost'
    this.onFinish(success)
  }
  private checkGoals() {
    const p = this.player.position
    const mode = this.mode
    if (this.player.grounded) this.takeoff.copy(p)
    if (mode === 'lights' || mode === 'free') {
      for (const [i, [x, z, h]] of lanterns.entries()) {
        if (!this.flames.has(i) && Math.hypot(x - p.x, z - p.z) < 0.91 && p.y >= h - 0.44 && p.y <= h + 1.55) {
          this.flames.add(i)
          this.award('light')
          this.onCue('light', new Vector3(x, h + 0.75, z))
        }
      }
      if (mode === 'lights' && this.flames.size === lanterns.length) return this.end(true)
    } else if (mode === 'race') {
      if (!this.turned && p.x >= 52.45) {
        this.turned = true
        this.award('turn')
        this.onCue('gate', p)
      } else if (this.turned && p.x <= 1.65) return this.end(true)
    } else if (mode === 'sky') {
      if (this.ledges.size && this.player.grounded && !this.player.surface) return this.end(true)
      if (this.ledges.size === this.blocks.filter((b) => b.kind !== 'barrel').length) return this.end(true)
    } else if (mode === 'relay') {
      const [x, z, realm] = gates[this.stage]
      this.missedRealm = Math.hypot(p.x - x, p.z - z) < 1.52 && Number(this.future) !== realm
      if (!this.missedRealm && Math.hypot(p.x - x, p.z - z) < 1.45) {
        this.stage++
        this.award('gate')
        this.onCue('gate', p)
        if (this.stage === gates.length) return this.end(true)
      }
    }
  }
  step(dt: number, input: Control) {
    if (this.complete) return
    if (this.state === 'ready') {
      if (!(input.direction.lengthSq() || input.jump || input.dash || input.attack || input.press || input.swap))
        return
      this.state = 'active'
    }
    this.time += dt
    this.show = Math.max(0, this.show - dt)
    if (this.streak > 0 && (this.streak -= dt) <= 0) this.clearChain()
    if (input.swap) {
      this.future = !this.future
      this.onCue('shift', this.player.position)
    }
    const fight = this.fight,
      p = this.player
    // Hit-stop freezes physical motion, never the race clock. Buffered input
    // interrupts the last frames so a dodge or jump isn't swallowed.
    if (fight.freeze > 0 && !input.jump && !input.dash && !input.press && !input.swap) {
      fight.freeze = Math.max(0, fight.freeze - dt)
    } else {
      fight.freeze = 0
      this.slamming = false
      p.step(dt, { ...input, dive: input.press && !p.grounded, future: this.future, facing: fight.facing })
      fight.step(dt, {
        position: p.position,
        angle: p.gait.angle,
        attack: input.attack || input.press,
        grounded: p.grounded,
        dash: p.dash,
        future: this.future,
        slam: this.slamming,
        diving: p.diving,
      })
    }
    if (timed(this.mode) && this.time >= this.nextFrame) {
      const { x, y, z } = p.position
      this.trace.push([
        Math.round(x * 100),
        Math.round(y * 100),
        Math.round(z * 100),
        Math.round(p.gait.angle * 100),
        Math.round(p.gait.phase * 100),
        Number(this.future),
        Math.round(p.gait.speed * 10),
      ])
      this.nextFrame = this.trace.length / 12
    }
    if (this.fight.hp <= 0) return this.end(this.mode === 'survival' || this.mode === 'free')
    if (modes[this.mode][2] && !this.remaining) return this.end(this.mode === 'sky' && this.ledges.size > 0)
    this.checkGoals()
  }
}

// Store only a complete winning run. Quota and private-mode failures
// should not interrupt the next attempt.
export class Records {
  private data = new Map<Mode, Best>()
  private store?: Pick<Storage, 'getItem' | 'setItem'>
  constructor(store?: Pick<Storage, 'getItem' | 'setItem'>) {
    this.store = store
    for (const id of modeList) {
      try {
        const best = JSON.parse(this.store?.getItem('between-worlds.run.1.' + id) || 'null')
        if (
          best &&
          Number.isSafeInteger(best.score) &&
          Number.isSafeInteger(best.record) &&
          Array.isArray(best.trace) &&
          best.trace.length <= 1450 &&
          best.trace.every((row: unknown) => Array.isArray(row) && row.length === 7 && row.every(Number.isFinite))
        )
          this.data.set(id, best)
      } catch {}
    }
  }
  get(id: Mode) {
    return this.data.get(id)
  }
  submit(game: StreetGame) {
    const m = game.mode,
      prev = this.get(m)
    if ((m !== 'free' && game.state !== 'won') || game.result <= 0) return false
    const better = game.result > 0 && (!prev || (timed(m) ? game.result < prev.record : game.result > prev.record))
    if (!better && prev && prev.score >= game.score) return false
    const best = {
      record: better ? game.result : prev?.record || 0,
      score: Math.max(prev?.score || 0, game.score),
      trace: better ? game.trace : prev?.trace || [],
    }
    this.data.set(m, best)
    try {
      this.store?.setItem('between-worlds.run.1.' + m, JSON.stringify(best))
    } catch {}
    return better
  }
}

import { MathUtils, Vector3 } from 'three/webgpu'
import type { LabSettings, Locomotion, Pace } from './locomotion.ts'

export type ActionPose = {
  strike: number
  combo: number
  dash: number
  hurt: number
  ready: number
}
export type WildKind = 'moth' | 'beetle' | 'wisp'
type EnemyKind = WildKind | 'boss' | 'lantern'
type Mode = 'trial' | 'wild' | 'dungeon'

export type SentinelPose = {
  assassin?: boolean
  enraged?: boolean
  kind: EnemyKind
  damage: number
  damageAge: number
  boosted: boolean
  visible: boolean
  position: Vector3
  angle: number
  time: number
  phase: 'idle' | 'spawn' | 'chase' | 'windup' | 'attack' | 'recover' | 'hit' | 'dead'
  progress: number
  range: number
  halfAngle: number
  wave: number
  flash: number
}
export type Cue =
  | 'finale'
  | 'charge'
  | 'spin'
  | 'pierce'
  | 'drop'
  | 'shot'
  | 'slash'
  | 'dash'
  | 'hit'
  | 'hurt'
  | 'evade'
  | 'windup'
  | 'relay'
  | 'level'
  | 'win'
  | 'loss'
type State = 'explore' | 'fight' | 'level' | 'won' | 'lost'
type Slide = (delta: Vector3) => Vector3

const { clamp, smoothstep } = MathUtils
const { min, max, atan2, cos, sin } = Math
const cuts = [
  { duration: 0.42, damage: 20, range: 1.73 },
  { duration: 0.44, damage: 24, range: 1.78 },
  { duration: 0.58, damage: 36, range: 1.88 },
]
const phases = {
  idle: Infinity,
  spawn: 0.62,
  chase: Infinity,
  windup: 0.78,
  attack: 0.29,
  recover: 0.78,
  hit: 0.32,
  dead: 0.75,
}
// Range is the red footprint, not the distance at which pursuit stops.
// Fast, light strikes and longer windups leave different openings to counter.
const enemies = {
  moth: { hp: 86, power: 14, chase: 2.32, windup: 0.61, recover: 0.78, range: 1.9, arc: 1.05 },
  beetle: { hp: 138, power: 20, chase: 1.46, windup: 0.96, recover: 1.06, range: 2.12, arc: 1.48 },
  wisp: { hp: 84, power: 16, chase: 2.12, windup: 0.8, recover: 0.96, range: 3.7, arc: 0.3 },
  boss: { hp: 228, power: 25, chase: 2.35, windup: 0.72, recover: 0.71, range: 2.28, arc: 1.29 },
}
export const foeNames = {
  lantern: ['守桥鸢', '巡桥机'],
  moth: ['夜织蛾', '棱光蝶'],
  beetle: ['玄岩甲', '铁钳兽'],
  wisp: ['引魂灯', '巡游光核'],
  boss: ['蚀月蛾后', '蚀月母机'],
}

export function ambientEnemy(kind: WildKind, position: Vector3, time: number, angle = 0): SentinelPose {
  return {
    visible: true,
    kind,
    position: position.clone(),
    time,
    angle,
    phase: 'idle',
    wave: 1,
    range: enemies[kind].range,
    halfAngle: enemies[kind].arc,
    progress: 0,
    flash: 0,
    damageAge: 1,
    damage: 0,
    boosted: false,
  }
}

export const dashCooldown = 0.84

function insideArc(from: Vector3, to: Vector3, angle: number, range: number, half: number) {
  const distance = from.distanceTo(to)
  return (
    distance <= range &&
    (half >= Math.PI || (to.x - from.x) * sin(angle) + (to.z - from.z) * cos(angle) >= cos(half) * distance)
  )
}

// One timeline for both realms. A hit is emitted only as the active frame
// is crossed. Changing meshes or rendering a frame twice has no side effects.
export class Combat {
  state: State = 'explore'
  mode: Mode = 'trial'
  kills = 0
  attackBonus = 0
  defense = 0
  constrain?: (p: Vector3) => void
  private lineup: EnemyKind[] = ['lantern', 'lantern']
  private anchor = new Vector3()
  private entrance = new Vector3()
  private attacks = 0
  hp = 100
  enemyHP = 0
  enemyMax = 0
  level = 1
  cooldown = 0
  readonly pose: ActionPose = { strike: -1, combo: 0, dash: -1, hurt: -1, ready: 0 }
  readonly enemy: SentinelPose = {
    kind: 'lantern',
    damage: 0,
    damageAge: 1,
    boosted: false,
    visible: false,
    position: new Vector3(),
    angle: 0,
    phase: 'spawn',
    time: 0,
    progress: 0,
    range: 1.95,
    halfAngle: 1.12,
    wave: 1,
    flash: 0,
  }
  readonly impact = { kind: 'hit' as 'hit' | 'hurt' | 'evade', position: new Vector3(), age: 1 }
  readonly dashStart = new Vector3()
  private dashAngle = 0
  private heading = 0
  private lastHitFuture = false
  private relayWindow = 0
  private resultTime = 0
  relay = 0
  private dashQueue = 0
  private attackQueue = 0
  private chain = 0
  private pause = 0
  private drawn = 0
  private intermission = 0
  private move = new Vector3()
  private offset = new Vector3()
  onCue: (cue: Cue) => void = () => {}

  get waves() {
    return this.lineup.length
  }
  get active() {
    return this.state === 'fight' || this.state === 'level'
  }
  get actionName() {
    const a = this.pose
    return a.hurt >= 0
      ? '受击'
      : a.dash >= 0
        ? '闪避'
        : a.strike >= 0
          ? ['横斩', '回锋', '破势'][a.combo]
          : ''
  }

  clearInput() {
    this.attackQueue = this.dashQueue = 0
  }
  attack() {
    this.attackQueue = 0.24
  }
  dodge() {
    this.dashQueue = 0.14
  }
  reset() {
    const fresh = new Combat()
    fresh.onCue = this.onCue
    fresh.constrain = this.constrain
    fresh.attackBonus = this.attackBonus
    fresh.defense = this.defense
    Object.assign(this, fresh)
  }
  toggle(position: Vector3) {
    if (this.active) {
      this.state = 'explore'
      this.enemy.visible = false
      this.drawn = this.relay = this.relayWindow = 0
      this.clearInput()
    } else {
      this.reset()
      this.spawn(position)
    }
  }

  encounter(
    mode: Exclude<Mode, 'trial'>,
    player: Vector3,
    spawn: Vector3,
    hp: number,
    kind: WildKind = 'moth',
    pack: WildKind[] = [],
  ) {
    this.reset()
    this.mode = mode
    this.lineup = mode === 'wild' ? [kind, ...pack] : ['beetle', 'wisp', 'boss']
    this.hp = clamp(hp, 0, 100)
    if (!this.hp) {
      this.state = 'lost'
      return
    }
    this.anchor.copy(spawn)
    this.entrance.copy(player)
    this.spawn(player)
  }

  private spawn(position: Vector3) {
    this.state = 'fight'
    const e = this.enemy
    e.wave = this.level
    e.visible = true
    e.kind = this.lineup[this.level - 1]
    e.flash = e.damage = this.attacks = this.relayWindow = this.relay = 0
    e.damageAge = 1
    if (e.kind === 'lantern') {
      // Always start on the longer side of the bridge, away from the handrail.
      e.position.set(position.x + (position.x > -1 ? -3.5 : 3.5), 0, 0.5)
      this.enemyHP = this.enemyMax = this.level === 1 ? 94 : 172
    } else {
      const spec = enemies[e.kind]
      this.enemyHP = this.enemyMax = spec.hp
      e.range = spec.range
      e.halfAngle = spec.arc
      e.position.copy(this.anchor)
      // If the last wave died on the spawn, come in from the other side.
      if (e.wave > 1 && position.distanceTo(e.position) < 1.75) e.position.copy(this.entrance)
      if (this.mode === 'dungeon' && position.distanceTo(e.position) < 1.8) {
        // Come in from an open side of the arena even when the player
        // never left the altar. Project back inside the walls on each try.
        for (const offset of [-2.28, 2.28, -1.75]) {
          e.position.copy(position).x += offset
          this.constrain?.(e.position)
          if (e.position.distanceTo(position) > 1.72) break
        }
      }
      this.constrain?.(e.position)
    }
    e.angle = atan2(position.x - e.position.x, position.z - e.position.z)
    // The first outdoor monster is already visible before aggro.
    this.phase(this.mode === 'wild' && e.wave === 1 ? 'chase' : 'spawn')
  }
  private phase(phase: SentinelPose['phase']) {
    this.enemy.phase = phase
    this.enemy.progress = 0
    if (phase === 'windup') this.onCue('windup')
  }
  private burst(kind: 'hit' | 'hurt' | 'evade', at: Vector3) {
    this.impact.kind = kind
    this.impact.position.copy(at)
    this.impact.age = 0
    this.pause = kind === 'evade' ? 0 : kind === 'hurt' ? 0.068 : this.pose.combo === 2 ? 0.072 : 0.045
    this.onCue(kind)
  }
  private connect(position: Vector3, angle: number, future: boolean) {
    const a = this.pose,
      e = this.enemy
    const cut = cuts[a.combo]
    if (
      this.state !== 'fight' ||
      e.phase === 'spawn' ||
      e.phase === 'dead' ||
      !insideArc(position, e.position, angle, cut.range, 1.23)
    )
      return
    // Alternating heroes rewards a second confirmed hit. Tab itself never
    // deals damage or resets a swing, cooldown, or enemy windup.
    const relay = this.relayWindow > 0 && this.lastHitFuture !== future
    const damage =
      this.mode === 'trial' ? cut.damage * (this.level === 1 ? 1 : 1.25) : cut.damage + this.attackBonus
    e.damage = Math.round(damage * (relay ? 1.5 : 1))
    e.damageAge = 0
    e.boosted = relay
    this.enemyHP = max(0, this.enemyHP - e.damage)
    this.lastHitFuture = future
    this.relayWindow = 1.25
    if (relay) {
      this.relay = 0.72
      this.onCue('relay')
    }
    e.flash = 1
    this.burst('hit', e.position)
    this.impact.position.addScaledVector(this.offset.subVectors(position, e.position).normalize(), 0.26)
    if (this.enemyHP === 0) this.phase('dead')
    else if (a.combo === 2 && (e.phase === 'chase' || e.phase === 'recover')) this.phase('hit')
  }

  private incoming(position: Vector3) {
    const a = this.pose,
      e = this.enemy
    const threatened = insideArc(e.position, position, e.angle, e.range, e.halfAngle)
    if (a.dash >= 0 && a.dash < 0.82) {
      if (threatened || insideArc(e.position, this.dashStart, e.angle, e.range, e.halfAngle)) {
        this.burst('evade', position)
      }
      return
    }
    if (!threatened) return
    const damage =
      e.kind === 'lantern' ? (e.wave === 1 ? 18 : 26) : max(1, enemies[e.kind].power - this.defense)
    this.hp = max(0, this.hp - damage)
    a.hurt = 0
    a.strike = a.dash = -1
    this.chain = this.attackQueue = 0
    this.burst('hurt', position)
    if (this.hp === 0) {
      this.state = 'lost'
      e.visible = false
      this.onCue('loss')
    }
  }

  private updateEnemy(position: Vector3, dt: number) {
    const e = this.enemy
    if (this.state === 'level') {
      this.intermission -= dt
      if (this.intermission <= 0) this.spawn(position)
      return
    }
    if (!e.visible) return
    e.time += dt
    e.flash = max(0, e.flash - dt * 6)
    const previous = e.progress
    const spec = e.kind === 'lantern' ? null : enemies[e.kind]
    const pulse = e.kind === 'wisp' && this.attacks % 2 === 1
    const nova = e.kind === 'boss' && this.attacks % 2 === 1
    let duration = phases[e.phase]
    if (e.phase === 'windup' || e.phase === 'recover') {
      if (spec) duration = spec[e.phase]
      else if (e.wave === 2) duration /= 1.2
    }
    if (e.phase === 'windup' && nova) duration = 1.12
    e.progress = min(1, previous + dt / duration)
    const toPlayer = this.offset.subVectors(position, e.position)
    const distance = toPlayer.length()
    if (e.phase === 'chase' || e.phase === 'spawn' || (e.phase === 'windup' && e.progress < 0.32)) {
      e.angle = atan2(toPlayer.x, toPlayer.z)
    }
    if (e.phase === 'chase') {
      const close = e.kind === 'wisp' && !pulse ? 3.15 : e.kind === 'boss' ? 1.52 : 1.41
      if (distance <= close) {
        if (spec) {
          e.range = pulse ? 1.76 : nova ? 2.46 : spec.range
          e.halfAngle = pulse || nova ? Math.PI : spec.arc
        }
        this.phase('windup')
      } else {
        const speed = spec?.chase ?? (e.wave === 1 ? 1.55 : 2.15)
        e.position.addScaledVector(toPlayer, (dt * speed) / distance)
        if (spec) this.constrain?.(e.position)
      }
    }
    if (e.phase === 'attack' && previous < 0.28 && e.progress >= 0.28) this.incoming(position)
    if (e.progress < 1) return
    if (e.phase === 'dead') {
      e.visible = false
      this.kills++
      if (this.kills < this.lineup.length) {
        this.state = 'level'
        this.level++
        if (this.mode === 'trial') this.hp = min(100, this.hp + 30)
        this.intermission = this.mode === 'trial' ? 1.6 : 1.25
        this.onCue('level')
      } else {
        this.state = 'won'
        this.onCue('win')
      }
    } else if (e.phase === 'windup') this.phase('attack')
    else if (e.phase === 'attack') {
      this.attacks++
      this.phase('recover')
    } else this.phase('chase')
  }

  private act(
    position: Vector3,
    input: Vector3,
    gait: Locomotion,
    dt: number,
    attacking: boolean,
    future: boolean,
  ) {
    const a = this.pose,
      e = this.enemy
    this.relayWindow = max(0, this.relayWindow - dt)
    this.relay = max(0, this.relay - dt)
    if (this.mode === 'trial' && (this.state === 'won' || this.state === 'lost')) {
      this.resultTime += dt
      if (this.resultTime > 0.85 && input.lengthSq() > 0) this.state = 'explore'
    }
    this.cooldown = max(0, this.cooldown - dt)
    this.chain = max(0, this.chain - dt)
    this.drawn = max(0, this.drawn - dt)
    if (a.hurt >= 0 && (a.hurt += dt / 0.26) >= 1) a.hurt = -1
    if (a.dash >= 0 && (a.dash += dt / 0.31) >= 1) a.dash = -1
    if (a.strike >= 0) {
      const last = a.strike
      a.strike += dt / cuts[a.combo].duration
      if (last < 0.4 && a.strike >= 0.4) this.connect(position, gait.angle, future)
      if (a.strike >= 1) {
        a.strike = -1
        this.chain = 0.38
      }
    }
    const bearing = input.lengthSq() > 0.001 ? atan2(input.x, input.z) : gait.angle
    if (this.dashQueue > 0 && !this.cooldown && a.hurt < 0) {
      this.dashQueue = this.chain = 0
      a.dash = 0
      a.strike = -1
      this.cooldown = dashCooldown
      this.dashStart.copy(position)
      this.dashAngle = bearing
      this.onCue('dash')
    }
    if ((attacking || this.attackQueue > 0) && a.strike < 0 && a.hurt < 0 && a.dash < 0) {
      a.combo = this.chain > 0 ? (a.combo + 1) % 3 : 0
      this.attackQueue = 0
      a.strike = 0
      a.ready = 1
      this.drawn = 1.85
      this.heading =
        e.visible && e.phase !== 'dead' && position.distanceTo(e.position) < 2.65
          ? atan2(e.position.x - position.x, e.position.z - position.z)
          : bearing
      this.onCue('slash')
    }
    this.dashQueue = max(0, this.dashQueue - dt)
    this.attackQueue = max(0, this.attackQueue - dt)
    a.ready = clamp(a.ready + (this.active || this.drawn ? dt / 0.35 : -dt / 0.45), 0, 1)
  }

  advance(
    position: Vector3,
    input: Vector3,
    pace: Pace,
    dt: number,
    lab: LabSettings,
    gait: Locomotion,
    slide: Slide,
    attacking: boolean,
    future = false,
  ) {
    let struck = false
    // Substep combat and movement together so a dropped frame cannot skip a
    // hit, push through a rail, or resolve the same strike in both realms.
    const steps = Math.ceil(dt * 100)
    const step = steps > 0 ? dt / steps : 0
    const a = this.pose,
      e = this.enemy
    for (let i = 0; i < steps; i++) {
      this.impact.age = min(1, this.impact.age + step)
      if (e.visible) e.damageAge = min(1, e.damageAge + step)
      if (this.pause > 0) {
        this.pause = max(0, this.pause - step)
        continue
      }
      this.act(position, input, gait, step, attacking, future)
      this.move.copy(input)
      let facing: number | undefined
      let dashSpeed: number | undefined
      if (a.dash >= 0) {
        facing = this.dashAngle
        this.move.set(sin(facing), 0, cos(facing))
        dashSpeed = 8.75 * smoothstep(a.dash, 0, 0.16) * (1 - smoothstep(a.dash, 0.6, 1))
      } else if (a.hurt >= 0) {
        this.move.setScalar(0)
      } else if (a.strike >= 0) {
        facing = this.heading
        this.move.multiplyScalar(0.16)
      } else if (e.visible && e.phase !== 'dead' && this.move.lengthSq() === 0) {
        facing = atan2(e.position.x - position.x, e.position.z - position.z)
      }
      gait.advance(position, this.move, pace, step, lab, slide, facing, dashSpeed)
      struck ||= gait.struck && a.dash < 0
      // Allow the dash to pass through, but separate the two silhouettes on landing.
      if (e.visible && e.phase !== 'dead' && a.dash < 0) {
        const away = this.offset.subVectors(position, e.position)
        const d = away.length()
        if (d < 0.94) {
          if (d < 0.001) away.set(sin(e.angle), 0, cos(e.angle))
          const push = away.setLength(min(0.94 - d, step * 5))
          e.position.sub(push)
          if (this.mode === 'trial') {
            e.position.x = clamp(e.position.x, -6.36, 3.96)
            e.position.z = clamp(e.position.z, -0.5, 1.26)
          } else this.constrain?.(e.position)
          const remaining = 0.94 - position.distanceTo(e.position)
          if (remaining > 0.001) slide(push.setLength(min(remaining, step * 5)))
        }
      }
      this.updateEnemy(position, step)
    }
    gait.struck = struck
  }
}

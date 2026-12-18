import type { SkillCast } from './city-skills.ts'
import type { CityPistol } from './city-pistol.ts'
import { MathUtils, Vector3 } from 'three/webgpu'
import { ambientEnemy, type ActionPose, type SentinelPose } from './combat.ts'
import { solid, type Block, type Mode } from './run-course.ts'

export type Kind = Exclude<SentinelPose['kind'], 'lantern'>
export type StrikeEvent =
  | 'hit'
  | 'kill'
  | 'hurt'
  | 'dodge'
  | 'break'
  | 'wall'
  | 'launch'
  | 'relay'
  | 'shot'
  | 'slash'
  | 'windup'
  | 'slamHit'
  | 'clash'
export type Court = { x: number; z: number; h: number; rx: number; rz: number }
export type Finisher = 'relay' | 'dash' | 'plunge' | 'counter'
type Input = {
  pursuit?: boolean
  casting?: { heading: number; combo: number }
  steer?: number
  pistol?: CityPistol
  roll?: number
  court?: Court
  drop?: number
  position: Vector3
  angle: number
  attack: boolean
  grounded: boolean
  dash: number
  future: boolean
  slam: boolean
  diving: boolean
}
type Foe = SentinelPose & {
  court?: Court
  surging: boolean
  kind: Kind
  hp: number
  maxHp: number
  home: Vector3
  velocity: Vector3
  respawn: number
  attacks: number
  suspended: boolean
  lunge: number
  launched: boolean
  stun: number
  deck: number
}

const { min, max, abs, sin, cos, PI, atan2, hypot } = Math
const { clamp } = MathUtils
const stats = {
  moth: { hp: 62, speed: 2.65, power: 10, range: 1.9, arc: 1.07, cast: 0.59, rest: 0.76 },
  beetle: { hp: 108, speed: 1.83, power: 17, range: 2.23, arc: 1.67, cast: 0.92, rest: 1.04 },
  wisp: { hp: 52, speed: 2.24, power: 12, range: 4.5, arc: 0.3, cast: 0.81, rest: 0.92 },
  boss: { hp: 188, speed: 2.46, power: 19, range: 2.49, arc: 1.31, cast: 0.8, rest: 0.86 },
}
const cuts = [
  { time: 0.32, damage: 20, reach: 1.84, force: 1.35 },
  { time: 0.34, damage: 26, reach: 1.96, force: 1.93 },
  { time: 0.45, damage: 42, reach: 2.12, force: 9.7 },
]

function slot(): Foe {
  const home = new Vector3()
  return {
    ...ambientEnemy('moth', home, 0),
    court: undefined,
    surging: false,
    kind: 'moth',
    visible: false,
    home,
    velocity: new Vector3(),
    hp: 0,
    maxHp: 0,
    attacks: 0,
    respawn: 0,
    suspended: false,
    lunge: 0,
    assassin: false,
    enraged: false,
    launched: false,
    stun: 0,
    deck: 0,
  }
}
function durationOf(f: Foe) {
  switch (f.phase) {
    case 'spawn':
      return 0.48
    case 'dead':
      return 0.64
    case 'hit':
      return f.stun
    case 'windup':
      if (f.assassin) return 0.72
      if (f.enraged && !f.surging) return f.halfAngle === PI ? 0.91 : 0.65
      return f.kind === 'boss' && f.halfAngle === PI ? 1.13 : stats[f.kind].cast
    case 'attack':
      return 0.27
    case 'recover':
      return f.enraged ? 0.58 : f.assassin ? 0.87 : stats[f.kind].rest
    default:
      return Infinity
  }
}

function phase(f: Foe, p: SentinelPose['phase']) {
  if (p !== 'windup' && p !== 'attack') f.surging = false
  if (p !== 'attack') f.lunge = 0
  f.phase = p
  f.progress = 0
}
function inArc(x: number, z: number, angle: number, range: number, half: number) {
  const distance = hypot(x, z)
  return (
    distance <= range &&
    (distance < 0.33 || half >= PI || x * sin(angle) + z * cos(angle) >= distance * cos(half))
  )
}
function breakable(b: Block) {
  return b.kind === 'crate' || b.kind === 'barrel'
}

// The street shares the story's rigs, strike arcs and warnings. This small
// simulation runs at the caller's fixed step and never writes to story saves.
export class Skirmish {
  readonly foes: Foe[]
  onChiefDefeated?: (at: Vector3) => void
  onBasic?: (airborne: boolean, future: boolean, combo: number) => void
  onFinisher?: (name: Finisher) => void
  cutPitch = 0
  cutTrail = 0
  private pivotWait = 0
  private rushLeft = 0
  private rushing = false
  readonly pose: ActionPose = { strike: -1, combo: 0, dash: -1, hurt: -1, ready: 0 }
  hp = 100
  kills = 0
  wave = 1
  facing: number | undefined
  freeze = 0
  onEvent: (kind: StrikeEvent, point: Vector3) => void = () => {}
  private blocks: Block[]
  private mode: Mode = 'free'
  private nextWave = 0
  private chain = 0
  private buffer = 0
  private held = false
  private invulnerable = 0
  private counter = 0
  private relay = 0
  private lastFuture = false
  private dashOrigin = new Vector3()
  private lastDeck = 0
  private dodged = false

  constructor(blocks: Block[], capacity = 6) {
    this.foes = Array.from({ length: max(6, capacity) }, slot)
    this.blocks = blocks
    this.reset('free')
  }

  // An attack already in motion owns its first hit. Its recovery can be
  // cut short immediately after the contact silhouette has been displayed.
  clearQueuedAttack() {
    this.buffer = 0
  }
  canLinkSkill(gun?: CityPistol) {
    return (this.pose.strike < 0 || this.pose.strike >= 0.5) && (!gun || (!gun.aiming && gun.age >= 0.042))
  }
  get counterReady() {
    return this.counter > 0
  }
  get relayFrom() {
    return this.relay > 0 ? this.lastFuture : null
  }

  resetAction() {
    this.facing = undefined
    this.cutPitch = this.cutTrail = 0
    this.rushing = false
    this.lastDeck = this.rushLeft = this.freeze = this.pivotWait = 0
    this.chain = this.buffer = this.invulnerable = this.counter = this.relay = 0
    this.held = this.dodged = this.lastFuture = false
    Object.assign(this.pose, { strike: -1, combo: 0, dash: -1, hurt: -1, ready: 0 })
  }

  reset(mode: Mode) {
    this.mode = mode
    this.hp = 100
    this.wave = 1
    this.nextWave = this.kills = 0
    this.resetAction()
    for (const f of this.foes) Object.assign(f, slot())
    if (mode === 'survival') this.waveAt(27, 0)
    else if (mode === 'free') {
      this.spawn(0, 'moth', 6, 0.3)
      this.spawn(1, 'beetle', 14, 0.16)
      this.spawn(2, 'wisp', 24, 0.12)
      this.spawn(3, 'moth', 38, 0.06)
      this.spawn(4, 'boss', 48, -0.3)
    } else if (mode !== 'sky') {
      this.spawn(0, 'moth', 8, 0.2)
      this.spawn(1, 'wisp', 27, -0.4)
      this.spawn(2, 'moth', 44, 0.15)
    }
    if (mode !== 'survival')
      for (const f of this.foes)
        if (f.visible) {
          phase(f, 'idle')
          f.angle = -PI / 2
        }
  }

  private spawn(i: number, kind: Kind, x: number, z: number) {
    const f = this.foes[i]
    Object.assign(f, slot())
    f.kind = kind
    const spec = stats[kind]
    f.visible = true
    f.wave = this.wave
    f.home.set(x, 0, z)
    f.position.copy(f.home)
    f.range = spec.range
    f.halfAngle = spec.arc
    f.angle = x > 27 ? -PI / 2 : PI / 2
    f.time = i * 0.44
    f.hp = f.maxHp =
      this.mode === 'survival'
        ? Math.round(spec.hp * (1 + min(0.48, (this.wave - 1) * 0.06)))
        : this.mode === 'free'
          ? spec.hp
          : 38
    phase(f, 'spawn')
  }

  // City fights share a single player state, but each group owns its turf.
  place(
    i: number,
    court: Court,
    kind: Kind | undefined,
    dx: number,
    dz: number,
    wave: number,
    idle: boolean,
  ) {
    if (!kind) {
      Object.assign(this.foes[i], slot())
      return
    }
    this.spawn(i, kind, court.x + dx, court.z + dz)
    const f = this.foes[i]
    f.court = court
    f.wave = wave
    f.home.y = f.position.y = f.deck = court.h
    f.angle = atan2(-dx, 2.5 - dz)
    if (idle) phase(f, 'idle')
  }

  // The chief anchors a one-time pulse to a single visible warning circle.
  surge(f: Foe) {
    if (!f.court || !f.hp) return
    f.position.y = f.court.h
    f.velocity.setScalar(0)
    f.launched = false
    f.surging = true
    f.enraged = true
    f.range = 3.95
    f.halfAngle = PI
    phase(f, 'windup')
    this.emit('windup', f.position)
  }

  private waveAt(x: number, z: number) {
    // A new group can catch up with a runner anywhere on the street.
    const count = min(this.foes.length, 2 + Math.floor(this.wave / 2))
    const roster: Kind[] = ['moth', 'beetle', 'wisp', 'moth', 'wisp', 'beetle']
    for (let i = 0; i < count; i++) {
      const angle = (i * 2 * PI) / count + this.wave * 0.38
      const kind = i === 0 && this.wave % 3 === 0 ? 'boss' : roster[(i + this.wave - 1) % roster.length]
      const sx = x + 3.85 * cos(angle),
        sz = z + 1.2 * sin(angle)
      // Reflect at the street ends so enemies do not spawn behind the camera.
      this.spawn(i, kind, sx < 0.7 || sx > 53.3 ? x - 3.85 * cos(angle) : sx, clamp(sz, -0.88, 1.32))
    }
  }

  private emit(type: StrikeEvent, position: Vector3) {
    this.onEvent(type, position.clone())
  }

  private smash(b: Block) {
    b.broken = true
    this.onEvent('break', new Vector3(b.x, b.h * 0.5, b.z))
    this.freeze = max(this.freeze, 0.022)
  }

  private damage(f: Foe, amount: number, boosted: boolean) {
    if (!f.hp) return
    f.damage = amount
    f.boosted = boosted
    f.damageAge = 0
    f.flash = 1
    f.hp = max(0, f.hp - amount)
    if (!f.hp) {
      phase(f, 'dead')
      this.kills++
      this.emit('kill', f.position)
      if (f.kind === 'boss' && f.court) this.onChiefDefeated?.(f.position)
    }
  }

  // An airborne K can turn a descending double jump into a springboard hit.
  // Keep bosses and enemies over on another street out of the target set.
  vaultTarget(at: Vector3, court: Court | undefined) {
    if (!court) return
    let best = 1.48
    let result: Foe | undefined
    for (const f of this.foes) {
      if (f.court !== court || !f.hp || f.kind === 'boss' || f.phase === 'spawn') continue
      const height = at.y - f.position.y
      if (height < 0.4 || height > 2.55) continue
      const d = hypot(at.x - f.position.x, at.z - f.position.z)
      if (d < best) {
        result = f
        best = d
      }
    }
    return result
  }

  kickOff(f: Foe) {
    f.velocity.set(0, 0, 0)
    f.stun = 0.7
    f.launched = false
    phase(f, 'hit')
    this.emit('hit', f.position)
    this.damage(f, 18, true)
    this.freeze = 0.027
  }

  // An aerial sweep has a shallow vertical reach. A roof far above a mob
  // isn't a safe sniping position, and a boss surge still requires a plunge.
  sweep(court: Court, at: Vector3, future: boolean) {
    let hit = false
    for (const f of this.foes) {
      if (f.court !== court || !f.hp || f.phase === 'spawn') continue
      const h = at.y - f.position.y
      const dx = f.position.x - at.x,
        dz = f.position.z - at.z
      if (h < -1.2 || h > 2.46 || dx * dx + dz * dz > 2.68 ** 2) continue
      if (!f.surging && f.kind !== 'boss' && !(f.kind === 'beetle' && f.phase === 'windup')) {
        phase(f, 'hit')
        f.stun = 0.46
        f.launched = true
        f.velocity.set(dx * 0.42, 4.1, dz * 0.42)
      }
      this.emit('hit', f.position)
      this.damage(f, 36, true)
      hit = true
    }
    if (hit) {
      this.freeze = 0.042
      this.relay = 1.25
      this.lastFuture = future
    }
    return hit
  }

  private airborne(f: Foe) {
    return !!f.court && f.velocity.y !== 0 && f.position.y > f.court.h + 0.08
  }
  // Ground J extends a flight once. During pursuit the two air hits can
  // both extend it, but never above the targeting ceiling for the finisher.
  private catchFlight(f: Foe, pursuit = false) {
    if (pursuit || !f.suspended) {
      const height = f.position.y - f.court!.h
      const cap = Math.sqrt(Math.max(0.01, 48 * ((pursuit ? 1.62 : 1.51) - height)))
      f.velocity.y = Math.min(cap, Math.max(f.velocity.y, pursuit ? 5.3 : 4.6))
      f.suspended = true
    }
    f.velocity.x *= 0.32
    f.velocity.z *= 0.32
    f.launched = false
    f.stun = 0.27
    phase(f, 'hit')
  }

  private aim({ position: p, angle, future, court }: Input) {
    // Look for targets ahead first, then allow a turn-in-place riposte.
    let best = Infinity,
      heading = angle
    for (const f of this.foes) {
      if (
        f.court !== court ||
        !f.hp ||
        f.phase === 'spawn' ||
        abs(p.y - f.position.y) > (this.airborne(f) ? 1.68 : 1.37)
      )
        continue
      const x = f.position.x - p.x,
        z = f.position.z - p.z,
        d = hypot(x, z)
      const air = this.airborne(f)
      if (d > (air ? 3.85 : 2.85)) continue
      const merit = d - (sin(angle) * x + cos(angle) * z) * 0.38 - (air ? (f.kind === 'boss' ? 4 : 2.2) : 0)
      if (merit < best) {
        best = merit
        heading = atan2(x, z)
      }
    }
    if (!Number.isFinite(best)) {
      for (const b of this.blocks) {
        if (!breakable(b) || !solid(b, future) || p.y >= b.h - 0.03) continue
        const x = b.x - p.x,
          z = b.z - p.z,
          d = hypot(x, z)
        if (d < best && inArc(x, z, angle, 2.4, 1.13)) {
          best = d
          heading = atan2(x, z)
        }
      }
    }
    return heading
  }

  // During wind-up the blade and its trail follow a launched enemy.
  // Keep that aim through hit-stop and the follow-through even on a kill.
  private aimUp(input: Input) {
    const p = input.position,
      heading = this.facing ?? input.angle
    this.cutPitch = this.cutTrail = 0
    if (!input.court) return
    let best = Infinity
    for (const f of this.foes) {
      if (!f.hp || f.court !== input.court || !this.airborne(f)) continue
      const x = f.position.x - p.x,
        z = f.position.z - p.z
      const angle = atan2(x, z) - heading
      if (!inArc(x, z, heading, 3.85, 1.37)) continue
      const d = hypot(x, z),
        merit = d + (1 - cos(angle)) * 4
      if (merit >= best) continue
      best = merit
      const y = f.position.y - p.y + (f.kind === 'boss' ? 0.35 : 0.12)
      this.cutPitch = clamp(atan2(y, max(1.4, d)), 0, 0.78)
      this.cutTrail = max(0, hypot(d, y) - 1.57)
    }
  }

  // Resolve the whole swing at one contact frame. A crowd hit consumes one
  // counter and creates a single relay opportunity, independent of pool order.
  private strike({ position: p, future, angle, court, pursuit, drop = 0 }: Input, slam: boolean) {
    const plunge = slam && court && drop >= 2.1
    const rush = !slam && court && this.rushing
    const cut = cuts[this.pose.combo],
      heading = this.facing ?? angle
    const reach = plunge ? 3.48 : rush ? 2.86 : slam ? 2.48 : cut.reach,
      arc = slam ? PI : this.pose.combo === 2 ? 1.74 : 1.37
    const relay = this.relay > 0 && future !== this.lastFuture
    const boosted = this.counter > 0 || relay || !!rush || !!plunge
    const heavy = slam || this.pose.combo === 2 || this.counter > 0
    const damage = Math.round(
      (plunge ? 78 : rush ? 52 : slam ? 54 : cut.damage) * (this.counter > 0 || relay ? 1.5 : 1),
    )
    let connected = false,
      juggled = false
    for (const f of this.foes) {
      if (f.court !== court || !f.hp || f.phase === 'spawn') continue
      const q = f.position,
        x = q.x - p.x,
        z = q.z - p.z
      const air = !slam && this.airborne(f)
      if (abs(q.y - p.y) > (slam ? 1.1 : air ? 1.68 : 1.37) || !inArc(x, z, heading, air ? 3.85 : reach, arc))
        continue
      if (air) {
        connected = juggled = true
        this.catchFlight(f, pursuit)
        this.emit('hit', q)
        this.damage(f, damage + 6, true)
        continue
      }
      connected = true
      if (f.surging && !plunge && !relay) {
        // Light cuts can still hurt the boss, but cannot move the warning.
        this.emit('hit', q)
        this.damage(f, damage, boosted)
        continue
      }
      const bearing = hypot(x, z) > 0.1 ? atan2(x, z) : heading
      const force = (slam ? 10.75 : this.counter > 0 ? 9.7 : cut.force) * (f.kind === 'boss' ? 0.68 : 1)
      f.velocity.set(sin(bearing) * force, heavy ? 5.88 : max(0, f.velocity.y), cos(bearing) * force)
      f.launched = heavy
      // Heavy foes retain their wind-up through glancing hits. Dodge,
      // switch, or land a finisher to interrupt them.
      const armor =
        (f.kind === 'boss' || f.kind === 'beetle') && (f.phase === 'windup' || f.phase === 'attack')
      if (!armor || heavy || boosted) {
        f.stun = heavy ? 0.55 : 0.155
        phase(f, 'hit')
      }
      this.emit('hit', q)
      if (heavy && !slam && f.hp > damage) this.emit('launch', q)
      this.damage(f, damage, boosted)
    }
    for (const b of this.blocks) {
      if (!breakable(b) || !solid(b, future) || p.y > b.h + 0.05) continue
      const dx = clamp(p.x, b.x - b.w / 2, b.x + b.w / 2) - p.x
      const dz = clamp(p.z, b.z - b.d / 2, b.z + b.d / 2) - p.z
      if (inArc(dx, dz, heading, reach, arc)) this.smash(b)
    }
    if (!connected) return
    this.freeze = max(this.freeze, heavy ? 0.057 : 0.03)
    if (slam) this.emit('slamHit', p)
    if (relay) this.emit('relay', p)
    if (court) {
      if (!slam) this.onBasic?.(juggled, future, this.pose.combo)
      if (relay) this.onFinisher?.('relay')
      else if (plunge) this.onFinisher?.('plunge')
      else if (this.counter > 0) this.onFinisher?.('counter')
      else if (rush) this.onFinisher?.('dash')
    }
    this.relay = 1.25
    this.lastFuture = future
    this.counter = 0
  }

  private fire(dt: number, input: Input, gun: CityPistol) {
    const a = this.pose
    a.strike = -1
    a.ready = 0
    this.chain = 0
    // Recover both feet before raising the weapon. Retain a tap through a
    // ground roll without lengthening the dash's invulnerability.
    if (input.roll !== undefined && input.roll >= 0 && input.roll < 0.82) {
      if (input.attack) this.buffer = 0.18
      this.facing = undefined
      return
    }
    const rush = this.rushLeft > 0
    const relay = this.relay > 0 && !this.lastFuture
    const boosted = rush || relay || this.counter > 0
    const request = this.buffer > 0 || (input.attack && gun.age >= 0.15)
    if (request) this.buffer = 0
    const f = gun.aimAt(
      dt,
      request,
      input.position,
      input.angle,
      input.steer,
      this.foes,
      input.court,
      boosted,
    )
    this.facing =
      gun.aiming || gun.age === 0 ? gun.heading : gun.age < 0.12 ? (input.steer ?? this.facing) : undefined
    if (gun.age !== 0) return
    this.rushLeft = 0
    this.emit('shot', input.position)
    if (!f) return
    const damage = rush ? 52 : boosted ? 39 : 19
    // A regular pulse nudges a target but can't stunlock an attacking foe.
    const armored = f.phase === 'windup' || f.phase === 'attack'
    const air = this.airborne(f)
    if (air) this.catchFlight(f, input.pursuit)
    else if ((!armored || boosted) && (!f.surging || relay)) {
      const force = (boosted ? 6.8 : 1.75) * (f.kind === 'boss' ? 0.55 : 1)
      f.velocity.set(sin(gun.heading) * force, boosted ? 3.1 : max(0, f.velocity.y), cos(gun.heading) * force)
      f.launched = boosted
      f.stun = boosted ? 0.3 : 0.082
      phase(f, 'hit')
    }
    this.emit('hit', f.position)
    this.damage(f, air ? damage + 6 : damage, boosted || air)
    this.onBasic?.(air, true, 0)
    this.freeze = max(this.freeze, boosted ? 0.046 : f.hp ? 0.016 : 0.034)
    if (relay) this.emit('relay', input.position)
    if (relay) this.onFinisher?.('relay')
    else if (this.counter > 0) this.onFinisher?.('counter')
    else if (rush) this.onFinisher?.('dash')
    this.counter = 0
    this.relay = 1.25
    this.lastFuture = true
  }

  // Resolve all targets on a single contact frame. A launched enemy can
  // collide with another enemy or a wall through the usual recoil solver.
  skillHit(c: SkillCast, targets: Foe[]) {
    const spin = c.kind === 'spin',
      drop = c.kind === 'drop'
    const relay = this.relay > 0 && this.lastFuture !== c.tech
    let airborne = false
    for (const f of targets) {
      const lifted = !spin && this.airborne(f)
      airborne ||= lifted
      const base = spin ? 29 : drop ? (lifted ? 86 : 52) : lifted ? 68 : 45
      const amount = Math.round(base * (relay || this.counter > 0 ? 1.35 : 1))
      if (!f.surging || relay || spin) {
        const boss = f.kind === 'boss'
        const yaw = spin ? atan2(f.position.x - c.origin.x, f.position.z - c.origin.z) : c.heading
        const force = (spin ? 1.7 : drop ? 0.65 : lifted ? 10.2 : 6.4) * (boss ? 0.35 : 1)
        const height = f.position.y - (f.court?.h ?? c.origin.y)
        const lift = Math.sqrt(Math.max(0.01, 48 * ((boss ? 1.34 : 1.22) - height)))
        const vy = spin
          ? lift
          : drop
            ? height > 0
              ? -15
              : 0
            : lifted
              ? Math.min(3.5, Math.sqrt(Math.max(0.01, 48 * (1.55 - height))))
              : boss
                ? 0
                : 1.95
        f.velocity.set(sin(yaw) * force, vy, cos(yaw) * force)
        if (spin) f.suspended = false
        f.launched = !boss && c.kind === 'pierce'
        f.stun = spin ? 0.7 : drop ? (lifted ? 0.45 : 0.22) : boss ? 0.18 : 0.36
        phase(f, 'hit')
      }
      this.emit('hit', f.position)
      this.damage(f, amount, relay || lifted || !spin)
    }
    this.freeze = max(
      this.freeze,
      spin ? 0.042 : drop ? (airborne ? 0.084 : 0.058) : airborne || relay ? 0.068 : 0.052,
    )
    if (relay) this.emit('relay', c.origin)
    this.relay = 1.25
    this.lastFuture = c.tech
    this.counter = 0
    return { relay, airborne }
  }

  private act(dt: number, input: Input) {
    const a = this.pose
    input.pistol?.tick(dt)
    this.rushLeft = max(0, this.rushLeft - dt)
    this.counter = max(0, this.counter - dt)
    this.relay = max(0, this.relay - dt)
    this.chain = max(0, this.chain - dt)
    this.invulnerable = max(0, this.invulnerable - dt)
    this.buffer = max(0, this.buffer - dt)
    if (input.attack && !this.held && (input.grounded || input.pursuit))
      this.buffer = input.court && !input.pistol ? 0.24 : 0.15
    this.held = input.attack
    if (a.hurt >= 0 && (a.hurt += dt / 0.225) >= 1) a.hurt = -1
    if (input.dash >= 0 && (a.dash < 0 || input.dash < a.dash)) {
      this.dashOrigin.copy(input.position)
      this.dodged = false
    }
    // Accept a tap throughout a grounded city dash and commit the slash on exit.
    if ((input.court || input.pistol) && input.dash >= 0 && input.grounded) {
      if (input.court) this.rushLeft = 0.23
      if (input.attack) this.buffer = input.pistol ? 0.36 : 0.3
    }
    if (input.diving || !input.grounded) this.rushLeft = 0
    a.dash = input.dash
    if (input.slam) {
      this.cutPitch = this.cutTrail = 0
      input.pistol?.reset()
      this.facing = input.angle
      a.ready = 1
      a.combo = 2
      a.strike = 0.405
      this.strike(input, true)
      return
    }
    if (a.dash >= 0 || input.diving || (!input.grounded && !input.pursuit) || a.hurt >= 0) {
      input.pistol?.reset()
      a.strike = -1
      this.facing = undefined
      if (input.diving) {
        a.combo = 2
        a.ready = 1
        a.strike = 0.19
      }
      return
    }
    if (input.casting) {
      input.pistol?.reset()
      this.buffer = 0
      this.rushing = false
      this.facing = input.casting.heading
      a.strike = -1
      a.ready = input.future ? 0 : 1
      a.combo = input.casting.combo
      this.chain = this.rushLeft = 0
      return
    }
    if (input.pistol) {
      this.fire(dt, input, input.pistol)
      return
    }
    if (a.strike < 0) this.facing = undefined
    if (a.strike >= 0) {
      // Re-sample on every tick, including recovery. A direction entered on
      // the contact frame affects this cut, never replays an earlier hit.
      if (input.steer !== undefined) this.facing = input.steer
      const old = a.strike
      if (old < 0.4) this.aimUp(input)
      a.strike += dt / (input.pursuit ? 0.215 : cuts[a.combo].time)
      if (old < 0.4 && a.strike >= 0.4) {
        // On a last-instant reversal let the feet finish pivoting before
        // contact. Bound the hold even if the player keeps changing input.
        const error = (this.facing ?? input.angle) - input.angle
        if (input.court && cos(error) < 0.925 && this.pivotWait < 0.075) {
          this.pivotWait += dt
          a.strike = 0.39
          return
        }
        this.strike(input, false)
        if (input.court && this.freeze > 0) a.strike = 0.4
      }
      if (a.strike >= 1) {
        a.strike = -1
        this.chain = 0.37
        this.facing = undefined
      }
    }
    if ((input.attack || this.buffer > 0) && a.strike < 0) {
      this.buffer = 0
      this.pivotWait = 0
      this.facing = input.steer ?? this.aim(input)
      this.rushing = this.rushLeft > 0
      this.rushLeft = 0
      a.strike = this.rushing ? 0.24 : 0
      this.aimUp(input)
      a.combo = this.rushing ? 2 : this.chain > 0 ? (a.combo + 1) % 3 : 0
      a.ready = 1
      this.emit('slash', input.position)
    }
    if (a.strike < 0 && this.chain <= 0) a.ready = max(0, a.ready - dt * 1.55)
  }

  private incoming(f: Foe, { position: p, dash, grounded }: Input) {
    // The visible footprint and collision use the same locked cone. A dash
    // crossing completely out of it counts even if it finishes on the far side.
    const clearance = f.kind === 'wisp' ? 1.26 : grounded ? 0.88 : 0.79
    const covers = (q: Vector3) =>
      abs(q.y - f.position.y) <= clearance &&
      inArc(q.x - f.position.x, q.z - f.position.z, f.angle, f.range, f.halfAngle)
    if (dash >= 0 && dash < 0.87) {
      if (!this.dodged && (covers(p) || covers(this.dashOrigin))) {
        this.counter = 1.08
        this.dodged = true
        this.emit('dodge', p)
      }
      return
    }
    if (this.invulnerable > 0 || !covers(p)) return
    this.hp = max(0, this.hp - (f.assassin ? 15 : stats[f.kind].power))
    this.invulnerable = 0.67
    this.freeze = max(this.freeze, 0.055)
    this.chain = this.buffer = 0
    this.relay = 0
    this.pose.hurt = 0
    this.pose.strike = -1
    this.facing = undefined
    this.emit('hurt', p)
  }

  private updateFoe(f: Foe, i: number, dt: number, input: Input) {
    const { position: target } = input
    if (!f.visible) {
      if (f.respawn > 0) {
        f.respawn = max(0.001, f.respawn - dt)
        if (f.respawn <= 0.001 && hypot(target.x - f.home.x, target.z - f.home.z) > 8)
          this.spawn(i, f.kind, f.home.x, f.home.z)
      }
      return
    }
    f.time += dt
    f.damageAge += dt
    f.flash = max(0, f.flash - 6.4 * dt)
    const p = f.position,
      spec = stats[f.kind]
    const dx = target.x - p.x,
      dz = target.z - p.z,
      d = hypot(dx, dz)
    const outside = f.court !== input.court
    if (outside && (f.phase === 'windup' || f.phase === 'attack')) phase(f, 'chase')
    if (f.phase === 'idle' || f.phase === 'chase') {
      // On the open street an outrun mob returns to its own stall. In the
      // arena a straggler reappears in front with a fresh spawn warning.
      const arena = this.mode === 'survival'
      if (arena && d > 12) {
        p.set(target.x + (target.x > 27 ? -4.5 : 4.5), 0, 0)
        f.velocity.setScalar(0)
        phase(f, 'spawn')
        return
      }
      const home = f.court ? outside : !arena && (abs(target.x - f.home.x) > 9.4 || d > 7.8)
      // Travel along the open centre line between attacks, then turn
      // onto the player's actual platform for the final approach.
      const centre = target.x < 6 ? 0.29 : 0.105
      const tx = home ? f.home.x - p.x : dx,
        tz = home
          ? f.home.z - p.z
          : !f.court && abs(dx) > 2.2 && abs(p.z - centre) > 0.06
            ? clamp((centre - p.z) * 2.8, -3, 3)
            : dz
      f.deck = f.court?.h ?? (home ? 0 : this.lastDeck)
      if (hypot(tx, tz) > 0.07) f.angle = atan2(tx, tz)
      if (home && hypot(tx, tz) < 0.16) {
        if (f.court) f.angle = atan2(f.court.x - p.x, f.court.z + 2.5 - p.z)
        phase(f, 'idle')
      } else {
        const pulse = f.kind === 'wisp' && f.attacks % 2 === 1 && d < 1.93
        // In phase two the ring and the long, narrow strike alternate.
        const lunge = f.assassin || (f.enraged && f.attacks % 2 === 0)
        const nova = f.kind === 'boss' && f.attacks % 2 === 1
        const reach = lunge
          ? f.assassin
            ? 3.9
            : 4.35
          : pulse
            ? 1.95
            : nova
              ? f.enraged
                ? 3.27
                : 2.77
              : spec.range
        const close = reach - (f.kind === 'wisp' && !pulse ? 0.73 : 0.46)
        if (!home && d <= close && abs(p.y - f.deck) < 0.02) {
          if (d > 0.01) f.angle = atan2(dx, dz)
          f.range = reach
          f.halfAngle = lunge ? (f.assassin ? 0.22 : 0.36) : pulse || nova ? PI : spec.arc
          phase(f, 'windup')
          this.emit('windup', p)
        } else {
          phase(f, 'chase')
          const travel = min(
            hypot(tx, tz),
            dt *
              spec.speed *
              (f.assassin ? 1.42 : f.enraged ? 1.24 : 1) *
              (arena ? min(1.45, 1 + 0.05 * (this.wave - 1)) : 1),
          )
          // Flank in the second street wave. Face the target while strafing,
          // and close in directly before the telegraphed strike.
          const flank =
            f.court && !home && f.wave > 1 && f.kind === 'moth'
              ? (i % 2 ? 1 : -1) * MathUtils.smoothstep(d, 1.75, 4.25) * 0.62
              : 0
          p.x += sin(f.angle + flank) * travel
          p.z += cos(f.angle + flank) * travel
        }
      }
    } else {
      const old = f.progress
      const duration = durationOf(f)
      f.progress = min(1, f.progress + dt / duration)
      if (f.phase === 'spawn' || (f.phase === 'windup' && f.progress < 0.21)) f.angle = atan2(dx, dz)
      if (f.phase === 'attack') {
        if (old < 0.28 && f.progress >= 0.28) {
          this.incoming(f, input)
          // Resolve at the warning's origin, then follow the locked line.
          if (f.assassin || (f.enraged && f.halfAngle < 0.5)) {
            const along = dx * sin(f.angle) + dz * cos(f.angle)
            f.lunge = clamp(along, 1.15, f.range) * 0.75
          }
        }
        if (f.lunge) {
          const step =
            f.lunge * (MathUtils.smoothstep(f.progress, 0.28, 0.92) - MathUtils.smoothstep(old, 0.28, 0.92))
          p.x += sin(f.angle) * step
          p.z += cos(f.angle) * step
        }
      }
      if (f.progress >= 1) {
        if (f.phase === 'dead') {
          f.visible = false
          if (!f.court && this.mode === 'free') f.respawn = 8
          return
        }
        if (f.phase === 'attack') {
          f.attacks++
          phase(f, 'recover')
        } else if (f.phase === 'windup') phase(f, 'attack')
        else if (f.phase !== 'hit' || !f.court || f.velocity.y === 0) phase(f, 'chase')
      }
    }
    if (f.phase === 'chase' || f.phase === 'idle') {
      // Part the pack in front of the runner. Keep already painted attack
      // cones still while the player dashes past or jumps over their centre.
      if (!outside && d < 0.86 && input.dash < 0 && abs(target.y - p.y) < 0.55) {
        const step = min(0.86 - d, dt * 6)
        p.x -= step * sin(f.angle)
        p.z -= step * cos(f.angle)
      }
      for (const other of this.foes) {
        if (other === f || !other.hp || other.launched || other.court !== f.court) continue
        const x = p.x - other.position.x,
          z = p.z - other.position.z,
          len = hypot(x, z)
        if (len < 1.08) {
          const step = min(1.08 - len, dt * 2.8)
          p.x += len > 0 ? (step * x) / len : 0
          p.z += len > 0 ? (step * z) / len : i % 2 ? step : -step
        }
      }
    }
  }

  private recoil(f: Foe, dt: number, future: boolean) {
    if (!f.visible) return
    const p = f.position,
      v = f.velocity
    const drag = Math.exp(-dt * 4.2)
    p.x += v.x * dt
    p.z += v.z * dt
    v.x *= drag
    v.z *= drag
    // One physical bonus per launch. An enemy may take an additional hit
    // from a hard surface or a second enemy, never a chain of self-contacts.
    const speed = hypot(v.x, v.z)
    if (speed < 2) f.launched = false
    const c = f.court
    const x = c ? clamp(p.x, c.x - c.rx, c.x + c.rx) : clamp(p.x, 0.26, 53.74),
      z = c ? clamp(p.z, c.z - c.rz, c.z + c.rz) : clamp(p.z, -3.74, 3.74)
    let wall = x !== p.x || z !== p.z
    p.x = x
    p.z = z
    let deck = c?.h ?? 0
    for (const b of this.blocks) {
      if (!solid(b, future) || b.kind === 'spring') continue
      const dx = p.x - b.x,
        dz = p.z - b.z
      const ox = b.w * 0.5 + 0.24 - abs(dx),
        oz = b.d * 0.5 + 0.24 - abs(dz)
      if (ox <= 0 || oz <= 0) continue
      if (b.h <= f.deck + 0.02) deck = max(deck, b.h)
      if (p.y >= b.h - 0.02) continue
      if (f.launched && breakable(b)) {
        this.smash(b)
        continue
      }
      // Only the outer edge of an overhang is a hard wall. Characters
      // already under a canopy can keep moving through its open space.
      const rim = f.launched && min(ox, oz) < 0.14 && (ox < oz ? dx * v.x : dz * v.z) < 0
      if (!rim && (!breakable(b) || b.h <= f.deck + 0.02)) continue
      if (ox < oz) p.x += dx > 0 ? ox : -ox
      else p.z += dz > 0 ? oz : -oz
      wall = true
    }
    if (!c) {
      p.x = clamp(p.x, 0.26, 53.74)
      p.z = clamp(p.z, -3.74, 3.74)
    }
    if (v.y !== 0) {
      v.y -= 24 * dt
      p.y += v.y * dt
      if (p.y <= deck && v.y < 0) {
        p.y = deck
        v.y = 0
        f.suspended = false
      }
    } else if (f.phase !== 'windup' && f.phase !== 'attack') {
      // Pursuers rise onto the same supported tier as the runner. Their
      // height is locked during a telegraph, so jumping over it is reliable.
      p.y += clamp(deck - p.y, -7 * dt, 5.4 * dt)
    }
    if (!f.launched) return
    if (wall) {
      f.launched = false
      v.x *= -0.27
      v.z *= -0.27
      this.emit('wall', p)
      this.damage(f, 18, true)
      return
    }
    for (const other of this.foes) {
      if (
        f === other ||
        !other.hp ||
        other.surging ||
        other.court !== f.court ||
        other.phase === 'spawn' ||
        abs(other.position.y - p.y) > 1.16
      )
        continue
      const dx = other.position.x - p.x,
        dz = other.position.z - p.z
      if (dx * dx + dz * dz > 0.84 * 0.84 || dx * v.x + dz * v.z <= 0) continue
      f.launched = other.launched = false
      other.velocity.set(v.x * 0.63, 3.7, v.z * 0.63)
      other.stun = 0.39
      phase(other, 'hit')
      v.x *= -0.15
      v.z *= -0.15
      this.emit('clash', other.position)
      this.damage(other, 24, true)
      this.damage(f, 12, true)
      break
    }
  }

  step(dt: number, input: Input) {
    if (!this.hp || dt <= 0) return
    // Short cargo is cover for a beat, not a permanent refuge. Only
    // higher perches require the attacker to climb up before telegraphing.
    if (input.grounded) this.lastDeck = input.position.y <= 0.87 ? 0 : input.position.y
    this.act(dt, input)
    for (const [i, f] of this.foes.entries()) {
      this.updateFoe(f, i, dt, input)
      this.recoil(f, dt, input.future)
    }
    if (this.mode === 'survival' && !this.foes.some((f) => f.visible)) {
      this.nextWave += dt
      if (this.nextWave >= 0.78) {
        this.nextWave = 0
        this.wave++
        this.hp = min(100, this.hp + 8)
        this.waveAt(input.position.x, input.position.z)
      }
    }
  }
}

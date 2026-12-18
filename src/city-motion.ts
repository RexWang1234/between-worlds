import { Euler, MathUtils, Object3D, Quaternion, Vector3 } from 'three/webgpu'
import { findLantern } from './city-lanterns.ts'
import { DEFAULT_LAB, Locomotion } from './locomotion.ts'
import { airPose } from './run-motion.ts'
import { extent, top, type Site } from './city-map.ts'

const { clamp, smoothstep, lerp, damp } = MathUtils
const { abs, sin, cos, max, min, PI } = Math
// Match the arcade runner on level surfaces. Travel is measured horizontally,
// so steering off a pitched roof does not rotate the input or camera.
const lab = { ...DEFAULT_LAB, walk: 3.25, run: 5.5, turn: 1.17 }
const gravity = 26,
  fallGravity = 32
const speedFor = (height: number) => Math.sqrt(2 * gravity * height)
const jumpPower = speedFor(1.3),
  secondPower = speedFor(1.4),
  springPower = speedFor(2.86)
const dashTime = 0.23,
  dashCurve = (t: number) => 2 * t * (1.4 - 0.4 * t)
export const flowMoves = {
  wall: ['踏壁纵云', '磁靴攀升'],
  flip: ['燕返', '脉冲空翻'],
  water: ['踏浪跃', '涡轮出水'],
} as const
export const streetMoves = {
  lantern: ['踏灯摘月', '磁灯弹射'],
  traverse: ['飞檐走壁', '磁靴横行'],
  rebound: ['回身蹬壁', '侧向反推'],
} as const
const trickNames = {
  ...streetMoves,
  ...flowMoves,
  spin: ['凌空回身', '轴旋跃迁'],
  glide: ['云中飘', '矢量推进'],
  rail: ['踏索', '磁轨滑行'],
  skim: ['水上漂', '喷射掠水'],
  roof: ['借檐', '斜面增压'],
} as const
export type MotionTrick = keyof typeof trickNames
type Flow = keyof typeof flowMoves | 'lantern' | 'rebound' | 'vault'
const flowTime = 0.48,
  flipWindow = dashTime + 0.15
const sole = 0.12,
  radius = 0.24,
  epsilon = 0.00001,
  stepHeight = 0.33
type Control = {
  direction: Vector3
  run: boolean
  jump: boolean
  dash: boolean
  dive: boolean
  future: boolean
  facing?: number
  skill?: boolean
}
type Cue = 'jump' | 'double' | 'land' | 'dash' | 'spring' | 'dive' | 'slam' | 'airSwap'
function over(x: number, z: number, b: Site, edge = sole) {
  return abs(x - b.x) <= b.w * 0.5 + edge && abs(z - b.z) <= b.d * 0.5 + edge
}
function pitched(b: Site | null) {
  return b?.kind === 'house' || b?.kind === 'tower'
}
function solidSides(s: Site) {
  return pitched(s) || s.kind === 'wall' || s.kind === 'stall' || s.kind === 'crate'
}

export class CityRunner {
  readonly position = new Vector3()
  readonly gait = new Locomotion()
  grounded = true
  surface: Site | null = null
  diving = false
  vy = 0
  dash = -1
  roll = -1
  cooldown = 0
  airtime = 0
  poseSpeed = 0
  ability = ''
  move: MotionTrick | '' = ''
  onEvent: (kind: Cue, block: Site | null) => void = () => {}
  onTrick: (name: string, started?: MotionTrick) => void = () => {}
  // These weights run on simulation time so pause and camera changes are pose preserving.
  skimWeight = 0
  grindWeight = 0
  floatWeight = 0
  bank = 0
  spin = 0
  skimming = false
  grinding = false
  gliding = false
  flow: Flow | '' = ''
  private flowAge = 0
  private vaulted = false
  private flowName = ''
  traverse = false
  traverseWeight = 0
  wallSide = 1
  wallTime = 0
  private wallGrace = 0
  private normal = new Vector3()
  private along = new Vector3()
  private wallUsed = false
  private lampUsed = false
  get lamp() {
    return this.lampUsed ? undefined : findLantern(this)
  }
  private flipUsed = false
  private flipLeft = 0
  private wallFacing = 0
  private lead = 1
  private springPlate: Site | null = null
  private landing = 0
  private diveTime = 0
  private compression = 0
  private sinceLift = 0
  private swapped = false
  private doubled = false
  private coyote = 0
  private pendingJump = 0
  private pendingDash = 0
  private origin: Site | null = null
  private future = false
  private fuel = 1
  private spinLeft = 0
  private readonly blocks: Site[]
  private readonly velocity = new Vector3()
  private readonly dashDir = new Vector3()
  private readonly target = new Vector3()
  private readonly movement = new Vector3()

  constructor(sites: Site[]) {
    this.blocks = sites
  }

  reset(x: number, z: number, future: boolean) {
    this.surface = this.support(x, z, Infinity)
    this.position.set(x, this.surface ? top(this.surface, x, z) : 0, z)
    this.velocity.set(0, 0, 0)
    this.gait.reset(PI)
    this.future = future
    this.grounded = true
    this.origin = this.springPlate = null
    this.lead = 1
    this.swapped = this.doubled = this.diving = false
    this.airtime = this.sinceLift = this.coyote = this.landing = this.compression = 0
    this.vy = this.cooldown = this.pendingJump = this.pendingDash = this.poseSpeed = this.diveTime = 0
    this.dash = this.roll = -1
    this.spin = this.spinLeft = this.skimWeight = this.grindWeight = this.floatWeight = this.bank = 0
    this.skimming = this.grinding = this.gliding = false
    this.fuel = 1
    this.ability = ''
    this.move = ''
    this.endFlight()
  }
  turnAround() {
    this.dashDir.negate()
    this.velocity.negate()
    this.gait.angle += PI
    for (const foot of this.gait.feet) foot.planted = false
  }

  // A site may have several different top heights along a single stride.
  private support(x: number, z: number, ceiling: number, previous?: number) {
    let best: Site | null = null,
      height = -Infinity
    for (const s of this.blocks) {
      if (!over(x, z, s, solidSides(s) ? radius : sole)) continue
      const h = top(s, x, z)
      if (h <= height) continue
      // Catch a rising slope moving up through the soles, including lateral dashes.
      if (h > ceiling + epsilon && (previous === undefined || top(s, x, previous) > ceiling + epsilon))
        continue
      best = s
      height = h
    }
    return best
  }
  get shadowHeight() {
    const { x, y, z } = this.position
    const s = this.grounded ? this.surface : this.support(x, z, y)
    return s ? top(s, x, z) : 0
  }
  get drive() {
    return this.doubled ? this.lead * (2 * smoothstep(this.sinceLift, 0, 0.165) - 1) : this.lead
  }
  get plunge() {
    return smoothstep(this.diveTime, 0, 0.072)
  }
  get squash() {
    return (
      this.compression * smoothstep(this.landing, 0, 0.052) * (1 - smoothstep(this.landing, 0.052, 0.235))
    )
  }
  get flowWeight() {
    return this.flow ? smoothstep(this.flowAge, 0, 0.09) * (1 - smoothstep(this.flowAge, 0.3, flowTime)) : 0
  }
  get flipTurn() {
    return this.flow === 'flip' ? smoothstep(this.flowAge, 0, flowTime) : 0
  }
  private endFlight() {
    this.flow = ''
    this.spin = this.spinLeft = 0
    this.flowAge = this.flipLeft = 0
    this.wallGrace = this.wallTime = this.traverseWeight = 0
    this.traverse = false
    this.lampUsed = this.wallUsed = this.flipUsed = this.vaulted = false
  }

  private beginFlow(type: Flow, height: number) {
    this.flowAge = this.flipLeft = 0
    this.flow = type
    this.flowName = type === 'vault' ? '' : trickNames[type][+this.future]
    this.vy = this.poseSpeed = speedFor(height)
  }

  // A third press into the face of a building buys one more step. Test the
  // actual side of the solid, never a roof's overhang, rail, or hidden gate.
  private wallStep(direction: Vector3) {
    if (this.wallUsed || !this.doubled || this.position.y < 0.22) return false
    const p = this.position
    for (const b of this.blocks) {
      if (!pitched(b) && b.kind !== 'wall') continue
      const dx = p.x - b.x,
        dz = p.z - b.z
      const x = abs(dx) - b.w * 0.5 - radius,
        z = abs(dz) - b.d * 0.5 - radius
      const nx = abs(x) < 0.13 && z <= 0 ? Math.sign(dx) : 0
      const nz = abs(z) < 0.13 && x <= 0 ? Math.sign(dz) : 0
      if (nx * direction.x + nz * direction.z > -0.4) continue
      const gap = top(b, p.x, p.z) - p.y
      if (gap < 0.04) continue
      this.wallUsed = true
      this.dash = -1
      this.wallFacing = Math.atan2(-nx, -nz)
      // The foot pushes away from the wall briefly. Continuing to press into
      // the facade steers over the lip as the leading knee clears the roof.
      this.velocity.set(nx * 3.4, 0, nz * 3.4)
      this.lift('double', b)
      this.beginFlow('wall', clamp(gap + 1.14, 1.66, 2.86))
      return true
    }
    return false
  }

  get canVault() {
    return !this.grounded && !this.diving && !this.vaulted && this.dash < 0 && this.vy <= 1.2
  }
  vault(tech: boolean) {
    this.vaulted = true
    this.lift('double', null)
    this.beginFlow('vault', tech ? 2.2 : 2.5)
    this.cooldown = 0
  }

  private legLead() {
    this.lead = this.gait.feet[0].z > this.gait.feet[1].z ? -1 : 1
  }
  private lift(kind: 'jump' | 'double' | 'spring', b: Site | null) {
    if (this.grounded || this.coyote > 0) this.legLead()
    else if (kind === 'double') this.lead *= -1
    this.grounded = this.diving = false
    this.coyote = this.pendingJump = this.sinceLift = this.compression = 0
    this.vy = kind === 'spring' ? springPower : kind === 'double' ? secondPower : jumpPower
    if (kind !== 'double') {
      this.poseSpeed = this.vy
      this.origin = b
      // Jump from an architectural edge at speed to trigger a spin. The
      // character model turns around its centre; aiming and velocity do not.
      if ((pitched(b) || b?.kind === 'rail' || b?.kind === 'wall') && this.velocity.length() > 3.5)
        this.spinLeft = 0.43
    }
    this.surface = null
    this.doubled = kind === 'double'
    this.onEvent(kind, b)
  }
  private touch(b: Site | null) {
    const p = this.position,
      slam = this.diving
    this.compression = slam ? 1 : smoothstep(-this.vy, 1.8, 11) * 0.7
    p.y = b ? top(b, p.x, p.z) : 0
    this.surface = b
    this.swapped = this.doubled = this.diving = this.gliding = false
    this.grounded = true
    this.endFlight()
    this.vy = this.poseSpeed = this.diveTime = this.coyote = this.landing = this.airtime = 0
    this.fuel = 1
    if (b && b !== this.origin && b.kind !== 'arena' && b.kind !== 'bridge') this.cooldown = 0
    this.origin = null
    const boost = b?.kind === 'spring' && this.springPlate !== b
    if (slam || !boost) this.onEvent(slam ? 'slam' : 'land', b)
    if (boost) {
      this.springPlate = b
      this.lift('spring', b)
    }
  }

  private slide = (delta: Vector3) => {
    const p = this.position
    let x = clamp(p.x + delta.x, -extent + 0.35, extent - 0.35),
      z = clamp(p.z + delta.z, -extent + 0.35, extent - 0.35)
    // The tunnel is open at both ends. Its side panels cannot trap someone
    // running through the southern district outside the passage.
    if (p.z > 30 && p.z < 44) {
      if (abs(p.x) <= 2.6) x = clamp(x, -2.6, 2.6)
      else x = p.x < 0 ? min(-3.96, x) : max(3.96, x)
    }
    if (abs(x) > 2.6 && abs(x) < 3.96) {
      if (p.z <= 30) z = min(z, 30)
      if (p.z >= 44) z = max(z, 44)
    }
    const floor = p.y + (this.grounded ? stepHeight : 0)
    for (const b of this.blocks) {
      if (!solidSides(b) || floor >= top(b, x, z) - epsilon) continue
      const a = b.w * 0.5 + radius,
        c = b.d * 0.5 + radius
      if (abs(p.z - b.z) < c - epsilon) {
        if (p.x <= b.x - a + epsilon) x = min(x, b.x - a)
        if (p.x >= b.x + a - epsilon) x = max(x, b.x + a)
      }
      if (abs(x - b.x) < a - epsilon) {
        if (p.z <= b.z - c + epsilon) z = min(z, b.z - c)
        if (p.z >= b.z + c - epsilon) z = max(z, b.z + c)
      }
    }
    if (abs(p.x + delta.x - x) > epsilon) this.velocity.x = 0
    if (abs(p.z + delta.z - z) > epsilon) this.velocity.z = 0
    delta.set(x - p.x, 0, z - p.z)
    p.x = x
    p.z = z
    return delta
  }

  private aimLanding() {
    const p = this.position,
      v = this.velocity
    let dx = 0,
      dz = 0,
      closest = 0.16
    const time = (h: number) =>
      (this.vy + Math.sqrt(this.vy * this.vy + 2 * fallGravity * max(0, p.y - h))) / fallGravity
    for (const b of this.blocks) {
      if (b === this.origin || b.h > p.y || b.kind === 'bridge' || b.kind === 'arena') continue
      if (!over(p.x, p.z, b, closest * 10 + 0.34)) continue
      // Approximate interception, then refine at predicted Z on pitched roofs.
      const t = time(top(b, p.x, p.z + v.z * time(top(b, p.x, p.z))))
      if (t > closest || t < 0.001) continue
      const x = p.x + v.x * t,
        z = p.z + v.z * t
      const ex = clamp(x, b.x - b.w * 0.5 + 0.06, b.x + b.w * 0.5 - 0.06) - x
      const ez = clamp(z, b.z - b.d * 0.5 + 0.06, b.z + b.d * 0.5 - 0.06) - z
      const gap = Math.hypot(ex, ez)
      if (gap > 0.34 || ex * v.x + ez * v.z < -0.08) continue
      const factor = min(1 / t, 2.2 / max(0.001, gap))
      dx = ex * factor
      dz = ez * factor
      closest = t
    }
    this.movement.x += dx
    this.movement.z += dz
  }

  // Diagonal pressure against a real facade gives a short horizontal run.
  // One time budget per jump prevents indefinite hanging or swap refills.
  private wallRun(dt: number, input: Control) {
    this.traverse = false
    this.wallGrace = Math.max(0, this.wallGrace - dt)
    if (
      this.grounded ||
      this.diving ||
      this.flow ||
      this.spinLeft > 0 ||
      this.dash >= 0 ||
      !input.run ||
      this.wallTime > 0.55 ||
      this.sinceLift < 0.085 ||
      this.position.y < 0.4
    )
      return
    const p = this.position,
      dir = input.direction
    if (abs(dir.x) < 0.35 || abs(dir.z) < 0.35) return
    for (const b of this.blocks) {
      if (!pitched(b) && b.kind !== 'wall') continue
      const dx = p.x - b.x,
        dz = p.z - b.z
      const x = abs(dx) - b.w * 0.5 - radius,
        z = abs(dz) - b.d * 0.5 - radius
      if (abs(x) < 0.08 && z < -0.15) this.normal.set(Math.sign(dx), 0, 0)
      else if (abs(z) < 0.08 && x < -0.15) this.normal.set(0, 0, Math.sign(dz))
      else continue
      if (dir.dot(this.normal) > -0.35 || top(b, p.x, p.z) - p.y < 0.2) continue
      this.along.copy(dir).addScaledVector(this.normal, -dir.dot(this.normal)).normalize()
      this.wallSide = this.normal.x * this.along.z - this.normal.z * this.along.x
      this.traverse = true
      this.wallGrace = 0.12
      this.wallTime += dt
      return
    }
  }

  private travel(dt: number, input: Control) {
    const p = this.position,
      s = this.surface,
      tech = this.future
    const { x, z } = input.direction
    const moving = x * x + z * z > 0.01
    const running = moving && input.run && this.grounded
    this.skimming = running && !s && p.z >= 10 && p.z <= 15
    this.grinding = this.grounded && s?.kind === 'rail' && abs(x) > 0.3
    const onRoof = running && pitched(s)
    const grade = onRoof && s ? (clamp((p.z - s.z) * 5, -1, 1) * s.rise * 2) / s.d : 0
    // Holding K past the apex gives one shared airtime reserve. Alternating
    // characters changes the thrust curve but never refills it mid-flight.
    this.wallRun(dt, input)
    this.traverseWeight = damp(this.traverseWeight, Number(this.traverse), 21, dt)
    this.gliding =
      !this.traverse && !this.grounded && !!input.skill && !this.diving && this.vy <= 0 && this.fuel > 0
    if (this.gliding) this.fuel = max(0, this.fuel - dt / (tech ? 0.44 : 0.92))
    let speed = input.run ? lab.run : lab.walk
    if (this.grinding) speed = tech ? 8.9 : 8
    else if (this.skimming) speed = tech ? 7.9 : 6.6
    else if (this.gliding) speed = tech ? 9.1 : 6.2
    else if (onRoof) speed += 0.5 + max(0, grade * z) * 3.6
    if (this.flow === 'water' || this.flow === 'flip') {
      // Leave directional steering live through the impulse and its recovery.
      speed = lerp(speed, tech ? 10.2 : 8.1, 1 - smoothstep(this.flowAge, 0.21, flowTime))
    }
    if (this.diving) speed *= 0.43
    this.target.copy(input.direction).setY(0).clampLength(0, 1).multiplyScalar(speed)
    if (this.grinding && s) this.target.set(Math.sign(x) * speed, 0, clamp((s.z - p.z) * 18, -2.4, 2.4))
    const idle = this.target.lengthSq() < 0.0001
    const pivoting = this.grounded && input.facing !== undefined && this.dash < 0
    const reverse = pivoting && this.velocity.dot(this.target) < 0
    const rate = this.diving ? 28 : this.grounded ? (idle ? 38 : reverse ? 92 : 48) : idle ? 9 : 25
    if (this.grinding) this.velocity.z = this.target.z
    this.velocity.add(this.movement.subVectors(this.target, this.velocity).clampLength(0, rate * dt))
    if (this.traverse) this.velocity.copy(this.along).multiplyScalar(tech ? 7.5 : 6.8)
    if (this.flow === 'rebound' && this.flowAge < 0.16)
      this.velocity.copy(this.along).multiplyScalar(2.8).addScaledVector(this.normal, 7.2)
    let facing = input.facing
    if (this.flow === 'wall' && this.flowAge < 0.24) facing ??= this.wallFacing
    if (this.dash >= 0) {
      const old = this.dash
      this.dash = min(1, this.dash + dt / dashTime)
      this.movement.copy(this.dashDir).multiplyScalar((dashCurve(this.dash) - dashCurve(old)) / dt)
      facing = Math.atan2(this.dashDir.x, this.dashDir.z)
    } else {
      this.movement.copy(this.velocity)
      if (!this.grounded && this.vy < 0 && !this.diving && !idle) this.aimLanding()
    }
    const pace = this.movement.length()
    this.gait.advance(
      p,
      this.movement.normalize(),
      input.run ? 'run' : 'walk',
      dt,
      lab,
      this.slide,
      facing,
      pace,
      pivoting ? 42 : 26,
    )
    const sliding = this.gait.speed > 1.1
    this.skimming &&= sliding
    this.grinding &&= sliding
    let move: MotionTrick | '' = ''
    if (this.flow) move = this.flow === 'vault' ? '' : this.flow
    else if (this.traverse) move = 'traverse'
    else if (this.spinLeft > 0) move = 'spin'
    else if (this.gliding) move = 'glide'
    else if (this.grinding) move = 'rail'
    else if (this.skimming) move = 'skim'
    else if (onRoof && sliding) move = 'roof'
    // Switching heroes can change a move's display name mid-animation.
    // Both names are discoverable, but the combo counts only its onset.
    const started = this.move !== move
    this.move = move
    const trick = this.flow ? this.flowName : move ? trickNames[move][+tech] : ''
    if (trick !== this.ability) {
      this.ability = trick
      if (move) this.onTrick(trick, started ? move : undefined)
    }
    this.spinLeft = max(0, this.spinLeft - dt)
    this.spin = this.spinLeft ? smoothstep(0.43 - this.spinLeft, 0, 0.43) : 0
    this.skimWeight = damp(this.skimWeight, Number(this.skimming), 20, dt)
    this.grindWeight = damp(this.grindWeight, Number(this.grinding), 20, dt)
    this.floatWeight = damp(this.floatWeight, Number(this.gliding), 16, dt)
    this.bank = damp(this.bank, grade * cos(this.gait.angle), 16, dt)
  }

  private advance(dt: number, input: Control) {
    const p = this.position
    this.landing += dt
    this.sinceLift += dt
    if (this.flow && (this.flowAge += dt) >= flowTime) this.flow = ''
    this.flipLeft = max(0, this.flipLeft - dt)
    this.cooldown = max(0, this.cooldown - dt)
    if (this.dash >= 1) this.dash = -1
    if (this.pendingDash > 0 && this.cooldown === 0 && !this.diving) {
      this.dashDir.copy(input.direction).setY(0)
      if (this.dashDir.lengthSq() < 0.001) this.dashDir.set(sin(this.gait.angle), 0, cos(this.gait.angle))
      else this.dashDir.normalize()
      this.wallGrace = 0
      this.pendingDash = this.dash = 0
      // Keep displacement and dodge frames shared. Only the recovery extends
      // past the impulse, and leaving the ground immediately yields to flight.
      if (this.future && this.grounded && this.surface?.kind !== 'rail' && !this.skimming) this.roll = 0
      if (!this.grounded && !this.flipUsed) this.flipLeft = flipWindow
      this.cooldown = 0.72
      this.onEvent('dash', this.surface)
    }
    if (this.pendingJump > 0 && !this.diving) {
      if (this.grounded || this.coyote > 0) {
        const skim = this.grounded && this.skimming && input.run
        this.lift('jump', this.surface ?? this.origin)
        if (skim) this.beginFlow('water', this.future ? 1.62 : 2.05)
      } else if (this.wallGrace > 0 && !this.wallUsed && this.dash < 0 && !this.diving) {
        this.wallUsed = true
        this.lift('double', null)
        this.beginFlow('rebound', this.future ? 2.1 : 2.28)
        this.cooldown = 0
      } else if (this.lamp) {
        this.lampUsed = true
        this.lift('double', null)
        this.beginFlow('lantern', 3.52)
        this.cooldown = 0
      } else if (this.sinceLift > 0.095 && !this.wallStep(input.direction)) {
        if (this.flipLeft > 0 && this.flipLeft < flipWindow) {
          this.flipUsed = true
          this.lift('double', null)
          this.beginFlow('flip', this.future ? 1.53 : 1.71)
        } else if (!this.doubled && (this.vy >= 0 || p.y - this.shadowHeight > -0.07 * this.vy + 0.055)) {
          this.lift('double', null)
        }
      }
    }
    this.pendingJump = max(0, this.pendingJump - dt)
    this.pendingDash = max(0, this.pendingDash - dt)
    this.coyote = max(0, this.coyote - dt)
    const previous = p.z
    this.travel(dt, input)
    if (this.springPlate && !over(p.x, p.z, this.springPlate)) this.springPlate = null
    if (this.grounded) {
      const s = this.support(p.x, p.z, p.y + stepHeight)
      const h = s ? top(s, p.x, p.z) : 0
      if (s?.kind === 'spring' && s !== this.springPlate && h >= p.y - epsilon) this.touch(s)
      else if (abs(h - p.y) <= stepHeight) {
        this.surface = s
        this.fuel = 1
        p.y = h
        return
      } else {
        this.coyote = 0.1
        this.origin = this.surface
        this.surface = null
        this.grounded = false
        this.legLead()
      }
    }
    this.gait.struck = false
    this.airtime += dt
    let velocity = this.vy - (this.vy > 0 ? gravity : fallGravity) * dt
    if (this.traverse) velocity = max(-0.72, min(2.8, this.vy) - dt * 4.6)
    if (this.gliding) {
      const limit = this.future ? -0.35 : -1.65
      velocity = this.vy < limit ? min(limit, this.vy + 45 * dt) : max(limit, this.vy - 6 * dt)
    }
    const y = p.y + (this.vy + velocity) * 0.5 * dt
    this.vy = velocity
    if (this.diving) this.diveTime += dt
    this.poseSpeed += clamp(this.vy - this.poseSpeed, -135 * dt, 135 * dt)
    const floor = this.support(p.x, p.z, p.y, previous)
    if (y <= (floor ? top(floor, p.x, p.z) : 0)) {
      this.touch(floor)
      return
    }
    p.y = y
  }

  // While curled, hands and shoulders replace the soles as the contact
  // surface. Pitch the entire local ground plane, fading back to ankle IK.
  get rollPitch() {
    const s = this.surface
    if (!s?.rise || this.roll < 0) return 0
    const { x, z } = this.position
    const weight = smoothstep(this.roll, 0, 0.17) * (1 - smoothstep(this.roll, 0.82, 1))
    const grade = (top(s, x, z + 0.36) - top(s, x, z - 0.36)) / 0.72
    return -Math.atan(grade) * weight
  }

  // The gait solver rewrites these local ankle targets on every step.
  // Match the two feet separately where the slope changes under a stride.
  private fitSlope() {
    const s = this.surface
    if (!this.grounded || !s?.rise) return
    const { x, y, z } = this.position
    const forward = cos(this.gait.angle),
      side = -sin(this.gait.angle)
    for (const f of this.gait.feet) {
      const at = z + side * f.x + forward * f.z
      const tilt = (top(s, x, at + 0.1 * forward) - top(s, x, at - 0.1 * forward)) / 0.2
      f.y += clamp(top(s, x, at) - y, -0.125, 0.21)
      f.toe -= Math.atan(tilt)
    }
  }
  step(dt: number, input: Control) {
    if (dt <= 0) return
    if (input.future !== this.future) {
      this.future = input.future
      if (!this.grounded && !this.swapped) {
        this.swapped = true
        this.cooldown = 0
        this.onEvent('airSwap', null)
      }
    }
    if (input.jump) this.pendingJump = 0.13
    if (input.dash) this.pendingDash = 0.105
    if (input.dive && !this.grounded && !this.diving) {
      this.diving = true
      this.flow = ''
      this.flipLeft = 0
      this.vy = min(-11.2, this.vy)
      this.pendingJump = this.pendingDash = this.coyote = 0
      this.dash = -1
      this.onEvent('dive', null)
    }
    const count = Math.ceil(dt * 120)
    let footfall = false
    for (let i = 0; i < count; i++) {
      this.advance(dt / count, input)
      if (this.roll >= 0) {
        this.roll += dt / count / 0.37
        if (!this.future || !this.grounded || this.roll >= 1) this.roll = -1
      }
      footfall ||= this.gait.struck
    }
    this.gait.struck = footfall && this.grounded
    this.fitSlope()
  }
}

// Overlay these poses on the same equipped skeleton as v0.9. The weapon
// hand stays live for attacks. None of the rotations affect the input axes.
const euler = new Euler(0, 0, 0, 'YXZ'),
  rotation = new Quaternion()
function turn(j: Object3D, w: number, x: number, y = 0, z = 0) {
  j.quaternion.slerp(rotation.setFromEuler(euler.set(x, y, z)), w)
}
function leg(
  joints: Object3D[],
  start: number,
  w: number,
  thigh: number,
  knee: number,
  pitch: number,
  spread: number,
) {
  turn(joints[start], w, thigh, 0, spread)
  turn(joints[start + 1], w, knee)
  turn(joints[start + 2], w, pitch - thigh - knee)
}
export function cityPose(joints: Object3D[], runner: CityRunner, tech: boolean, reduced = false) {
  airPose(joints, runner, tech)
  const hips = joints[0],
    head = joints[2],
    chest = head.parent!,
    arm = joints[12],
    elbow = joints[13]
  const { skimWeight: skim, grindWeight: rail, floatWeight: air, bank, spin } = runner
  chest.rotateX(-0.36 * bank)
  head.rotateX(0.27 * bank)
  if (skim > 0.001) {
    // Light, extended steps break the surface. The courier's two feet
    // instead hang clear of the water on a continuous jet cushion.
    if (tech) {
      hips.position.y = lerp(hips.position.y, 1.14 + 0.023 * cos(runner.gait.phase), skim)
      turn(hips, skim, 0, -0.12)
      leg(joints, 3, skim, 0.23, 0.32, 0.27, -0.17)
      leg(joints, 9, skim, -0.51, 0.84, 0.19, 0.08)
    } else {
      hips.position.y += skim * (0.065 - 0.065 * cos(2 * runner.gait.phase - 1.2))
    }
    turn(chest, skim, tech ? 0.55 : 0.14, 0.19, runner.gait.turn * 0.32)
    turn(head, skim, tech ? -0.43 : -0.09)
    turn(arm, skim, tech ? 0.84 : 0.23, 0, tech ? 0.29 : 1.27)
    turn(elbow, skim, tech ? -0.47 : -0.2, 0.15)
  }
  if (rail > 0.001) {
    hips.position.x *= 1 - rail
    hips.position.y = lerp(hips.position.y, tech ? 0.85 : 0.923, rail)
    hips.position.z = lerp(hips.position.z, 0.04, rail)
    turn(hips, rail, 0, tech ? -0.56 : -0.31)
    leg(joints, 3, rail, tech ? -0.34 : -0.06, tech ? 1.06 : 0.57, 0, -0.02)
    leg(joints, 9, rail, tech ? -0.795 : -0.53, tech ? 0.94 : 0.56, 0, 0.02)
    turn(chest, rail, tech ? 0.47 : 0.21, 0.51, 0.12)
    turn(head, rail, tech ? -0.35 : -0.16)
    turn(arm, rail, 0.16, 0.1, tech ? 1.14 : 1.53)
    turn(elbow, rail, -0.23, 0.15)
  }
  if (air > 0.001) {
    turn(chest, air, tech ? 0.67 : 0.08, 0.13, runner.gait.turn * 0.33)
    turn(head, air, tech ? -0.46 : -0.04)
    turn(arm, air, tech ? 0.69 : -0.12, -0.21, tech ? 0.37 : 1.68)
    turn(elbow, air, tech ? -0.41 : -0.14)
    leg(joints, 3, air, tech ? 0.38 : 0.22, tech ? 0.54 : 0.24, tech ? 0.68 : 0.88, -0.14)
    leg(joints, 9, air, tech ? 0.18 : -1.21, tech ? 0.45 : 1.54, tech ? 0.61 : 0.54, 0.17)
  }
  if (spin > 0 && !reduced) {
    const arc = sin(PI * spin)
    hips.rotateY((tech ? -2 : 2) * PI * spin)
    hips.rotateZ(arc * (tech ? 0.78 : -0.27))
    turn(arm, arc, 0.03, 0, tech ? 0.26 : 1.45)
    turn(elbow, arc, tech ? -1.42 : -0.14)
    if (tech) {
      leg(joints, 3, arc, -1.15, 1.81, 0.35, -0.1)
      leg(joints, 9, arc, -0.7, 1.47, 0.23, 0.15)
    }
  }
  const brace = runner.traverseWeight
  if (brace > 0.001) {
    // Alternate the contact foot against the wall and bank the shoulders
    // out towards open space. Left and right walls mirror the same pose.
    const side = runner.wallSide,
      beat = sin(runner.wallTime * 21)
    turn(hips, brace, 0.04, -0.16 * side, side * (tech ? 0.51 : 0.69))
    turn(chest, brace, tech ? 0.48 : 0.26, side * 0.32, -side * 0.11)
    turn(head, brace, tech ? -0.42 : -0.22, -side * 0.17, -side * 0.24)
    leg(joints, 3, brace, -0.58 + 0.67 * beat, 1.1 - 0.54 * beat, 0.21, -0.17)
    leg(joints, 9, brace, -0.58 - 0.67 * beat, 1.1 + 0.54 * beat, 0.21, 0.17)
    turn(arm, brace, -0.45 - 0.38 * beat, 0.12, tech ? 0.58 : 1.04)
    turn(elbow, brace, -0.71)
  }
  const flow = runner.flow
  const w = runner.flowWeight
  if (w <= 0) return
  // Acrobatic actions rotate around the pelvis. Grip, heading and the
  // projected landing shadow stay independent of the body animation.
  if (flow === 'rebound') {
    const side = runner.wallSide
    turn(hips, w, 0.16, -side * 0.53, side * 0.45)
    turn(chest, w, tech ? 0.63 : 0.21, side * 0.4)
    turn(head, w, tech ? -0.58 : -0.18)
    leg(joints, 3, w, -1.5, 1.82, 0.24, -0.23)
    leg(joints, 9, w, 0.29, 0.48, 0.44, 0.24)
    turn(arm, w, -0.22, -0.45, tech ? 0.56 : 1.67)
    turn(elbow, w, tech ? -0.83 : -0.14)
  } else if (flow === 'lantern') {
    const push = smoothstep(runner.flowWeight, 0, 1)
    turn(hips, w, 0.06, tech ? -0.27 : -0.56, 0.22)
    turn(chest, w, tech ? 0.39 : 0.09, tech ? 0.25 : 0.53, -0.14)
    turn(head, w, tech ? -0.28 : -0.06)
    turn(arm, w, tech ? 0.49 : -1.63, 0.15, tech ? 0.58 : 1.51)
    turn(elbow, w, tech ? -0.96 : -0.2)
    leg(joints, 3, w, -1.4, 1.48, 0.49, -0.27)
    leg(joints, 9, w, 0.24 + 0.15 * push, 0.38, 0.63, 0.15)
  } else if (flow === 'vault') {
    // Drop the rear heel into the target and drive the opposite knee up.
    const drive = smoothstep(runner.vy, 0, 9)
    turn(hips, w, 0.14, tech ? 0.22 : -0.38, 0.12)
    turn(chest, w, tech ? 0.58 : 0.18, tech ? -0.34 : 0.5)
    turn(head, w, tech ? -0.5 : -0.12)
    turn(arm, w, tech ? 0.8 : -1.65, 0.15, tech ? 0.42 : 1.4)
    turn(elbow, w, tech ? -1.15 : -0.36)
    leg(joints, 3, w, -1.68, 1.85, 0.28, -0.18)
    leg(joints, 9, w, 0.24 * drive - 0.18, 0.35 + 0.65 * (1 - drive), 0.41, 0.16)
  } else if (flow === 'wall') {
    // Press one boot against the facade, then lead with the opposite knee.
    const push = smoothstep(runner.vy, 1, 8)
    turn(hips, w, 0, -0.36, -0.12)
    turn(chest, w, (tech ? 0.62 : 0.36) - 0.53 * push, 0.32, 0.22)
    turn(head, w, tech ? -0.47 : -0.32)
    turn(arm, w, tech ? -0.66 : -1.78, 0.24, tech ? 0.52 : 0.93)
    turn(elbow, w, tech ? -1.14 : -0.41)
    leg(joints, 3, w, 0.2 - 1.48 * push, 0.57 + 0.49 * push, 0.62 - 1.56 * push, -0.12)
    leg(joints, 9, w, -1.54 + 1.56 * push, 1.76 - 0.93 * push, 0.35, 0.19)
  } else if (flow === 'water') {
    // A long scissoring leap for the swordsman, both jets held behind
    // the hips for the courier. The free arm counterbalances the sword.
    turn(hips, w, 0, tech ? -0.05 : -0.54, -0.1)
    turn(chest, w, tech ? 0.81 : 0.2, tech ? 0.16 : 0.58)
    turn(head, w, tech ? -0.66 : -0.12)
    turn(arm, w, tech ? 0.92 : -0.48, 0.1, tech ? 0.21 : 1.94)
    turn(elbow, w, tech ? -0.39 : -0.12)
    leg(joints, 3, w, tech ? 0.47 : -1.28, tech ? 0.51 : 0.66, tech ? 0.45 : 0.12, -0.23)
    leg(joints, 9, w, tech ? 0.26 : 0.74, tech ? 0.68 : 0.32, 0.9, 0.18)
  } else {
    // Tighten the silhouette through the inverted phase. Without rotation
    // the tucked posture still distinguishes the boost in reduced motion.
    turn(hips, w, 0, 0, 0)
    turn(chest, w, tech ? 0.78 : 0.37, 0.2)
    turn(head, w, tech ? 0.12 : -0.12)
    turn(arm, w, tech ? -0.53 : 0.03, 0.08, tech ? 0.21 : 1.38)
    turn(elbow, w, tech ? -1.25 : -0.27)
    leg(joints, 3, w, -1.68, 2.02, 0.45, -0.14)
    leg(joints, 9, w, tech ? -1.46 : -0.2, tech ? 1.97 : 1.04, 0.67, 0.15)
    if (!reduced) {
      hips.rotateZ((tech ? -0.22 : -0.86) * w)
      hips.rotateX(2 * PI * runner.flipTurn)
    }
  }
}

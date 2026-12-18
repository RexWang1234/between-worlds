import { Euler, MathUtils, Object3D, Quaternion, Vector3 } from 'three/webgpu'
import { DEFAULT_LAB, Locomotion } from './locomotion.ts'
import { solid, type Block } from './run-course.ts'

const { clamp, smoothstep, lerp } = MathUtils
const { abs, sin, cos, max, min } = Math
const lab = { ...DEFAULT_LAB, walk: 3.25, run: 5.5, turn: 1.17 }
const gravity = 26,
  fallGravity = 32
const jumpSpeed = (height: number) => Math.sqrt(2 * gravity * height)
const jump = jumpSpeed(1.3),
  second = jumpSpeed(1.4),
  spring = jumpSpeed(2.86)
const dashTime = 0.23,
  dashDistance = 2
const dashCurve = (t: number) => t * (1.4 - 0.4 * t)
const sole = 0.12,
  radius = 0.24,
  epsilon = 1e-5
type Control = {
  direction: Vector3
  run: boolean
  jump: boolean
  dash: boolean
  dive: boolean
  future: boolean
  facing?: number
}
type Cue = 'jump' | 'double' | 'land' | 'dash' | 'spring' | 'dive' | 'slam' | 'airSwap'
function over(x: number, z: number, b: Block, edge = sole) {
  return abs(x - b.x) <= b.w * 0.5 + edge && abs(z - b.z) <= b.d * 0.5 + edge
}

// Ground height comes from the same rectangles that place the scenery. Broad
// platforms catch a descending foot, while crates also block horizontal travel.
export class Runner {
  readonly position = new Vector3()
  readonly gait = new Locomotion()
  grounded = true
  surface: Block | null = null
  diving = false
  vy = 0
  dash = -1
  cooldown = 0
  airtime = 0
  onEvent: (kind: Cue, block: Block | null) => void = () => {}
  private lead = 1
  private springPlate: Block | null = null
  private landing = 0
  poseSpeed = 0
  private diveTime = 0
  private compression = 0
  private sinceLift = 0
  private swapped = false
  private doubled = false
  private coyote = 0
  private pendingJump = 0
  private pendingDash = 0
  private origin: Block | null = null
  private future = false
  private readonly blocks: Block[]
  private readonly velocity = new Vector3()
  private readonly dashDir = new Vector3()
  private readonly target = new Vector3()
  private readonly movement = new Vector3()

  constructor(blocks: Block[]) {
    this.blocks = blocks
  }

  reset(x: number, z: number, future: boolean) {
    this.position.set(x, 0, z)
    this.velocity.set(0, 0, 0)
    this.gait.reset(Math.PI * 0.5)
    this.future = future
    this.grounded = true
    this.surface = this.origin = this.springPlate = null
    this.lead = 1
    this.swapped = this.doubled = this.diving = false
    this.airtime = this.sinceLift = this.coyote = this.landing = this.compression = 0
    this.vy = this.cooldown = this.pendingDash = this.pendingJump = 0
    this.poseSpeed = this.diveTime = 0
    this.dash = -1
  }

  // Footprint for contact shadow, also used to anticipate landing in the pose.
  private support(x: number, z: number, ceiling: number) {
    let best: Block | null = null
    for (const b of this.blocks) {
      if (b.h > ceiling + epsilon || (best && best.h >= b.h) || !over(x, z, b) || !solid(b, this.future)) continue
      best = b
    }
    return best
  }
  get shadowHeight() {
    if (this.grounded) return this.surface?.h ?? 0
    const { x, y, z } = this.position
    return this.support(x, z, y)?.h ?? 0
  }
  get drive() {
    return this.doubled ? this.lead * (2 * smoothstep(this.sinceLift, 0, 0.165) - 1) : this.lead
  }
  get plunge() {
    return smoothstep(this.diveTime, 0, 0.072)
  }
  get squash() {
    return this.compression * smoothstep(this.landing, 0, 0.052) * (1 - smoothstep(this.landing, 0.052, 0.235))
  }

  private lift(kind: 'jump' | 'double' | 'spring', b: Block | null) {
    if (this.grounded || this.coyote > 0) this.legLead()
    else if (kind === 'double') this.lead *= -1
    this.grounded = this.diving = false
    this.coyote = this.pendingJump = this.sinceLift = this.compression = 0
    this.vy = kind === 'spring' ? spring : kind === 'double' ? second : jump
    if (kind !== 'double') this.poseSpeed = this.vy
    this.origin = b
    this.surface = null
    this.doubled = kind === 'double'
    this.onEvent(kind, b)
  }

  private legLead() {
    // The leg driving forward at takeoff continues its arc in the air.
    this.lead = this.gait.feet[0].z > this.gait.feet[1].z ? -1 : 1
  }

  private touch(b: Block | null) {
    const slam = this.diving
    this.compression = slam ? 1 : smoothstep(-this.vy, 1.8, 11) * 0.7
    this.position.y = b?.h ?? 0
    this.surface = b
    this.swapped = this.doubled = this.diving = false
    this.grounded = true
    this.vy = this.poseSpeed = this.diveTime = this.coyote = this.landing = this.airtime = 0
    this.origin = null
    // A spring rearms when the player leaves its footprint, so a
    // stationary character cannot bounce indefinitely or farm points.
    const boost = b?.kind === 'spring' && this.springPlate !== b
    if (slam || !boost) this.onEvent(slam ? 'slam' : 'land', b)
    if (boost) {
      this.springPlate = b
      this.lift('spring', b)
    }
  }

  // Clamp only when crossing the *outside* face. A newly materialised crate
  // around the player must never trap them. Axis separation allows wall slides.
  private slide = (delta: Vector3) => {
    const p = this.position
    let x = clamp(p.x + delta.x, 0, 54),
      z = clamp(p.z + delta.z, -4, 4)
    for (const b of this.blocks) {
      if ((b.kind !== 'barrel' && b.kind !== 'crate') || !solid(b, this.future) || p.y >= b.h - epsilon) continue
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

  // Assist a near miss only if the player is heading onto a landing.
  // Project the ballistic arc to each top, then distribute the correction
  // across the last ~150 ms. Never pull back onto a ledge just left behind.
  private aimLanding() {
    const p = this.position,
      v = this.velocity
    let dx = 0,
      dz = 0,
      closest = 0.16
    for (const b of this.blocks) {
      if (!solid(b, this.future) || b === this.origin || b.h > p.y) continue
      const t = (this.vy + Math.sqrt(this.vy * this.vy + 2 * fallGravity * (p.y - b.h))) / fallGravity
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

  private advance(dt: number, input: Control) {
    const p = this.position
    this.landing += dt
    this.sinceLift += dt
    this.cooldown = max(0, this.cooldown - dt)
    if (this.dash >= 1) this.dash = -1
    if (this.pendingDash > 0 && this.cooldown === 0 && !this.diving) {
      this.dashDir.copy(input.direction).setY(0)
      if (this.dashDir.lengthSq() < 0.001) this.dashDir.set(sin(this.gait.angle), 0, cos(this.gait.angle))
      else this.dashDir.normalize()
      this.pendingDash = this.dash = 0
      this.cooldown = 0.72
      this.onEvent('dash', this.surface)
    }

    if (this.pendingJump > 0 && !this.diving) {
      if (this.grounded || this.coyote > 0) this.lift('jump', this.surface ?? this.origin)
      else if (
        !this.doubled &&
        this.sinceLift > 0.095 &&
        (this.vy >= 0 || p.y - this.shadowHeight > -0.07 * this.vy + 0.055)
      ) {
        this.lift('double', null)
      }
    }
    this.pendingJump = max(0, this.pendingJump - dt)
    this.pendingDash = max(0, this.pendingDash - dt)
    this.coyote = max(0, this.coyote - dt)

    // The real horizontal velocity drives the existing distance-based walk
    // cycle. Jump and realm changes never reset the step or world momentum.
    const limit = (input.run ? lab.run : lab.walk) * (this.diving ? 0.43 : 1)
    this.target.copy(input.direction).setY(0).clampLength(0, 1).multiplyScalar(limit)
    const idle = this.target.lengthSq() < 0.0001
    const rate = this.diving ? 28 : this.grounded ? (idle ? 38 : 48) : idle ? 9 : 25
    this.velocity.add(this.movement.subVectors(this.target, this.velocity).clampLength(0, rate * dt))
    let facing = input.facing
    if (this.dash >= 0) {
      const old = this.dash
      this.dash = min(1, this.dash + dt / dashTime)
      const dist = dashDistance * (dashCurve(this.dash) - dashCurve(old))
      this.movement.copy(this.dashDir).multiplyScalar(dist / dt)
      facing = Math.atan2(this.dashDir.x, this.dashDir.z)
    } else {
      this.movement.copy(this.velocity)
      if (!this.grounded && this.vy < 0 && !this.diving && !idle) this.aimLanding()
    }
    const speed = this.movement.length()
    this.gait.advance(p, this.movement.normalize(), input.run ? 'run' : 'walk', dt, lab, this.slide, facing, speed)

    if (this.springPlate && !over(p.x, p.z, this.springPlate)) this.springPlate = null
    if (this.grounded) {
      const top = this.support(p.x, p.z, p.y === 0 ? 0.22 : p.y)
      if (top?.kind === 'spring' && top !== this.springPlate && top.h >= p.y - epsilon) {
        this.touch(top)
      } else if (abs((top?.h ?? 0) - p.y) < epsilon) {
        this.surface = top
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
    // Sweep downward through the highest reachable top each tick. A burst
    // of speed or a dive cannot pass through a low rail between frames.
    const g = this.vy > 0 ? gravity : fallGravity
    const y = p.y + this.vy * dt - 0.5 * g * dt * dt
    this.vy -= g * dt
    // Physics reacts to a second impulse instantly. The knees still need
    // time to fold or extend, especially on a dive from a rising jump.
    if (this.diving) this.diveTime += dt
    this.poseSpeed += clamp(this.vy - this.poseSpeed, -135 * dt, 135 * dt)
    if (y <= p.y) {
      const floor = this.support(p.x, p.z, p.y)
      if (y <= (floor?.h ?? 0)) {
        this.touch(floor)
        return
      }
    }
    p.y = y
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
      this.vy = min(-11.2, this.vy)
      this.pendingJump = this.pendingDash = this.coyote = 0
      this.dash = -1
      this.onEvent('dive', null)
    }
    const count = Math.ceil(dt * 120)
    let footfall = false
    for (let n = 0; n < count; n++) {
      this.advance(dt / count, input)
      footfall ||= this.gait.struck
    }
    this.gait.struck = footfall && this.grounded
  }
}

// Pose overlays run after equip() but before the cloth solve. Keep the loaded
// stance at contact so the feet can find the next planted step without popping.
const euler = new Euler(0, 0, 0, 'YXZ')
const rotation = new Quaternion()
const hinge = new Vector3(1, 0, 0)
const ray = new Vector3(),
  aim = new Vector3()
const flex = new Quaternion(),
  pivot = new Quaternion(),
  ankle = new Quaternion()
function compress(joints: Object3D[], amount: number) {
  const drop = 0.147 * amount,
    hips = joints[0]
  hips.position.y -= drop
  for (const i of [3, 9]) {
    const thigh = joints[i],
      knee = joints[i + 1],
      foot = joints[i + 2]
    ray.copy(foot.position).applyQuaternion(knee.quaternion).add(knee.position).applyQuaternion(thigh.quaternion)
    aim.copy(ray)
    aim.y += drop
    const half = Math.acos(min(1, aim.length() / (knee.position.length() + foot.position.length())))
    pivot.setFromUnitVectors(ray.normalize(), aim.normalize())
    flex.setFromAxisAngle(hinge, knee.rotation.x * 0.5 - half)
    ankle.copy(thigh.quaternion).multiply(knee.quaternion).multiply(foot.quaternion)
    thigh.quaternion.premultiply(pivot).multiply(flex)
    knee.rotation.x = 2 * half
    foot.quaternion.copy(thigh.quaternion).multiply(knee.quaternion).invert().multiply(ankle)
  }
  joints[2].parent!.rotateX(0.22 * amount)
  joints[2].rotateX(-0.16 * amount)
}

function turn(joint: Object3D, weight: number, x: number, y = 0, z = 0) {
  joint.quaternion.slerp(rotation.setFromEuler(euler.set(x, y, z)), weight)
}

export function airPose(
  joints: Object3D[],
  runner: Pick<
    Runner,
    | 'grounded'
    | 'squash'
    | 'vy'
    | 'airtime'
    | 'drive'
    | 'poseSpeed'
    | 'position'
    | 'shadowHeight'
    | 'plunge'
    | 'dash'
    | 'gait'
  >,
  future: boolean,
) {
  if (runner.grounded) {
    if (runner.squash > 0) compress(joints, runner.squash)
    return
  }
  const hips = joints[0],
    head = joints[2],
    chest = head.parent!
  const { vy, airtime, drive: lead } = runner
  const descending = 1 - smoothstep(runner.poseSpeed, -6.5, 0.7)
  const catchStep = vy >= 0 ? 0 : 1 - smoothstep(runner.position.y - runner.shadowHeight, 0, -vy * 0.088)
  const weight = smoothstep(airtime, 0, 0.095) * (1 - catchStep)
  const plunge = runner.plunge
  const dash = runner.dash >= 0 ? sin(Math.PI * runner.dash) : 0
  const tuck = smoothstep(runner.poseSpeed, -8, 1)
  const forward = future ? 0.29 : 0.2
  const lean = forward + 0.18 * dash + 0.32 * plunge - 0.06 * descending
  hips.position.y = lerp(hips.position.y, 0.955 - 0.05 * plunge, weight)
  hips.position.z = lerp(hips.position.z, 0.06 + 0.034 * dash, weight)
  turn(hips, weight, 0, -lead * 0.14)
  turn(chest, weight * 0.78, lean, lead * 0.26, lead * 0.09 + 0.15 * runner.gait.turn)
  turn(head, weight * 0.81, -0.71 * lean + 0.1 * descending, -lead * 0.12)
  // The raised knee stays forward and unfolds for the catch. The free leg
  // trails the pelvis, with the boot pointed into the line of flight.
  for (const i of [3, 9]) {
    const side = i === 3 ? -1 : 1
    const leading = (1 + side * lead) * 0.5
    const thigh = lerp(0.18 + 0.16 * tuck - 0.32 * plunge, -0.47 - 1.04 * tuck - 0.18 * plunge, leading)
    const bend = lerp(0.44 + 0.72 * tuck + 0.26 * plunge, 0.58 + 1.12 * tuck + 0.28 * plunge, leading)
    const pitch = lerp(0.48 + 0.5 * tuck, 0.15 + 0.34 * tuck, leading)
    turn(joints[i], weight, thigh, side * 0.11, side * (0.14 + 0.1 * plunge))
    turn(joints[i + 1], weight, bend)
    turn(joints[i + 2], weight, pitch - thigh - bend)
  }
  // Leave the sword hand's procedural grip and blade orientation intact.
  // The free arm opens as balance shifts between legs, then tucks on a dive.
  turn(joints[12], weight, lead * 0.72 - 0.07 + 0.28 * descending, -0.25, (future ? 0.53 : 0.84) - 0.25 * plunge)
  turn(joints[13], weight, -0.7 - 0.38 * plunge, -0.06, -0.25)
}

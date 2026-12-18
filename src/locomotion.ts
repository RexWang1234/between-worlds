import { MathUtils, Vector3 } from 'three/webgpu'

export const DEFAULT_LAB = {
  walk: 2.65,
  run: 4.8,
  accel: 1,
  turn: 1,
  stride: 1,
  lean: 1,
  arms: 1,
  head: 1,
  cloth: 1,
  capture: 0.86,
  follow: 1,
  skeleton: false,
  colliders: false,
  contacts: false,
}
export type LabSettings = typeof DEFAULT_LAB
export type Pace = 'slow' | 'walk' | 'run'
type Slide = (delta: Vector3) => Vector3

const { sin, cos, PI, min, max, abs } = Math
const { smoothstep, lerp, damp, clamp } = MathUtils
const tau = PI * 2
const forwardHip = (run: number) => lerp(0.028, 0.092, run)
const angleDiff = (a: number, b: number) => Math.atan2(sin(a - b), cos(a - b))
const foot = (sign: number) => ({
  x: sign * 0.13,
  y: 0.102,
  z: sign * 0.117,
  toe: 0,
  contact: true,
  planted: false,
  anchor: new Vector3(),
})

// Distance drives stride phase. The loaded foot stays fixed on the deck as
// the hips pass over it. The recovery curve folds the knee behind the body.
export class Locomotion {
  // The visual pelvis travels through support independently of the
  // collision capsule. Keep the hip moving forward through the last step.
  get hipAdvance() {
    return this.moving * forwardHip(this.run) + 0.054 * this.brake
  }
  angle = -1.73
  phase = 0
  speed = 0
  moving = 0
  run = 0
  slow = 0
  launch = 0
  brake = 0
  turn = 0
  state = '待机'
  struck = false
  readonly feet = [foot(-1), foot(1)]
  private velocity = new Vector3()
  private goal = new Vector3()
  private delta = new Vector3()
  private cycle = 0
  private lead = 1
  private stopRate = 0
  private gaitLength = 1.8
  private momentum = 0
  private turning = 0

  reset(angle = -1.73) {
    Object.assign(this, new Locomotion())
    this.angle = angle
  }

  advance(
    position: Vector3,
    direction: Vector3,
    pace: Pace,
    dt: number,
    lab: LabSettings,
    slide: Slide,
    facing?: number,
    dashSpeed?: number,
    facingSpeed = 26,
  ) {
    this.struck = false
    const amount = min(1, direction.length())
    const limit = dashSpeed ?? (pace === 'slow' ? 1.3 : lab[pace])
    this.goal
      .copy(direction)
      .normalize()
      .multiplyScalar(limit * amount)
    const count = max(1, Math.ceil(dt * 100))
    const step = dt / count
    // Small substeps keep the foot contacts and collision response stable at
    // low frame rates. A tap never bypasses a barrier or jumps a whole step.
    for (let i = 0; i < count && step > 0; i++) {
      const previous = this.velocity.length()
      if (amount > 0) this.stopRate = 0
      else if (this.stopRate === 0) this.stopRate = previous / lerp(0.12, 0.22, this.run)
      const changingPace = previous > lab.walk - 0.01 && amount > 0
      let rate =
        amount === 0
          ? this.stopRate
          : changingPace
            ? max(9, (lab.run - lab.walk) / (previous > limit ? 0.16 : 0.18))
            : lab.walk / 0.12
      this.delta.subVectors(this.goal, this.velocity)
      // A change of heading should not take as long as accelerating
      // from rest. The torso still has its own angular speed limit.
      if (previous > 0.1 && this.goal.dot(this.velocity) < 0.98 * previous * limit * amount) {
        rate = max(rate, previous * 10 * lab.turn)
      }
      if (dashSpeed !== undefined) this.velocity.copy(this.goal)
      else this.velocity.add(this.delta.clampLength(0, rate * step * lab.accel))
      const moved = slide(this.delta.copy(this.velocity).multiplyScalar(step))
      const distance = moved.length()
      this.speed = distance / step
      if (this.speed < 0.018) this.speed = 0
      if (this.speed < 0.02 && previous > 0.3 && amount > 0) this.velocity.multiplyScalar(0.4)

      const moving = smoothstep(this.speed, 0.02, 1.25)
      const running = smoothstep(this.speed, lab.walk - 0.06, lab.run - 0.08)
      this.run = damp(this.run, running, 22, step)
      this.slow = damp(this.slow, 1 - smoothstep(this.speed, 1.31, lab.walk), 18, step)
      this.moving = damp(this.moving, moving, moving > this.moving ? 32 : 18, step)
      this.momentum = damp(this.momentum, this.speed, 11, step)
      this.brake = damp(this.brake, clamp((this.momentum - this.speed) * 0.65, 0, 1), 20, step)
      this.launch = damp(this.launch, clamp((this.speed - this.momentum) * 0.65, 0, 1), 20, step)
      if (facing !== undefined || this.speed > 0.07) {
        const wanted = facing ?? Math.atan2(moved.x, moved.z)
        const diff = angleDiff(wanted, this.angle)
        const cap = (facing !== undefined ? facingSpeed : 14 * lab.turn) * step
        this.angle += clamp(diff * (1 - Math.exp(-35 * step * lab.turn)), -cap, cap)
        this.turning = angleDiff(wanted, this.angle)
      } else this.turning = 0
      this.turn = damp(this.turn, clamp(this.turning, -1, 1), this.turning === 0 ? 14 : 22, step)

      this.gaitLength = lerp(lerp(1.8, 1.28, this.slow), 2.93, this.run) * lab.stride
      const old = this.cycle
      this.cycle = (old + distance / this.gaitLength) % 1
      this.phase = tau * this.cycle
      const hit = Math.floor(old * 2) !== Math.floor(this.cycle * 2)
      if (hit && this.speed > 0.45) this.struck = true
      this.solveFeet(position)
    }
    this.state =
      this.brake > 0.24 && this.speed < lab.walk * 0.8
        ? '急停'
        : this.speed < 0.08
          ? '待机'
          : this.launch > 0.33 && this.speed < lab.walk
            ? '起步'
            : abs(this.turn) > 0.32
              ? '转身'
              : this.run > 0.5
                ? '奔跑'
                : this.slow > 0.5
                  ? '缓步'
                  : '行走'
  }

  private solveFeet(position: Vector3) {
    const { moving, run, angle } = this
    // Settle onto whichever foot was already leading when speed fell.
    // Do not exchange the feet just to return to a fixed idle pose.
    if (moving > 0.9) this.lead = this.feet[1].z >= this.feet[0].z ? 1 : -1
    const support = lerp(0.49, 0.268, run)
    const c = cos(angle),
      s = sin(angle)
    for (const [i, f] of this.feet.entries()) {
      const sign = i === 0 ? -1 : 1
      const u = (this.cycle + (i === 0 ? 0.5 : 0)) % 1
      const stance = u < support
      const swing = clamp((u - support) / (1 - support), 0, 1)
      const distance = this.gaitLength * support
      const heel = lerp(0.18, 0.09, run)
      const toeOff = lerp(0.54, 1.012, run)
      // Heel strike, mid-stance, toe-off, then a short high recovery.
      const t = u / support
      const pitch = stance
        ? -heel * (1 - smoothstep(t, 0, 0.32)) + toeOff * smoothstep(t, 0.56 - 0.092 * run, 1)
        : toeOff +
          run * 0.18 * sin(PI * min(1, swing * 2)) -
          (toeOff + heel) * smoothstep(swing, 0.23 + 0.3 * run, 0.92)
      // Fold the ankle under the rising knee until the opposite toe
      // leaves the deck. Only then open the lower leg for the next catch.
      const drive = run * smoothstep(swing, 0.36, 0.64) * (1 - smoothstep(swing, 0.67, 0.88))
      const lift =
        sin(PI * swing) ** 1.32 * (0.081 + 0.265 * run) * (1 + (0.42 - 0.22 * run) * cos(PI * swing)) +
        0.071 * drive
      const x = sign * lerp(0.13, 0.084 - 0.022 * run, moving)
      // Land close to the hips, then spend more of the stride behind
      // them. Keep this offset constant during stance so the foot sticks.
      const landing = lerp(0.425, 0.185, run)
      const arc = -0.5 * (1 + cos(PI * swing)) - (0.102 + run * 0.158) * sin(tau * swing)
      let z = forwardHip(run) + distance * (landing + (stance ? -t : arc)) - 0.136 * drive
      // A planted ankle advances around the pivot at heel or toe. Release
      // the anchor during sharp changes of bearing to prevent crossed legs.
      if (stance && moving > 0.83 && abs(this.turn) < 0.17) {
        if (!f.planted) {
          f.anchor.set(position.x + c * x + s * z, 0, position.z - s * x + c * z)
          f.planted = true
        }
        const dx = f.anchor.x - position.x,
          dz = f.anchor.z - position.z
        z = clamp(dx * s + dz * c, z - 0.038, z + 0.038)
        f.x = clamp(dx * c - dz * s, x - 0.03, x + 0.03)
      } else {
        f.planted = false
        f.x = x
      }
      const toe = pitch * moving,
        tip = toe > 0 ? 0.194 : -0.084
      f.z = lerp(sign * this.lead * 0.117, z, moving) + 0.102 * sin(toe) + tip * (1 - cos(toe))
      f.toe = toe
      f.y = 0.102 * cos(toe) + tip * sin(toe) + moving * lift
      f.contact = moving < 0.06 || stance || lift * moving < 0.008
    }
  }
}

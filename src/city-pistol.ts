import { Box3, MathUtils, Ray, Vector3 } from 'three/webgpu'
import { sites } from './city-map.ts'
import type { Court, Skirmish } from './run-combat.ts'

const { abs, atan2, sin, cos, hypot, max, min } = Math
const cover = sites
  .filter((s) => ['house', 'tower', 'wall', 'stall', 'crate'].includes(s.kind))
  .map(
    (s) =>
      new Box3(new Vector3(s.x - s.w / 2, 0, s.z - s.d / 2), new Vector3(s.x + s.w / 2, s.h, s.z + s.d / 2)),
  )
// Pulse fire and skills use the same set of solid facades.
const obstacle = new Vector3()
export function clearPath(ray: Ray, distance: number) {
  for (const b of cover) {
    if (ray.intersectBox(b, obstacle)) distance = min(distance, obstacle.distanceTo(ray.origin))
  }
  return distance
}
const reach = 9
type Enemy = Skirmish['foes'][number]
const turn = (a: number, b: number) => abs(atan2(sin(a - b), cos(a - b)))

// All times live in the fixed-step simulation. Renderers only consume snapshots.
export class CityPistol {
  age = Infinity
  aim = 0
  pitch = 0
  heading = 0
  serial = 0
  readonly end = new Vector3()
  boosted = false
  private ray = new Ray()
  private point = new Vector3()
  private raising = -1
  private manual: number | undefined

  get aiming() {
    return this.raising >= 0
  }
  reset() {
    this.age = Infinity
    this.aim = this.pitch = 0
    this.cancel()
  }
  private cancel() {
    this.raising = -1
    this.manual = undefined
  }
  tick(dt: number) {
    this.age += dt
    this.aim =
      this.raising >= 0 ? min(1, this.aim + dt / 0.075) : 1 - MathUtils.smoothstep(this.age, 0.19, 0.43)
  }
  // An explicit heading owns the forward cone. With no stick/key input a
  // close threat can be acquired behind the player. One target takes damage per shot.
  aimAt(
    dt: number,
    request: boolean,
    p: Vector3,
    angle: number,
    steer: number | undefined,
    enemies: Enemy[],
    court: Court | undefined,
    boosted: boolean,
  ) {
    if (this.raising < 0) {
      if (!request) return
      this.raising = 0
    }
    this.raising += dt
    if (steer !== undefined) this.manual = steer
    const forward = this.manual ?? angle
    this.heading = forward
    this.pitch = 0
    const { origin, direction } = this.ray
    origin.copy(p).y += 1.48
    let target: Enemy | undefined,
      best = Infinity
    if (court)
      for (const f of enemies) {
        if (f.court !== court || f.hp <= 0 || f.phase === 'spawn') continue
        const x = f.position.x - p.x,
          z = f.position.z - p.z,
          d = hypot(x, z)
        if (d > reach || abs(f.position.y - p.y) > 1.65) continue
        const yaw = d < 0.04 ? forward : atan2(x, z)
        const error = turn(yaw, forward)
        if (this.manual !== undefined && error > (boosted ? 0.62 : 0.44) + 0.18 / max(0.6, d)) continue
        const high = f.velocity.y !== 0 && f.position.y > (f.court?.h ?? p.y) + 0.08
        const score =
          d + error * (this.manual !== undefined ? 4 : 0.88) - (high ? (f.kind === 'boss' ? 4 : 2.2) : 0)
        if (score >= best) continue
        this.point.copy(f.position).y += f.kind === 'boss' ? 1.45 : 0.98
        direction.subVectors(this.point, origin)
        const length = direction.length()
        const pitch = MathUtils.clamp(atan2(direction.y, max(1.8, d)), -0.5, 0.48)
        direction.normalize()
        if (clearPath(this.ray, length) < length - 0.02) continue
        best = score
        target = f
        this.heading = yaw
        this.pitch = pitch
      }
    // A tap commits one shot. A held trigger cycles without lowering the wrists.
    if (this.raising < 0.075 - 1e-6 || this.age < 0.225 - 1e-6) return
    if (turn(angle, this.heading) > 0.39 && this.raising < 0.16) return
    this.boosted = boosted
    this.cancel()
    this.serial++
    this.age = 0
    this.aim = 1
    if (target) {
      this.end.copy(target.position).y += target.kind === 'boss' ? 1.45 : 0.98
    } else {
      direction.set(sin(forward), 0, cos(forward))
      this.ray.at(clearPath(this.ray, reach), this.end)
    }
    return target
  }
}

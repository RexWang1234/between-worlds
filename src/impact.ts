import * as T from 'three/webgpu'
import type { Combat } from './combat'

const forward = new T.Vector3(0, 0, 1)
const { sin, cos, PI } = Math

// Narrow, tapered traces. Both effects use actual world-space positions, so
// clipping a dash against the railing shortens the streaks with the movement.
export function accents(scene: T.Scene) {
  const shard = new T.OctahedronGeometry(1)
  const values = { transparent: true, depthWrite: false, blending: T.AdditiveBlending }
  const sparks = new T.InstancedMesh(shard, new T.MeshBasicMaterial(values), 19)
  const wake = new T.InstancedMesh(shard, new T.MeshBasicMaterial(values), 7)
  sparks.frustumCulled = wake.frustumCulled = false
  scene.add(sparks, wake)
  const pin = new T.Object3D()
  const offset = new T.Vector3(),
    side = new T.Vector3()
  const tint = new T.Color()
  for (let i = 0; i < sparks.count; i++) sparks.setColorAt(i, tint.set(i % 3 ? 0xffe6aa : 0xffffff))
  for (let i = 0; i < wake.count; i++) wake.setColorAt(i, tint.set(i % 2 ? 0xfffffb : 0x8ccfd9))

  return (combat: Combat, player: T.Vector3, night: boolean, reduced: boolean) => {
    const { impact, pose, dashStart } = combat
    const hurt = impact.kind === 'hurt'
    const dodge = impact.kind === 'evade'
    const age = impact.age
    sparks.visible = age < 0.36 && !reduced
    if (sparks.visible) {
      sparks.material.color.set(
        hurt ? 0xff462d : dodge ? 0x96fff1 : combat.relay > 0.45 ? 0xffb6e2 : night ? 0x77efff : 0xffd678,
      )
      sparks.material.opacity = 1 - T.MathUtils.smoothstep(age, 0.08, 0.36)
      for (let i = 0; i < sparks.count; i++) {
        const a = i * 2.39996
        const vy = (i % 7) * 1.04 - 2.12
        const speed = 2.6 + (i % 5) * 0.7
        const travel = (speed * (1 - Math.exp(-age * 6))) / 6
        const radius = 0.012 + (i % 4) * 0.003
        pin.position.copy(impact.position)
        pin.position.x += cos(a) * travel
        pin.position.z += sin(a) * travel
        pin.position.y += 1.03 + vy * age - 5.2 * age * age
        pin.quaternion.setFromUnitVectors(
          forward,
          offset.set(cos(a) * speed, vy - 10.4 * age, sin(a) * speed).normalize(),
        )
        pin.scale.set(radius, radius, (0.09 + 0.16 * (1 - (i % 3) * 0.43)) * (1 - age / 0.36))
        if (pin.position.y < 0.06) pin.scale.setScalar(0)
        pin.updateMatrix()
        sparks.setMatrixAt(i, pin.matrix)
      }
      sparks.instanceMatrix.needsUpdate = true
    }

    const t = pose.dash
    const distance = offset.subVectors(player, dashStart).length()
    wake.visible = !reduced && t > 0 && distance > 0.03
    if (wake.visible) {
      wake.material.color.set(night ? 0x69eeff : 0xffe3a4)
      wake.material.opacity = 0.72 * sin(PI * t)
      pin.quaternion.setFromUnitVectors(forward, offset.normalize())
      side.set(offset.z, 0, -offset.x)
      for (let i = 0; i < wake.count; i++) {
        const length = Math.min(distance, (1 - t) * 2.8) * (0.34 + 0.047 * (i % 4))
        pin.position
          .copy(player)
          .addScaledVector(offset, -length)
          .addScaledVector(side, (i % 2 ? -1 : 1) * (0.17 + 0.13 * sin(i * 3.8)))
        pin.position.y = 0.16 + i * 0.178 + 0.06 * cos(i * 1.7)
        pin.scale.set(0.012, 0.018, length)
        pin.updateMatrix()
        wake.setMatrixAt(i, pin.matrix)
      }
      wake.instanceMatrix.needsUpdate = true
    }
  }
}

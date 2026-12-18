import * as T from 'three/webgpu'
import type { CityPistol } from './city-pistol'

// A shot remains in world space after the wrists kick or the player turns.
// Reuse the same narrow core, halo and expanding impact ring for every pulse.
export function pulseTrace(scene: T.Scene, muzzle: T.Object3D, gun: CityPistol) {
  const axis = new T.Group()
  const material = (color: number) =>
    new T.MeshBasicMaterial({
      color,
      transparent: true,
      depthWrite: false,
      blending: T.AdditiveBlending,
      side: T.DoubleSide,
    })
  const line = new T.CylinderGeometry(0.95, 0.22, 1, 6).rotateX(Math.PI / 2).translate(0, 0, 0.5)
  const core = new T.Mesh(line, material(0xe7fffc))
  const halo = new T.Mesh(line, material(0x18d8ff))
  const ring = new T.Mesh(new T.RingGeometry(0.92, 1, 26), material(0x7dfff7))
  scene.add(axis)
  axis.add(core, halo, ring)
  let serial = 0,
    distance = 0
  const direction = new T.Vector3()
  return (reduced: boolean) => {
    const t = gun.age / (gun.boosted ? 0.17 : 0.116)
    axis.visible = t < 1
    if (!axis.visible) return
    if (gun.serial !== serial) {
      serial = gun.serial
      muzzle.getWorldPosition(axis.position)
      direction.subVectors(gun.end, axis.position)
      distance = direction.length()
      if (direction.x * Math.sin(gun.heading) + direction.z * Math.cos(gun.heading) < 0) distance = 0
      axis.lookAt(gun.end)
      halo.material.color.set(gun.boosted ? 0xee4cff : 0x0cb3ed)
      ring.material.color.set(gun.boosted ? 0xf498ff : 0x7dfff7)
      ring.position.z = distance
    }
    const radius = (gun.boosted ? 0.035 : 0.019) * (1 - 0.57 * t)
    const cut = reduced ? 0 : t * t * 0.78
    core.position.z = halo.position.z = distance * cut
    core.scale.set(radius, radius, distance * (1 - cut))
    halo.scale.set(radius * 3.1, radius * 3.1, core.scale.z)
    core.material.opacity = (1 - t) * (reduced ? 0.65 : 1)
    halo.material.opacity = (1 - t) * 0.44
    halo.visible = ring.visible = !reduced
    ring.scale.setScalar((gun.boosted ? 0.65 : 0.34) * (0.2 + Math.sqrt(t)))
    ring.material.opacity = (1 - t) * 0.92
  }
}

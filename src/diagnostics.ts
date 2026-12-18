import * as T from 'three/webgpu'
import { outline } from './bridge'
import { sites } from './world'
import type { Pose } from './scene'

export function diagnostics(scene: T.Scene) {
  const bonePairs = [0, 1, 1, 2, 0, 3, 3, 4, 4, 5, 0, 9, 9, 10, 10, 11, 1, 6, 6, 7, 7, 8, 1, 12, 12, 13, 13, 14]
  const boneCoords = new T.BufferAttribute(new Float32Array(bonePairs.length * 3), 3)
  const drawn = { depthTest: false, depthWrite: false, transparent: true }
  const lines = new T.LineSegments(
    new T.BufferGeometry().setAttribute('position', boneCoords),
    new T.LineBasicMaterial({ ...drawn, color: 0xfffadd }),
  )
  lines.frustumCulled = false
  const points = new T.InstancedMesh(
    new T.SphereGeometry(0.025, 8, 6),
    new T.MeshBasicMaterial({ ...drawn, color: 0xffac4c }),
    15,
  )
  points.frustumCulled = false
  const capsule = new T.Mesh(
    new T.CapsuleGeometry(0.29, 1.12, 4, 10),
    new T.MeshBasicMaterial({ ...drawn, color: 0x5cfff7, wireframe: true, opacity: 0.19 }),
  )
  const wall = new T.Line(
    new T.BufferGeometry().setFromPoints([...outline, outline[0]]),
    new T.LineBasicMaterial({ ...drawn, color: 0x5cfff7 }),
  )
  wall.position.y = 0.035
  const feet = [0, 1].map(() => {
    const el = new T.Mesh(new T.RingGeometry(0.109, 0.137, 28), new T.MeshBasicMaterial(drawn))
    el.rotation.x = -Math.PI / 2
    return el
  })
  scene.add(lines, points, capsule, wall, ...feet)
  const matrix = new T.Matrix4()
  const positions = Array.from({ length: 15 }, () => new T.Vector3())
  let boundary = outline
  return (p: Pose, joints: T.Object3D[]) => {
    const settings = p.lab
    if (boundary !== sites[p.journey.area].bounds) {
      boundary = sites[p.journey.area].bounds
      wall.geometry.dispose()
      wall.geometry = new T.BufferGeometry().setFromPoints([...boundary, boundary[0]])
    }
    capsule.visible = wall.visible = p.labOpen && settings.colliders
    if (capsule.visible) capsule.position.copy(p.position).y = 0.86
    lines.visible = points.visible = p.labOpen && settings.skeleton
    if (lines.visible) {
      joints.forEach((joint, i) => {
        joint.getWorldPosition(positions[i])
        points.setMatrixAt(i, matrix.makeTranslation(positions[i]))
      })
      points.instanceMatrix.needsUpdate = true
      bonePairs.forEach((j, i) => {
        const v = positions[j]
        boneCoords.setXYZ(i, v.x, v.y, v.z)
      })
      boneCoords.needsUpdate = true
    }
    feet.forEach((f, i) => {
      f.visible = p.labOpen && settings.contacts
      if (!f.visible) return
      joints[i ? 11 : 5].getWorldPosition(f.position)
      f.position.y = 0.02
      f.material.color.set(p.gait.feet[i].contact ? 0x72ffb3 : 0xff714c)
    })
  }
}

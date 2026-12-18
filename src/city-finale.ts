import * as T from 'three/webgpu'
import type { CityGame } from './city-game'

const { sin, cos, PI } = Math
const { smoothstep } = T.MathUtils

// Two sharp, counter-sweeping cuts. The tapered ends and second ink line
// follow the camera plane so even a finisher seen from above reads clearly.
function stroke(bend: number) {
  const points: number[] = [],
    faces: number[] = []
  for (let i = 0; i <= 36; i++) {
    const u = i / 36,
      width = (1 - u) * Math.sqrt(u) * 0.54,
      x = 2 * u - 1
    const y = bend * (1 - x * x)
    points.push(x, y, 0, x, y - width, 0)
    const j = i * 2
    if (i < 36) faces.push(j, j + 1, j + 2, j + 1, j + 3, j + 2)
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(points, 3))
  g.setIndex(faces)
  return g
}
export function finale(scene: T.Scene, game: CityGame) {
  const group = new T.Group()
  group.visible = false
  scene.add(group)
  const mat = () => new T.MeshBasicMaterial({ side: T.DoubleSide, transparent: true, depthWrite: false })
  const streaks = [0, 1].map((i) => {
    const edge = new T.Mesh(stroke(i ? -0.16 : 0.18), mat())
    const core = new T.Mesh(edge.geometry, mat())
    core.position.set(0, 0.052, 0.01)
    edge.add(core)
    group.add(edge)
    return { edge, core }
  })
  const shell = new T.InstancedMesh(new T.OctahedronGeometry(), mat(), 56)
  shell.frustumCulled = false
  const debris = new T.Object3D()
  group.add(shell)
  const arcs = [0, 1, 2].map((i) => {
    const ring = new T.Mesh(new T.RingGeometry(0.98 - i * 0.009, 1, 48, 1, 0, PI * 0.53), mat())
    ring.rotation.x = -PI / 2
    group.add(ring)
    return ring
  })
  return (camera: T.Camera, reduced: boolean) => {
    const t = game.finishAge
    group.visible = !reduced && t < 0.86
    if (!group.visible) return
    const cool = game.finishTech
    group.position.copy(game.finishAt).y += 1.17
    streaks.forEach(({ edge, core }, i) => {
      const age = t - 0.099 * i
      edge.visible = age >= 0 && age < 0.36
      if (!edge.visible) return
      const u = smoothstep(age, 0, 0.16),
        fade = 1 - smoothstep(age, 0.087, 0.36)
      edge.quaternion.copy(camera.quaternion)
      edge.rotateZ((i ? -1 : 1) * (0.62 - u * 0.24))
      edge.scale.set((i ? -1 : 1) * (1.2 + u * 2.2), 1.34 * fade, 1)
      edge.material.opacity = 0.83 * fade
      edge.material.color.set(cool ? (i ? 0xfc3893 : 0x14ebf6) : i ? 0xda4915 : 0xffb12b)
      core.material.color.set(cool ? 0xddffff : 0xfff4c5)
      core.material.opacity = fade
    })
    const r = 0.7 + 3.6 * (1 - (1 - Math.min(1, t / 0.65)) ** 3)
    const angle = cool ? 1 : -1
    arcs.forEach((arc, i) => {
      arc.material.color.set(cool ? 0x67efff : 0xffcf69)
      arc.material.opacity = 0.79 * (1 - smoothstep(t, 0.19, 0.56))
      arc.position.y = 0.22 - group.position.y
      arc.rotation.z = (i * PI * 2) / 3 + angle * (t * 2 + 0.4)
      arc.scale.setScalar(r)
    })
    shell.material.color.set(cool ? 0x85faff : 0xffda70)
    shell.material.opacity = 1 - smoothstep(t, 0.28, 0.83)
    for (let i = 0; i < shell.count; i++) {
      const a = i * 2.39996,
        d = (1 - Math.exp(-3.7 * t)) * (1.22 + (2.6 * ((i * 37) % 53)) / 53)
      const y = t * (2.1 + 4.62 * sin(i * 14)) - 8 * t * t
      debris.position.set(d * cos(a), y, d * sin(a))
      debris.rotation.set(i + 4 * t, -a, 0.5 + y)
      debris.scale.set(0.021, 0.027, (cool ? 0.137 : 0.08) * (1.6 - t))
      debris.updateMatrix()
      shell.setMatrixAt(i, debris.matrix)
    }
    shell.instanceMatrix.needsUpdate = true
  }
}

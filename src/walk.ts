import { Vector3 } from 'three/webgpu'
import { floorPoint, floorPixel } from './region-view.ts'
import { sites, type Area } from './world.ts'
import { obstaclesFor, type Place } from './journey.ts'

// A tap on a sign asks to walk up to it, not through its supporting post.
// Visibility graph nodes skirt the props and the two bends of the quay.
// Each leg is still travelled by the normal Rapier character controller.
export function walkTo(id: Area, from: Vector3, destination: Place) {
  const { scale } = sites[id]
  const street = (x: number, y: number) => floorPoint(x, y).multiplyScalar(scale)
  const target = destination.position
  const finish = destination.kind === 'lamp' ? street(floorPixel(from, scale).x < 1030 ? 954 : 1106, 658) : target
  const obstacles = obstaclesFor(id).filter((p) => p !== finish)
  const nodes = [from.clone(), finish.clone()]
  if (id === 'market') {
    for (const x of [-780, -190, 37, 270, 880, 1330, 1580, 1800, 2470]) nodes.push(street(x, 478))
  }
  for (const p of obstacles)
    for (let i = 0; i < 8; i++) {
      const a = (i * Math.PI) / 4
      nodes.push(new Vector3(p.x + 0.89 * Math.cos(a), 0, p.z + 0.89 * Math.sin(a)))
    }
  const path = new Vector3(),
    offset = new Vector3()
  const clear = (a: Vector3, b: Vector3) => {
    path.subVectors(b, a)
    const length = Math.max(1e-8, path.lengthSq())
    for (const point of obstacles) {
      offset.subVectors(point, a)
      const t = Math.min(1, Math.max(0, offset.dot(path) / length))
      if (t > 0 && offset.addScaledVector(path, -t).lengthSq() < 0.7 ** 2) return false
    }
    // Both narrows are on the near side of the street. Check where this
    // segment crosses them, even on a full-length walk to the ferry.
    if (id === 'market') {
      const start = floorPixel(a, scale),
        end = floorPixel(b, scale)
      for (const x of [37, 1585]) {
        const t = (x - start.x) / (end.x - start.x)
        if (t >= 0 && t <= 1 && start.y + (end.y - start.y) * t > 509) return false
      }
    }
    return true
  }
  const costs = nodes.map((_, i) => (i === 0 ? 0 : Infinity)),
    previous: number[] = []
  const visited = new Set<number>()
  while (visited.size < nodes.length) {
    let i = -1
    for (let n = 0; n < nodes.length; n++)
      if (!visited.has(n) && costs[n] < (i === -1 ? Infinity : costs[i])) i = n
    if (i === -1 || i === 1) break
    visited.add(i)
    for (let k = 1; k < nodes.length; k++) {
      if (visited.has(k)) continue
      const d = costs[i] + nodes[i].distanceTo(nodes[k])
      if (d < costs[k] && clear(nodes[i], nodes[k])) {
        previous[k] = i
        costs[k] = d
      }
    }
  }
  const route: Vector3[] = []
  for (let i = 1; i > 0; i = previous[i]) route.unshift(nodes[i])
  return route
}

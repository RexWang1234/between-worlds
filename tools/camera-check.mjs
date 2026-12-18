import assert from 'node:assert/strict'
import { DoubleSide, Mesh, MeshBasicMaterial, Raycaster, Vector2, Vector3 } from 'three/webgpu'
import { sites } from '../src/world.ts'
import {
  defaultElevation,
  floorPixel,
  floorPoint,
  overheadRig,
  regionGeometry,
  regionZoom,
} from '../src/region-view.ts'

const ray = new Raycaster()
const rig = overheadRig(),
  lens = rig.camera
let checks = 0
for (const [key, site] of Object.entries(sites)) {
  if (key === 'bridge') continue
  const city = key === 'market'
  const stage = new Mesh(regionGeometry(city), new MeshBasicMaterial({ side: DoubleSide }))
  stage.scale.setScalar(site.scale)
  stage.updateMatrixWorld()
  for (const [width, height] of [
    [1440, 900],
    [1920, 1080],
    [390, 844],
    [2560, 1080],
    [844, 390],
  ]) {
    for (const pitch of [35, defaultElevation, 55])
      for (const zoom of [1, 1.03, 1.6]) {
        for (const focus of [site.home, ...site.bounds, ...site.stops.map((s) => s.position)]) {
          const tag = key + ' ' + width + '×' + height + ' ' + pitch + '° x' + zoom
          rig.set(width, height, zoom * regionZoom(key), focus, 10, 1, site.scale, city, pitch)
          const feet = focus.clone().project(lens)
          const head = focus
            .clone()
            .add(new Vector3(0, 2.1, 0))
            .project(lens)
          assert.ok(
            Math.abs(feet.x) < 0.88 && feet.y > -0.79 && head.y < 0.93,
            tag + ' player clipped ' + [feet.x, feet.y, head.y],
          )
          const pixel = floorPixel(focus, site.scale)
          assert.ok(
            floorPoint(pixel.x, pixel.y).multiplyScalar(site.scale).distanceTo(focus) < 1e-6,
            tag + ' atlas coordinates',
          )
          // Check the same inverse projection as pointer input, including at the ends of the long street.
          const start = new Vector3(feet.x, feet.y, 0).unproject(lens)
          const v = new Vector3(feet.x, feet.y, 0.9).unproject(lens).sub(start)
          assert.ok(start.addScaledVector(v, -start.y / v.y).distanceTo(focus) < 1e-6, tag + ' floor picking')
          for (const x of [-1, 1])
            for (const y of [-1, 1]) {
              ray.setFromCamera(new Vector2(x, y), lens)
              assert.ok(ray.intersectObject(stage, false).length, tag + ' exposed edge ' + [x, y])
            }
          for (const move of [new Vector2(1, 0), new Vector2(0, -1), new Vector2(-1, 1)]) {
            const delta = focus.clone().add(rig.direction(move)).project(lens).sub(feet)
            assert.ok(
              new Vector2(delta.x * width, -delta.y * height).normalize().distanceTo(move.normalize()) < 1e-6,
              tag + ' key direction',
            )
          }
          checks++
        }
      }
  }
  stage.geometry.dispose()
  stage.material.dispose()
}
console.log(checks + ' camera positions: framing, edges, ground picking, WASD and atlas round trips OK')

import * as T from 'three/webgpu'
import RAPIER from '@dimforge/rapier3d-compat'
import {
  uniform,
  vec4,
  vec2,
  vec3,
  texture,
  color,
  positionWorld,
  mix,
  smoothstep,
  sin,
  float,
  uv as meshUV,
} from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

import { W, H, pitch, azimuth, regionGeometry, regionUV } from './region-view.ts'
export { W, H, pitch, azimuth } from './region-view.ts'
const focus = 1950
const right = new T.Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth))
const near = new T.Vector3(Math.sin(azimuth), 0, Math.cos(azimuth))
const base = new T.PerspectiveCamera(T.MathUtils.radToDeg(2 * Math.atan(H / (2 * focus))), W / H, 0.12, 120)
base.position.copy(near).multiplyScalar(Math.cos(pitch))
base.position.y = Math.sin(pitch)
base.position.multiplyScalar(focus / 119)
base.lookAt(0, 0, 0)
base.updateMatrixWorld()
const projection = new T.Matrix4().multiplyMatrices(base.projectionMatrix, base.matrixWorldInverse)
const ray = new T.Raycaster()
const ground = new T.Plane(new T.Vector3(0, 1, 0), 0)

// Survey the two paintings in one calibrated camera. Intersecting the source
// pixel rays with the deck plane gives metre-scale points for meshes & physics.
export function groundPoint(x: number, y: number) {
  ray.setFromCamera(new T.Vector2((x / W) * 2 - 1, 1 - (y / H) * 2), base)
  return ray.ray.intersectPlane(ground, new T.Vector3())!
}
export function artPoint(x: number, y: number, d: number) {
  return new T.Vector3((2 * x) / W - 1, 1 - (2 * y) / H, 0)
    .unproject(base)
    .sub(base.position)
    .multiplyScalar(d * (1 / base.near + 1 / base.far) * 0.5)
    .add(base.position)
}
export function project(p: T.Vector3, scale = 1) {
  const q = p.clone().divideScalar(scale).project(base)
  return new T.Vector2((q.x + 1) * W * 0.5, (1 - q.y) * H * 0.5)
}
export function cameraRig() {
  const camera = base.clone()
  const center = new T.Vector2(W * 0.5, H * 0.5)
  return {
    camera,
    set(width: number, height: number, zoom: number, player: T.Vector3, dt: number, follow = 1) {
      const feet = project(player)
      const k = Math.max(width / W, height / H) * zoom
      const w = width / k,
        h = height / k
      const target = new T.Vector2(
        T.MathUtils.clamp(feet.x, w * 0.5, W - w * 0.5),
        T.MathUtils.clamp(feet.y - 108, h * 0.5, H - h * 0.5),
      )
      center.lerp(target, 1 - Math.exp(-dt * 9 * follow))
      const x = T.MathUtils.clamp(center.x - w / 2, 0, W - w),
        y = T.MathUtils.clamp(center.y - h / 2, 0, H - h)
      camera.setViewOffset(W, H, x, y, w, h)
      camera.updateMatrixWorld()
    },
  }
}

const fromPixel = ([x, y]: number[]) => groundPoint(x, y)
const farPosts = [
  [424, 208],
  [489, 237],
  [616, 289],
  [767, 348],
  [930, 414],
  [1117, 499],
  [1350, 606],
  [1462, 655],
].map(fromPixel)
const closePosts = [
  [188, 299],
  [240, 329],
  [347, 398],
  [493, 492],
  [654, 602],
  [850, 739],
  [1080, 868],
].map(fromPixel)
export const outline = [...farPosts, ...closePosts.slice().reverse()]

export async function createMotion(spawn: T.Vector3, boundary = outline, obstacles: T.Vector3[] = []) {
  await RAPIER.init()
  const world = new RAPIER.World({ x: 0, y: 0, z: 0 })
  const controller = world.createCharacterController(0.012)
  const up = new T.Vector3(0, 1, 0)
  for (const [i, a] of boundary.entries()) {
    const b = boundary[(i + 1) % boundary.length]
    const rotation = new T.Quaternion().setFromAxisAngle(up, Math.atan2(a.z - b.z, b.x - a.x))
    world.createCollider(
      RAPIER.ColliderDesc.cuboid(a.distanceTo(b) * 0.5 + 0.04, 1, 0.065)
        .setRotation(rotation)
        .setTranslation((b.x + a.x) * 0.5, 0.8, (b.z + a.z) * 0.5),
    )
  }
  for (const point of obstacles) {
    world.createCollider(RAPIER.ColliderDesc.cylinder(0.68, 0.32).setTranslation(point.x, 0.68, point.z))
  }
  const position = spawn.clone()
  const body = world.createRigidBody(
    RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(spawn.x, 0.86, spawn.z),
  )
  const collider = world.createCollider(RAPIER.ColliderDesc.capsule(0.56, 0.29), body)
  world.updateSceneQueries()
  const direction = new T.Vector3()
  return {
    position,
    reset(point = spawn) {
      position.copy(point)
      body.setTranslation({ x: point.x, y: 0.86, z: point.z }, true)
      world.updateSceneQueries()
    },
    direction(input: T.Vector2) {
      // Match screen directions, including the foreshortened depth axis.
      return direction
        .copy(right)
        .multiplyScalar(input.x)
        .addScaledVector(near, input.y / Math.sin(pitch))
        .normalize()
        .multiplyScalar(Math.min(1, input.length()))
    },
    slide(delta: T.Vector3) {
      if (delta.lengthSq() < 1e-14) return delta.setScalar(0)
      controller.computeColliderMovement(collider, delta)
      const move = controller.computedMovement()
      body.setTranslation({ x: position.x + move.x, y: 0.86, z: position.z + move.z }, true)
      world.updateSceneQueries()
      delta.set(move.x, 0, move.z)
      position.add(delta)
      return delta
    },
    dispose() {
      world.free()
    },
  }
}

function bridgeGeometry() {
  const shape = new T.Shape(outline.map((p) => new T.Vector2(p.x, -p.z)))
  const deck = new T.ExtrudeGeometry(shape, { depth: 0.25, bevelEnabled: false })
    .rotateX(-Math.PI / 2)
    .translate(0, -0.25, 0)
  const parts: T.BufferGeometry[] = [deck]
  for (const [r, posts] of [farPosts, closePosts].entries()) {
    const heights: number[] = []
    posts.forEach((p, i) => {
      const h = 0.62 - (p.x + 2) * 0.013
      heights.push(h)
      if (r === 0 && i === posts.length - 1) return
      parts.push(new T.BoxGeometry(0.155, h, 0.155).translate(p.x, h / 2, p.z))
      parts.push(new T.BoxGeometry(0.182, 0.064, 0.182).translate(p.x, h - 0.024, p.z))
      if (i % 2 === 1) parts.push(new T.BoxGeometry(0.48, 5, 0.5).translate(p.x, -2.55, p.z))
    })
    for (let i = 1; i < posts.length; i++) {
      for (const f of [0.4, 0.83]) {
        const a = posts[i - 1].clone(),
          b = posts[i].clone()
        a.y = heights[i - 1] * f
        b.y = heights[i] * f
        const mid = a.clone().lerp(b, 0.5)
        mid.y -= 0.035
        parts.push(new T.TubeGeometry(new T.QuadraticBezierCurve3(a, mid, b), 8, 0.018, 6))
      }
    }
  }
  const geometry = mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)))
  parts.forEach((p) => p.dispose())
  return geometry
}

function noiseMap() {
  const bytes = new Uint8Array(256 * 256)
  let state = 7923
  for (let i = 0; i < bytes.length; i++) {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0
    bytes[i] = state >>> 24
  }
  const map = new T.DataTexture(bytes, 256, 256, T.RedFormat)
  map.magFilter = T.LinearFilter
  map.minFilter = T.LinearFilter
  map.wrapS = map.wrapT = T.RepeatWrapping
  map.needsUpdate = true
  return map
}

export async function addBridge(scene: T.Scene) {
  const loader = new T.TextureLoader()
  const [bamboo, city] = await Promise.all(
    ['jade', 'neon'].map(async (name) => {
      const embedded = document.getElementById('art-' + name)?.textContent
      const map = await loader.loadAsync(embedded || import.meta.env.BASE_URL + 'art/' + name + '.png')
      map.colorSpace = T.SRGBColorSpace
      return map
    }),
  )
  const cache = new Map<string, Promise<T.Texture>>()
  function load(name: string) {
    if (!cache.has(name)) {
      const data = document.getElementById('art-' + name)?.textContent
      const request = loader
        .loadAsync(data || import.meta.env.BASE_URL + 'art/' + name + '.jpg')
        .then((map) => {
          map.colorSpace = T.SRGBColorSpace
          return map
        })
        .catch((err) => {
          cache.delete(name)
          throw err
        })
      cache.set(name, request)
    }
    return cache.get(name)!
  }
  const localTexture = uniform(0)
  const gridPower = uniform(1)
  const noise = noiseMap()
  const progress = uniform(1),
    destination = uniform(0),
    clock = uniform(0),
    cloud = uniform(0)
  const origin = uniform(new T.Vector2(0.5, 0.5))
  // Project hand-aligned environment plates onto the scenery in world space.
  // Clip-space division happens per fragment, including on the near rail.
  const clip = uniform(projection).mul(vec4(positionWorld, 1))
  const uv = mix(clip.xy.div(clip.w).mul(0.5).add(0.5), meshUV(), localTexture)
  const t = clock
  const dust = texture(noise, uv.mul(0.055).add(vec2(t.mul(-0.002), t.mul(0.0007)))).r
  const curls = texture(noise, uv.mul(0.137).add(vec2(t.mul(-0.004), dust.mul(0.012)))).r
  const wisp = dust.mul(0.66).add(curls.mul(0.34)).sub(0.5)
  const radius = uv.sub(origin).mul(vec2(1.68, 1)).length()
  const wave = progress.mul(2.65).sub(0.32).sub(radius).add(wisp.mul(0.14))
  const across = mix(destination.oneMinus(), destination, smoothstep(-0.12, 0.12, wave))
  const halo = float(1).sub(smoothstep(0.0, 0.066, wave.abs()))
  const mist = uv.sub(vec2(0.8, 0.8)).mul(vec2(2.7, 2.35)).length().add(wisp.mul(0.35))
  const veil = float(1)
    .sub(smoothstep(0.31, 0.78, mist))
    .mul(cloud)
  const sourceDay = texture(bamboo, uv),
    sourceNight = texture(city, uv)
  const dawn = mix(sourceDay.rgb, vec3(0.81, 0.818, 0.803).add(wisp.mul(0.24)), veil)
  const night = mix(sourceNight.rgb.mul(gridPower), vec3(0.04, 0.23, 0.33).add(wisp.mul(0.14)), veil.mul(0.7))
  const sparkle = sin(uv.y.mul(490).add(t.mul(24)))
    .mul(0.18)
    .add(0.82)
  const layer = mix(dawn, night, across).add(color('#73e5ec').mul(halo.mul(sparkle).mul(0.38)))
  const material = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  material.colorNode = layer
  // The quay, bazaar and gate district occupy a single continuous street.
  const left = uv.add(vec2(0.9, 0)),
    rightUV = uv.sub(vec2(0.9, 0))
  const west = texture(bamboo, left),
    east = texture(bamboo, rightUV)
  const westNight = texture(city, left),
    eastNight = texture(city, rightUV)
  const street = new T.MeshBasicNodeMaterial({ side: T.DoubleSide })
  const edge = uv.x.add(wisp.mul(0.023))
  const edgeWest = mix(west.rgb, westNight.rgb.mul(gridPower), across)
  const edgeEast = mix(east.rgb, eastNight.rgb.mul(gridPower), across)
  street.colorNode = mix(
    mix(edgeWest, layer, smoothstep(0.012, 0.093, edge)),
    edgeEast,
    smoothstep(0.917, 0.987, edge),
  )
  const bridge = new T.Mesh(bridgeGeometry(), material)
  scene.add(bridge)
  // Distant cliffs and skyline sit behind real railing and deck geometry.
  const valley = new T.Mesh(new T.PlaneGeometry(((W * 40) / focus) * 1.04, ((H * 40) / focus) * 1.04), material)
  valley.quaternion.copy(base.quaternion)
  valley.position.copy(artPoint(W / 2, H / 2, 40))
  scene.add(valley)

  const shadow = new T.ShadowMaterial({
    opacity: 0.58,
    color: 0x211834,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -2,
  })
  const surface = new T.Mesh(
    new T.ShapeGeometry(new T.Shape(outline.map((p) => new T.Vector2(p.x, -p.z)))).rotateX(-Math.PI / 2),
    shadow,
  )
  surface.receiveShadow = true
  surface.position.y = 0.002
  scene.add(surface)
  const streetStage = new T.Mesh(regionGeometry(true), street)
  const fieldStage = new T.Mesh(regionGeometry(false), material)
  streetStage.visible = fieldStage.visible = false
  scene.add(streetStage, fieldStage)
  let ratio = 1
  let inTown = false
  return {
    async prepare(id: string) {
      if (id !== 'bridge')
        await Promise.all(
          (id === 'market' ? [id, 'quay', 'ward'] : [id]).flatMap((name) => [load(name), load(name + '-future')]),
        )
    },
    async change(id: string, scale: number, boundary: T.Vector3[]) {
      const isBridge = id === 'bridge'
      const [day, night, leftDay, leftNight, rightDay, rightNight] = isBridge
        ? [bamboo, city]
        : await Promise.all(
            (id === 'market'
              ? [id, id + '-future', 'quay', 'quay-future', 'ward', 'ward-future']
              : [id, id + '-future']
            ).map(load),
          )
      sourceDay.value = day
      sourceNight.value = night
      inTown = id === 'market'
      if (inTown) {
        west.value = leftDay
        westNight.value = leftNight
        east.value = rightDay
        eastNight.value = rightNight
      }
      ratio = scale
      localTexture.value = Number(!isBridge)
      streetStage.visible = inTown
      fieldStage.visible = !isBridge && !inTown
      streetStage.scale.setScalar(ratio)
      fieldStage.scale.setScalar(ratio)
      valley.visible = isBridge
      bridge.visible = isBridge
      surface.geometry.dispose()
      surface.geometry = new T.ShapeGeometry(new T.Shape(boundary.map((p) => new T.Vector2(p.x, -p.z)))).rotateX(
        -Math.PI / 2,
      )
    },
    dispose() {
      cache.forEach((p) => void p.then((map) => map.dispose()).catch(() => {}))
      noise.dispose()
      bamboo.dispose()
      city.dispose()
    },
    update(
      player: T.Vector3,
      time: number,
      transition: number,
      future: boolean,
      cloudiness: number,
      powered = true,
    ) {
      gridPower.value = inTown && !powered ? 0.52 : 1
      if (bridge.visible) {
        const p = project(player)
        origin.value.set(p.x / W, 1 - (p.y - 86) / H)
      } else origin.value.copy(regionUV(player, ratio, inTown))
      progress.value = transition
      destination.value = Number(future)
      cloud.value = cloudiness
      clock.value = time
    },
  }
}

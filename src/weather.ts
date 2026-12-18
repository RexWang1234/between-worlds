import * as T from 'three/webgpu'
import { artPoint, W, H } from './bridge'

const { sin, cos, PI } = Math
function glowMap() {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const grad = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  for (const [x, a] of [
    [0, 1],
    [0.18, 0.85],
    [0.25, 0.4],
    [0.45, 0.13],
    [1, 0],
  ])
    grad.addColorStop(x, 'rgba(255,255,255,' + a + ')')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 64, 64)
  return new T.CanvasTexture(canvas)
}

export function weather(scene: T.Scene) {
  // Fixed seed for reproducible weather when returning to a saved view.
  let seed = 7597
  function random() {
    seed = Math.imul(48271, seed) >>> 0
    return seed / 4294967296
  }
  const transform = new T.Object3D()
  const glow = glowMap()
  function batch(count: number, geometry: T.BufferGeometry, lit: boolean) {
    const material = new T.MeshBasicMaterial({
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      blending: lit ? T.AdditiveBlending : T.NormalBlending,
      map: lit ? glow : null,
    })
    material.forceSinglePass = true
    const mesh = new T.InstancedMesh(geometry, material, count)
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    scene.add(mesh)
    return mesh
  }
  const leaf = new T.BufferGeometry()
  leaf.setAttribute(
    'position',
    new T.Float32BufferAttribute([-0.58, 0, 0, -0.08, 0.14, 0, 0.56, 0, 0.09, 0.02, -0.12, 0.06, 0, 0, 0.13], 3),
  )
  leaf.setIndex([0, 1, 4, 1, 2, 4, 2, 3, 4, 3, 0, 4])
  const leaves = batch(36, leaf, false)
  const pollen = batch(92, new T.PlaneGeometry(1, 1), true)
  const sparks = batch(38, new T.PlaneGeometry(1, 1), true)
  const rain = batch(520, new T.PlaneGeometry(1, 1), true)
  const spray = batch(180, new T.PlaneGeometry(1, 1), true)
  const lamps = batch(7, new T.PlaneGeometry(1, 1), true)
  const rings = batch(40, new T.RingGeometry(0.9, 1, 18), false)
  const colors = ['#ffcd51', '#cca934', '#ffb738', '#abb339', '#d8900a']
  const particles = [leaves, pollen, sparks, rain, spray, lamps, rings].map((mesh) => {
    const items = Array.from({ length: mesh.count }, (_, i) => {
      const tint =
        mesh === lamps
          ? '#ff8131'
          : mesh === leaves
            ? colors[i % 5]
            : mesh === pollen
              ? '#ffdc87'
              : mesh === rain || mesh === rings
                ? '#aedff7'
                : mesh === spray
                  ? '#acdaed'
                  : i % 2
                    ? '#73fff6'
                    : '#fff6b9'
      mesh.setColorAt(i, new T.Color(tint))
      return { x: random(), y: random(), z: random(), k: random() }
    })
    return { mesh, items }
  })
  const anchors = [
    [211, 148],
    [391, 105],
    [1544, 660],
    [769, 301],
    [930, 360],
    [1114, 443],
    [1349, 556],
  ]
  const a = artPoint(0, 0, 1)
  const b = artPoint(W, 0, 1).sub(a)
  const c = artPoint(0, H, 1).sub(a)
  const view = new T.Quaternion().setFromRotationMatrix(
    new T.Matrix4().makeBasis(
      b.clone().normalize(),
      c.clone().normalize().negate(),
      new T.Vector3().crossVectors(c, b).normalize(),
    ),
  )
  // Precompute the camera origin and ray basis for placing mist and lights in depth.
  const origin = a
    .clone()
    .multiplyScalar(2)
    .sub(artPoint(0, 0, 2))
  a.sub(origin)
  function place(x: number, y: number, depth: number, width: number, height: number, turn = 0) {
    transform.position
      .copy(a)
      .addScaledVector(b, x / W)
      .addScaledVector(c, y / H)
      .multiplyScalar(depth)
      .add(origin)
    transform.scale.set((width * depth) / 1950, (height * depth) / 1950, 1)
    transform.quaternion.copy(view)
    if (turn) transform.rotateZ(turn)
  }

  // Tile weather in world space. With an orthographic lens, the footprint
  // at a given altitude moves toward the camera by height * cot(elevation).
  // Wrapping just outside that footprint keeps particles still as we pan.
  const side = new T.Vector3(),
    toward = new T.Vector3(),
    back = new T.Vector3()
  const center = new T.Vector3(),
    facing = new T.Quaternion()
  let across = 0,
    along = 0,
    span = 0,
    depthSpan = 0,
    slope = 0,
    unit = 0
  function measure(camera: T.OrthographicCamera) {
    camera.getWorldQuaternion(facing)
    side.setFromMatrixColumn(camera.matrixWorld, 0)
    back.setFromMatrixColumn(camera.matrixWorld, 2)
    toward.set(back.x, 0, back.z)
    const sine = Math.max(0.01, back.y)
    slope = toward.length() / sine
    toward.normalize()
    center.set(0, 0, 0).unproject(camera)
    center.addScaledVector(back, -center.y / sine)
    across = center.dot(side)
    along = center.dot(toward)
    const inverse = camera.projectionMatrixInverse.elements
    unit = Math.min(0.02, (2 * inverse[5]) / H)
    span = 2 * inverse[0] + 0.65
    depthSpan = (2 * inverse[5] + 1.5) / sine
  }
  function wrap(value: number, center: number, length: number) {
    return value - length * Math.round((value - center) / length)
  }
  function scatter(x: number, z: number, altitude: number) {
    transform.position
      .copy(side)
      .multiplyScalar(wrap(x, across, span))
      .addScaledVector(toward, wrap(z, along + altitude * slope, depthSpan))
    transform.position.y = altitude
  }
  return {
    update(
      t: number,
      night: number,
      wind: number,
      reduced: boolean,
      progress: number,
      hero: T.Vector3,
      bridge = true,
      region?: { camera: T.OrthographicCamera; player: T.Vector3 },
    ) {
      const flash = sin(progress * PI)
      const field = !bridge && region
      if (field && !reduced) measure(field.camera)
      for (const { mesh, items } of particles) {
        const opacity =
          mesh === leaves
            ? 0.94 * (1 - night)
            : mesh === pollen
              ? 0.8 * (1 - night)
              : mesh === rain
                ? 0.36 * night
                : mesh === rings
                  ? 0.29 * night
                  : mesh === sparks
                    ? flash
                    : mesh === spray
                      ? 0.54
                      : 0.35
        mesh.visible =
          !reduced && opacity > 0.003 && (bridge || (mesh !== lamps && mesh !== spray && mesh !== rings))
        if (!mesh.visible) continue
        mesh.material.opacity = opacity
        for (let i = 0; i < items.length; i++) {
          const { x, y, z, k } = items[i]
          if (mesh === leaves) {
            const age = (t * (0.035 + 0.04 * z) + x) % 1
            const breeze = t * (0.31 + k * 0.72) * wind
            const drift = (y * 23 + breeze) % 23
            if (field) scatter(y * span + breeze, z * depthSpan, 5.6 - age * 5.57)
            else
              transform.position.set(
                0.73 * (drift - 11.5) + z * 8 - 4,
                5.6 - age * 5.57,
                -0.68 * (drift - 11.5) + z * 8 - 4,
              )
            transform.rotation.set(t * 2 + x * 12, t * k * 4 - y * 6, -0.8 + cos(t * 3 + y * 6))
            transform.scale.setScalar((0.066 + k * 0.123) * Math.min(1, (1 - age) * 12))
          } else if (mesh === pollen) {
            const r = 2 + 6 * k
            if (field) {
              scatter(
                x * span + wind * t * (0.11 + 0.31 * k),
                y * depthSpan,
                0.68 + 4 * z + 0.46 * sin(t * 0.7 + k * 20),
              )
              transform.quaternion.copy(facing)
              transform.scale.setScalar(r * unit)
            } else
              place((x * W + wind * t * (7 + k * 20)) % W, H * y + 34 * sin(t * 0.7 + k * 20), 8 + 14 * z, r, r)
          } else if (mesh === rain) {
            const cycle = x + t * (0.73 + z * 0.83)
            const fall = cycle % 1
            if (field) {
              const n = Math.floor(cycle)
              scatter((y + 0.618 * n) * span + 0.46 * fall * wind, (k + 0.382 * n) * depthSpan, (1 - fall) * 12)
              transform.quaternion.copy(facing)
              transform.rotateZ(0.055 * wind)
              transform.scale.set((1.3 + 2 * k) * unit, (20 + 50 * k) * unit, 1)
            } else
              place(y * W + fall * wind * 28 - 16, fall * H, 7 + z * 14, 1.3 + 2 * k, 20 + 50 * k, 0.055 * wind)
          } else if (mesh === rings) {
            const age = (x + t * (1.2 + z)) % 1
            transform.position.set(-6 + 10 * y, 0.012, -0.8 + 2.5 * k)
            transform.rotation.set(-PI / 2, 0, 0)
            transform.scale.setScalar(0.094 * age)
          } else if (mesh === spray) {
            const u = (x + t * (0.55 + 0.38 * y)) % 1
            const horizontal = 24 + night * 51 + u * (285 - night * 94) + 70 * sin(PI * u) + z * 46
            const vertical = 421 + night * 48 + u * u * 442 + y * 45
            const r = 2.7 + k * 4
            place(horizontal, vertical, 24, r, r * (1 + u * 3), 1.4 - u * 1.44)
          } else if (mesh === lamps) {
            const [hx, hy] = anchors[i]
            const r = (i < 3 ? 120 : 46 * night) * (1 + sin(t * 3 + k * 20) * 0.055)
            place(hx, hy, 10, r, r)
          } else {
            const angle = (i * PI * 2) / items.length
            const rad = progress * (180 + 350 * z)
            if (field) {
              // Center the flash on the actor, including at a clamped camera edge.
              transform.position
                .set(cos(angle) * rad * unit, -sin(angle) * rad * unit * 0.65, 1.5)
                .applyQuaternion(facing)
                .add(field.player)
              transform.position.y += 1
              transform.quaternion.copy(facing)
              transform.rotateZ(-angle)
              transform.scale.set((5 + 18 * k) * unit, 4 * unit, 1)
            } else
              place(hero.x + cos(angle) * rad, hero.y - 89 + sin(angle) * rad * 0.65, 7, 5 + 18 * k, 4, -angle)
          }
          transform.updateMatrix()
          mesh.setMatrixAt(i, transform.matrix)
        }
        mesh.instanceMatrix.needsUpdate = true
      }
    },
  }
}

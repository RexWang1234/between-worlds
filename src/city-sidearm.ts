import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'

const { smoothstep, lerp } = T.MathUtils
const { sin, cos, PI } = Math

// Split ceramic fins wrap a luminous, open pulse channel. Chamfered profiles
// and the long top stripe keep the silhouette legible from the city camera.
function pulsePistol() {
  const gun = new T.Group()
  gun.name = 'CourierPulse'
  const shell: T.BufferGeometry[] = []
  const lights: T.BufferGeometry[] = []
  const ink = 0x172237,
    steel = 0x59677c,
    ivory = 0xe1f2ee,
    ember = 0xff5035
  function add(geometry: T.BufferGeometry, tint?: number) {
    const g = geometry.index ? geometry.toNonIndexed() : geometry
    if (tint === undefined) return lights.push(g)
    const c = new T.Color(tint)
    const data = new Float32Array(g.getAttribute('position').count * 3)
    for (let i = 0; i < data.length; i += 3) c.toArray(data, i)
    g.setAttribute('color', new T.BufferAttribute(data, 3))
    shell.push(g)
  }
  function panel(tint: number | undefined, x: number, width: number, zy: [number, number][]) {
    const path = new T.Shape(zy.map(([z, y]) => new T.Vector2(-z, y)))
    const g = new T.ExtrudeGeometry(path, {
      depth: width,
      bevelSegments: 1,
      bevelSize: 0.003,
      bevelThickness: 0.003,
    })
    add(g.rotateY(PI / 2).translate(x - width / 2, 0, 0), tint)
  }
  function cell(z: number, r: number, length: number, tint?: number) {
    add(new T.CylinderGeometry(r, r, length, 10).rotateX(PI / 2).translate(0, 0.113, z), tint)
  }

  panel(ink, 0, 0.046, [
    [-0.063, -0.096],
    [-0.013, -0.102],
    [0.059, 0.082],
    [-0.024, 0.082],
  ])
  panel(steel, 0, 0.059, [
    [-0.07, -0.105],
    [-0.008, -0.115],
    [0, -0.09],
    [-0.059, -0.077],
  ])
  panel(ink, 0, 0.09, [
    [-0.096, 0.083],
    [0.102, 0.04],
    [0.235, 0.04],
    [0.19, 0.161],
    [-0.076, 0.161],
  ])
  panel(ember, 0, 0.055, [
    [-0.104, 0.13],
    [-0.092, 0.18],
    [0.054, 0.18],
    [0.097, 0.131],
  ])
  cell(0.153, 0.074, 0.072, steel)
  cell(0.257, 0.036, 0.16)
  cell(0.347, 0.062, 0.061, ink)
  cell(0.383, 0.049, 0.015, steel)
  cell(0.394, 0.035, 0.009)
  for (const side of [-1, 1]) {
    const x = side * 0.055
    panel(ivory, x, 0.025, [
      [-0.066, 0.101],
      [0.043, 0.056],
      [0.128, 0.063],
      [0.188, 0.175],
      [-0.024, 0.175],
    ])
    panel(ivory, x, 0.028, [
      [0.118, 0.124],
      [0.306, 0.121],
      [0.418, 0.151],
      [0.379, 0.18],
      [0.098, 0.18],
    ])
    panel(steel, x, 0.028, [
      [0.119, 0.036],
      [0.313, 0.036],
      [0.397, 0.082],
      [0.154, 0.09],
    ])
    panel(undefined, x * 1.28, 0.007, [
      [0.063, 0.102],
      [0.277, 0.1],
      [0.35, 0.128],
      [0.046, 0.131],
    ])
    for (const z of [0.045, 0.082, 0.119]) {
      panel(ink, x * 1.29, 0.005, [
        [z, 0.144],
        [z + 0.013, 0.175],
        [z + 0.025, 0.175],
        [z + 0.012, 0.144],
      ])
    }
  }
  // Segmented reflex sight, luminous charge window and split copper
  // rails stay within the pistol's original reach and muzzle plane.
  for (const side of [-1, 1]) {
    const x = side * 0.036
    panel(ink, x, 0.015, [
      [-0.071, 0.166],
      [-0.025, 0.164],
      [-0.014, 0.214],
      [-0.046, 0.214],
    ])
    panel(undefined, x, 0.017, [
      [-0.073, 0.183],
      [-0.065, 0.184],
      [-0.048, 0.211],
      [-0.057, 0.211],
    ])
    panel(ember, x * 1.45, 0.018, [
      [0.158, 0.179],
      [0.304, 0.178],
      [0.358, 0.193],
      [0.178, 0.193],
    ])
    add(
      new T.CylinderGeometry(0.034, 0.034, 0.011, 10).rotateZ(PI / 2).translate(side * 0.074, 0.113, 0.008),
      ink,
    )
    add(new T.TorusGeometry(0.022, 0.005, 5, 10).rotateY(PI / 2).translate(side * 0.081, 0.113, 0.008))
  }
  add(new T.BoxGeometry(0.034, 0.018, 0.222).translate(0, 0.165, 0.127))
  const body = new T.Mesh(
    mergeGeometries(shell),
    new T.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.37,
      metalness: 0.18,
    }),
  )
  body.castShadow = true
  const core = new T.Mesh(mergeGeometries(lights), new T.MeshBasicMaterial({ color: 0x59fff7 }))
  const muzzle = new T.Object3D()
  muzzle.name = 'PulseMuzzle'
  muzzle.position.set(0, 0.113, 0.405)
  gun.add(body, core, muzzle)

  // A faceted, short-lived plasma bloom. No scene lights or camera-facing
  // sprites, so its direction follows the wrist even during an aerial turn.
  const flare = new T.Group()
  muzzle.add(flare)
  const spark = new T.MeshBasicMaterial({
    color: 0xc6ffff,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const burst = new T.OctahedronGeometry(1)
  for (const angle of [0, PI / 2]) {
    const streak = new T.Mesh(burst, spark)
    streak.scale.set(0.28, 0.036, 0.104)
    streak.rotation.z = angle + 0.34
    streak.position.z = 0.097
    flare.add(streak)
  }
  const plume = new T.Mesh(burst, new T.MeshBasicMaterial({ color: 0x73fffa }))
  plume.scale.set(0.088, 0.088, 0.292)
  plume.position.z = 0.263
  flare.add(plume)
  flare.visible = false
  return { gun, muzzle, flare, spark, core }
}

// Two-link reach in the spine frame. Wrist landmarks are sockets in the
// courier GLB, so the orientation must be solved on the skinned forearm.
function reachArm() {
  const ray = new T.Vector3(),
    pole = new T.Vector3(),
    upper = new T.Vector3(),
    lower = new T.Vector3()
  const x = new T.Vector3(),
    y = new T.Vector3(),
    z = new T.Vector3()
  const frame = new T.Matrix4(),
    shoulder = new T.Quaternion(),
    elbow = new T.Quaternion()
  function point(q: T.Quaternion, direction: T.Vector3) {
    y.copy(direction).normalize().negate()
    z.crossVectors(x, y).normalize()
    x.crossVectors(y, z)
    q.setFromRotationMatrix(frame.makeBasis(x, y, z))
  }
  return (
    arm: T.Object3D,
    fore: T.Object3D,
    hand: T.Object3D,
    wrist: T.Vector3,
    weight: number,
    folded = false,
  ) => {
    const a = fore.position.length(),
      b = hand.position.length()
    ray.subVectors(wrist, arm.position)
    const length = Math.min(ray.length(), a + b - 0.003)
    const projection = (length * length + a * a - b * b) / (2 * length)
    ray.normalize()
    pole.set(folded ? -1 : Math.sign(arm.position.x) * 0.27, folded ? -0.38 : -1, 0)
    pole.addScaledVector(ray, -pole.dot(ray)).normalize()
    upper
      .copy(ray)
      .multiplyScalar(projection)
      .addScaledVector(pole, Math.sqrt(a * a - projection * projection))
    lower.copy(ray).multiplyScalar(length).sub(upper)
    x.crossVectors(lower, upper).normalize()
    point(shoulder, upper)
    // Bring the thumb back up as the wrist approaches the sight line.
    if (!folded) x.lerp(pole.set(1, 0, 0), 0.86)
    point(elbow, lower)
    arm.quaternion.slerp(shoulder, weight)
    fore.quaternion.slerp(elbow.premultiply(shoulder.invert()), weight)
  }
}

export function sidearm(root: T.Group, joints: T.Object3D[]) {
  const [hip, chest, head, , , , arm, fore, hand, , , , left, leftFore, leftHand] = joints
  const spine = head.parent ?? root
  const { gun, muzzle, flare, spark, core } = pulsePistol()
  hand.add(gun)
  gun.position.set(0.008, -0.01, 0.006)
  const reach = reachArm()
  const angles = new T.Euler(0, 0, 0, 'YXZ')
  const torso = new T.Quaternion(),
    toSpine = new T.Quaternion(),
    q = new T.Quaternion()
  const wrist = new T.Vector3(),
    offset = new T.Vector3()
  const ready = new T.Quaternion(),
    tuck = new T.Quaternion().setFromEuler(angles.set(0.2, PI / 2 + 0.12, -0.34))

  function pose(
    shotAge: number,
    aim: number,
    roll: number,
    moving: number,
    reduced: boolean,
    pitch: number,
    air = 0,
  ) {
    const fold = smoothstep(roll, 0, 0.18) * (1 - smoothstep(roll, 0.8, 1))
    const weight = aim * (1 - fold)
    const bloom = shotAge >= 0 && roll < 0 ? 1 - smoothstep(shotAge, 0.012, 0.075) : 0
    flare.visible = !reduced && bloom > 0
    flare.scale.setScalar(bloom)
    spark.opacity = bloom
    core.material.color.setRGB(0.1 + 0.9 * bloom, 1, 0.93)
    // The pulse leaves first. The wrist lifts over ~2 frames, the shoulders
    // absorb the recoil one frame later, then both settle before the next shot.
    const kick =
      smoothstep(shotAge, 0, 0.034) * (1 - smoothstep(shotAge, 0.034, 0.145)) * (reduced ? 0.32 : 1)
    const brace =
      smoothstep(shotAge, 0.016, 0.061) * (1 - smoothstep(shotAge, 0.061, 0.18)) * (reduced ? 0.32 : 1)

    // Carry low at rest. Retain part of the running arm pump without
    // swinging the muzzle through the legs on acceleration or landing.
    arm.rotation.set(lerp(0.09 + arm.rotation.x * 0.29, 0.14, air), -0.05, -0.21 - 0.08 * moving)
    fore.rotation.set(
      lerp(-0.66 - 0.45 * moving + fore.rotation.x * 0.23, -1.97, air),
      0.05 + 0.2 * air,
      0.065,
    )
    ready
      .copy(arm.quaternion)
      .multiply(fore.quaternion)
      .multiply(q.setFromEuler(angles.set(1.72, 0, 0.12)))
    if (weight > 0) {
      const lean = 0.15 + 0.082 * moving - 0.08 * pitch - 0.054 * brace
      torso.setFromEuler(angles.set(lean, 0.032 - 0.051 * brace, -0.036))
      toSpine.copy(torso).invert()
      q.copy(hip.quaternion).invert().multiply(torso)
      spine.quaternion.slerp(q, weight)
      head.quaternion.slerp(q.setFromEuler(angles.set(-lean - 0.71 * pitch + 0.035, -0.08, 0.046)), weight)
      const reachZ = 0.538 - 0.045 * kick
      wrist.set(-0.042, 0.05 + reachZ * sin(pitch) + 0.034 * kick, reachZ * cos(pitch))
      wrist.applyQuaternion(toSpine).add(chest.position)
      reach(arm, fore, hand, wrist, weight)
      const rise = pitch + 0.165 * kick
      q.setFromEuler(angles.set(-rise, 0, -0.058 - 0.056 * kick)).premultiply(toSpine)
      ready.slerp(q, weight)
      offset.set(0.084, -0.021, 0.003).applyQuaternion(q)
      reach(left, leftFore, leftHand, wrist.add(offset), weight)
    }
    if (fold > 0) {
      reach(arm, fore, hand, wrist.set(-0.155, 0.245, 0.245), fold, true)
      ready.slerp(tuck, fold)
    }
    // Keep a fixed palm attachment while compensating for elbow swivel.
    gun.quaternion
      .copy(arm.quaternion)
      .multiply(fore.quaternion)
      .multiply(hand.quaternion)
      .invert()
      .multiply(ready)
  }

  return { muzzle, pose }
}

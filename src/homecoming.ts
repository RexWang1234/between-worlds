import * as T from 'three/webgpu'
import { smoothstep, uv } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { overStreet, azimuth, pitch } from './region-view.ts'
import { sites, type Area } from './world.ts'

// One sky lantern per household. Keep the last one over the empty hook,
// visible even from the far side of the square where the journey ends.
const homes = [
  [-1290, 166, 0.77],
  [-977, 224, 0.94],
  [-765, 132, 0.64],
  [-355, 185, 0.84],
  [230, 225, 0.93],
  [495, 139, 0.62],
  [734, 206, 0.81],
  [1310, 169, 0.69],
  [1795, 185, 0.84],
  [1995, 245, 0.99],
  [2380, 153, 0.73],
  [2748, 204, 0.92],
  [1025, 248, 1.1],
]

function lantern(future: boolean) {
  const parts: T.BufferGeometry[] = []
  const rim = future ? 0x102937 : 0x852c21
  const trim = future ? 0x7ffff5 : 0xffc35e
  const silk = future ? 0xff8d31 : 0xff6925
  const add = (g: T.BufferGeometry, hex: number) => {
    const count = g.attributes.position.count
    const pigment = new T.BufferAttribute(new Float32Array(count * 3), 3)
    const c = new T.Color(hex)
    for (let i = 0; i < count; i++) pigment.setXYZ(i, c.r, c.g, c.b)
    g.setAttribute('color', pigment)
    parts.push(g)
    return g
  }
  // Faceted silk is brighter near the open flame. Colour each ring of the
  // profile, keeping the finer brass bands sharp at the gameplay camera.
  const rings = [
    [0.136, -0.226, rim],
    [0.17, -0.176, 0xffb440],
    [0.203, -0.063, 0xffed98],
    [0.232, 0.094, silk],
    [0.229, 0.169, 0xe8431a],
    [0.204, 0.199, rim],
    [0, 0.211, silk],
  ]
  const paper = add(
    new T.LatheGeometry(
      rings.map(([r, y]) => new T.Vector2(r, y)),
      10,
    ),
    silk,
  )
  for (let i = 0; i < paper.attributes.color.count; i++) {
    const tone = new T.Color(rings[i % rings.length][2])
    if (Math.floor(i / rings.length) % 2) tone.multiplyScalar(0.81)
    paper.attributes.color.setXYZ(i, tone.r, tone.g, tone.b)
  }
  const cap = (hex: number, r: number, y: number, h: number) => {
    add(new T.CylinderGeometry(r, r * 0.96, h, 10).translate(0, y, 0), hex)
  }
  cap(rim, 0.216, 0.191, 0.037)
  cap(trim, 0.22, 0.175, 0.013)
  cap(rim, 0.174, -0.208, 0.043)
  cap(trim, 0.175, -0.191, 0.013)
  cap(0xffefac, 0.095, -0.232, 0.035)
  // The three petals are the little lotus embroidered in the final scene.
  for (const j of [-1, 0, 1]) {
    add(
      new T.SphereGeometry(1, 7, 5)
        .scale(0.027, j ? 0.061 : 0.074, 0.019)
        .rotateZ(-j * 0.74)
        .translate(j * 0.052, -0.041 - Math.abs(j) * 0.024, 0.203),
      rim,
    )
  }
  if (future) {
    for (const y of [-0.264, 0.245]) {
      add(new T.TorusGeometry(0.235, 0.012, 5, 20).rotateX(Math.PI / 2).translate(0, y, 0), trim)
      for (const side of [-1, 1]) {
        add(new T.BoxGeometry(0.046, 0.06, 0.062).translate(0.231 * side, y, 0), rim)
      }
    }
    for (const x of [-0.074, 0, 0.074]) {
      const h = x ? 0.096 : 0.184
      add(new T.BoxGeometry(0.013, h, 0.013).translate(x, -0.252 - h / 2, 0), trim)
    }
  } else {
    cap(rim, 0.013, -0.277, 0.082)
    cap(trim, 0.031, -0.315, 0.042)
    add(new T.CylinderGeometry(0.021, 0.049, 0.142, 7).translate(0, -0.4, 0), 0xe63016)
    cap(trim, 0.042, -0.425, 0.013)
  }
  return mergeGeometries(parts)
}

export function homecoming(scene: T.Scene) {
  const root = new T.Group()
  root.name = '第十三盏灯'
  root.visible = false
  scene.add(root)
  const silk = new T.MeshBasicMaterial({ vertexColors: true })
  const shells = [false, true].map((future) => new T.InstancedMesh(lantern(future), silk, homes.length))
  const glow = new T.MeshBasicNodeMaterial({
    color: 0xff862a,
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  glow.opacityNode = smoothstep(0.01, 0.5, uv().sub(0.5).length()).oneMinus().pow(2.5).mul(0.55)
  const haloes = new T.InstancedMesh(new T.PlaneGeometry(1.6, 1.6), glow, homes.length)
  for (const mesh of [...shells, haloes]) {
    mesh.frustumCulled = false
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    root.add(mesh)
  }
  const positions = homes.map(([x, y]) => overStreet(x, y).multiplyScalar(sites.market.scale))
  const side = new T.Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth))
  const pivot = new T.Object3D()
  return (id: Area, future: boolean, time: number, reduced: boolean, finished: boolean) => {
    root.visible = finished && id === 'market'
    if (!root.visible) return
    const current = shells[Number(future)]
    current.visible = true
    shells[Number(!future)].visible = false
    // Two short beats and a long one, echoing the knock on the bridge.
    const beat = time % 7
    const note = (start: number, length: number) =>
      Math.sin(Math.PI * T.MathUtils.clamp((beat - start) / length, 0, 1)) ** 2
    const answer = reduced ? 0 : note(0, 0.43) + note(0.68, 0.43) + note(1.38, 1.14)
    positions.forEach((point, i) => {
      const size = homes[i][2]
      const wave = reduced ? 0 : Math.sin(0.39 * time + i * 1.3)
      const sway = reduced ? 0 : Math.sin(0.66 * time + i * 2.5)
      pivot.position.copy(point).addScaledVector(side, wave * 0.72)
      pivot.position.y += sway * 0.21
      pivot.rotation.set(-0.18, azimuth + 0.2 * wave, 0.107 * wave - 0.047 * sway, 'YXZ')
      pivot.scale.setScalar(size)
      pivot.updateMatrix()
      current.setMatrixAt(i, pivot.matrix)
      pivot.rotation.set(-pitch, azimuth, 0, 'YXZ')
      pivot.scale.setScalar(size * (1 + 0.04 * sway + (i === homes.length - 1 ? 0.67 * answer : 0)))
      pivot.updateMatrix()
      haloes.setMatrixAt(i, pivot.matrix)
    })
    current.instanceMatrix.needsUpdate = true
    haloes.instanceMatrix.needsUpdate = true
  }
}

import * as T from 'three/webgpu'
// Three tapered streaks follow real displacement. A dash into a wall has
// almost no trail, and the tail catches up after the burst ends.
export function dashTrail(scene: T.Scene) {
  const material = new T.MeshBasicMaterial({ transparent: true, depthWrite: false, blending: T.AdditiveBlending })
  const lines = new T.InstancedMesh(new T.ConeGeometry(1, 1, 6).rotateX(Math.PI / 2), material, 3)
  const start = new T.Vector3(),
    tip = new T.Vector3(),
    back = new T.Vector3()
  const temp = new T.Object3D()
  lines.visible = false
  lines.frustumCulled = false
  scene.add(lines)
  let life = 0
  function launch(at: T.Vector3, future: boolean) {
    start.copy(at)
    life = 0.33
    material.color.set(future ? 0x54faff : 0xffcd70)
  }
  function draw(dt: number, at: T.Vector3, clear: boolean) {
    life = clear ? 0 : Math.max(0, life - dt)
    lines.visible = life > 0 && start.distanceToSquared(at) > 0.02
    if (!lines.visible) return
    const fade = Math.min(1, life / 0.15)
    material.opacity = 0.77 * fade
    for (let i = 0; i < 3; i++) {
      tip.copy(at)
      tip.y += 0.54 + i * 0.31
      back.copy(start)
      back.y += 0.44 + i * 0.36
      back.lerp(tip, 1 - (i === 1 ? 0.97 : i === 0 ? 0.62 : 0.78) * fade)
      temp.position.lerpVectors(tip, back, 0.5)
      temp.lookAt(back)
      const size = i === 1 ? 0.046 : 0.023
      temp.scale.set(size, size, back.distanceTo(tip))
      temp.updateMatrix()
      lines.setMatrixAt(i, temp.matrix)
    }
    lines.instanceMatrix.needsUpdate = true
  }
  return { launch, draw }
}

export function bursts(scene: T.Scene) {
  const rings = Array.from({ length: 6 }, () => {
    const circle = new T.Mesh(
      new T.RingGeometry(0.955, 1, 52).rotateX(-Math.PI / 2),
      new T.MeshBasicMaterial({ transparent: true, depthWrite: false, side: T.DoubleSide }),
    )
    scene.add(circle)
    circle.visible = false
    return { circle, life: 0, radius: 1 }
  })
  const shards = new T.InstancedMesh(new T.BoxGeometry(1, 1, 1), new T.MeshBasicMaterial(), 128)
  const temp = new T.Object3D(),
    tint = new T.Color()
  let cursor = 0,
    which = 0
  shards.frustumCulled = false
  const pool = Array.from({ length: 128 }, () => ({
    pos: new T.Vector3(),
    vel: new T.Vector3(),
    life: 0,
    wood: false,
  }))
  temp.scale.setScalar(0)
  temp.updateMatrix()
  for (let i = 0; i < 128; i++) {
    shards.setColorAt(i, tint)
    shards.setMatrixAt(i, temp.matrix)
  }
  scene.add(shards)
  function emit(kind: string, at: T.Vector3, future: boolean) {
    const strong = ['slam', 'break', 'kill', 'wall', 'launch', 'clash'].includes(kind)
    const jump = ['jump', 'double', 'spring', 'land', 'dash', 'airSwap'].includes(kind)
    const wood = kind === 'break'
    const col =
      kind === 'hurt' ? 0xff3824 : kind === 'light' || kind === 'gate' ? 0xffc942 : future ? 0x57faff : 0xffcd74
    if (strong || jump || kind === 'dodge' || kind === 'light' || kind === 'gate') {
      const r = rings[which++ % rings.length]
      r.circle.position.copy(at).y += 0.06
      r.life = 1
      r.radius = kind === 'slam' ? 2.32 : strong ? 1.06 : kind === 'land' ? 0.58 : 0.79
      r.circle.material.color.set(col)
    }
    if (['shift', 'windup', 'slash'].includes(kind)) return
    const n = strong ? 21 : jump ? 7 : 10
    for (let i = 0; i < n; i++) {
      const id = cursor++ % 128,
        p = pool[id],
        a = i * 2.4,
        speed = (0.55 + Math.random()) * (jump ? 1.7 : 3.75)
      p.pos.copy(at).y += jump || kind === 'slam' || kind === 'light' ? 0.12 : wood ? 0.42 : 1.0
      p.vel.set(Math.cos(a) * speed, (wood ? 3.5 : 1.2) + Math.random() * 3, Math.sin(a) * speed)
      p.life = wood ? 0.56 : jump ? 0.21 : 0.31
      p.wood = wood
      shards.setColorAt(id, tint.set(wood && i % 3 ? (future ? 0x22495d : 0x925122) : i % 4 ? col : 0xffffff))
    }
    shards.instanceColor!.needsUpdate = true
  }
  function draw(dt: number, clear: boolean) {
    for (const r of rings) {
      if (clear) r.life = 0
      r.life = Math.max(0, r.life - dt * 3.2)
      r.circle.visible = r.life > 0
      if (r.life > 0) {
        r.circle.scale.setScalar(r.radius * (1 - 0.92 * r.life * r.life))
        r.circle.material.opacity = r.life * 0.84
      }
    }
    shards.visible = false
    for (const [i, p] of pool.entries()) {
      if (p.life <= 0) continue
      if (clear) p.life = 0
      p.life = Math.max(0, p.life - dt)
      p.pos.addScaledVector(p.vel, dt)
      p.vel.y -= dt * 19
      if (p.pos.y < 0) {
        p.vel.y *= -0.26
        p.pos.y = 0.022
      }
      temp.position.copy(p.pos)
      if (p.wood) {
        temp.rotation.set(6 * p.life, i, 13 * p.life + i)
        temp.scale.set(0.14, 0.066, 0.26)
      } else {
        temp.lookAt(p.vel.clone().add(p.pos))
        temp.scale.set(0.022, 0.022, 0.153)
      }
      temp.scale.multiplyScalar(Math.min(1, p.life * 8))
      temp.updateMatrix()
      shards.setMatrixAt(i, temp.matrix)
      shards.visible = true
    }
    if (shards.visible) shards.instanceMatrix.needsUpdate = true
  }
  return { emit, draw }
}

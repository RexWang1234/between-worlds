import * as T from 'three/webgpu'
import type { CityGame } from './city-game'
import type { Finisher } from './run-combat'

const { sin, cos, PI } = Math

// Two tapered edges travelling along the same sweep, a pale leading edge
// and a coloured falloff. The geometry is shared by every strike.
function sweep(span: number, inner: number, outer: number) {
  const verts: number[] = [],
    faces: number[] = []
  for (let i = 0; i <= 40; i++) {
    const u = i / 40,
      a = (u - 0.5) * span
    const width = Math.pow(sin(u * PI), 0.76)
    for (const r of [1 - inner * width, 1 - outer * width]) verts.push(r * sin(a), 0, r * cos(a))
    if (i < 40) {
      const n = i * 2
      faces.push(n, n + 1, n + 2, n + 1, n + 3, n + 2)
    }
  }
  const g = new T.BufferGeometry()
  g.setAttribute('position', new T.Float32BufferAttribute(verts, 3))
  g.setIndex(faces)
  return g
}

export function cityImpact(scene: T.Scene, game: CityGame) {
  const blade = [sweep(2.7, 0.028, 0), sweep(2.7, 0.175, 0.025)]
  const burst = [sweep(1.1, 0.024, 0), sweep(1.1, 0.121, 0.02)]
  const strokes = Array.from({ length: 8 }, () => {
    const root = new T.Group()
    const bands = blade.map((geometry) => {
      const m = new T.Mesh(
        geometry,
        new T.MeshBasicMaterial({ transparent: true, side: T.DoubleSide, depthWrite: false }),
      )
      root.add(m)
      return m
    })
    root.visible = false
    scene.add(root)
    return { root, bands }
  })
  const cut = new T.Group()
  const edges = [
    [4.7, 0.021, 0, 1],
    [4.7, 0.146, 0.021, 0.7],
    [3.3, 0.255, 0.15, 0.35],
    [2.25, 0.011, 0, 0.8],
    [1.48, 0.023, 0, 0.86],
  ].map(([span, inside, outside, alpha], i) => {
    const band = new T.Mesh(
      sweep(span, inside, outside),
      new T.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
        side: T.DoubleSide,
      }),
    )
    band.scale.setScalar(i === 4 ? 0.78 : i === 3 ? 1.065 : 1)
    band.rotation.y = i > 2 ? i * 1.67 : 0
    cut.add(band)
    return { band, alpha }
  })
  scene.add(cut)
  // Blade sparks originate at an actual hit, including ordinary attacks.
  // Independent slots keep simultaneous contacts visible for crowd hits.
  const flare = Array.from({ length: 6 }, () => {
    const mesh = new T.Mesh(
      new T.OctahedronGeometry(),
      new T.MeshBasicMaterial({
        transparent: true,
        depthWrite: false,
      }),
    )
    mesh.visible = false
    const cross = mesh.clone()
    scene.add(mesh, cross)
    return { mesh, cross, start: -1 }
  })
  let flashIndex = 0
  function flash(at: T.Vector3) {
    const f = flare[flashIndex++ % flare.length]
    f.start = game.time
    f.mesh.position.copy(at).y += 0.96
    f.cross.position.copy(f.mesh.position)
    f.mesh.material.color.set(game.tech ? 0xbfffff : 0xfff3b9)
    const angle = flashIndex % 2 ? 0.56 : -0.52
    f.mesh.rotation.set(0, 0, angle)
    f.cross.rotation.set(0, 0, angle + PI / 2)
  }
  let kind: Finisher = 'dash',
    begin = -1,
    heading = 0
  function trigger(action: Finisher, at: T.Vector3) {
    kind = action
    const dive = kind === 'plunge',
      pair = kind === 'relay'
    heading = game.fight.facing ?? game.player.gait.angle
    begin = game.time
    strokes.forEach(({ root, bands }, i) => {
      root.visible = i < (dive ? 8 : 2)
      if (!root.visible) return
      const cool = (pair && i === 1) !== game.tech
      bands[0].material.color.set(cool ? 0xe7ffff : 0xfffbd7)
      bands[1].material.color.set(cool ? 0x0bdaff : 0xffa028)
      for (let k = 0; k < 2; k++) bands[k].geometry = (dive ? burst : blade)[k]
      root.position.copy(at)
      root.position.y += dive ? 0.1 + i * 0.011 : 1.02
    })
  }
  function draw(reset: boolean) {
    const p = game.player
    cut.visible = !reset && game.street.cutLeft > 0
    if (cut.visible) {
      const t = 1 - game.street.cutLeft / 0.38
      const cool = game.street.cutTech
      cut.position.copy(p.position).y += 0.74 - 0.52 * t
      cut.scale.setScalar(2.68 * (0.64 + 0.36 * Math.sin(Math.PI * Math.sqrt(t))))
      cut.rotation.set(0.28, (cool ? -1 : 1) * (t * 6.3 - 0.7) + p.gait.angle, 0.15, 'YXZ')
      edges.forEach(({ band, alpha }, i) => {
        band.material.color.set(
          i === 0 ? 0xfffce6 : cool ? (i === 2 ? 0x578aff : 0x37efff) : i === 2 ? 0xe17423 : 0xffcd60,
        )
        band.material.opacity = alpha * (1 - T.MathUtils.smoothstep(t, 0.38, 1))
      })
    }
    for (const f of flare) {
      if (reset) f.start = -1
      const u = (game.time - f.start) / 0.18
      f.mesh.visible = f.cross.visible = u < 1
      if (u >= 1) continue
      const v = (1 - u) ** 2
      f.mesh.scale.set(1.29 * v, 0.067, 0.08)
      f.cross.scale.set(0.75 * v, 0.045, 0.06)
      f.mesh.material.opacity = 1 - u
    }
    if (begin < 0) return
    const dive = kind === 'plunge',
      pair = kind === 'relay'
    const t = (game.time - begin) / (dive ? 0.42 : pair ? 0.36 : 0.28)
    if (reset || t >= 1) {
      begin = -1
      for (const s of strokes) s.root.visible = false
      return
    }
    const progress = 1 - (1 - t) ** 3
    strokes.forEach(({ root, bands }, i) => {
      if (!root.visible) return
      const dir = i % 2 ? 1 : -1
      if (dive) {
        root.rotation.set(0, (i * PI) / 4 + progress * 0.88, 0)
        root.scale.setScalar((i % 2 ? 2.8 : 3.48) * (0.24 + progress * 0.76))
      } else {
        const r = kind === 'dash' ? 2.8 : 2.19
        const sweep = pair ? dir : kind === 'counter' ? -1 : 1
        root.rotation.set(
          0,
          heading + (progress - 0.64) * sweep * 1.47,
          dir * (pair ? 0.39 : kind === 'counter' ? 0.32 : 0.15),
          'YXZ',
        )
        root.scale.setScalar(r * (0.78 + 0.22 * progress) * (pair || !i ? 1 : 0.78))
      }
      const fade = 1 - T.MathUtils.smoothstep(t, 0.1, 1)
      bands[0].material.opacity = fade * 0.98
      bands[1].material.opacity = fade * 0.62
    })
  }
  return { trigger, draw, flash }
}

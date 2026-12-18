import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { CityGame } from './city-game.ts'
const { sin, cos, PI } = Math

type Point = [number, number, number]
const sides = [-1, 1]
const metal = new T.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.59,
  metalness: 0.16,
  side: T.DoubleSide,
})
const bright = new T.MeshBasicMaterial({ vertexColors: true, side: T.DoubleSide })

// Bake each rigid part once. The live model and the one on the shop counter
// share the same geometry, including the individually hinged wings and fins.
export function inlay(parent: T.Group) {
  const bins: T.BufferGeometry[][] = [[], []]
  function add(shape: T.BufferGeometry, color: number, lit = false) {
    const g = shape.index ? shape.toNonIndexed() : shape
    if (g !== shape) shape.dispose()
    const tint = new T.Color(color)
    const rgb = new T.BufferAttribute(new Float32Array(g.attributes.position.count * 3), 3)
    for (let i = 0; i < rgb.count; i++) rgb.setXYZ(i, tint.r, tint.g, tint.b)
    g.setAttribute('color', rgb)
    g.deleteAttribute('uv')
    bins[+lit].push(g)
  }
  return {
    facet(color: number, a: Point, b: Point, c: Point, lit = false) {
      const geo = new T.BufferGeometry()
      geo.setAttribute('position', new T.Float32BufferAttribute([...a, ...b, ...c], 3))
      geo.computeVertexNormals()
      add(geo, color, lit)
    },
    oval(color: number, x: number, y: number, z: number, w: number, h: number, d: number, lit = false) {
      add(new T.SphereGeometry(1, 12, 8).scale(w, h, d).translate(x, y, z), color, lit)
    },
    disc(color: number, x: number, y: number, z: number, r: number, h: number, lit = false, sides = 16) {
      add(new T.CylinderGeometry(r, r, h, sides).translate(x, y, z), color, lit)
    },
    box(color: number, x: number, y: number, z: number, w: number, h: number, d: number, lit = false) {
      add(new T.BoxGeometry(w, h, d).translate(x, y, z), color, lit)
    },
    add,
    bake() {
      bins.forEach((set, i) => {
        if (!set.length) return
        const mesh = new T.Mesh(mergeGeometries(set), i ? bright : metal)
        mesh.castShadow = mesh.receiveShadow = !i
        parent.add(mesh)
        set.forEach((g) => g.dispose())
      })
    },
  }
}

const pearl = 0xfff3d4,
  ink = 0x182337,
  brass = 0xffbd56,
  cyan = 0x43faff,
  vermilion = 0xf74e28
function createBird(bot: boolean) {
  const body = new T.Group(),
    frame = inlay(body)
  if (bot) {
    frame.box(ink, 0, 0, 0, 0.49, 0.052, 0.08)
    frame.oval(ink, 0, 0, 0, 0.21, 0.154, 0.24)
    frame.oval(0xe4f7ff, 0, 0.07, -0.03, 0.214, 0.11, 0.228)
    for (const end of sides) {
      frame.oval(cyan, 0, 0, 0.21 * end, 0.108, 0.028, 0.035, true)
      frame.oval(0xfeaa45, 0.097 * end, 0.16, -0.03, 0.022, 0.012, 0.064, true)
    }
  } else {
    // The fold at the long edge runs unbroken from the beak to the tail.
    const bill: Point = [0, 0.228, 0.48],
      head: Point = [0, 0.307, 0.29]
    for (const k of sides) {
      const flank: Point = [0.11 * k, -0.064, 0.1]
      const eye: Point = [0.039 * k, 0.265, 0.293]
      frame.facet(pearl, [0, 0.134, 0.02], flank, [0, 0.18, -0.55])
      frame.facet(0xe59d56, [0, -0.158, -0.03], flank, [0, 0.18, -0.55])
      frame.facet(pearl, [0, 0.134, 0.02], flank, head)
      frame.facet(0xffb73d, head, eye, flank)
      frame.facet(pearl, [0, -0.158, -0.03], flank, eye)
      frame.facet(ink, head, bill, eye)
      frame.oval(ink, 0.031 * k, 0.27, 0.28, 0.015, 0.016, 0.016)
    }
    frame.oval(vermilion, 0, 0.3, 0.273, 0.044, 0.032, 0.056)
  }
  frame.bake()
  for (const k of sides) {
    const wing = new T.Group(),
      feather = inlay(wing)
    if (bot) {
      wing.position.x = k * 0.365
      for (const lit of [false, true])
        feather.add(
          new T.TorusGeometry(0.151, lit ? 0.012 : 0.035, 6, 24)
            .rotateX(PI / 2)
            .translate(0, lit ? 0.033 : 0, 0),
          lit ? cyan : 0x7895b0,
          lit,
        )
      feather.disc(brass, 0, 0, 0, 0.034, 0.072, true)
      feather.box(cyan, 0, 0, 0, 0.27, 0.012, 0.024, true)
    } else {
      const tip: Point = [0.59 * k, 0.056, -0.325]
      const root: Point = [0, 0.05, -0.04]
      feather.facet(0xffedd0, root, tip, [0.058 * k, 0.012, 0.16])
      feather.facet(0xf9b751, root, tip, [0.05 * k, 0, -0.207])
      feather.facet(0xb13629, tip, [0.4 * k, 0.058, -0.155], [0.422 * k, 0.05, -0.292], true)
    }
    feather.bake()
    body.add(wing)
  }
  return body
}

function createKoi(bot: boolean) {
  const body = new T.Group(),
    frame = inlay(body)
  const red = bot ? 0xff5578 : vermilion,
    white = bot ? 0x6586b7 : pearl
  frame.oval(white, 0, 0, 0, 0.154, 0.174, 0.38)
  frame.oval(red, 0, 0.101, 0.165, 0.119, 0.087, 0.145, bot)
  frame.oval(bot ? ink : vermilion, 0, 0.06, -0.193, 0.127, 0.097, 0.124)
  frame.facet(brass, [0, 0.12, 0.1], [0, 0.22, -0.244], [0, 0.07, -0.24], bot)
  for (const k of sides) {
    frame.oval(ink, 0.083 * k, 0.034, 0.269, 0.047, 0.056, 0.051)
    frame.oval(bot ? cyan : brass, 0.107 * k, 0.045, 0.292, 0.029, 0.032, 0.028, true)
    frame.oval(ink, 0.124 * k, 0.052, 0.301, 0.016, 0.015, 0.015)
    frame.oval(0xfff5d5, 0.13 * k, 0.062, 0.311, 0.009, 0.009, 0.009, true)
    for (let i = 0; i < 4; i++) {
      const r = 0.15 - i * i * 0.002
      frame.oval(bot ? cyan : brass, k * r, 0.038, 0.087 - i * 0.077, 0.007, 0.026, 0.026, true)
    }
    const tip: Point = [0.343 * k, 0.032, -0.18]
    frame.facet(red, [0.131 * k, 0, 0.14], tip, [0.181 * k, -0.04, -0.067], bot)
    frame.facet(brass, [0.131 * k, 0, 0.14], tip, [0.343 * k, 0.032, -0.14], true)
    frame.facet(white, [0.181 * k, -0.04, -0.067], tip, [0.073 * k, -0.046, -0.08])
  }
  frame.bake()
  const tail = new T.Group(),
    fin = inlay(tail)
  tail.position.z = -0.26
  for (const k of sides) {
    const tip: Point = [0.168 * k, 0.201 * k, -0.36]
    fin.facet(red, [0, 0, 0.045], tip, [0, 0, -0.261], bot)
    fin.facet(brass, [0, 0, 0.045], tip, [0.136 * k, 0.22 * k, -0.357], true)
    fin.facet(white, [0, 0, -0.261], tip, [0.064 * k, 0.054 * k, -0.314])
  }
  fin.bake()
  body.add(tail)
  return body
}

// Index by style, then realm. Only the selected item is attached for drawing.
export function companionModels() {
  const models = [createBird(false), createBird(true), createKoi(false), createKoi(true)]
  return function mount(parent: T.Group) {
    const options = models.map((body) => {
      const model = body.clone()
      // Keep the miniature readable under the shadow of an overhanging eave.
      model.traverse((part) => {
        part.receiveShadow = false
      })
      return model
    })
    parent.add(...options)
    return (t: number, night: boolean, choice: number) => {
      const index = 2 * choice + +night
      options.forEach((body, i) => (body.visible = i === index))
      const body = options[index],
        parts = body.children,
        end = parts.length - 1
      if (choice) {
        parts[end].rotation.y = 0.61 * sin(t * 7)
        body.rotation.y = 0.144 * sin(t * 7 - 1.4)
      } else if (night) {
        parts[end].rotation.y = -(parts[end - 1].rotation.y = 18 * t)
      } else {
        parts[end].rotation.z = -(parts[end - 1].rotation.z = 0.16 + 0.62 * sin(t * 10))
      }
    }
  }
}

export function follower(scene: T.Scene, game: CityGame, models: ReturnType<typeof companionModels>) {
  const pet = new T.Group(),
    animate = models(pet),
    target = new T.Vector3()
  pet.visible = false
  scene.add(pet)
  return (t: number, dt: number, snap: boolean) => {
    const { player: p, tours, night } = game
    const first = !pet.visible
    pet.visible = tours.equipped.has(0)
    if (!pet.visible) return
    const choice = tours.style[0],
      angle = p.gait.angle
    const side = 1.08 + sin(t * 1.6) * 0.085
    target.copy(p.position)
    target.x += side * cos(angle) - 0.78 * sin(angle)
    target.z -= side * sin(angle) + 0.78 * cos(angle)
    target.y += 1.57 + 0.136 * sin(t * 3.7)
    const blend = snap || first ? 1 : 1 - Math.exp(-7 * dt)
    pet.rotation.y += Math.atan2(sin(angle - pet.rotation.y), cos(angle - pet.rotation.y)) * blend
    pet.position.lerp(target, blend)
    pet.rotation.x = choice ? -0.13 * sin(t * 3.7) : night ? Math.min(0.3, p.gait.speed * 0.037) : 0
    pet.rotation.z = choice ? 0.11 * sin(t * 3.9) : 0
    animate(t, night, choice)
  }
}

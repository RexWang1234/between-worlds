import * as T from 'three/webgpu'
import type { Site } from './city-map.ts'
import {
  atlas,
  plaque,
  type Display,
  grid,
  plain,
  grain,
  panel,
  frieze,
  windowPane,
  entrance,
  roof,
  fabric,
  screen,
  oculus,
  shutter,
  dado,
  silk,
  arch,
  shopGlass,
  sunshade,
} from './city-building-art.ts'

type P = [number, number, number]
const { sin, cos, abs, PI, max, min, floor, round } = Math
const sides = [-1, 1]
// Each structure has independent materials for the foreground cutaway.
// Draw all solids in one batch, light sources in another, lettering in a third.
const cube = new T.BoxGeometry(1, 1, 1)
// Front-only trim never exposes a rear face. Balusters connect to the
// rail and slab, so their end caps are also safe to leave out.
function selectFaces(indices: number[]) {
  const shape = new T.BufferGeometry()
  for (const name of ['position', 'uv']) {
    const { itemSize, array } = cube.attributes[name]
    const values = indices.flatMap((i) => Array.from(array.slice(i * 4 * itemSize, (i + 1) * 4 * itemSize)))
    shape.setAttribute(name, new T.Float32BufferAttribute(values, itemSize))
  }
  shape.setIndex(indices.flatMap((_, i) => [0, 2, 1, 2, 3, 1].map((index) => index + i * 4)))
  return shape
}
const trim = selectFaces([0, 1, 2, 3, 4])
const post = selectFaces([0, 1, 4, 5])
const paper = new T.PlaneGeometry(1, 1)
const leaf = new T.BufferGeometry()
leaf.setAttribute(
  'position',
  new T.Float32BufferAttribute([0, 0, -1, -0.51, 0, -0.24, 0, 0.18, -0.11, 0.48, 0.02, -0.31, 0, 0, 1], 3),
)
leaf.setAttribute('uv', new T.Float32BufferAttribute(new Float32Array(10), 2))
leaf.setIndex([0, 1, 2, 0, 2, 3, 1, 4, 2, 2, 4, 3])
const drum = new T.CylinderGeometry(1, 1, 1, 20)
const timber = new T.CylinderGeometry(1, 1, 1, 6, 1, true)
const disk = new T.CircleGeometry(1, 7)
const fruit = new T.SphereGeometry(1, 5, 3)
const bulb = new T.LatheGeometry(
  [
    [0.54, -1],
    [1, -0.58],
    [1, 0.58],
    [0.54, 1],
  ].map(([x, y]) => new T.Vector2(x, y)),
  12,
)
const temp = new T.Vector3()
const pigment = new T.Color()
class Batch {
  points: number[] = []
  rgb: number[] = []
  triangles: number[] = []
  tex: number[] = []
  add(shape: T.BufferGeometry, color: number, tex: number, matrix: T.Matrix4) {
    const v = shape.attributes.position,
      uv = shape.attributes.uv
    const base = this.points.length / 3
    const offsetX = tex % grid,
      offsetY = grid - 1 - floor(tex / grid)
    pigment.setHex(color)
    for (let i = 0; i < v.count; i++) {
      temp.fromBufferAttribute(v, i).applyMatrix4(matrix)
      this.points.push(temp.x, temp.y, temp.z)
      this.rgb.push(pigment.r, pigment.g, pigment.b)
      const u = uv.getX(i),
        vv = uv.getY(i)
      if (tex === plain) this.tex.push(0.5 / grid, 1 - 0.5 / grid)
      // The lettering batch has its own texture. A standard plaque
      // fills it (-1). Shops place a plaque (-2) above two panes (-3,-4).
      else if (tex === -1) this.tex.push(u, vv)
      else if (tex === -5) this.tex.push(0.8 + 0.2 * u, vv)
      else if (tex === -2) this.tex.push(0.8 * u, (2 + vv) / 3)
      else if (tex < -2) this.tex.push((tex === -3 ? 0 : 0.4) + 0.4 * u, (2 * vv) / 3)
      else this.tex.push((offsetX + 0.013 + u * 0.974) / grid, (offsetY + 0.013 + vv * 0.974) / grid)
    }
    if (shape.index)
      for (let i = 0; i < shape.index.count; i++) this.triangles.push(shape.index.getX(i) + base)
    else for (let i = 0; i < v.count; i++) this.triangles.push(i + base)
  }
  build() {
    const geo = new T.BufferGeometry()
    geo.setAttribute('position', new T.Float32BufferAttribute(this.points, 3))
    geo.setAttribute('color', new T.Float32BufferAttribute(this.rgb, 3))
    geo.setAttribute('uv', new T.Float32BufferAttribute(this.tex, 2))
    geo.setIndex(this.triangles)
    geo.computeVertexNormals()
    geo.computeBoundingSphere()
    return geo
  }
}

export function building(s: Site, night: boolean) {
  const group = new T.Group()
  const { x, z, w, d, h, rise, id, kind } = s
  group.position.set(x, 0, z)
  const main = new Batch(),
    lit = new Batch(),
    letters = new Batch()
  const mat = new T.Matrix4(),
    orientation = new T.Matrix4()
  const rotation = new T.Euler()
  const scale = new T.Vector3()
  const sign = s.names[Number(night)]
  const tower = kind === 'tower'
  // Roof and joinery accents distinguish high points, waterside lanes
  // and the three interactive storefronts from a distance.
  const name = s.names[0]
  const riverside = /船|渡|漕|潮|鱼|港|海|水|帆/.test(name)
  const garden = /竹|书|药|草|灵兽|玉成|桂香|院/.test(name)
  const display: Display = name === '灵兽铺' ? 'pets' : name === '玉成坊' ? 'charms' : undefined
  const shop = !!display || name === '听风客栈'
  const crest = tower || shop || /阁|楼|台/.test(name)
  const accent = tower ? 0xae3920 : garden ? 0x235d56 : riverside ? 0x3c5160 : 0x8d3928
  const glaze = tower
    ? 0xe6b66e
    : garden
      ? 0x9bcdb6
      : riverside
        ? 0xb9bdce
        : [0xf8e4ce, 0xcadfef, 0xebc6b7][id % 3]
  const chalk = 0xffffff
  const dark = night ? 0x122132 : 0x311b1d
  const red = night ? 0x435877 : garden ? 0x593931 : riverside ? 0x4a312d : 0x983122
  const wood = night ? 0x516e83 : 0x914326
  const gold = night ? 0xb6cdd1 : 0xeab865
  const flash = night ? [0x41fff5, 0xff4883, 0x7aefff, 0xff973f, 0x649cff][id % 5] : 0xffd37b
  const leather = night ? 0x293953 : 0x643423
  const cloth = night
    ? [0x344784, 0x6b3254, 0x175369][id % 3]
    : kind === 'house' || tower
      ? accent
      : [0xb63c20, 0x21776c, 0xd18035][id % 3]
  const stone = night ? 0x637587 : 0x9e9482
  const jet = night ? 0x0d1c2d : 0x142826
  const tile = night ? 0x1d364f : tower ? 0x71502e : garden ? 0x254440 : 0x354050
  const metal = night ? 0x58738b : 0xaa7439
  const bright = night ? 0xbefcff : 0xffca61
  function side(i = 0) {
    orientation.makeRotationY((i * PI) / 2)
  }
  function part(
    shape: T.BufferGeometry,
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    tex = plain,
    target = main,
    rx = 0,
    ry = 0,
    rz = 0,
  ) {
    mat.makeRotationFromEuler(rotation.set(rx, ry, rz))
    mat
      .scale(scale.set(w, h, d))
      .setPosition(x, y, z)
      .premultiply(orientation)
    target.add(shape, color, tex, mat)
  }
  function box(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    d: number,
    color: number,
    tex = plain,
    target = main,
  ) {
    part(cube, x, y, z, w, h, d, color, tex, target)
  }
  function face(
    x: number,
    y: number,
    z: number,
    w: number,
    h: number,
    tex: number,
    color = chalk,
    target = main,
  ) {
    part(paper, x, y, z, w, h, 1, color, tex, target)
  }
  function line(points: P[], r: number, color: number, target = main, segments = points.length - 1) {
    const path = new T.CatmullRomCurve3(points.map((p) => new T.Vector3(...p)))
    const g = new T.TubeGeometry(path, segments, r, 5)
    part(g, 0, 0, 0, 1, 1, 1, color, plain, target)
    g.dispose()
  }
  function board(y: number, z: number, length: number) {
    const hh = length / 4
    box(0, y, z, length + 0.1, hh + 0.09, 0.115, jet)
    box(0, y, z + 0.057, length + 0.015, hh + 0.025, 0.018, night ? flash : gold, plain, night ? lit : main)
    face(0, y, z + 0.07, length, hh, display ? -2 : -1, chalk, letters)
  }
  function lamp(x: number, y: number, z: number, r = 0.18) {
    if (night) {
      box(x, y - 0.34, z, r * 0.84, 0.76, r * 0.88, dark)
      box(x, y - 0.36, z, r, 0.54, r, flash, plain, lit)
      for (let j = 0; j < 2; j++) box(x, y - 0.56 + j * 0.08, z, r + 0.025, 0.024, r + 0.025, jet)
      box(x, y - 0.76, z, r, 0.047, r, bright, plain, lit)
      return
    }
    box(x, y - 0.106, z, 0.021, 0.23, 0.021, dark)
    part(bulb, x, y - 0.41, z, r, 0.232, r, chalk, silk, lit)
    for (const t of sides) {
      box(x, y - 0.412 + t * 0.232, z, r * 1.28, 0.065, r * 1.28, leather)
      part(timber, x, y - 0.412 + t * 0.195, z, r * 0.81, 0.021, r * 0.81, gold, plain, lit)
    }
    part(timber, x, y - 0.419, z, r * 1.015, 0.012, r * 1.015, 0xffb336, plain, lit)
    box(x, y - 0.781, z, 0.046, 0.21, 0.046, red)
    part(fruit, x, y - 0.703, z, 0.042, 0.054, 0.042, gold)
  }
  function pillar(x: number, y: number, z: number, len: number, r: number) {
    part(night ? cube : timber, x, y + len / 2, z, night ? r * 2 : r, len, night ? r * 2 : r, red, grain)
    box(x, y + 0.118, z, r * 2.85, 0.236, r * 2.85, stone, panel)
    for (const dy of [0.246, len - 0.31]) box(x, y + dy, z, r * 2.28, 0.055, r * 2.28, gold)
  }
  // Roof heights follow the physics gable. Curl only the last few centimetres
  // of the rim. Tile ribs, gutters and gilt ridge ornaments break the silhouette.
  function gable() {
    const a = w / 2,
      b = d / 2
    const cols = night ? max(3, round(w / 1.7)) : 32
    const parts = night ? cols : 4
    const rows = night ? 2 : 3
    function at(u: number, v: number, offset = 0): P {
      return [
        a * u,
        h +
          rise * (1 - v) +
          offset +
          (night ? 0 : abs(u) ** 8 * (0.073 + 0.255 * v ** 3) - 0.035 * sin(PI * v)),
        b * v,
      ]
    }
    for (const dir of [0, 2]) {
      side(dir)
      for (let i = 0; i < parts; i++) {
        const left = -1 + (2 * i) / parts
        for (let j = 0; j < rows; j++) {
          const nx = night ? 1 : 4,
            ny = night ? 1 : 2
          const g = new T.PlaneGeometry(1, 1, nx, ny)
          for (let col = 0; col <= nx; col++)
            for (let row = 0; row <= ny; row++) {
              const u = left + (2 * col) / (nx * parts),
                v = (j + row / ny) / rows
              g.attributes.position.setXYZ(row * (nx + 1) + col, ...at(u, v, night ? -0.008 : -0.017))
            }
          part(g, 0, 0, 0, 1, 1, 1, night ? [0xeaeafa, 0xe7f2fa, 0xd2e2ff][id % 3] : glaze, roof)
          g.dispose()
        }
      }
      for (let i = 0; i <= cols; i++) {
        const outside = i === 0 || i === cols,
          u = (i * 2) / cols - 1
        const arr = Array.from({ length: 5 }, (_, k) => at(u, k / 4, outside ? 0.01 : -0.008))
        if (night) {
          line([arr[0], arr[4]], outside ? 0.056 : 0.028, outside ? metal : dark)
          if (outside) line([at(u, 0.08, 0.043), at(u, 0.85, 0.043)], 0.021, flash, lit)
        } else {
          if (outside) line(arr, 0.075, tile)
          else {
            // Only the raised top of each barrel tile is visible. A three-point
            // profile saves a cylinder per row, while keeping directional glints.
            const rib = new T.PlaneGeometry(1, 1, 2, 3)
            for (let j = 0; j < 4; j++)
              for (let k = -1; k <= 1; k++)
                rib.attributes.position.setXYZ(
                  3 * j + k + 1,
                  ...at(u + (0.048 * k) / a, j / 3, k === 0 ? 0.036 : -0.022),
                )
            part(
              rib,
              0,
              0,
              0,
              1,
              1,
              1,
              tower ? 0xa87c44 : garden ? 0x3e6863 : (i + id) % 3 === 0 ? 0x586372 : 0x465260,
            )
            rib.dispose()
          }
          const [x, y, z] = arr[4]
          part(disk, x, y, z + 0.008, 0.054, 0.054, 1, tile)
          if (i % 3 === 0 || outside) part(disk, x, y, z + 0.012, 0.029, 0.029, 1, metal)
        }
      }
      for (let i = 0; i < 2; i++) {
        const points = Array.from({ length: 15 }, (_, j) => at(j / 7 - 1, 1, -0.099 - i * 0.084))
        line(
          points,
          i === 0 ? 0.075 : 0.037,
          i === 0 ? dark : night ? flash : gold,
          night && i === 1 ? lit : main,
        )
      }
      if (!night && !tower) {
        // Pockets of dry leaves along the gutters, between raised tiles.
        // The centre of the roof stays clear for approach and landing.
        for (let j = 0; j < (garden ? 48 : 25); j++) {
          const t = (id + 17 * dir) * 8.21 + j * 9.23
          const col = Math.min(
            cols - 2,
            max(1, round((j % 4 === 1 ? 0.74 : 0.21) * cols + sin(t) * cos(t * 0.37) * 4)),
          )
          const u = (2 * col + 1) / cols - 1
          const v = 0.84 + 0.11 * sin(t * 1.8) + 0.02 * cos(t * 33)
          const len = 0.073 + 0.026 * sin(t * 4.2)
          const [x, y, z] = at(u, v, 0.003)
          const pigment = [0xdf8332, 0xcb4223, 0xeebb51, 0x863d1f, 0xc18d2d][j % 5]
          part(
            leaf,
            x + 0.041 * cos(t),
            y,
            z,
            len,
            len,
            len,
            pigment,
            plain,
            main,
            Math.atan2(rise, b),
            1.12 * sin(t),
          )
        }
      }
      if (!night && crest) {
        // Five-lobed gilt end-caps on the principal street, raised only
        // at the outermost tiles so the ridge remains a usable landing.
        for (const sg of sides) {
          const [tx, ty, tz] = at(sg, 1)
          for (let k = 0; k < 5; k++) {
            const u = (k - 2) * 0.51
            part(
              fruit,
              tx - sg * (0.035 + 0.058 * cos(u)),
              ty + 0.14 + 0.082 * cos(u),
              tz + 0.047 * sin(u),
              0.048,
              0.118,
              0.051,
              k === 2 ? gold : tile,
              plain,
              main,
              u,
            )
          }
          part(timber, tx - sg * 0.04, ty - 0.243, tz, 0.04, 0.36, 0.04, gold)
          part(fruit, tx - sg * 0.04, ty - 0.441, tz, 0.088, 0.108, 0.088, metal)
        }
        // The opposite collar is produced when the gable turns 180°.
        for (const dx of [0.45, 0.31])
          part(timber, a - dx, h + rise + 0.022, 0, 0.131, 0.065, 0.131, metal, plain, main, 0, 0, PI / 2)
      }
      if (!night) {
        // A dragon-tail finial sweeps up at either end of the gable ridge.
        line(
          [
            [a - 0.54, h + rise + 0.06, 0],
            [a - 0.27, h + rise + 0.12, 0],
            [a - 0.09, h + rise + 0.24, 0],
            [a - 0.023, h + rise + 0.4, 0],
          ],
          0.1,
          tile,
        )
        part(fruit, a - 0.05, h + rise + 0.46, 0, 0.062, 0.112, 0.062, gold)
        for (const sg of sides)
          line([at(sg * 0.88, 0.77), at(sg * 0.96, 0.94, 0.089), at(sg, 1, 0.123)], 0.05, metal)
      } else {
        for (const sg of sides) {
          const x = sg * (a - 0.99)
          const angle = Math.atan2(rise, b)
          const vent = (sg < 0 || tower) && (shop || crest || id % 2 === 0)
          if (vent) {
            // Recessed axial fan with a pair of clipped
            // conduits. Avoid obstacles through the middle of the roof.
            part(cube, x, h + 0.46 * rise + 0.043, 0.54 * b, 1.22, 0.095, 1.18, metal, grain, main, angle)
            part(
              paper,
              x,
              h + 0.46 * rise + 0.105,
              0.54 * b,
              1.13,
              1.12,
              1,
              chalk,
              oculus,
              main,
              angle - PI / 2,
            )
            for (let i = 0; i < 2; i++) {
              const xx = x - sg * (0.11 + i * 0.18)
              line(
                [
                  [xx, h + 0.46 * rise + (0.58 * rise) / b + 0.071, 0.54 * b - 0.58],
                  [xx, h + 0.77 * rise + 0.06, 0.23 * b],
                  [xx - sg * 0.18, h + 0.91 * rise + 0.064, 0.09 * b],
                  [xx - sg * 0.65, h + rise + 0.04, 0.04],
                ],
                i === 0 ? 0.046 : 0.021,
                i === 0 ? dark : flash,
                i === 0 ? main : lit,
                8,
              )
            }
            continue
          }
          part(
            cube,
            x,
            h + 0.32 * rise + 0.052,
            0.68 * b,
            1.14,
            0.084,
            0.63,
            metal,
            grain,
            main,
            Math.atan2(rise, b),
          )
          part(
            paper,
            x,
            h + 0.32 * rise + 0.11,
            0.68 * b,
            1.07,
            0.58,
            1,
            chalk,
            screen,
            main,
            -PI / 2 + Math.atan2(rise, b),
          )
        }
      }
      // A closed gable is important when the camera swings around a corner.
      // The fascia follows the curled rim all the way out to the corners.
      for (const end of [true, false]) {
        const n = night ? 2 : end ? 12 : 16
        const fascia = new T.PlaneGeometry(1, 1, n, 1)
        for (let i = 0; i <= n; i++) {
          const progress = (i * 2) / n - 1
          const [x, y, z] = at(end ? 1 : progress, end ? abs(progress) : 1, night ? -0.008 : -0.017)
          const px = end ? x - 0.007 : x
          const pz = end ? -b * progress : z - 0.007
          fascia.attributes.position.setXYZ(i, px, y, pz)
          fascia.attributes.position.setXYZ(i + n + 1, px, h - 0.142, pz)
        }
        part(fascia, 0, 0, 0, 1, 1, 1, end ? (night ? 0x55718d : accent) : dark, end ? panel : grain)
        fascia.dispose()
      }
      for (const dir of sides) {
        const x = a - 0.05
        line(
          [
            [x, h - 0.042, dir * (b - 0.11)],
            [x, h + rise - 0.055, 0],
          ],
          0.074,
          night ? metal : leather,
        )
      }
      box(a - 0.043, h + rise * 0.33, 0, 0.12, rise * 0.95, 0.13, leather, grain)
      box(a - 0.037, h + 0.013, 0, 0.13, 0.14, d - 0.21, metal)
      if (crest) {
        for (const sg of sides) {
          const width = rise * 0.37
          for (let k = 0; k < 3; k++) {
            const pos = sg * (0.19 + k * width)
            const hh = rise * (1 - abs(pos) / b) - 0.18
            box(
              a + 0.015,
              h + 0.09 + hh / 2,
              pos,
              0.041,
              hh,
              0.055,
              night ? flash : gold,
              plain,
              night ? lit : main,
            )
          }
        }
      }
    }
    side()
    box(0, h - 0.204, 0, w - 0.06, 0.228, d - 0.065, dark, grain)
    line(
      [
        [-a, h + rise - 0.028, 0],
        [a, h + rise - 0.028, 0],
      ],
      0.098,
      tile,
    )
    line(
      [
        [-a + 0.15, h + rise + 0.058, 0],
        [a - 0.15, h + rise + 0.058, 0],
      ],
      0.025,
      night ? flash : metal,
      night ? lit : main,
    )
  }
  // A narrow secondary roof above each tower balcony. The corners angle up
  // to mark the last building in the climb without adding phantom ledges.
  function skirt(a: number, b: number, y: number) {
    const n = 16
    const g = new T.PlaneGeometry(1, 1, n, 1)
    const lip: P[] = []
    for (let i = 0; i <= n; i++) {
      const u = (i * 2) / n - 1
      const outer: P = [(a + 0.087) * u, y + (night ? 0.051 : 0.006 + 0.21 * u ** 8), b + 0.087]
      g.attributes.position.setXYZ(i, u * (a - 0.31), y + 0.31, b - 0.31)
      g.attributes.position.setXYZ(i + n + 1, ...outer)
      if (i % 2 === 0) lip.push(outer)
    }
    part(g, 0, 0, 0, 1, 1, 1, night ? chalk : glaze, roof)
    g.dispose()
    line(lip, 0.061, tile)
    line(
      lip.map(([x, y, z]) => [x, y + 0.011, z + 0.05]),
      0.022,
      night ? flash : gold,
      lit,
    )
  }
  // Glazed pots and overspilling foliage live inside the foundation lip.
  // A folded leaf gives each spray its own highlight and shadow.
  function planter(x: number, y: number, z: number, width: number, pattern: number) {
    box(x, y + 0.077, z, width, 0.154, 0.239, jet, grain)
    box(x, y + 0.155, z, width + 0.028, 0.039, 0.262, metal)
    box(x, y + 0.174, z, width - 0.066, 0.018, 0.202, 0x39231b)
    const leaves = new T.PlaneGeometry(1, 1, 2, 1)
    const vertex = leaves.attributes.position
    const green = [0x6d8745, 0x345642, 0x506e33, 0x799644, 0x336153]
    for (let j = 0; j < 18; j++) {
      const t = pattern * 19 + j * 2.4
      const u = x + sin(t) * width * 0.39
      const drop = j % 4 === 0
      const yy = y + 0.17
      const xx = u + cos(t * 3) * 0.127
      const tip = yy + (drop ? -0.21 : 0.14) + 0.13 * sin(t * 0.6)
      const zz = z + (drop ? 0.224 : 0.112) + 0.071 * sin(t * 4)
      vertex.setXYZ(0, xx - 0.005, tip, zz)
      vertex.setXYZ(1, xx, tip + 0.032, zz + 0.04)
      vertex.setXYZ(2, xx + 0.005, tip, zz)
      vertex.setXYZ(3, u - 0.06, yy, z)
      vertex.setXYZ(4, u, yy + 0.082, z + 0.145)
      vertex.setXYZ(5, u + 0.06, yy, z)
      part(leaves, 0, 0, 0, 1, 1, 1, green[j % 5])
      if (j % 5 === 0 && !drop)
        part(fruit, xx, tip, zz, 0.054, 0.039, 0.051, pattern % 2 ? 0xffaf6e : 0xffb0a9)
    }
    leaves.dispose()
  }

  function hangingSign(a: number, b: number) {
    const u = -(a - 0.32)
    const v = h - 0.24
    const glow = night ? 0xff4c91 : 0xf7ae4c
    // Twin cords support a tall hanging banner off one end of the eave.
    // Its silhouette remains visible looking along the shopping lane.
    box(u, v, b + 0.16, 0.129, 0.12, 1.05, dark, grain)
    box(u, v, b + 0.58, 0.98, 0.093, 0.09, leather)
    for (const sg of sides) {
      box(u + sg * 0.444, v, b + 0.58, 0.09, 0.132, 0.13, glow, plain, lit)
      box(u + sg * 0.241, v - 0.18, b + 0.58, 0.029, 0.33, 0.035, metal)
    }
    const middle = v - 1.347
    box(u, middle, b + 0.535, 0.762, 2.084, 0.14, dark)
    face(u, middle, b + 0.607, 0.703, 2.011, -5, chalk, letters)
    for (const sg of sides) {
      box(u, middle + sg * 1.029, b + 0.54, 0.82, 0.057, 0.195, glow, plain, lit)
      if (night) box(u + sg * 0.38, middle, b + 0.544, 0.025, 1.799, 0.073, flash, plain, lit)
      else {
        const cord = u + sg * 0.27
        box(cord, middle - 1.162, b + 0.55, 0.024, 0.268, 0.024, leather)
        part(fruit, cord, middle - 1.199, b + 0.55, 0.044, 0.066, 0.044, gold)
        part(bulb, cord, middle - 1.341, b + 0.55, 0.055, 0.114, 0.055, 0xf03614)
      }
    }
    // Packets of flowers above a raised plinth, or stacked power units.
    if (night) {
      for (let i = 0; i < 2; i++) {
        const xx = -a + 0.77 + i * 0.67
        box(xx, 0.414, b - 0.103, 0.636, 0.72, 0.473, metal, panel)
        face(xx, 0.41, b + 0.136, 0.527, 0.525, screen)
        box(xx, 0.677, b + 0.157, 0.381, 0.037, 0.031, i ? flash : glow, plain, lit)
      }
    } else
      for (const side of [-1, 1]) {
        const xx = side * (a - 1.047)
        box(xx, 0.22, b - 0.126, 1.36, 0.415, 0.331, accent, grain)
        planter(xx, 0.408, b - 0.115, 1.456, id + side)
        for (let j = 0; j < 7; j++) {
          const offset = sin(1.9 * j) * 0.54
          const py = 0.73 + 0.094 * sin(4 * j)
          part(fruit, xx + offset, py, b + 0.026, 0.057, 0.067, 0.052, j % 2 ? 0xff4034 : 0xff9d36)
        }
      }
  }

  function house() {
    const levels = tower ? 3 : h > 4 ? 2 : 1
    const step = (h - 0.28) / levels
    const warm = garden ? 0xffeacf : riverside ? 0xdbd4c2 : 0xffd4ae
    const tone = night ? [0xb1e6ff, 0xcad0ff, 0xf3e6ea][id % 3] : warm
    const frontX = x > 0 ? 3 : 1,
      frontZ = z > 0 ? 2 : 0
    // Pale infill behind painted timbers, recessed shopfronts and coloured glass.
    side()
    box(0, 0.14, 0, w - 0.32, 0.28, d - 0.32, stone, panel)
    box(0, (h - 0.32) * 0.5, 0, w - 0.89, h - 0.32, d - 0.89, night ? 0x24334a : 0xeccca5, panel)
    for (let dir = 0; dir < 4; dir++) {
      side(dir)
      const span = dir % 2 ? d : w
      const a = span / 2,
        b = (dir % 2 ? w : d) / 2
      const inward = dir === frontX || dir === frontZ
      const count = span > 7.4 ? 5 : 3
      const inc = (span - 0.85) / count
      const sill = b - 0.395
      for (let j = 0; j < levels; j++) {
        const y = j * step
        const height = step - 0.55
        const upper = j !== 0
        box(0, y + 0.305, sill, span - 0.72, 0.115, 0.19, leather, grain)
        box(0, y + step - 0.142, sill + 0.072, span - 0.52, 0.197, 0.26, red, grain)
        box(0, y + step - 0.037, sill + 0.125, span - 0.4, 0.03, 0.29, gold)
        face(0, y + step - 0.141, sill + 0.204, span - 0.63, 0.145, frieze)
        for (let i = 0; i < count; i++) {
          const mid = (i - (count - 1) / 2) * inc
          const central = i === (count - 1) / 2
          const door = central && inward && !upper
          const wh = height * (door ? 0.985 : upper ? 0.81 : 0.63)
          const wy = y + 0.32 + height - 0.5 * wh
          part(trim, mid, wy, sill, inc - 0.13, wh + 0.085, 0.1, dark)
          const pane = inc - 0.223
          const outside = i === 0 || i === count - 1
          const lightwell = central && !door && (garden || crest || night)
          const closed = !door && !lightwell && !inward && (i + j + dir + id) % 3 === 0
          const show =
            inward && !upper && !door && (shop || /酒|药|货|百草/.test(name)) && (!outside || count === 3)
          const moon = !night && garden && !upper && !door && outside && !show
          const paneTex = door
            ? entrance
            : show
              ? shopGlass
              : moon || lightwell
                ? oculus
                : closed
                  ? shutter
                  : windowPane
          const tint = door
            ? night
              ? 0x9beafd
              : chalk
            : lightwell || moon || show
              ? chalk
              : (i + id + j * 3) % 4 === 2
                ? night
                  ? 0x8a98be
                  : 0xb38e73
                : tone
          const front = sill + 0.055
          if (display && show) face(mid, wy, front, pane, wh, mid < 0 ? -3 : -4, chalk, letters)
          else
            face(
              mid,
              wy,
              front,
              pane,
              wh,
              paneTex,
              tint,
              closed || ((!inward || upper) && (i + j + dir + id) % 3 === 0) ? main : lit,
            )
          if (inward && door) {
            // Bronze door escutcheons, shallow threshold and fluted jambs.
            box(mid, 0.155, sill + 0.21, inc + 0.041, 0.21, 0.31, stone, panel)
            box(mid, 0.077, sill + 0.326, inc + 0.203, 0.152, 0.265, stone, panel)
            for (const sg of sides) {
              const px = mid + sg * (pane / 2 - 0.015)
              box(px, wy, sill + 0.092, 0.068, wh, 0.081, night ? flash : accent, grain, night ? lit : main)
              if (night) {
                box(px - sg * 0.116, wy - 0.056, sill + 0.091, 0.047, wh * 0.23, 0.061, bright, plain, lit)
              } else {
                const handleX = mid + sg * pane * 0.083
                const handleY = wy - wh * 0.114
                part(disk, handleX, handleY, sill + 0.069, 0.066, 0.066, 1, metal)
                part(fruit, handleX, handleY, sill + 0.092, 0.029, 0.039, 0.036, gold)
              }
            }
          } else if (inward && !door) {
            const flowers = !night && outside && (garden || shop || (upper && riverside))
            if (flowers) planter(mid, wy - wh / 2 - 0.047, sill + 0.18, pane * 0.84, i + dir + id)
            // Short sloped valances cast a line of shade on the upper pane.
            if (!upper && (shop || (id % 3 === 1 && !tower))) {
              const cap = wy + wh / 2 - 0.028
              part(
                cube,
                mid,
                cap - 0.059,
                sill + 0.211,
                pane + 0.093,
                0.041,
                0.345,
                night ? metal : cloth,
                sunshade,
                main,
                0.37,
              )
              box(
                mid,
                cap - 0.163,
                sill + 0.347,
                pane + 0.086,
                0.082,
                0.061,
                night ? flash : cloth,
                plain,
                night ? lit : main,
              )
              box(mid, cap - 0.2, sill + 0.352, pane + 0.093, 0.018, 0.067, night ? dark : gold)
            }
          }
          part(trim, mid, wy - 0.5 * wh - 0.042, sill + 0.021, inc - 0.12, 0.069, 0.18, wood, grain)
          if (!door && !upper)
            face(
              mid,
              y + 0.392 + (height - wh) / 2,
              sill - 0.001,
              inc - 0.2,
              height - wh,
              dado,
              night ? metal : garden || riverside ? 0xc89c74 : id % 2 ? wood : leather,
            )
        }
        // Stepped brackets keep the roof projecting beyond the narrow piers.
        for (let i = 0; i <= count; i++) {
          const px = (i - count * 0.5) * inc
          if (i < count) pillar(px, y, sill, step, 0.091)
          part(trim, px, y + step - 0.29, sill + 0.088, 0.315, 0.129, 0.303, leather)
          part(trim, px, y + step - 0.19, sill + 0.105, 0.338, 0.076, 0.349, metal)
          part(trim, px, y + step - 0.113, sill + 0.116, 0.485, 0.116, 0.372, night ? dark : jet)
          if (tower || (night && i !== 0 && i !== count))
            box(
              px,
              y + step - 0.038,
              sill + 0.096,
              0.57,
              0.036,
              0.418,
              tower && !night ? gold : flash,
              plain,
              night ? lit : main,
            )
        }
        if (upper) {
          if (tower || (!night && (shop || garden))) skirt(a, b, y)
          const balconyY = y + 0.1
          box(0, balconyY, b - 0.213, span - 0.08, 0.189, 0.58, tile, grain)
          box(
            0,
            balconyY - 0.118,
            b - 0.026,
            span - 0.197,
            0.06,
            0.093,
            night ? flash : metal,
            plain,
            night ? lit : main,
          )
          if (!night || inward) {
            box(0, y + 0.646, b - 0.17, span - 0.36, 0.055, 0.09, leather)
            box(0, y + 0.679, b - 0.17, span - 0.35, 0.019, 0.091, metal)
            const posts = round(span / 0.62)
            for (let k = 0; k <= posts; k++) {
              const xx = (k / posts - 0.5) * (span - 0.37)
              part(post, xx, y + 0.414, b - 0.17, k % 3 ? 0.04 : 0.08, 0.485, 0.06, red)
            }
          } else face(0, y + 0.541, b - 0.208, span - 0.76, 0.6, screen)
        }
      }
      if (display && dir === frontZ) hangingSign(a, b)
      if (inward) {
        const signW = min(3.23, max(2.1, sign.length * 0.77))
        board(step - 0.235, b - 0.089, signW)
        if (shop || tower) {
          const top = step - 0.235 + signW / 8
          box(0, top + 0.053, b - 0.105, signW + 0.314, 0.079, 0.228, night ? metal : jet, grain)
          box(
            0,
            top + 0.092,
            b - 0.099,
            signW + 0.221,
            0.034,
            0.186,
            night ? flash : metal,
            plain,
            night ? lit : main,
          )
          for (const sg of sides) {
            const px = sg * (signW * 0.5 + 0.09)
            box(px, step - 0.236, b - 0.091, 0.117, signW / 4 + 0.138, 0.153, night ? dark : leather, grain)
            box(px, step - 0.236, b - 0.01, 0.047, signW / 4 - 0.076, 0.031, night ? flash : gold, plain, lit)
          }
        }
        for (const sg of sides) {
          const px = sg * (a - 0.7)
          const lampY = tower ? h - 0.28 : step - 0.04
          lamp(px, lampY, b - 0.082, 0.194)
          if (levels > 1 && tower) lamp(px, step - 0.13, b - 0.07)
          // Small vertical shop standards, paired with the horizontal plaque.
          const pennantX = (a - 0.305) * sg
          box(pennantX, step - 0.26, b - 0.15, 0.068, 0.066, 0.52, metal)
          box(pennantX, step - 0.813, b + 0.07, 0.32, 1.096, 0.054, night ? dark : cloth, grain)
          face(pennantX, step - 0.802, b + 0.099, 0.273, 0.849, arch, night ? flash : chalk, lit)
          box(pennantX, step - 0.333, b + 0.115, 0.317, 0.028, 0.028, night ? flash : gold, plain, lit)
          box(pennantX, step - 1.274, b + 0.115, 0.317, 0.04, 0.028, night ? flash : gold, plain, lit)
          part(
            cube,
            pennantX,
            step - 0.81,
            b + 0.112,
            0.146,
            0.146,
            0.026,
            night ? flash : gold,
            plain,
            lit,
            0,
            0,
            PI / 4,
          )
        }
      } else if (night) {
        const height = h - 0.5
        const sign = dir % 2 ? 1 : -1
        const x0 = sign * (a - 0.66)
        for (let m = 0; m < 3; m++) {
          const r = 0.062 + m * 0.019
          const z = sill + 0.31
          line(
            [
              [x0 - sign * m * 0.175, 0.17, z],
              [x0 - sign * m * 0.175, height - 0.36 - m * 0.13, z],
              [x0 - sign * (0.35 + m * 0.175), height - 0.13 - m * 0.13, z],
              [sign * 0.37, height - 0.13 - m * 0.13, z],
            ],
            r,
            m === 0 ? metal : m === 1 ? leather : dark,
          )
          box(x0 - sign * m * 0.175, 0.53, z, 0.208, 0.087, 0.201, metal)
        }
        for (let m = 0; m < 2; m++) {
          const xx = -sign * (a - 1 - m * 1.16)
          box(xx, h - 0.853, b - 0.2, 1.14, 0.771, 0.31, metal, grain)
          face(xx, h - 0.846, b - 0.042, 0.966, 0.564, screen)
          box(xx, h - 0.59, b - 0.019, 0.42, 0.025, 0.038, flash, plain, lit)
        }
      }
      if (night) {
        const zz = b - 0.033
        // Keep front doors clear by collecting service lines in one corner.
        if (inward && levels === 1) {
          const sx = dir % 2 === 0 ? -1 : 1
          const edge = sx * (a - 0.204)
          for (let k = 0; k < 2; k++) {
            line(
              [
                [edge + 0.063 * k, 0.34, zz],
                [edge + 0.063 * k, step - 0.6 - k * 0.083, zz],
                [edge - sx * 0.19, step - 0.31 - k * 0.082, zz],
                [sx * (a - 0.58), step - 0.31 - k * 0.079, zz],
              ],
              k ? 0.024 : 0.042,
              k ? metal : dark,
              main,
              7,
            )
          }
          continue
        }
        const hi = h - 0.56
        const ex = a - 0.25
        for (let m = 0; m < 3; m++) {
          const y = hi - m * 0.064
          const drop = (m + 1) * 0.19
          line(
            [
              [-ex, y, zz],
              [-0.67 * ex, y - drop, zz],
              [0.42 * ex, y - 2 * drop, zz],
              [ex, y + 0.19, zz],
            ],
            m === 0 ? 0.038 : 0.016,
            m === 2 && inward ? flash : dark,
            m === 2 && inward ? lit : main,
            12,
          )
        }
      }
    }
    side()
    gable()
  }

  function canopy() {
    const stand = kind === 'stall'
    const a = w * 0.5,
      b = d * 0.5
    // Recessed counter with lacquered drawers. Each canopy can be approached
    // from all four sides, so the contents and valance run round the corners.
    if (stand) {
      box(0, 0.327, 0, w - 0.414, 0.654, d - 0.43, leather, grain)
      box(0, 0.69, 0, w - 0.286, 0.085, d - 0.3, wood, grain)
      box(0, 0.744, 0, w - 0.315, 0.029, d - 0.33, metal)
      box(0, 0.901, 0, w * 0.48, 0.326, d * 0.42, dark, grain)
    }
    for (const sg of sides)
      for (const t of sides) {
        const x = sg * (a - 0.169),
          z = t * (b - 0.165)
        pillar(x, 0, z, h - 0.02, 0.061)
        if (night) box(x, 0.85, z, 0.096, 1.436, 0.096, flash, plain, lit)
      }
    const hue = night
      ? flash
      : sign === '花市'
        ? 0xf69e9b
        : sign === '灯市'
          ? 0xff632c
          : sign === '绸庄'
            ? 0xe47a40
            : 0x9dbe41
    for (let dir = 0; dir < 4; dir++) {
      side(dir)
      const span = dir % 2 ? d : w,
        r = dir % 2 ? a : b
      const edge = r - 0.132
      // A scalloped cloth valance is visible even from below the roof.
      box(0, h - 0.115, edge, span - 0.01, 0.115, 0.125, wood, grain)
      box(0, h - 0.087, edge + 0.032, span, 0.038, 0.115, night ? flash : gold, plain, night ? lit : main)
      const strips = round(span / 0.455)
      for (let j = 0; j < strips; j++) {
        const mid = (j + 0.5 - strips / 2) * (span / strips)
        const sy = night ? 0.17 : 0.197 + 0.038 * (j % 2)
        box(
          mid,
          h - 0.109 - sy * 0.5,
          edge + 0.097,
          span / strips - 0.023,
          sy,
          0.061,
          night ? dark : j % 2 ? cloth : leather,
          grain,
        )
        box(
          mid,
          h - 0.117 - sy,
          edge + 0.105,
          span / strips - 0.019,
          0.024,
          0.074,
          night ? flash : gold,
          plain,
          lit,
        )
      }
      if (!stand) continue
      if (dir % 2 === 0) {
        for (const t of sides) lamp(t * (span * 0.5 - 0.215), h - 0.23, edge + 0.084, 0.139)
      }
      const front = dir === (x > 0 ? 3 : 1) || dir === (z > 0 ? 2 : 0)
      if (front) board(h - 0.295, r - 0.053, min(1.72, span * 0.48))
      if (!front && dir % 2 === 0) lamp(0, h - 0.159, edge - 0.05, 0.184)
      const goods = round((span - 0.62) / 0.6)
      const spacing = (span - 0.62) / goods
      for (let i = 0; i < goods; i++) {
        const px = (i + 0.5 - goods * 0.5) * spacing
        box(px, 0.347, edge - 0.067, spacing - 0.043, 0.505, 0.076, (i + id) % 2 ? wood : leather, grain)
        box(px, 0.476, edge - 0.023, 0.111, 0.05, 0.04, metal)
        if (i === 0 || i === goods - 1) continue
        const zz = edge - 0.291
        if (night) {
          box(px, 0.897, zz, 0.39, 0.281, 0.412, metal, grain)
          face(px, 0.897, zz + 0.209, 0.291, 0.198, screen)
          box(px, 0.985, zz + 0.215, 0.192, 0.034, 0.021, i % 2 ? flash : bright, plain, lit)
          if (i % 2) box(px, 1.118, zz, 0.19, 0.195, 0.19, flash, plain, lit)
        } else if (sign === '灯市') {
          part(bulb, px, 0.914, zz, 0.159, 0.155, 0.159, (i + dir) % 2 ? 0xffb839 : hue, plain, lit)
          box(px, 1.08, zz, 0.157, 0.047, 0.157, gold)
        } else if (sign === '花市') {
          part(timber, px, 0.862, zz, 0.139, 0.201, 0.139, 0x733a26, grain)
          for (let j = 0; j < 3; j++) {
            const dx = px + sin(j * 2) * 0.077,
              pz = zz + cos(j * 2) * 0.072
            const hh = 0.219 + 0.073 * sin(j * 3 + i)
            part(timber, dx, 0.917 + hh / 2, pz, 0.015, hh, 0.015, 0x4e7d3a)
            part(fruit, dx, 0.938 + hh, pz, 0.081, 0.083, 0.081, j % 2 ? 0xffca69 : hue)
          }
        } else {
          box(px, 0.797, zz, 0.455, 0.091, 0.411, metal, grain)
          for (let k = 0; k < 3; k++)
            part(
              fruit,
              px + 0.126 * (k - 1),
              0.894 + (k % 2) * 0.064,
              zz,
              0.107,
              0.095,
              0.104,
              i % 2 ? hue : 0xf79c2d,
            )
        }
      }
    }
    side()
    // An almost-level runnable cloth surface with slightly sagging middle.
    const fabricColor = night
      ? cloth
      : !stand
        ? 0xad311c
        : sign === '花市'
          ? 0xac4862
          : sign === '灯市'
            ? 0xc1692a
            : x < 0
              ? 0x18776b
              : 0xb4341c
    const g = new T.PlaneGeometry(w, d, 12, 6).rotateX(-PI / 2)
    const attr = g.attributes.position
    for (let i = 0; i < attr.count; i++) {
      const u = attr.getX(i) / a,
        v = attr.getZ(i) / b
      attr.setY(i, -0.023 + 0.036 * v * v - (night ? 0 : 0.025 * sin(u * PI * 3) ** 2))
    }
    part(g, 0, h, 0, 1, 1, 1, fabricColor, fabric)
    g.dispose()
    box(0, h - 0.088, 0, w, 0.07, d, leather)
    for (const sg of sides) {
      box(0, h + 0.022, sg * (b - 0.07), w - 0.081, 0.026, 0.045, night ? flash : gold, plain, lit)
      box(sg * (a - 0.07), h + 0.012, 0, 0.041, 0.03, d - 0.085, night ? flash : gold, plain, lit)
      if (night) box(sg * (a - 0.119), h + 0.025, 0, 0.035, 0.016, d - 0.253, bright, plain, lit)
    }
  }

  function smallProp() {
    if (kind === 'spring') {
      // A square mounting plate aligns the round pad with the trigger area.
      const radius = min(w, d) * 0.48
      box(0, h * 0.35, 0, w, h * 0.7, d, dark, grain)
      for (const sx of sides)
        for (const sz of sides) {
          box(sx * w * 0.421, h * 0.74, sz * d * 0.421, w * 0.12, h * 0.19, d * 0.12, metal)
          box(sx * w * 0.421, h * 0.86, sz * d * 0.421, w * 0.085, h * 0.08, d * 0.085, 0x2febc7, plain, lit)
        }
      part(drum, 0, h * 0.48, 0, radius, h * 0.94, radius, leather, grain)
      part(drum, 0, h * 0.73, 0, radius + 0.013, h * 0.22, radius + 0.013, metal)
      part(drum, 0, h - 0.022, 0, radius * 0.882, 0.055, radius * 0.882, 0x20ffc4, plain, lit)
      part(drum, 0, h, 0, radius * 0.79, 0.027, radius * 0.79, 0x165e60)
      for (let i = 0; i < 18; i++) {
        const a = (i * PI) / 9
        box(cos(a) * radius * 0.939, h - 0.008, sin(a) * radius * 0.939, 0.048, 0.08, 0.048, gold)
      }
      for (const sg of sides)
        for (const t of sides)
          part(
            cube,
            sg * radius * 0.185,
            h + 0.023,
            t * radius * 0.131,
            radius * 0.483,
            0.025,
            0.091,
            0x58ffdf,
            plain,
            lit,
            0,
            -sg * 0.552,
            0,
          )
      return
    }
    box(0, h / 2, 0, w - 0.06, h - 0.054, d - 0.05, leather, grain)
    const n = round(w / 0.245)
    for (let j = 0; j < n; j++) {
      box(
        ((j + 0.5 - n / 2) * w) / n,
        h - 0.028,
        0,
        w / n - 0.017,
        0.052,
        d - 0.09,
        j % 2 ? wood : metal,
        grain,
      )
    }
    for (const sg of sides) {
      for (const t of sides) {
        box(0, h / 2 + t * (h / 2 - 0.067), sg * (d / 2 - 0.036), w, 0.116, 0.075, wood, grain)
        box(sg * (w / 2 - 0.098), h / 2, t * (d / 2 - 0.06), 0.139, h + 0.015, 0.145, metal)
        box(sg * (w / 2 - 0.103), h - 0.007, 0, 0.118, 0.034, d, metal)
        box(
          sg * (w / 2 - 0.103),
          h + 0.012,
          t * (d / 2 - 0.15),
          0.074,
          0.021,
          0.076,
          night ? flash : gold,
          plain,
          lit,
        )
      }
      part(
        cube,
        0,
        h / 2,
        sg * (d / 2 - 0.022),
        w - 0.248,
        0.07,
        0.06,
        metal,
        grain,
        main,
        0,
        0,
        sg * Math.atan2(h - 0.195, w - 0.224),
      )
    }
    part(cube, 0, h + 0.009, 0, 0.48, 0.022, 0.48, dark, plain, main, 0, PI / 4)
    for (const t of sides) part(cube, 0, h + 0.026, t * 0.079, 0.222, 0.014, 0.044, 0xffde9d, plain, lit)
  }
  if (kind === 'house' || kind === 'tower') house()
  else if (kind === 'stall' || kind === 'awning') canopy()
  else smallProp()

  function batch(b: Batch, material: T.Material, shadow: boolean) {
    const mesh = new T.Mesh(b.build(), material)
    mesh.castShadow = shadow
    mesh.receiveShadow = shadow
    group.add(mesh)
  }
  const map = atlas(night)
  const metalness = night ? 0.25 : 0.04
  batch(
    main,
    new T.MeshStandardMaterial({ vertexColors: true, map, metalness, roughness: night ? 0.63 : 0.82 }),
    true,
  )
  if (lit.points.length) batch(lit, new T.MeshBasicMaterial({ vertexColors: true, map }), false)
  if (letters.points.length)
    batch(letters, new T.MeshBasicMaterial({ map: plaque(sign, night, flash, id, display) }), false)
  return group
}

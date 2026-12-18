import * as T from 'three/webgpu'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { sites, top } from './city-map'

type Ink = CanvasRenderingContext2D
const tau = Math.PI * 2
function texture(w: number, h: number, draw: (ctx: Ink, rng: () => number) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  let seed = 41822
  draw(canvas.getContext('2d')!, () => ((seed = Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296)
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  map.anisotropy = 4
  return map
}

function stroke(c: Ink, ink: string, width: number, ...coords: number[]) {
  c.strokeStyle = ink
  c.lineWidth = width
  c.beginPath()
  for (let j = 0; j < coords.length; j += 2) c.lineTo(coords[j], coords[j + 1])
  c.stroke()
}

function decking(c: Ink, r: () => number, n: boolean) {
  c.fillStyle = n ? '#0b1524' : '#3c2520'
  c.fillRect(0, 0, 1024, 1024)
  const step = n ? 128 : 32
  for (let y = 0; y < 1024; y += step) {
    c.save()
    c.translate(0, y)
    c.fillStyle = n ? '#364766' : 'hsl(' + (22 + r() * 5) + ' 41% ' + (39 + 9 * r()) + '%)'
    c.fillRect(0, 0, 1024, step - 1)
    if (n) {
      for (const offset of [0, 548]) {
        stroke(c, '#13213a', 5, offset, 9, offset + 399, 9, offset + 461, 60, offset + 461, 123)
        stroke(c, '#5d7996', 2, offset, 6, offset + 399, 6, offset + 464, 59)
      }
      for (const x of [125, 817]) {
        c.fillStyle = '#081931'
        for (let i = 0; i < 8; i++) c.fillRect(x + 9 * i, 24, 5, 36)
        c.fillStyle = '#f28f42'
        c.fillRect(x, 81, 51, 5)
      }
      for (const x of [325, 699]) stroke(c, '#9dbdda76', 4, x - 33, 91, x, 65, x + 33, 91)
    } else {
      for (let j = 0; j < 43; j++) {
        const x = r() * 1210 - 202,
          b = r() * step
        c.strokeStyle = j % 4 ? '#38180532' : '#ffdaa34c'
        c.lineWidth = 0.4 + r() * 1.3
        c.beginPath()
        c.moveTo(x, b)
        c.bezierCurveTo(x + 60, b + 2, x + 165, b - 4, x + r() * 380, b + 0.8)
        c.stroke()
      }
      if (r() < 0.46) {
        const x = r() * 700 + 160
        for (let i = 0; i < 4; i++) {
          c.beginPath()
          c.ellipse(x, 16, 6 + i * 10, 1.5 + 1.15 * i, 0, 0, tau)
          c.strokeStyle = '#3f16144b'
          c.stroke()
        }
      }
      for (const x of [121, 903]) {
        c.fillStyle = '#493225'
        c.beginPath()
        c.arc(x, 15, 3, 0, tau)
        c.fill()
        c.fillStyle = '#c29864'
        c.fillRect(x - 2, 12, 4, 2)
      }
    }
    c.fillStyle = '#fffac861'
    c.fillRect(0, 1, 1024, 1.4)
    c.fillStyle = '#11132152'
    c.fillRect(0, step - 3, 1024, 2)
    c.restore()
  }
  for (let i = 0; i < 30000; i++) {
    c.fillStyle = r() > 0.57 ? '#fff5df2b' : '#04040521'
    c.fillRect(r() * 1024, r() * 1024, r() * 5, 1.3)
  }
  // Lamp light catches the ends of the wet rails and recessed metal
  // wear strips. The same strips frame warm timber upstairs.
  for (const x of [14, 1010])
    for (const y of [0, 1024]) {
      const glare = c.createRadialGradient(x, y, 0, x, y, 335)
      glare.addColorStop(0, n ? '#ff246fcd' : '#f9ad46af')
      glare.addColorStop(0.4, n ? '#ff26763a' : '#ff802920')
      glare.addColorStop(1, '#090b1400')
      c.fillStyle = glare
      c.fillRect(0, 0, 1024, 1024)
    }
  for (const side of [0, 1]) {
    c.save()
    if (side) {
      c.translate(1024, 0)
      c.scale(-1, 1)
    }
    const grad = c.createLinearGradient(0, 0, 269, 0)
    grad.addColorStop(0, n ? '#000c17d0' : '#28131ce5')
    grad.addColorStop(1, '#07071a00')
    c.fillStyle = grad
    c.fillRect(0, 0, 269, 1024)
    c.fillStyle = n ? '#0a1629' : '#562723'
    c.fillRect(36, 0, 57, 1024)
    for (let i = 0; i < 8; i++) {
      const y = i * 128
      c.fillStyle = n ? '#172739' : '#713029'
      c.fillRect(99, y, 58, 127)
      c.fillStyle = n ? '#33567e' : '#c7834f'
      c.fillRect(103, y + 6, 49, 116)
      c.fillStyle = n ? '#0b1834' : '#5d3023'
      c.fillRect(107, y + 11, 41, 106)
      stroke(
        c,
        n ? '#4dd0e8' : '#fad092',
        2,
        128,
        y + 17,
        146,
        y + 64,
        128,
        y + 111,
        110,
        y + 64,
        128,
        y + 17,
      )
      stroke(c, n ? '#f97987' : '#c59459', 4, 128, y + 35, 137, y + 64, 128, y + 93, 119, y + 64, 128, y + 35)
    }
    c.fillStyle = n ? '#6bbcc4' : '#c18b50'
    for (const x of [40, 85, 99]) c.fillRect(x, 0, 2, 1024)
    for (let i = 0; i < 16; i++) {
      const y = i * 64
      if (n) {
        c.shadowBlur = 14
        c.shadowColor = c.fillStyle = i % 4 ? '#38f7ff' : '#ff517d'
        c.fillRect(58, y + 2, 9, 55)
      } else {
        stroke(c, '#d3a063', 3, 53, y, 53, y + 43, 72, y + 43, 72, y + 24, 62, y + 24, 62, y + 33)
        stroke(c, '#d3a063', 3, 76, y + 64, 76, y + 52, 46, y + 52, 46, y + 7, 77, y + 7, 77, y + 16)
      }
    }
    c.restore()
  }
}

// A single atlas fits every bridge. The surface samples the playable arch
// rather than hovering over the straight risers or clipping into the rail.
export function bridgeDecks(scene: T.Scene, night: boolean) {
  const decks = sites
    .filter((s) => s.kind === 'bridge')
    .map((s) => {
      const g = new T.PlaneGeometry(s.w, s.d, 1, 32)
      const a = g.attributes.position
      for (let i = 0; i < a.count; i++) {
        const x = s.x + a.getX(i),
          z = s.z - a.getY(i)
        a.setXYZ(i, x, top(s, x, z) + 0.001, z)
      }
      g.computeVertexNormals()
      return g
    })
  const deck = new T.Mesh(
    mergeGeometries(decks),
    new T.MeshStandardMaterial({
      map: texture(1024, 1024, (c, r) => decking(c, r, night)),
      roughness: night ? 0.43 : 0.78,
      metalness: night ? 0.25 : 0.04,
    }),
  )
  deck.receiveShadow = true
  scene.add(deck)
}

// The platform and its twin use the same ring divisions. A pair of cranes
// painted into oiled elm becomes an induction coil, eight vanes and ducts.
// Keep the strongest values near the rim, where the feet rarely linger.
function arenaSurface(c: Ink, r: () => number, night: boolean) {
  const dark = night ? '#0b172e' : '#382020'
  const brass = night ? '#759cb6' : '#cf9141'
  const light = night ? '#54e3f7' : '#ffdc8b'
  const jade = night ? '#102741' : '#1e4140'
  c.fillStyle = dark
  c.fillRect(0, 0, 1024, 1024)
  c.translate(512, 512)
  function ring(radius: number, width: number, ink: string, end = tau, start = 0) {
    c.beginPath()
    c.arc(0, 0, radius, start, end)
    c.lineWidth = width
    c.strokeStyle = ink
    c.stroke()
  }
  function fill(path: string, ink: string) {
    c.fillStyle = ink
    c.fill(new Path2D(path))
  }
  // Planed boards with fine growth rings, scarf joints and pin heads.
  const n = night ? 10 : 32
  const step = 1024 / n
  for (let j = 0; j < n; j++) {
    c.save()
    c.translate(-512, j * step - 512)
    const b = night ? 29 + r() * 4 : 56 + r() * 10
    c.fillStyle = night ? 'hsl(215 28% ' + b + '%)' : 'hsl(' + (27 + 5 * r()) + ' 41% ' + b + '%)'
    c.fillRect(0, 0, 1024, step - 1.3)
    c.fillStyle = night ? '#8cacc885' : '#ffd99d9b'
    c.fillRect(0, 1, 1024, 1.35)
    c.fillStyle = '#0b121b55'
    c.fillRect(0, step - 3, 1024, 2)
    for (let k = 0; k < 2; k++) {
      const x = 520 * k + 25 + r() * 470
      c.fillRect(x, 0, 2, step)
      for (const dx of [-7, 7]) {
        c.fillRect(x + dx, 5, 3, 3)
        c.fillRect(x + dx, step - 8, 3, 3)
      }
    }
    if (!night)
      for (let k = 0; k < 65; k++) {
        const x = r() * 1330 - 300,
          y = 3 + r() * (step - 7)
        c.strokeStyle = k % 3 ? '#3c1c122e' : '#fdf4b834'
        c.lineWidth = 0.7 + r() * 1.5
        c.beginPath()
        c.moveTo(x, y)
        c.bezierCurveTo(x + 128, y + 1, x + 199, y - 6, x + 460, y)
        c.stroke()
      }
    c.restore()
  }
  const shade = c.createRadialGradient(-78, -136, 40, 0, 0, 658)
  shade.addColorStop(0, night ? '#346b9919' : '#fff2c841')
  shade.addColorStop(0.55, night ? '#04163c35' : '#58241936')
  shade.addColorStop(1, night ? '#050a1acd' : '#401710d5')
  c.fillStyle = shade
  c.fillRect(-512, -512, 1024, 1024)
  for (let j = 0; j < 4; j++) {
    c.rotate(tau / 4)
    fill('M-501 -501h348l-95 50-106 75-91 118-56 104Z', jade)
    stroke(c, brass, 5, -478, -226, -478, -478, -226, -478)
    if (night) {
      fill('M-471 -472h165l-128 98-37 37Z', '#0a1222')
      for (let k = 0; k < 10; k++) stroke(c, '#38546f', 4, -460 + k * 14, -465, -460, -361 - k * 10)
      for (let k = 0; k < 4; k++)
        stroke(c, '#ff737b', 5, -355 + k * 14, -388 - k * 10, -334 + k * 14, -368 - k * 10)
    } else {
      for (const k of [0, 1]) {
        c.save()
        if (k) c.transform(0, 1, 1, 0, 0, 0)
        stroke(
          c,
          light,
          3,
          -462,
          -265,
          -462,
          -337,
          -434,
          -337,
          -434,
          -383,
          -451,
          -383,
          -451,
          -355,
          -442,
          -355,
        )
        stroke(
          c,
          light,
          3,
          -462,
          -342,
          -462,
          -428,
          -428,
          -428,
          -428,
          -451,
          -451,
          -451,
          -451,
          -440,
          -440,
          -440,
        )
        c.restore()
      }
      fill('M-445 -404l30 -11 11 -30 9 25 28 4-29 20-20 29-4-28Z', brass)
    }
  }
  ring(452, 76, dark)
  ring(453, 56, jade)
  ring(487, 5, brass)
  ring(479, 2, light)
  ring(411, 5, brass)
  ring(400, 3, dark)
  ring(394, 2, light)
  for (let i = 0; i < 64; i++) {
    c.rotate(tau / 64)
    if (i % 8 === 0) {
      fill('M-32 453l32 -32 32 32-32 32Z', brass)
      fill('M-23 453l23 -23 23 23-23 23Z', dark)
      fill('M-12 453l12 -12 12 12-12 12Z', light)
    } else if (night) {
      c.fillStyle = i % 4 ? '#228797' : '#ff9959'
      c.fillRect(-16, 442, 32, 21)
      c.fillStyle = light
      c.fillRect(-17, 430, 34, 6)
      c.fillRect(-18, 471, 36, 2)
    } else {
      stroke(c, brass, 4, -22, 469, -4, 469, -4, 449, -14, 449, -14, 456)
      stroke(c, brass, 4, 22, 436, 4, 436, 4, 455, 14, 455, 14, 449)
      stroke(c, light, 2, -22, 432, 0, 432, 0, 473, 22, 473)
    }
  }
  if (night) {
    for (let i = 0; i < 16; i++) {
      c.rotate(tau / 16)
      stroke(c, dark + 'ad', 5, 0, 132, 32, 180, 41, 352, 75, 377)
      stroke(c, brass + '91', 2, -1, 133, 29, 181, 38, 353, 74, 380)
      fill('M-57 371h60l22 -25-5 -99-27 -11-29 13Z', '#23304485')
      for (let j = 0; j < 5; j++) stroke(c, '#0d203685', 5, -32 - j * 2, 295 + j * 12, 4, 295 + j * 12)
      stroke(c, i % 4 ? '#52f2fa9d' : '#ffa450', 6, -46, 361, -4, 361, 17, 341)
      if (i % 4 === 0) {
        c.fillStyle = '#adc5d5ad'
        c.font = 'bold 21px monospace'
        c.fillText('0' + i / 4, -27, 287)
      }
    }
    ring(162, 8, dark)
    ring(146, 23, jade)
    ring(127, 4, '#85ccdd')
    ring(96, 31, dark)
    ring(70, 141, jade)
    for (let i = 0; i < 32; i++) {
      c.rotate(tau / 32)
      stroke(c, '#376084', 9, 0, 121, 21, 80)
      stroke(c, light, 4, 0, 142, -1, 151)
      if (i % 8 === 0) ring(69, 7, light, 0.93)
    }
    fill('M-46 -8l25-30h47l23 25-26 30h-47Z', '#338197')
    fill('M-30 -8l16-17h31l15 12-15 17h-32Z', jade)
  } else {
    ring(371, 3, '#69322872')
    ring(342, 1, '#79412299')
    ring(332, 2, '#ffe6af8a')
    ring(43, 86, '#952d1ca3')
    ring(86, 6, '#f5ce89b9')
    for (let k = 0; k < 2; k++) {
      c.rotate(Math.PI)
      // Sweep the folded primaries along the outer circle. The negative
      // space between the neck and wing keeps the birds clear at game scale.
      fill(
        'M-233 96Q-293 21 -267 -98Q-227 -237 -74 -253C-7 -262 14 -227 69 -249Q111 -270 151 -241L195 -234 148 -228C123 -237 111 -215 68 -213Q-104 -236 -111 -185Q-169 -156 -176 -84Q-209 31 -233 96Z',
        '#552d218b',
      )
      fill(
        'M-247 35 Q-296 -143 -114 -231 C-68 -248 -4 -244 62 -233 Q-94 -249 -135 -172L-184 -120Z',
        '#fbe096b5',
      )
      for (let i = 0; i < 10; i++) {
        c.save()
        c.translate(-179 + i * 10, -110 - i * 7)
        c.rotate(-i * 0.11 + 0.57)
        fill('M0 0Q74 35 167 6Q97 65 0 28Z', '#854b3080')
        fill('M0 0Q70 31 154 11Q93 54 0 22Z', '#ffe2a57d')
        c.restore()
      }
      fill('M90 -246 Q125 -264 149 -242Z', '#992113ca')
      stroke(c, '#70422182', 4, -258, 52, -248, 110, -214, 154)
      stroke(c, '#70422182', 3, -246, 59, -229, 113, -191, 149)
      for (let i = 0; i < 18; i++) {
        c.rotate(tau / 36)
        stroke(c, '#73483489', 3, -22, 361, 0, 344, 22, 361)
      }
      c.rotate(-Math.PI)
    }
  }
  // Chip the paint as well as the wood, especially at the fighting line.
  for (let i = 0; i < 23500; i++) {
    c.fillStyle = i % 2 ? '#fcf6d936' : '#221d2736'
    c.fillRect(r() * 1024 - 512, r() * 1024 - 512, 1 + r() * 6, 1 + r())
  }
  for (let i = 0; i < 85; i++) {
    const x = 640 * r() - 320,
      y = 500 * r() - 250
    stroke(c, i % 2 ? '#11142333' : '#ffffd838', 0.9 + r(), x, y, x + 92 * r(), y + 126 * r())
  }
}

export function arenaDeck(scene: T.Scene, night: boolean) {
  const map = texture(1024, 1024, (c, r) => arenaSurface(c, r, night))
  const deck = new T.Mesh(
    new T.PlaneGeometry(9.94, 9.94).rotateX(-Math.PI / 2),
    new T.MeshStandardMaterial({
      map,
      roughness: night ? 0.48 : 0.74,
      metalness: night ? 0.26 : 0.035,
      emissive: night ? 0x83d9ff : 0x000000,
      emissiveIntensity: 0.22,
      emissiveMap: night ? map : null,
    }),
  )
  deck.position.y = 0.19
  deck.receiveShadow = true
  scene.add(deck)
  if (!night) return
  const ticks = []
  for (let i = 0; i < 8; i++)
    ticks.push(
      new T.RingGeometry(4.64, 4.684, 15, 1, (i * Math.PI) / 4 + 0.09, Math.PI / 4 - 0.18).rotateX(
        -Math.PI / 2,
      ),
    )
  const neon = new T.Mesh(mergeGeometries(ticks), new T.MeshBasicMaterial({ color: 0x65f7ff }))
  neon.position.y = 0.193
  scene.add(neon)
}

// Draw the carving in local coordinates, so a 12 m court has close to
// 100 texels/metre, independent of the size of the entire world.
function seal(c: Ink, r: () => number, night: boolean) {
  c.translate(512, 512)
  const rim = night ? '#7be4ec' : '#795535'
  const foil = night ? '#ffa74f' : '#f7dda2'
  const base = night ? '#0a263d' : '#503b2c'
  function ring(radius: number, thickness: number, color: string) {
    c.strokeStyle = color
    c.lineWidth = thickness
    c.beginPath()
    c.arc(0, 0, radius, 0, tau)
    c.stroke()
  }
  c.globalAlpha = 0.69
  ring(365, 41, base)
  ring(386, 3, foil)
  ring(343, 3, foil)
  ring(335, 3, base)
  ring(409, 2, rim)
  ring(107, 14, base)
  ring(114, 3, foil)
  ring(75, 2, rim)
  for (let j = 0; j < 24; j++) {
    c.rotate(tau / 24)
    stroke(c, foil, 3, -44, 352, -24, 371, 0, 352, 24, 371, 44, 352)
    stroke(c, foil, 3, -44, 362, -24, 381, 0, 362, 24, 381, 44, 362)
    stroke(c, base, 2, 0, 402, 0, j % 3 ? 424 : 451)
    if (j % 3 === 0) {
      stroke(c, base, 7, -60, 446, 0, 397, 60, 446)
      stroke(c, foil, 3, -60, 446, 0, 397, 60, 446)
      stroke(c, base, 5, -18, 454, 0, 434, 18, 454, 0, 474, -18, 454)
      stroke(c, rim, 8, -6, 69, 14, 12, 16, 61)
    }
    if (j % 2 === 0) {
      c.beginPath()
      c.moveTo(0, 118)
      if (night) {
        c.lineTo(68, 212)
        c.lineTo(20, 278)
        c.lineTo(0, 325)
        c.lineTo(-20, 278)
        c.lineTo(-68, 212)
      } else {
        c.bezierCurveTo(14, 149, 88, 176, 41, 241)
        c.quadraticCurveTo(7, 290, 0, 326)
        c.quadraticCurveTo(-7, 290, -41, 241)
        c.bezierCurveTo(-88, 176, -14, 149, 0, 118)
      }
      c.closePath()
      c.lineWidth = 6
      c.strokeStyle = base
      c.stroke()
      c.fillStyle = night ? '#4985a745' : '#f1cf8c7d'
      c.fill()
      stroke(c, base, 3, 0, 157, 20, 217, 0, 262, -20, 217, 0, 157)
      stroke(c, foil, 3, 0, 165, 0, 296)
      stroke(c, rim, 7, 0, 317, 0, 332)
    }
  }
  c.globalCompositeOperation = 'destination-out'
  for (let i = 0; i < 7500; i++) {
    c.fillStyle = '#00000052'
    c.fillRect(r() * 1024 - 512, r() * 1024 - 512, 2 + r() * 6, 1 + r() * 4)
  }
}

export function courtsInlay(scene: T.Scene, night: boolean) {
  const stamp = texture(1024, 1024, (c, r) => seal(c, r, night))
  const mat = new T.MeshBasicMaterial({
    map: stamp,
    transparent: true,
    depthWrite: false,
    opacity: night ? 0.57 : 0.66,
  })
  for (const x of [39, -39, 0]) {
    const d = x === 0 ? 8.28 : 11.4
    const emblem = new T.Mesh(new T.PlaneGeometry(d, d).rotateX(-Math.PI / 2), mat)
    emblem.position.set(x, -0.003, x === 0 ? -17 : 0)
    emblem.renderOrder = -1
    scene.add(emblem)
  }
}

// A swallowtail cut from silk on the upper street. The counterpart below
// is a segmented LED panel. Both mark the two entries of the same crossing.
function flag(c: Ink, r: () => number, night: boolean, side: number) {
  const glow = side === 1 ? '#68ffff' : '#ff497f'
  const gold = night ? glow : '#ffd789'
  const red = night ? '#061024' : side === 1 ? '#1c4444' : '#86221b'
  c.beginPath()
  c.moveTo(0, 0)
  c.lineTo(256, 0)
  c.lineTo(256, 640)
  c.lineTo(128, night ? 561 : 509)
  c.lineTo(0, 640)
  c.clip()
  c.fillStyle = red
  c.fillRect(0, 0, 256, 640)
  c.strokeStyle = gold
  if (night) {
    c.shadowColor = glow
    c.shadowBlur = 14
  }
  for (const inset of [8, 20]) {
    stroke(
      c,
      gold,
      inset === 8 ? 8 : 2,
      inset,
      612 - inset,
      inset,
      inset,
      256 - inset,
      inset,
      256 - inset,
      612 - inset,
    )
  }
  c.fillStyle = gold
  c.fillRect(15, 51, 226, 5)
  c.fillRect(15, 61, 226, 2)
  c.save()
  c.translate(128, 173)
  c.beginPath()
  c.arc(0, 0, 81, 0, tau)
  c.lineWidth = 4
  c.stroke()
  for (let i = 0; i < 8; i++) {
    c.rotate(tau / 8)
    stroke(c, gold, 5, 0, 14, -18, 46, 0, 71, 18, 46, 0, 14)
    stroke(c, gold, 3, 0, 48, 0, 69)
  }
  c.restore()
  c.textAlign = 'center'
  c.textBaseline = 'middle'
  c.fillStyle = night ? '#f6ffff' : '#ffe4a1'
  c.font = '900 162px "STKaiti","Songti SC",serif'
  c.fillText(night ? '竞' : '武', 128, 363)
  if (night) {
    c.shadowBlur = 0
    for (let j = 0; j < 640; j += 5) {
      c.fillStyle = '#0d213564'
      c.fillRect(0, j, 256, 1)
    }
    c.fillStyle = glow
    c.font = '900 34px Arial'
    c.fillText('N / 07', 128, 473)
  } else {
    for (let i = 0; i < 10000; i++) {
      c.fillStyle = i % 2 ? '#ffc28116' : '#2215121a'
      c.fillRect(256 * r(), 640 * r(), 1, 4)
    }
    const gradient = c.createLinearGradient(0, 0, 256, 0)
    for (let i = 0; i < 9; i++) gradient.addColorStop(i / 8, i % 2 ? '#1b090b45' : '#fabe7024')
    c.fillStyle = gradient
    c.fillRect(0, 0, 256, 640)
  }
  for (let i = 0; i < 3; i++) {
    const y = (night ? 501 : 428) + i * 19
    stroke(c, gold, 6, 22, y + 94, 128, y, 234, y + 94)
  }
}

export function standards(scene: T.Scene, night: boolean) {
  const materials = [-1, 1].map((side) => {
    const map = texture(256, 640, (c, r) => flag(c, r, night, side))
    return night
      ? new T.MeshBasicMaterial({ map, side: T.DoubleSide, alphaTest: 0.55 })
      : new T.MeshStandardMaterial({
          map,
          side: T.DoubleSide,
          alphaTest: 0.55,
          roughness: 0.88,
          emissive: 0x281412,
        })
  })
  const flags: T.Mesh<T.PlaneGeometry>[] = []
  for (const x of [-39, 39])
    for (const side of [-1, 1]) {
      const cloth = new T.Mesh(new T.PlaneGeometry(1.25, 3.12, 8, 14), materials[+(side > 0)])
      cloth.position.set(x + side * 7.49, 2.68, -4.9)
      cloth.rotation.y = -side * 0.44
      cloth.castShadow = true
      cloth.receiveShadow = true
      scene.add(cloth)
      flags.push(cloth)
    }
  return (time: number, at?: T.Vector3) => {
    if (night) return
    for (const cloth of flags) {
      if (at && cloth.position.distanceToSquared(at) > 38 * 38) continue
      const a = cloth.geometry.attributes.position
      for (let i = 0; i < a.count; i++) {
        const t = (i % 9) / 8,
          v = Math.floor(i / 9) / 14
        const wave = Math.sin(5 * v + 2.1 * t - time * 3.3 + cloth.position.x)
        const gust = Math.sin(time * 1.22 + v * 3.41)
        a.setXYZ(
          i,
          (t - 0.5) * 1.25 + (gust * 0.24 + 0.09) * v * v,
          1.56 - 3.12 * v + 0.076 * wave * v,
          v * (0.13 * wave + 0.08 * Math.sin(t * 13 + v + time * 1.66)),
        )
      }
      a.needsUpdate = true
      cloth.geometry.computeVertexNormals()
    }
  }
}

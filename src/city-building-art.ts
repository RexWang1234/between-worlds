import * as T from 'three/webgpu'

type Brush = CanvasRenderingContext2D
const { floor, min, PI } = Math
export const plain = 0,
  grain = 1,
  panel = 2,
  frieze = 3,
  windowPane = 4,
  entrance = 5,
  roof = 6,
  fabric = 7,
  screen = 8,
  oculus = 9,
  shutter = 10,
  dado = 11,
  silk = 12,
  arch = 13,
  shopGlass = 14,
  sunshade = 15
export const grid = 4,
  size = 384
const sheets = new Map<boolean, T.Texture>()

function paint(w: number, h: number, draw: (ctx: Brush) => void) {
  const canvas = document.createElement('canvas')
  canvas.width = w
  canvas.height = h
  draw(canvas.getContext('2d')!)
  const map = new T.CanvasTexture(canvas)
  map.anisotropy = 4
  map.colorSpace = T.SRGBColorSpace
  return map
}

// The low-angle camera can come within inches of a shopfront. Paint the
// joinery and surface wear at full resolution, but share all the art except
// the actual shop name between buildings. Geometry supplies the silhouettes.
export function atlas(night: boolean) {
  const cached = sheets.get(night)
  if (cached) return cached
  const map = paint(size * grid, size * grid, (c) => {
    let seed = 583
    function rnd() {
      seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0
      return seed / 4294967296
    }
    function fill(color: string | CanvasGradient, x = 0, y = 0, w = size, h = size) {
      c.fillStyle = color
      c.fillRect(x, y, w, h)
    }
    function frame(x: number, y: number, w: number, h: number, color: string, weight = 2) {
      c.lineWidth = weight
      c.strokeStyle = color
      c.strokeRect(x, y, w, h)
    }
    function grad(colors: string[], h = size, w = 0) {
      const g = c.createLinearGradient(0, 0, w, h)
      colors.forEach((color, i) => g.addColorStop(i / (colors.length - 1), color))
      return g
    }
    function cell(index: number, fn: () => void) {
      c.save()
      c.translate((index % grid) * size, floor(index / grid) * size)
      c.beginPath()
      c.rect(0, 0, size, size)
      c.clip()
      fn()
      // Small weathering marks are baked into the diffuse map.
      if (index !== plain)
        for (let i = 0; i < 2700; i++) {
          fill(
            rnd() < 0.35 ? '#ffedbc17' : '#1a11101c',
            rnd() * size,
            rnd() * size,
            1 + rnd() * 2,
            1 + rnd() * 2,
          )
        }
      c.restore()
    }
    cell(plain, () => fill('#fff'))
    cell(grain, () => {
      fill(grad(['#aaa197', '#faf7e8', '#fffbeb', '#d5d0c4']))
      for (let i = 0; i < 260; i++) {
        fill(
          rnd() < 0.5 ? '#32262323' : '#fff8eb39',
          rnd() * 520 - 180,
          rnd() * size,
          rnd() * 280,
          1 + rnd() * 3,
        )
      }
      if (night) {
        frame(3, 3, 378, 378, '#52525b', 5)
        frame(7, 7, 370, 370, '#ddd', 3)
        for (const x of [16, 368]) for (const y of [20, 364]) fill('#59545b', x, y, 6, 8)
        for (let i = 0; i < 38; i++) fill('#51586429', rnd() * 384, 0, rnd() * 4, rnd() * 184)
      }
    })
    cell(panel, () => {
      fill(grad(['#62584f', '#dcd7cf', '#f6ead7', '#fff8ed', '#d0bd9e', '#797177']))
      if (night) {
        for (let i = 0; i < 3; i++) {
          frame(2, i * 128, 380, 128, '#33363d', 5)
          frame(6, 4 + i * 128, 372, 120, '#f8f6ed', 2)
          for (let j = 0; j < 9; j++) fill('#454151', 264 + j * 10, i * 128 + 14, 5, 19)
        }
      } else {
        for (let i = 0; i < 320; i++) fill('#795f4824', rnd() * 384, rnd() * 384, 1 + rnd() * 16, rnd() * 1.7)
      }
    })
    cell(frieze, () => {
      if (night) {
        fill('#11172b')
        for (let i = 0; i < 25; i++) fill(i % 6 === 0 ? '#f8bd56' : '#47748a', 9 + 15 * i, 36, 10, 312)
        fill('#090d1a', 2, 150, 380, 60)
        return
      }
      fill('#103f3c')
      fill('#268486', 0, 63, 384, 247)
      frame(-20, 28, 424, 327, '#c18a52', 28)
      for (let i = 0; i < 4; i++) {
        const x = 96 * i
        frame(x + 4, 100, 86, 170, '#e8b96f', 11)
        frame(x + 27, 145, 40, 84, '#a6391a', 14)
      }
    })
    cell(windowPane, () => {
      if (night) {
        fill('#151d2b')
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 4; j++) {
            const x = 10 + i * 124,
              y = 7 + j * 95
            fill(
              ['#16243a', '#406481', '#21415b', '#317388', '#463d6c', '#222635', '#244456'][floor(rnd() * 7)],
              x,
              y,
              115,
              85,
            )
            fill('#222436', x, y, 115, 18)
            if (rnd() < 0.41) fill(rnd() > 0.56 ? '#f9b88f' : '#8cd7ef', x, y + 21, 115, 18)
            for (let k = 0; k < 7; k++) fill('#060b1647', x, y + k * 11 + 5, 115, 3)
            fill('#080f1b', x, y + 39, 115, 6)
          }
      } else {
        fill(grad(['#723a1e', '#ffa84a', '#ffde95', '#ef944b', '#673425']))
        for (let i = 0; i < 6; i++) {
          fill('#402220', i * 64 + 4, 2, 6, 380)
          fill('#402220', 0, i * 64 + 2, 384, 6)
        }
        for (let i = 0; i < 3; i++)
          for (let j = 0; j < 3; j++) {
            frame(i * 128 + 43, j * 128 + 41, 55, 55, '#723726', 6)
          }
        fill('#5a2e1c', 187, 0, 12, 384)
        frame(12, 12, 360, 360, '#401911', 18)
        frame(25, 25, 334, 334, '#bd793d', 5)
      }
    })
    cell(entrance, () => {
      fill(night ? '#131f2a' : '#50221c')
      for (const x of [0, 192]) {
        fill(night ? '#324760' : '#753222', x + 6, 6, 180, 372)
        for (const y of [16, 234]) {
          const h = y === 16 ? 206 : 134
          fill(night ? '#172637' : '#331b16', x + 20, y, 151, h)
          frame(x + 20, y, 151, h, night ? '#617892' : '#b86e32', 3)
          if (y === 16) {
            fill(night ? '#1a7894' : '#f3b264', x + 27, y + 7, 137, h - 14)
            for (let j = 0; j < 11; j++) {
              if (night) fill('#101c26', x + 26, y + j * 18, 142, 12)
              else fill('#54211b', x + 29 + j * 13, y + 4, 6, h - 8)
            }
          } else {
            frame(x + 30, y + 9, 130, h - 18, night ? '#49809b' : '#a84f2c', 5)
            for (let j = 0; j < 8; j++) fill('#fff3db13', x + 27 + j * 17, y + 14, 3, h - 27)
          }
        }
        fill(night ? '#fca54d' : '#dcad49', x ? 206 : 158, 225, 20, 24)
      }
    })
    cell(roof, () => {
      if (night) {
        fill(grad(['#293546', '#536779', '#424e65', '#35394a'], 340, 225))
        frame(6, 6, 372, 372, '#142034', 10)
        frame(12, 12, 360, 360, '#7e8694', 4)
        for (let i = 0; i < 2; i++)
          for (let j = 0; j < 2; j++) {
            const x = i * 174 + 22,
              y = j * 174 + 20
            frame(x, y, 166, 166, '#1c3044', 5)
            frame(x + 4, y + 4, 157, 157, '#9ab4c484', 2)
            for (const u of [10, 151])
              for (const v of [9, 151]) {
                fill('#182835', x + u, y + v, 7, 7)
                fill('#cad7df', x + u, y + v, 5, 2)
              }
            if (j === 0) {
              for (let t = 0; t < 8; t++) fill('#d1985c', x + 26 + t * 9, y + 147, 5, 6)
              fill('#bac7ce83', x + 101, y + 150, 32, 3)
            }
            for (let k = 0; k < 6; k++) fill('#313d49', x + 9 + k * 22, y + 18, 15, 5)
            for (let k = 0; k < 12; k++)
              fill('#8795982a', x + 6 + rnd() * 154, y + 28, 1 + rnd() * 2, 120 * rnd())
          }
        fill('#d29757', 34, 300, 76, 13)
        fill('#ddd7b9', 34, 315, 54, 3)
      } else {
        fill('#121621')
        for (let i = 0; i < 8; i++)
          for (let j = 0; j < 5; j++) {
            const x = i * 48,
              y = j * 76
            c.save()
            c.translate(x, y)
            fill(
              grad(['#313947', '#75808a', '#515d72', '#313743', '#687377', '#28303c'], 0, 48),
              0,
              0,
              48,
              74,
            )
            fill(grad(['#0d152790', '#121f2900', '#f3e8b820', '#0a141e47'], 74), 0, 0, 48, 74)
            // Curved edges and moss settle in the overlap of each tile.
            for (let k = 0; k < 12; k++) {
              const p = 68 - 6 * ((k - 5.5) / 5.5) ** 2
              fill('#ffe5c064', 4 * k, p, 4, 2)
              fill('#11122287', 4 * k, p + 3, 4, 73 - p)
            }
            fill(rnd() > 0.4 ? '#01133030' : '#f1b76822', 0, 0, 48, 76)
            for (let k = 0; k < 24; k++) {
              fill(
                rnd() > 0.65 ? '#8e9b4e4d' : '#171f255f',
                rnd() * 45,
                rnd() ** 3 * 20,
                rnd() * 5,
                rnd() * 5,
              )
              fill('#ded9bc19', rnd() * 48, rnd() * 60, 1, rnd() * 12)
            }
            c.restore()
          }
      }
    })
    cell(fabric, () => {
      fill(grad(['#87817c', '#fff2dc', '#faf6ed', '#ddd0b9', '#fff4d5']))
      for (let i = 0; i < 6; i++) {
        fill(i % 2 ? '#ffffff29' : '#221f2632', i * 64, 0, 64, size)
        fill('#f3dfb724', i * 64 + 3, 0, 4, size)
      }
      // The printed corner pattern stays small so the centre of a market
      // canopy still reads as a clear landing from high above the street.
      frame(8, 8, 368, 368, '#fff1c7', 4)
      c.translate(192, 192)
      for (let j = 0; j < 4; j++) {
        if (night) {
          fill('#202a55', -175, -175, 94, 7)
          fill('#131d41', -175, -168, 7, 54)
          for (let i = 0; i < 6; i++) fill('#e0faff', -162 + 10 * i, -162, 5, 17)
          fill('#323956', -69, -175, 45, 7)
        } else {
          frame(-174, -174, 40, 40, '#3d2a2394', 5)
          frame(-162, -162, 42, 42, '#4b271a8a', 4)
          frame(-151, -151, 40, 40, '#52312385', 3)
          fill('#5429237a', -134, -174, 88, 3)
          fill('#5429237a', -174, -134, 3, 88)
          fill('#fff4e1', -134, -169, 57, 3)
          fill('#fff4e1', -169, -134, 3, 57)
        }
        c.rotate(PI / 2)
      }
    })
    // Inset roundels have a paper lattice in Chang'an and a cooling
    // impeller in the undercity. Profiles and soft contact shadows are
    // painted into the shared sheet so even small louvers cost two triangles.
    function disc(r: number, color: string | CanvasGradient) {
      c.beginPath()
      c.arc(192, 192, r, 0, 2 * PI)
      c.fillStyle = color
      c.fill()
    }
    cell(oculus, () => {
      fill(grad(night ? ['#5f7286', '#273247'] : ['#4b2720', '#efc287', '#b97d51', '#582a1d']))
      frame(11, 11, 362, 362, night ? '#172031' : '#7c4026', 14)
      for (let i = 0; i < 4; i++) {
        frame(31, 31, 44, 44, night ? '#7f8d99' : '#7e361e', 7)
        c.translate(384, 0)
        c.rotate(PI / 2)
      }
      disc(164, night ? '#101927' : '#552018')
      disc(149, night ? '#5bced6' : '#eda755')
      disc(145, '#16171c')
      if (night) {
        c.save()
        c.translate(192, 192)
        for (let i = 0; i < 9; i++) {
          c.rotate((PI * 2) / 9)
          c.fillStyle = grad(['#354352', '#a5b1be'], 58, 36)
          c.beginPath()
          c.moveTo(0, 0)
          c.bezierCurveTo(16, 43, 92, 101, 134, 7)
          c.lineTo(127, -34)
          c.quadraticCurveTo(97, 12, 0, 0)
          c.fill()
        }
        c.restore()
        for (let i = 0; i < 6; i++) {
          c.strokeStyle = '#070e16'
          c.lineWidth = 5
          c.beginPath()
          c.arc(192, 192, 32 + i * 18, 0, PI * 2)
          c.stroke()
        }
        disc(38, '#20303f')
        disc(26, '#66d5d2')
        disc(21, '#182939')
      } else {
        disc(134, grad(['#49271f', '#feb162', '#ffe3a6', '#df8539', '#66311b']))
        c.clip()
        c.translate(192, 192)
        c.rotate(PI / 4)
        for (let i = -3; i <= 3; i++) {
          fill('#47211a', i * 44 - 3, -174, 7, 348)
          fill('#47211a', -174, i * 44 - 3, 348, 7)
        }
        for (const x of [-44, 0, 44])
          for (const y of [-44, 0, 44]) frame(x - 11, y - 11, 22, 22, '#622d19', 4)
      }
    })
    cell(shutter, () => {
      fill(night ? '#12192c' : '#3d271d')
      for (let i = 0; i < 27; i++) {
        const y = i * 14
        fill(night ? '#455871' : i % 3 ? '#b98c54' : '#ae7847', 12, y, 360, 11)
        fill(night ? '#7c8b99' : '#e6b67f', 12, y, 360, 2)
      }
      for (const x of [25, 69, 314, 354]) fill(night ? '#1a2938' : '#492118', x, 0, 6, 384)
      frame(9, 9, 366, 366, night ? '#39485c' : '#542921', 16)
    })
    cell(dado, () => {
      fill(grad(['#443d39', '#cebebe', '#b8a899', '#766664']))
      for (let i = 0; i < 40; i++) fill('#44232129', rnd() * 384, rnd() * 384, 120, 4)
      for (const x of [26, 201]) {
        frame(x, 30, 155, 324, '#544446', 12)
        frame(x, 35, 155, 320, '#edcfaa', 5)
        if (night) for (let j = 0; j < 8; j++) fill('#202836', x + 14, 70 + 30 * j, 124, 17)
        else for (const y of [55, 270]) frame(x + 12, y, 35, 56, '#715a41', 6)
      }
    })
    cell(silk, () => {
      fill(grad(['#891717', '#e62716', '#ff6723', '#ff9e2a', '#f74011', '#80131b']))
      for (let i = 0; i < 15; i++) {
        fill('#99151578', i * 26, 0, 4, 384)
        fill('#9420176b', 0, 13 + i * 26, 384, 4)
      }
      for (const y of [30, 337]) fill('#ffbc4d', 0, y, 384, 14)
    })
    cell(arch, () => {
      fill(night ? '#111929' : '#31221e')
      for (let i = 0; i < 4; i++) {
        const y = i * 96
        fill(night ? '#8fdbe5' : '#d19d54', 0, y + 89, 384, 3)
        for (let j = 0; j < 8; j++) {
          const x = 48 * j
          fill(night ? '#34415d' : '#184945', x, y, 46, 85)
          frame(x + 12, y + 11, 23, 62, night ? '#57b2be' : '#da9d59', 5)
          fill(night ? '#98ecf5' : '#c05b3d', x + 21, y + 24, 7, 36)
        }
      }
    })
    cell(shopGlass, () => {
      fill(
        grad(
          night ? ['#0b1325', '#18354d', '#3787a4', '#092330'] : ['#341f19', '#b6541f', '#faac51', '#533024'],
        ),
      )
      for (let row = 0; row < 3; row++) {
        const y = 116 + row * 119
        for (let j = 0; j < 7; j++) {
          const x = 24 + j * 49,
            h = 18 + rnd() * 58
          if (night) {
            fill('#09192e', x, y - h, 36, h)
            fill(rnd() < 0.5 ? '#fea160' : '#7affff', x + 7, y - h + 8, 20, 5)
            fill('#285169', x + 7, y - 10, 18, 4)
          } else {
            fill(j % 2 ? '#3c2923' : '#5e3123', x + 4, y - h * 0.7, 24, h * 0.7)
            fill('#372121', x + 10, y - h, 12, h * 0.45)
            fill('#8b3022', x + 8, y - h, 16, 7)
            fill('#ffd184', x + 10, y - h * 0.5, 10, h * 0.3)
          }
        }
        fill('#1c151b', 0, y, 384, 15)
        fill(night ? '#93eefc' : '#ffbb68', 0, y, 384, 3)
      }
      for (const x of [14, 188, 360]) fill(night ? '#132035' : '#572a20', x, 0, 10, 384)
      c.transform(1, 0, -0.5, 1, 0, 0)
      fill('#fff6de24', 211, 0, 73, 384)
      fill('#fff6de1a', 302, 0, 12, 384)
    })
    cell(sunshade, () => {
      fill(grad(['#655665', '#fff7df', '#fdf6ea', '#bfac92']))
      for (let i = 0; i < 8; i++) fill('#35283028', i * 48, 0, 20, 384)
      for (const y of [16, 340]) fill('#f7d09b', 0, y, 384, 8)
    })
    cell(screen, () => {
      fill('#1e2533')
      for (let i = 0; i < 14; i++) {
        fill('#080e17', 0, 5 + 27 * i, 384, 22)
        fill('#485660', 0, 8 + 27 * i, 384, 3)
      }
      for (const x of [10, 192, 370]) fill('#26323e', x, 0, 7, 384)
      frame(4, 4, 376, 376, '#727789', 9)
    })
  })
  sheets.set(night, map)
  return map
}

// Two back-lit panels live underneath the lettering on the two speciality
// stores' own sign texture. Each pair advertises the actual two choices.
export type Display = 'pets' | 'charms' | undefined
function windowArt(c: Brush, display: Display, night: boolean, right: boolean) {
  c.save()
  c.translate(right ? 256 : 0, 128)
  c.beginPath()
  c.rect(0, 0, 256, 256)
  c.clip()
  const ink = night ? '#05243a' : '#482821'
  const light = night ? '#9ffcfb' : '#fff0bb'
  const glaze = night ? '#0b8095' : '#428173'
  const vermilion = night ? '#fa4b91' : '#d53d1c'
  const gradient = c.createRadialGradient(117, 121, 10, 125, 123, 181)
  gradient.addColorStop(0, night ? '#13708b' : '#ffcf78')
  gradient.addColorStop(1, night ? '#05162c' : '#75391f')
  c.fillStyle = gradient
  c.fillRect(0, 0, 256, 256)
  c.strokeStyle = ink
  c.lineWidth = 7
  c.strokeRect(13, 13, 230, 230)
  c.strokeStyle = light
  c.lineWidth = 2
  c.strokeRect(19, 19, 218, 218)
  function path(color: string, d: string) {
    c.fillStyle = color
    c.fill(new Path2D(d))
  }
  function ring(r: number, color: string, weight: number) {
    c.strokeStyle = color
    c.lineWidth = weight
    c.beginPath()
    c.arc(128, 134, r, 0, PI * 2)
    c.stroke()
  }
  ring(93, light, 2)
  ring(88, ink, 1.5)
  if (display === 'pets' && right) {
    c.translate(127, 131)
    c.rotate(-0.52)
    path(ink, 'M-83 0 Q-57 -53 34 -14 L85 -48 69 0 85 42 34 13 Q-41 54 -83 0')
    path(light, 'M-78 0 Q-48 -45 30 -12 L74 -39 54 -2 74 34 30 10 Q-46 43 -78 0')
    path(
      vermilion,
      'M-50 -17 Q-32 -38 -11 -19 Q-26 8 -50 -17 M2 0 Q15 -19 30 -6 Q36 18 -4 19 Z M-29 18 Q-2 17 -20 47 Z',
    )
    path(ink, 'M-69 -8 h12 v8 h-12 Z')
  } else if (display === 'pets' && !night) {
    path(ink, 'M27 114 L50 86 90 134 66 46 144 116 218 55 165 142 221 127 140 182 89 149 52 103 Z')
    path(light, 'M34 108 50 90 111 149 75 59 140 121 209 66 157 146 207 133 138 176 94 147 52 100 Z')
    path('#dd9e67', 'M102 144 140 121 137 175 Z M157 146 180 127 210 64 Z')
    path(vermilion, 'M43 97 50 89 59 98 50 103 Z')
  } else if (display === 'pets') {
    path(ink, 'M77 113 H179 L170 155 148 174 H108 L86 155 Z')
    path(light, 'M57 104 H199 V118 H57 Z M92 135 H164 V151 H92 Z')
    for (const x of [69, 187]) {
      c.beginPath()
      c.ellipse(x, 108, 40, 15, 0, 0, PI * 2)
      c.strokeStyle = vermilion
      c.lineWidth = 7
      c.stroke()
    }
  } else {
    const color = right ? vermilion : glaze
    if (night) {
      path(color, 'M128 48 203 114 128 212 53 114 Z')
      path(light, 'M128 48 168 114 128 212 88 114 Z M53 114 128 92 204 114 128 125 Z')
      path(ink, 'M128 82 148 114 128 181 108 114 Z')
    } else {
      path(ink, 'M125 0 H131 V103 H125 Z M97 230 L124 176 H133 L159 230 Z')
      ring(50, ink, 30)
      ring(50, color, 23)
      ring(42, light, 3)
      path(light, 'M128 104 142 134 128 164 114 134 Z')
      path(vermilion, 'M120 174 H137 L151 227 H105 Z')
    }
  }
  c.restore()
}
export function plaque(title: string, night: boolean, color: number, id: number, display: Display) {
  return paint(display ? 640 : 512, display ? 384 : 128, (c) => {
    if (display) {
      windowArt(c, display, night, false)
      windowArt(c, display, night, true)
      // The last fifth of the sign atlas belongs to the hanging banner.
      c.save()
      c.translate(512, 0)
      c.fillStyle = night ? '#100e23' : '#a5311a'
      c.fillRect(0, 0, 128, 384)
      c.strokeStyle = night ? '#ff4781' : '#fec361'
      c.lineWidth = 6
      c.strokeRect(6, 7, 116, 370)
      c.lineWidth = 2
      c.strokeRect(13, 14, 102, 356)
      c.shadowBlur = night ? 14 : 2
      c.shadowColor = night ? '#ff2e88' : '#7b1900'
      c.fillStyle = night ? '#ffbcd6' : '#ffe7ad'
      c.font = night ? '900 76px "PingFang SC",sans-serif' : '900 77px "Kaiti SC","Songti SC",serif'
      c.textAlign = 'center'
      c.textBaseline = 'middle'
      const label = display === 'pets' ? (night ? '改装' : '寻伴') : night ? '合成' : '鉴玉'
      c.fillText(label[0], 64, 144)
      c.fillText(label[1], 64, 234)
      c.fillStyle = night ? '#73f8ff' : '#fec361'
      for (const y of [54, 325]) {
        c.save()
        c.translate(64, y)
        c.rotate(PI / 4)
        c.fillRect(-14, -14, 28, 28)
        c.restore()
      }
      c.restore()
    }
    const accent = night ? '#' + color.toString(16).padStart(6, '0') : '#ffcd7a'
    c.fillStyle = night ? '#081226' : '#15292a'
    c.fillRect(0, 0, 512, 128)
    c.strokeStyle = accent
    c.lineWidth = 3
    c.strokeRect(7, 6, 498, 116)
    if (!night) {
      c.lineWidth = 1
      c.strokeRect(12, 11, 488, 106)
      for (const x of [13, 476]) for (const y of [10, 95]) c.strokeRect(x, y, 23, 23)
    } else {
      c.fillStyle = accent
      c.fillRect(62, 102, 388, 1)
      c.font = 'bold 14px monospace'
      c.textAlign = 'center'
      c.fillText('N E O N   /   N A    ◈    B L O C K   ' + String(id).padStart(2, '0'), 256, 118)
      for (let x = 0; x < 3; x++) c.fillRect(19 + x * 10, 24, 5, 52 - x * 11)
    }
    c.shadowBlur = night ? 17 : 3
    c.shadowColor = night ? accent : '#12100b'
    c.font =
      'bold ' +
      min(night ? 72 : 82, 406 / title.length) +
      'px ' +
      (night ? '"PingFang SC",sans-serif' : '"Kaiti SC","Songti SC",serif')
    c.textBaseline = 'middle'
    c.fillStyle = night ? '#eaffff' : '#ffdf91'
    c.textAlign = 'center'
    for (const [i, ch] of [...title].entries()) {
      const step = min(112, 375 / title.length)
      c.fillText(ch, 256 + (i - (title.length - 1) * 0.5) * step, night ? 55 : 68)
    }
  })
}

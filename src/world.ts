import { Vector3 } from 'three/webgpu'
import { floorPoint } from './region-view.ts'
import { groundPoint, outline } from './bridge.ts'
import type { Shop } from './market.ts'
import type { WildKind } from './combat.ts'

export const areas = ['market', 'bridge', 'bamboo', 'marsh', 'mine', 'snow', 'ruins', 'vault'] as const
export type Area = (typeof areas)[number]
type Point = [number, number]
export type Stop = { position: Vector3 } & (
  | { kind: 'gate'; dest: Area }
  | { kind: 'shop'; id: Shop }
  | { kind: 'cache' | 'spring' | 'seal' | 'altar' }
)
type Site = {
  titles: [string, string, string, string]
  scale: number
  bounds: Vector3[]
  home: Vector3
  stops: Stop[]
  packs: { at: Vector3; kinds: WildKind[] }[]
}

const shopIds: Shop[] = ['jewel', 'gear', 'supplies', 'inn', 'pet']
// Content is authored on a common 1672 × 941 atlas. A local
// scale expands each new room in metres, leaving the bridge unchanged.
function area(
  titles: Site['titles'],
  scale: number,
  home: Point,
  path: Point[],
  exits: Partial<Record<Area, Point>>,
  extras: Partial<Record<'cache' | 'spring' | 'seal' | 'altar', Point>> = {},
  packs: [number, number, ...WildKind[]][] = [],
): Site {
  const pt = (x: number, y: number) => (path.length ? floorPoint : groundPoint)(x, y).multiplyScalar(scale)
  const stops: Stop[] = []
  for (const [key, v] of Object.entries(exits)) stops.push({ kind: 'gate', dest: key as Area, position: pt(...v) })
  for (const [key, v] of Object.entries(extras))
    stops.push({ kind: key as 'cache' | 'spring' | 'seal' | 'altar', position: pt(...v) })
  return {
    titles,
    scale,
    home: pt(...home),
    bounds: path.length ? path.map((p) => pt(...p)) : outline,
    stops,
    packs: packs.map(([x, y, ...kinds]) => ({ at: pt(x, y), kinds })),
  }
}

export const sites: Record<Area, Site> = {
  bridge: area(['云上渡', '霓虹渡', 'Cloud Crossing', 'Neon Crossing'], 1, [836, 579], [], {
    market: [402, 307],
    bamboo: [1155, 689],
  }),
  market: area(
    ['栖霞村', '霓光坊', 'Roselight Village', 'Neon Bazaar'],
    1.64,
    [715, 543],
    [
      [-1420, 405],
      [-800, 378],
      [2560, 372],
      [3030, 398],
      [3020, 602],
      [2610, 635],
      [1830, 616],
      [1585, 540],
      [1270, 671],
      [810, 740],
      [422, 679],
      [37, 530],
      [-710, 629],
      [-1360, 602],
    ],
    { bridge: [2806, 451], marsh: [-1210, 465] },
    { cache: [-805, 573] },
  ),
  bamboo: area(
    ['听竹林', '光合园', 'Whispering Grove', 'Photon Garden'],
    2.38,
    [280, 545],
    [
      [25, 400],
      [504, 340],
      [1452, 336],
      [1645, 394],
      [1600, 595],
      [1195, 697],
      [505, 709],
      [104, 642],
      [24, 563],
    ],
    { bridge: [133, 518], marsh: [1396, 383], mine: [1410, 602] },
    { cache: [784, 652], spring: [431, 400] },
    [
      [612, 525, 'moth', 'moth'],
      [1046, 408, 'beetle'],
      [1060, 563, 'wisp', 'moth'],
    ],
  ),
  marsh: area(
    ['莲舟泽', '星港', 'Lotus Landing', 'Star Harbor'],
    2.54,
    [254, 456],
    [
      [82, 364],
      [527, 301],
      [1100, 239],
      [1435, 300],
      [1616, 386],
      [1563, 559],
      [1268, 739],
      [692, 832],
      [277, 701],
      [84, 487],
    ],
    { bamboo: [161, 433], snow: [1463, 385], market: [543, 363] },
    { seal: [740, 357], cache: [1260, 633], spring: [504, 680] },
    [
      [510, 525, 'wisp', 'moth'],
      [807, 645, 'moth', 'moth'],
      [1100, 409, 'beetle', 'wisp'],
    ],
  ),
  snow: area(
    ['鸣雪峰', '极光站', 'Snowbell Peak', 'Aurora Station'],
    2.5,
    [1370, 466],
    [
      [30, 351],
      [397, 248],
      [974, 277],
      [1458, 362],
      [1645, 420],
      [1512, 536],
      [1085, 695],
      [786, 644],
      [337, 543],
      [41, 440],
    ],
    { marsh: [1484, 462], ruins: [392, 311] },
    { seal: [1252, 373], cache: [248, 430], spring: [981, 617] },
    [
      [1145, 510, 'moth', 'beetle'],
      [811, 372, 'wisp', 'wisp'],
      [548, 493, 'beetle', 'moth'],
    ],
  ),
  mine: area(
    ['紫晶窟', '晶矿井', 'Amethyst Hollow', 'Crystal Mine'],
    2.58,
    [271, 525],
    [
      [21, 344],
      [506, 253],
      [1135, 249],
      [1460, 281],
      [1645, 366],
      [1592, 534],
      [1224, 716],
      [764, 773],
      [364, 725],
      [74, 556],
    ],
    { bamboo: [153, 495], ruins: [633, 302] },
    { seal: [1311, 366], cache: [992, 675], spring: [424, 649] },
    [
      [510, 462, 'beetle', 'moth'],
      [862, 398, 'wisp', 'beetle'],
      [1291, 562, 'moth', 'wisp', 'beetle'],
    ],
  ),
  ruins: area(
    ['丹枫关', '朱雀闸', 'Maple Gate', 'Vermilion Lock'],
    2.38,
    [703, 592],
    [
      [50, 470],
      [259, 378],
      [801, 337],
      [1338, 361],
      [1626, 439],
      [1595, 557],
      [1253, 635],
      [949, 694],
      [576, 662],
      [169, 594],
    ],
    { snow: [162, 489], mine: [1487, 504], vault: [871, 391] },
    { spring: [848, 638], cache: [1162, 436] },
    [
      [480, 468, 'moth', 'beetle'],
      [935, 555, 'beetle', 'wisp', 'moth'],
      [1166, 565, 'wisp', 'moth'],
    ],
  ),
  vault: area(
    ['伏龙殿', '龙芯', 'Dragon Sanctum', 'Dragon Core'],
    1.64,
    [833, 644],
    [
      [95, 448],
      [234, 349],
      [533, 265],
      [838, 247],
      [1136, 265],
      [1429, 345],
      [1564, 455],
      [1457, 579],
      [1198, 674],
      [850, 743],
      [507, 680],
      [234, 584],
    ],
    { ruins: [836, 706] },
    { altar: [833, 420] },
  ),
}
export const vendors = shopIds.map((id, i) => ({
  id,
  angle: 0.75 + [0.33, 0.15, 0, -0.15, -0.34][i],
  position: floorPoint([251, 578, 842, 1160, 1410][i], 406).multiplyScalar(sites.market.scale),
}))
vendors.forEach(({ id, position }) => sites.market.stops.push({ kind: 'shop', id, position }))

export const isArea = (value: unknown): value is Area => areas.includes(value as Area)
export const nameOf = (id: Area, future: boolean) => sites[id].titles[Number(future)]
export function entry(id: Area, from?: Area) {
  const site = sites[id]
  const gate = site.stops.find((p) => p.kind === 'gate' && p.dest === from)
  if (!gate) return site.home.clone()
  return gate.position.clone().add(site.home.clone().sub(gate.position).clampLength(0, 1.85))
}

// Use this only for field boundaries. The city has a winding waterfront. Project free-moving actors back inside
// the walkable edge instead of duplicating a physics world per monster.
export function constrainTo(boundary: Vector3[]) {
  const edges = boundary.map((a, i) => {
    const b = boundary[(i + 1) % boundary.length]
    const n = new Vector3(a.z - b.z, 0, b.x - a.x).normalize()
    return { n, c: a.dot(n) + 0.36 }
  })
  return (pos: Vector3) => {
    for (const { n, c } of edges) {
      const gap = c - pos.dot(n)
      if (gap > 0) pos.addScaledVector(n, gap)
    }
  }
}

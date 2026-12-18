// Street coordinates in metres. y is elevation, +x goes east, -z faces the shops.
export type Mode = 'free' | 'race' | 'lights' | 'survival' | 'sky' | 'relay'
export type Block = {
  id: number
  kind: 'crate' | 'awning' | 'roof' | 'spring' | 'barrel' | 'rail'
  x: number
  z: number
  w: number
  d: number
  h: number
  broken: boolean
  realm: -1 | 0 | 1
}
export const solid = (b: Block, future: boolean) => !b.broken && (b.realm === -1 || b.realm === Number(future))
export function course() {
  const result: Block[] = []
  function add(
    kind: Block['kind'],
    x: number,
    z: number,
    w: number,
    d: number,
    h: number,
    realm: Block['realm'] = -1,
  ) {
    result.push({ kind, id: result.length, x, z, w, d, h, realm, broken: false })
  }
  // Western market steps up from the parcel cart to two reachable eaves.
  add('crate', 4.55, -0.82, 2.05, 1.56, 0.65)
  add('awning', 7, -2.34, 3.65, 2.23, 1.22)
  add('roof', 11.6, -2.55, 4.64, 2.48, 2.18)
  add('roof', 17.25, -2.5, 4.4, 2.51, 2.38)
  add('awning', 21.55, -2.47, 3.25, 2.02, 1.25)
  add('spring', 24.7, -2.35, 1.64, 1.65, 0.2)
  add('roof', 28.65, -2.58, 5.1, 2.46, 2.26)
  add('roof', 34.65, -2.5, 4.33, 2.45, 2.6)
  add('awning', 39.35, -2.5, 3.76, 2.18, 1.66)
  add('crate', 42.4, -2.22, 1.77, 1.58, 0.7)
  add('roof', 46.12, -2.5, 4.35, 2.48, 1.84)
  add('awning', 50.2, -2.47, 2.85, 2.1, 1.12)
  // A fast, lower path by the water with optional shortcuts unique to each era.
  add('spring', 7.86, 2.32, 1.65, 1.65, 0.2)
  add('rail', 12.5, 2.46, 5.2, 1.25, 1.02)
  add('rail', 18.44, 2.41, 4, 1.35, 1.32, 0)
  add('crate', 22.25, 2.4, 1.72, 1.42, 0.67)
  add('rail', 26.7, 2.51, 5, 1.23, 0.96)
  add('rail', 32.23, 2.48, 3.53, 1.32, 1.48, 1)
  add('spring', 36.14, 2.46, 1.65, 1.65, 0.2)
  add('rail', 40.7, 2.39, 4.96, 1.23, 1.1)
  add('crate', 45.57, 2.25, 1.8, 1.48, 0.72)
  add('rail', 49.48, 2.58, 4.04, 1.35, 1.2)
  for (const [x, z] of [
    [6.5, 1.05],
    [14.1, -0.52],
    [14.85, -0.92],
    [19.5, 0.98],
    [24, 1],
    [29, -0.82],
    [37.6, 0.72],
    [44.5, -0.92],
    [48.3, 0.86],
  ]) {
    add('barrel', x, z, 0.67, 0.67, 0.85)
  }
  return result
}

// Lamps are anchored to the shared route, never locked behind a breakable.
export const lanterns = [
  [3, 0, 0],
  [7, -2.35, 1.22],
  [11.6, -2.55, 2.18],
  [12.5, 2.46, 1.02],
  [17.25, -2.5, 2.38],
  [21, 0, 0],
  [26.7, 2.51, 0.96],
  [28.65, -2.58, 2.26],
  [34.65, -2.5, 2.6],
  [40.7, 2.39, 1.1],
  [46.12, -2.5, 1.84],
  [49.48, 2.58, 1.2],
  [52.6, 0, 0],
] as const
// Relay gates alternate in a single run. Wide windows reward a clean line.
export const gates = [
  [6.8, -1.9, 0],
  [13, 1.9, 1],
  [19, -1.85, 0],
  [27, 1.9, 1],
  [34.6, -1.95, 0],
  [40.8, 1.95, 1],
  [46, -1.95, 0],
  [52.6, 0, 1],
] as const

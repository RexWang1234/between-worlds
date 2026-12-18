import * as T from 'three/webgpu'

// The neighbourhoods are authored in atlas pixels. Their metre scale and
// placement must not depend on the player's chosen camera elevation.
export const W = 1672,
  H = 941,
  azimuth = 0.75,
  pitch = 0.53
export const defaultElevation = 47
const unit = 119
const depth = 0.61
const side = new T.Vector3(Math.cos(azimuth), 0, -Math.sin(azimuth))
const forward = new T.Vector3(Math.sin(azimuth), 0, Math.cos(azimuth))
const shopLine = 354
const wallHeight = 1.72
const marketWidth = 0.9 * W
const sideMargin = (city: boolean) => (city ? 440 : 230)
const backMargin = 65,
  frontMargin = 115
export function regionZoom(id: string) {
  return id === 'market' ? 1.24 : id === 'vault' ? 1.22 : 1.5
}

export function floorPoint(x: number, y: number) {
  return side
    .clone()
    .multiplyScalar((x - W / 2) / unit)
    .addScaledVector(forward, (y - H / 2) / (depth * unit))
}
export function floorPixel(p: T.Vector3, scale: number) {
  return new T.Vector2(W / 2 + (p.dot(side) * unit) / scale, H / 2 + (p.dot(forward) * unit * depth) / scale)
}

export function overStreet(x: number, y: number) {
  const p = floorPoint(x, shopLine + 20)
  p.y = ((shopLine + 20 - y) * wallHeight) / unit
  return p
}

// Atlas UV under the character, including the extra space beyond the path.
// The transition should originate at their feet even at the ends of the quay.
export function regionUV(point: T.Vector3, scale: number, city: boolean) {
  const pos = floorPixel(point, scale)
  const span = city ? marketWidth : W * 0.5
  const extra = Math.max(0, Math.abs(pos.x - W * 0.5) - (city ? W * 0.5 : 0))
  const offset = (extra * sideMargin(city)) / (span + sideMargin(city))
  pos.x -= Math.sign(pos.x - W * 0.5) * offset
  if (pos.y > H - 148) pos.y -= ((pos.y - H + 148) * frontMargin) / (frontMargin + 148)
  return pos.set(pos.x / W, 1 - pos.y / H)
}

// The painted shop fronts stand upright on the far side of the pavement.
// At the top a short roof plane extends back so a steeper lens can see over
// the eaves. Art UVs continue across the fold and the three districts.
export function regionGeometry(city: boolean) {
  const positions: number[] = [],
    uv: number[] = [],
    triangles: number[] = []
  const half = W / 2 + (city ? marketWidth : 0)
  // Extra room for camera follow at dead ends. Keep landmarks and
  // navigable ground aligned, extend just the periphery of the painting.
  const margin = sideMargin(city)
  const columns = city
    ? [
        [W / 2, W / 2],
        [half + margin, half],
      ]
    : [[half + margin, half]]
  columns.unshift(
    ...columns
      .slice()
      .reverse()
      .map((pair) => pair.map((v) => -v)),
  )
  const strips = city
    ? [
        [0, shopLine - 200, (shopLine - 44) * wallHeight],
        [44, shopLine, (shopLine - 44) * wallHeight],
        [shopLine, shopLine, 0],
      ]
    : [
        [0, -backMargin, 0],
        [164, 164, 0],
      ]
  strips.push([H - 148, H - 148, 0], [H, H + frontMargin, 0])
  for (const [y, row, height] of strips) {
    const i = positions.length / 3
    for (const [offset, u] of columns) {
      const point = floorPoint(W / 2 + offset, row)
      const n = positions.length / 3,
        prev = n - columns.length
      positions.push(point.x, height / unit - 0.005, point.z)
      uv.push(0.5 + u / W, 1 - y / H)
      if (i && n > i) triangles.push(prev - 1, prev, n - 1, n - 1, prev, n)
    }
  }
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', new T.Float32BufferAttribute(positions, 3))
  geo.setAttribute('uv', new T.Float32BufferAttribute(uv, 2))
  geo.setIndex(triangles)
  return geo
}

export function overheadRig() {
  const camera = new T.OrthographicCamera(-1, 1, 1, -1, 0.1, 180)
  const center = new T.Vector2()
  const target = new T.Vector2()
  const look = new T.Vector3()
  const dir = new T.Vector3()
  const right = new T.Vector3()
  const near = new T.Vector3()
  let sine = depth
  return {
    camera,
    direction(input: T.Vector2) {
      return dir
        .copy(right)
        .multiplyScalar(input.x)
        .addScaledVector(near, input.y / sine)
        .normalize()
        .multiplyScalar(Math.min(1, input.length()))
    },
    set(
      width: number,
      height: number,
      zoom: number,
      focus: T.Vector3,
      dt: number,
      follow: number,
      scale: number,
      city: boolean,
      degrees: number,
    ) {
      const theta = T.MathUtils.degToRad(degrees)
      sine = Math.sin(theta)
      const yaw = T.MathUtils.degToRad(city ? 22 : 12)
      const c = Math.cos(yaw),
        s = Math.sin(yaw)
      right.set(Math.cos(azimuth + yaw), 0, -Math.sin(azimuth + yaw))
      near.set(Math.sin(azimuth + yaw), 0, Math.cos(azimuth + yaw))

      // Measure the rotated orthographic window on the floor. Bound all four
      // corners, including the roof and the two ends of the continuous street.
      const halfX = W * 0.5 + (city ? marketWidth : 0) + sideMargin(city)
      const halfZ = (H * 0.5 + frontMargin) / depth
      const back = city
        ? (shopLine - 200 - H / 2) / depth - ((shopLine - 44) * wallHeight * c) / Math.tan(theta)
        : -(H * 0.5 + backMargin) / depth
      const roofOverhang = city ? ((shopLine - 44) * wallHeight * s) / Math.tan(theta) : 0
      const k = Math.max(
        Math.max(width / W, height / H) * zoom,
        (width * c + (height * s) / sine) / (halfX * 2 - roofOverhang - 4),
        (width * s + (height * c) / sine) / (halfZ - back - 4),
      )
      const dx = ((width * c + (height * s) / sine) * 0.5) / k + 1,
        dz = ((width * s + (height * c) / sine) * 0.5) / k + 1
      const adjust = Math.min(109 / scale, (0.12 * height) / k) / sine
      target.set((focus.dot(side) * unit) / scale - s * adjust, (focus.dot(forward) * unit) / scale - c * adjust)
      const clamp = (pt: T.Vector2) => {
        pt.x = T.MathUtils.clamp(pt.x, -halfX + dx, halfX - dx - roofOverhang)
        pt.y = T.MathUtils.clamp(pt.y, back + dz, halfZ - dz)
      }
      clamp(target)
      center.lerp(target, 1 - Math.exp(-dt * 9 * follow))
      clamp(center)
      const factor = scale / unit
      look
        .copy(side)
        .multiplyScalar(center.x * factor)
        .addScaledVector(forward, center.y * factor)
      camera.position.copy(look).addScaledVector(near, 72 * Math.cos(theta))
      camera.position.y = 72 * sine
      camera.lookAt(look)
      camera.right = ((width * 0.5) / k) * factor
      camera.top = ((height * 0.5) / k) * factor
      camera.left = -camera.right
      camera.bottom = -camera.top
      camera.updateProjectionMatrix()
      camera.updateMatrixWorld()
    },
  }
}

import * as T from 'three/webgpu'
import type { SkillCast } from './city-skills.ts'

const { sin, cos, PI, min, max, sqrt } = Math
const tau = 2 * PI
const { smoothstep, lerp } = T.MathUtils
const gold = new T.Color(0xffae3d),
  jade = new T.Color(0x23d9ab),
  ivory = new T.Color(0xfff8ca)
const cyan = new T.Color(0x32eeff),
  violet = new T.Color(0xa564ff),
  ice = new T.Color(0xdcffff)

// Every stroke is a strip of vertex pairs. One reusable, unlit mesh lets the
// edge stay crisp in sunlight while its coloured wake fades towards the shaft.
export function skillEffects(scene: T.Scene) {
  const capacity = 2048
  const positions = new T.BufferAttribute(new Float32Array(capacity * 3), 3).setUsage(T.DynamicDrawUsage)
  const colors = new T.BufferAttribute(new Float32Array(capacity * 4), 4).setUsage(T.DynamicDrawUsage)
  const faces = new T.BufferAttribute(new Uint16Array(capacity * 3), 1).setUsage(T.DynamicDrawUsage)
  const geo = new T.BufferGeometry()
  geo.setAttribute('position', positions)
  geo.setAttribute('color', colors)
  geo.setIndex(faces)
  const mesh = new T.Mesh(
    geo,
    new T.MeshBasicMaterial({
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      side: T.DoubleSide,
      forceSinglePass: true,
    }),
  )
  mesh.visible = false
  mesh.frustumCulled = false
  scene.add(mesh)
  let count = 0,
    indices = 0
  function vertex(x: number, y: number, z: number, tint: T.Color, alpha: number) {
    positions.setXYZ(count, x, y, z)
    colors.setXYZW(count++, tint.r, tint.g, tint.b, alpha)
  }
  function join(i: number) {
    if (!i) return
    const n = count - 4
    faces.array[indices++] = n
    faces.array[indices++] = n + 1
    faces.array[indices++] = n + 2
    faces.array[indices++] = n + 2
    faces.array[indices++] = n + 1
    faces.array[indices++] = n + 3
  }

  // A floor trace shows the hit envelope from the start of the wind-up.
  // It stays legible even when the player turns at the last instant.
  function footprint(c: SkillCast, color: T.Color, alpha: number) {
    const { range, width, tech } = c
    if (c.kind !== 'pierce') {
      const center = c.kind === 'drop' ? range : 0
      const radius = c.kind === 'drop' ? width : range
      const pieces = tech ? 12 : 4,
        steps = 96 / pieces
      for (let k = 0; k < pieces; k++)
        for (let i = 0; i <= steps; i++) {
          const u = i / steps,
            a = ((k + u * (tech ? 0.89 : 0.99)) * tau) / pieces
          const r = radius - (tech ? 0.066 : 0.083 * sin(PI * u))
          vertex(radius * sin(a), 0.065, center + radius * cos(a), color, alpha)
          vertex(r * sin(a), 0.065, center + r * cos(a), color, alpha * 0.5)
          join(i)
        }
    } else {
      for (const side of [-1, 1]) {
        const pieces = tech ? 8 : 1
        for (let k = 0; k < pieces; k++)
          for (let i = 0; i <= 8; i++) {
            const u = (k + (i / 8) * (tech ? 0.88 : 1)) / pieces
            const z = u * range
            const x = side * width * (tech ? 1 : 0.95 + 0.05 * sin(u * PI))
            vertex(x, 0.068, z, color, alpha)
            vertex(x - side * (tech ? 0.058 : 0.075 * sin(u * PI)), 0.068, z, color, alpha * 0.5)
            join(i)
          }
      }
    }
  }

  function whirlwind(c: SkillCast, t: number, fade: number, reduced: boolean) {
    const { tech, range } = c
    const tip = tech ? ice : ivory,
      line = tech ? cyan : gold,
      tail = tech ? violet : jade
    // The sweep curls upwards through the launched enemies. Broken angular
    // sections in the lower city replace the longer wind-cut brush strokes.
    const turns = tech ? 6 : 2,
      steps = 96 / turns
    const lift = reduced ? 0 : 1 - (1 - t) ** 3
    for (let k = 0; k < turns; k++) {
      for (let layer = 0; layer < (reduced ? 1 : 3); layer++)
        for (let i = 0; i <= steps; i++) {
          const u = i / steps,
            crest = sin(PI * u)
          const a = ((k + u * (tech ? 0.93 : 1.08)) * tau) / turns + (tech ? -1 : 1) * lift * 1.42
          const x = sin(a),
            z = cos(a)
          const jag = tech && !reduced ? 0.085 * crest * sin(i * 23.7 + k * 3 + lift * 11) : 0
          const radius = range - (tech ? 0.14 : 0.48) * (1 - u) - 0.09 + jag
          const height = 0.68 + lift * 0.85 + crest * (tech ? 0.11 : 0.41) - 0.23 * cos(a * 2) + jag * 1.4
          const edge = 0.016 + 0.061 * crest
          const w = (tech ? 0.35 : 0.68) * crest * (1 - 0.4 * t)
          const r = radius - (layer === 2 ? w * 0.75 + 0.078 : layer === 1 ? edge : 0)
          const inset = layer === 2 ? 0.034 * crest : layer === 1 ? w : edge
          const alpha = fade * (tech ? 0.68 + 0.32 * crest : sqrt(crest))
          const tint = layer === 2 ? tail : layer === 1 ? line : tip
          vertex(x * r, height, z * r, tint, alpha * (layer === 0 ? 1 : 0.82))
          vertex(
            x * (r - inset),
            height - (layer === 1 ? 0.24 * crest : 0.014),
            z * (r - inset),
            layer === 1 ? tail : tint,
            layer === 1 ? 0 : alpha * 0.8,
          )
          join(i)
        }
    }
  }

  // Cross the central ray with a second strip so the beam remains bright
  // when viewed straight down the street as well as from the side.
  function lance(c: SkillCast, t: number, fade: number, reduced: boolean) {
    const { tech, range, width } = c
    const tip = tech ? ice : ivory,
      line = tech ? cyan : gold,
      tail = tech ? violet : jade
    const start = min(tech ? 1.02 : 0.76, range)
    const y = tech ? 1.53 : 1.08
    const rise = Math.tan(c.lift)
    const layers = reduced ? 2 : 6
    for (let layer = 0; layer < layers; layer++)
      for (let i = 0; i <= 36; i++) {
        const u = i / 36,
          z = lerp(start, range, u)
        // A rising hit carries its energy above the floor strip. Cap the
        // crest so the wave can also read against enemies farther away.
        const arc = min(tech ? 0.92 : 1.18, rise * z) * (1 - smoothstep(u, 0.32, 1))
        const h = lerp(y, 1.02, u) + arc
        const taper = 1 - smoothstep(u, 0.82, 1)
        const w = (0.046 + 0.048 * sin(PI * u)) * taper * (reduced ? 1 : 1 - 0.82 * t)
        if (layer < 2) {
          const x = layer === 0 ? w : 0,
            dy = layer === 1 ? w : 0
          vertex(x, h + dy, z, tip, fade)
          vertex(-x, h - dy, z, tip, fade)
        } else {
          const side = layer % 2 ? -1 : 1
          const a = u * PI * (tech ? 4 : 1.65) - t * 3.8
          const bulge = sin(PI * u) * min(width, (range - start) * 0.35) + arc * 0.22
          const jag = tech ? 0.09 * sin(23 * i + 11 * side + t * 6) : 0
          const r = side * bulge * ((tech ? 0.24 : 0.46) + t * 0.56 + jag)
          const x = r * cos(a),
            dy = r * sin(a) - arc * 0.66
          if (layer < 4) {
            vertex(w * side, h, z, line, fade * 0.91)
            vertex(x + w * side, h + dy, z, tail, fade * 0.08)
          } else {
            const alpha = fade * sin(PI * u)
            vertex(x + side * w, h + dy, z, tail, alpha)
            vertex(x, h + dy - w * 0.53, z, line, alpha * 0.82)
          }
        }
        join(i)
      }
  }

  // Falling sword and orbital strike share a target circle, but their
  // silhouettes stay distinct even with the secondary shrapnel switched off.
  function drop(c: SkillCast, charge: number, t: number, fade: number, reduced: boolean) {
    const { tech, range, width } = c
    const line = tech ? cyan : gold,
      hot = tech ? ice : ivory,
      edge = tech ? violet : jade
    const impact = charge === 1
    const power = (reduced ? 0.54 : !impact || c.hit ? 1 : 0.75) * fade
    // An inward flourish closes on the point of contact. At impact the
    // direction reverses and a sharp rim races out to the damage boundary.
    const radius =
      width * (reduced ? 0.77 : impact ? 0.16 + 0.84 * (1 - (1 - t) ** 4) : 0.16 + 0.74 * (1 - charge))
    const arcCount = tech ? 8 : 4
    for (let side = 0; side < arcCount; side++) {
      for (let i = 0; i <= 12; i++) {
        const u = i / 12
        const angle =
          (tau * (side + u * (tech ? 0.86 : 0.99))) / arcCount + (reduced ? 0 : charge * 0.42 + t * 0.65)
        const x = cos(angle),
          z = sin(angle)
        const crest = tech ? 1 : sin(PI * u)
        const band = (impact ? 0.18 : 0.066) * crest
        vertex(x * radius, 0.085 + band, z * radius + range, hot, power)
        vertex(x * (radius - band), 0.08, z * (radius - band) + range, line, power * 0.28)
        join(i)
      }
    }
    const brightness = power * (impact ? 1 - smoothstep(t, 0.04, 0.66) : smoothstep(charge, 0.22, 0.63))
    if (brightness > 0 && (impact || !reduced)) {
      const fall = reduced ? 0 : 3.15 * (1 - charge ** 3)
      const focus = impact ? 1 - smoothstep(t, 0.02, 0.56) : charge
      // Four facets around a white-hot spine give the projection a
      // visible bevel, including from the chase camera.
      const beam = (a: number, h: number, r: number, b: number, tint: T.Color) => {
        vertex(0, h + fall, range, hot, brightness * b)
        vertex(cos(a) * r, h + fall, range + sin(a) * r, tint, brightness * b * 0.72)
      }
      for (let i = 0; i < 4; i++) {
        const a = (i * PI) / 2 + 0.28
        if (tech) {
          const r = impact ? 0.165 * focus : 0.038
          beam(a, 0, 1.9 * r, 1, line)
          beam(a, 0.64, r, 1, line)
          join(1)
          beam(a, 3.2, r, 0.93, line)
          join(2)
          beam(a, 5.7, r, 0, violet)
          join(3)
        } else {
          const r = 0.17 * focus
          beam(a, 0, 0, 1, line)
          beam(a, 0.62, r * 0.79, 1, line)
          join(1)
          beam(a, 2.64, r, 1, line)
          join(2)
          beam(a, 2.78, r * 3.3, 1, line)
          join(3)
          beam(a, 2.89, r * 0.34, 1, line)
          join(4)
          beam(a, 3.44, r * 0.34, 0.86, edge)
          join(5)
          beam(a, 3.68, 0, 0, edge)
          join(6)
        }
      }
      if (!reduced)
        for (let i = 0; i < 4; i++) {
          for (let j = 0; j <= 18; j++) {
            const u = j / 18,
              angle = (i * PI) / 2 + (tech ? 0.78 : 3.2 * u - 1.6 * charge)
            const r = focus * (tech ? 0.42 : 0.54) * smoothstep(u, 0, 0.45)
            const h = fall + u * (tech ? 5.2 : 3.5)
            const alpha = brightness * sin(PI * u)
            vertex(cos(angle) * r, h, range + sin(angle) * r, line, alpha)
            vertex(cos(angle) * (r + 0.11), h + 0.1, range + sin(angle) * (r + 0.11), edge, alpha * 0.13)
            join(j)
          }
        }
    }
    if (!impact || reduced) return
    // The fragments fan out quickly then settle under gravity.
    for (let i = 0; i < 22; i++) {
      const angle = i * 2.39996
      const speed = 0.64 + 0.34 * sin(i * 37)
      const r = (0.13 + 0.87 * (1 - (1 - t) ** 3)) * speed * (width - 0.06)
      const h = 0.12 + speed * (0.4 + 4 * t) * (1 - t)
      const x = cos(angle) * r,
        z = sin(angle) * r + range
      const b = 0.057 * speed
      vertex(x - b, h, z, line, power)
      vertex(x + b, h, z, hot, power)
      const length = min(width - r, 0.53 * speed * (1 - t))
      vertex(x + length * cos(angle), h + length * (1 - t), z + length * sin(angle), edge, 0)
      vertex(x + length * cos(angle), h + length * (1 - t), z + length * sin(angle), edge, 0)
      join(1)
    }
  }

  // Deterministic leaves and sparks. Sampling a paused frame twice gives
  // identical geometry, and a late frame still lands on the same trajectory.
  function flecks(c: SkillCast, t: number, alpha: number, charging: boolean) {
    const spin = c.kind === 'spin',
      total = charging ? 10 : c.hit ? 28 : 17
    const clip = (z: number) => (spin ? z : max(0, min(c.range, z)))
    for (let i = 0; i < total; i++) {
      const a = i * 2.39996
      const speed = 0.64 + 0.32 * sin(37 * i)
      const f = charging ? 1 - t : 1 - (1 - t) ** 2
      const r = charging
        ? 0.1 + f * speed
        : spin
          ? c.range * (0.46 + 0.46 * speed * f)
          : c.width * (0.18 + speed * f)
      const angle = a + (c.tech ? 0 : f * 0.62)
      const x = sin(angle) * r
      const z = charging
        ? (spin ? 0 : 1) + cos(angle) * r
        : spin
          ? cos(angle) * r
          : lerp(0.8, c.range, (i + 0.55 * f) / total)
      const y = charging
        ? (spin ? 0.8 : c.tech ? 1.53 : 1.08) + cos(2 * a) * f * 0.42
        : 0.55 + 0.34 * speed + sin(PI * t) * speed * 1.48
      const tint = i % 3 === 0 ? (c.tech ? violet : jade) : c.tech ? ice : ivory
      const size = (charging ? 0.125 : 0.21) * speed
      const dx = size * (spin ? cos(angle) : 0.43 * sin(angle)),
        dz = size * (spin ? -sin(angle) : 1)
      const dy = charging ? 0.03 : size * (1 - t)
      vertex(x - dx, y - dy, clip(z - dz), tint, 0)
      vertex(x - dx, y - dy, clip(z - dz), tint, 0)
      vertex(x + 0.034, y + 0.038, clip(z), tint, alpha)
      vertex(x - 0.034, y - 0.038, clip(z), tint, alpha)
      join(1)
      vertex(x + dx, y + dy, clip(z + dz), tint, alpha * 0.5)
      vertex(x + dx, y + dy, clip(z + dz), tint, alpha * 0.5)
      join(2)
    }
  }

  return (cast: SkillCast | null, reduced: boolean) => {
    mesh.visible = !!cast && cast.age < cast.duration
    if (!cast || !mesh.visible) return
    mesh.position.copy(cast.origin)
    mesh.rotation.y = cast.heading
    count = indices = 0
    const charge = min(1, cast.age / cast.contact)
    const t = max(0, (cast.age - cast.contact) / (cast.duration - cast.contact))
    const fade = 1 - smoothstep(t, 0.03, 0.92)
    footprint(cast, cast.tech ? cyan : gold, (0.32 + 0.46 * charge) * (1 - smoothstep(t, 0, 0.63)))
    if (cast.kind === 'drop') drop(cast, charge, t, fade, reduced)
    else if (charge < 1) {
      if (!reduced) flecks(cast, charge, 0.46 + 0.4 * charge, true)
    } else {
      const strength = fade * (reduced ? 0.53 : cast.hit ? 1 : 0.86)
      if (cast.kind === 'spin') whirlwind(cast, t, strength, reduced)
      else lance(cast, t, strength, reduced)
      if (!reduced) flecks(cast, t, 1 - smoothstep(t, 0.28, 1), false)
    }
    positions.needsUpdate = colors.needsUpdate = faces.needsUpdate = true
    geo.setDrawRange(0, indices)
  }
}

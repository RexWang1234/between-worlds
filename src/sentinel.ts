import * as T from 'three/webgpu'
import { attribute, color, mix, normalView, positionWorld, smoothstep, uniform, uv } from 'three/tsl'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import type { SentinelPose } from './combat.ts'
import { outline, azimuth, pitch } from './bridge.ts'
import { creatures, enamel, jewel, spun, plate, type Finish } from './creatures.ts'

const { PI, sin, cos } = Math
const ease = T.MathUtils.smoothstep
type RenderPose = SentinelPose & { court?: { h: number }; velocity?: T.Vector3 }

// Two finishes on the same articulated parts keep the moving blades aligned
// when the player changes worlds in the middle of a strike.
const lacquer: Finish = [0x382022, 0x141b36]
const bronze: Finish = [0xd89245, 0x62759c]
const gold: Finish = [0xffdf86, 0xd8edff]
const jade: Finish = [0x12605b, 0x313564]
const filament: Finish = [0xffbd42, 0x2bf6ff, 0.86]
const ruby: Finish = [0xf3240a, 0xff1156, 1]
const fire: Finish = [0xffef9e, 0xffcee5, 1.5]

function lantern() {
  const pieces = [
    spun(lacquer, [0, -0.31], [0.23, -0.22], [0.32, -0.11], [0.32, 0.14], [0.25, 0.24], [0, 0.25]),
    spun(ruby, [0.32, -0.036], [0.332, 0], [0.32, 0.036]),
    spun(bronze, [0, -0.38], [0.15, -0.3], [0.29, -0.22], [0.33, -0.135], [0.305, -0.105]),
    spun(jade, [0.14, -0.328], [0.235, -0.285], [0.31, -0.207], [0.318, -0.18]),
    spun(filament, [0.308, -0.204], [0.325, -0.18]),
    // Eaves, raised ribs and the cap of the lantern.
    spun(bronze, [0.29, 0.108], [0.38, 0.19], [0.39, 0.224], [0.23, 0.286]),
    spun(jade, [0.39, 0.224], [0.258, 0.264], [0.118, 0.36], [0, 0.36]),
    spun(filament, [0.333, 0.14], [0.352, 0.162]),
    spun(gold, [0.148, 0.342], [0.139, 0.375], [0.041, 0.396]),
    jewel(ruby, 0, 0.415, 0, 0.078, 0.122, 0.078),
  ]
  for (let i = 0; i < 12; i++) {
    const yaw = (i * PI) / 6
    pieces.push(
      enamel(
        new T.CylinderGeometry(0.011, 0.014, 0.294, 5).rotateX(-1.06).translate(0, 0.279, 0.252).rotateY(yaw),
        bronze,
      ),
    )
    if (i % 6 !== 0) pieces.push(jewel(bronze, 0, 0, 0.322, 0.049, 0.148, 0.026).rotateY(yaw))
  }
  for (const side of [1, -1]) {
    const lens = [
      enamel(new T.CylinderGeometry(0.153, 0.209, 0.142, 10).rotateX(PI / 2).translate(0, 0, 0.318), lacquer),
      enamel(new T.TorusGeometry(0.158, 0.027, 6, 12).translate(0, 0, 0.384), bronze),
      enamel(new T.TorusGeometry(0.111, 0.026, 6, 16).translate(0, 0, 0.401), ruby),
      jewel(fire, 0, 0, 0.414, 0.051, 0.094, 0.046),
    ]
    for (const geo of lens) pieces.push(geo.rotateX(-0.16).rotateY(side < 0 ? PI : 0))
  }
  return mergeGeometries(pieces)
}

// Each feather has a bevel, inlaid spine and a long cutting edge. One mesh
// per movable hinge, even though its individual surfaces change colour.
function blade() {
  return mergeGeometries([
    plate(
      bronze,
      0.062,
      [-0.04, 0.015],
      [0.09, 0.105],
      [0.43, 0.095],
      [0.74, 0.253],
      [0.57, 0.04],
      [0.18, -0.11],
    ),
    plate(
      jade,
      0.072,
      [0.052, 0.009],
      [0.125, 0.089],
      [0.425, 0.079],
      [0.665, 0.199],
      [0.547, 0.057],
      [0.19, -0.067],
    ),
    plate(
      gold,
      0.078,
      [0.142, -0.073],
      [0.37, -0.023],
      [0.561, 0.043],
      [0.74, 0.253],
      [0.566, 0.018],
      [0.17, -0.109],
    ),
    plate(filament, 0.082, [0.134, 0.02], [0.39, 0.049], [0.573, 0.117], [0.427, 0.032], [0.198, -0.017]),
    enamel(new T.CylinderGeometry(0.097, 0.097, 0.122, 8).rotateX(PI / 2), bronze),
    jewel(ruby, 0, 0, 0, 0.065, 0.065, 0.103),
  ])
}

function braid() {
  return mergeGeometries([
    spun(bronze, [0.004, -0.18], [0.015, -0.13], [0.019, 0]),
    jewel(jade, 0, -0.119, 0, 0.072, 0.086, 0.072),
    spun(gold, [0.032, -0.209], [0.035, -0.163]),
    spun([0xb32a17, 0xea2877], [0.068, -0.438], [0.047, -0.274], [0.031, -0.204]),
    spun(filament, [0.065, -0.41], [0.062, -0.393]),
  ])
}

// Draw on the walkable deck alone. The two signed distances in metres
// track the combat cone at either bridge edge, without projecting into air.
function warning(root: T.Group) {
  const centre = uniform(new T.Vector2())
  const forward = uniform(new T.Vector2())
  const close = uniform(0),
    reach = uniform(1),
    angle = uniform(0),
    fill = uniform(0),
    strength = uniform(1)
  const offset = positionWorld.xz.sub(centre)
  const r = offset.length()
  const side = offset.dot(forward).sub(r.mul(angle))
  const inside = reach.sub(r).min(side.max(close.sub(r)))
  const border = smoothstep(0.01, 0.052, inside).oneMinus()
  const pulse = smoothstep(0, 0.071, reach.mul(fill).sub(r).abs()).oneMinus()
  const paint = new T.MeshBasicNodeMaterial({ transparent: true, depthWrite: false })
  const glow = border.max(pulse)
  paint.colorNode = mix(color('#c21210'), mix(color('#ff4321'), color('#ffda87'), fill), glow)
  paint.opacityNode = smoothstep(-0.012, 0.009, inside)
    .mul(strength)
    .mul(glow.mul(0.51).add(0.24).add(fill.mul(0.17)))
  const shape = new T.Shape(outline.map((p) => new T.Vector2(p.x, -p.z)))
  const mark = new T.Mesh(new T.ShapeGeometry(shape).rotateX(-PI / 2), paint)
  mark.position.y = 0.017
  mark.renderOrder = 1
  const terrain = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), paint)
  terrain.renderOrder = mark.renderOrder
  root.add(mark, terrain)
  // The plane is horizontal so the slash passes behind the player's
  // leading arm, and in front of the far leg, according to depth.
  const crest = uniform(0),
    shine = uniform(0)
  const trail = new T.MeshBasicNodeMaterial({
    transparent: true,
    depthWrite: false,
    blending: T.AdditiveBlending,
  })
  const glowWidth = r.sub(crest).abs()
  trail.colorNode = mix(color('#ff3811'), color('#fff1b7'), smoothstep(0, 0.066, glowWidth).oneMinus())
  trail.opacityNode = smoothstep(0, 0.16, glowWidth)
    .oneMinus()
    .mul(smoothstep(0, 0.3, side))
    .mul(shine)
  const arc = new T.Mesh(new T.PlaneGeometry(2, 2).rotateX(-PI / 2), trail)
  arc.renderOrder = 2
  root.add(arc)
  return (p: RenderPose, reduced: boolean) => {
    // The lunge travels after its contact frame. Remove the red footprint
    // then, before the origin moves, so it never promises a second hit.
    const dashing = p.assassin || (p.kind === 'boss' && p.enraged && p.halfAngle < 0.5)
    const casting = p.phase === 'windup' || (p.phase === 'attack' && (!dashing || p.progress <= 0.28))
    mark.visible = casting && p.kind === 'lantern'
    terrain.visible = casting && !mark.visible
    arc.visible = casting && p.phase === 'attack' && !reduced
    if (!casting) return
    if (terrain.visible) {
      terrain.position.copy(p.position).y = (p.court?.h ?? p.position.y) + 0.047
      terrain.scale.setScalar(p.range + 0.05)
    }
    if (arc.visible) {
      const thrust = ease(p.progress, 0, 0.28)
      crest.value = p.range * (0.4 + 0.6 * thrust)
      shine.value = 1 - ease(p.progress, 0.27, 0.91)
      arc.position.copy(p.position).y += 1.06 - 0.48 * p.progress
      arc.scale.setScalar(p.range + 0.18)
    }
    centre.value.set(p.position.x, p.position.z)
    forward.value.set(sin(p.angle), cos(p.angle))
    angle.value = p.halfAngle >= PI ? -100 : cos(p.halfAngle)
    close.value = p.court ? 0.33 : 0
    reach.value = p.range
    fill.value = p.phase === 'windup' ? p.progress : 1
    strength.value = p.phase === 'attack' ? 1 - ease(p.progress, 0.28, 1) : 1
  }
}

// A single reusable digit texture for this encounter. The plane faces the
// active camera and rises from the hit point even if the target moves.
function damageLabel(root: T.Group) {
  const canvas = document.createElement('canvas')
  canvas.width = 160
  canvas.height = 72
  const ctx = canvas.getContext('2d')!
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  ctx.lineJoin = 'round'
  ctx.font = 'bold 52px Georgia, serif'
  const map = new T.CanvasTexture(canvas)
  map.colorSpace = T.SRGBColorSpace
  const label = new T.Mesh(
    new T.PlaneGeometry(1.08, 0.486),
    new T.MeshBasicMaterial({
      map,
      transparent: true,
      depthTest: false,
      depthWrite: false,
    }),
  )
  label.renderOrder = 8
  root.add(label)
  const anchor = new T.Vector3()
  let last = Infinity
  return (p: RenderPose, future: boolean, reduced: boolean, camera?: T.Camera) => {
    const t = p.damageAge
    label.visible = p.kind !== 'lantern' && t < 0.57 && !reduced
    if (label.visible) {
      if (camera) camera.getWorldQuaternion(label.quaternion)
      else label.rotation.set(-pitch, azimuth, 0, 'YXZ')
      if (t < last) {
        ctx.clearRect(0, 0, 160, 72)
        const value = String(p.damage)
        ctx.strokeStyle = '#28151dee'
        ctx.lineWidth = 7
        ctx.strokeText(value, 80, 36)
        ctx.fillStyle = p.boosted ? '#ffd292' : future ? '#b6fffc' : '#fff4cb'
        ctx.fillText(value, 80, 36)
        map.needsUpdate = true
        anchor.copy(p.position)
        anchor.y += p.kind === 'boss' ? 2.51 : p.kind === 'beetle' ? 1.12 : p.assassin ? 2 : 1.67
      }
      label.position.copy(anchor).y += 0.52 * (1 - Math.exp(-t * 4.6))
      // Keep the boss's crown clear of its own damage number as it rises.
      if (p.court && p.kind === 'boss')
        label.position.y = Math.max(label.position.y, p.position.y + (p.enraged ? 2.95 : 2.64))
      label.scale.setScalar((p.boosted ? 1.21 : 1) * (0.87 + 0.29 * (1 - ease(t, 0.06, 0.23))))
      label.material.opacity = 1 - ease(t, 0.28, 0.57)
    }
    last = t
  }
}

export function sentinel(scene: T.Scene) {
  const root = new T.Group(),
    frame = new T.Group(),
    rig = new T.Group()
  root.visible = false
  scene.add(root)
  root.add(frame)
  frame.add(rig)
  const signal = warning(root)
  const night = uniform(0),
    charge = uniform(0),
    flash = uniform(0)
  const surface = new T.MeshStandardNodeMaterial({ roughness: 0.48, metalness: 0.32, side: T.DoubleSide })
  const tint = mix(attribute('dayTint', 'vec3'), attribute('nightTint', 'vec3'), night)
  const lit = attribute('lamp', 'float')
  const rim = normalView.z.abs().oneMinus().pow(3)
  surface.colorNode = tint
  surface.emissiveNode = tint
    .mul(lit.mul(charge.mul(1.6).add(1)))
    .add(mix(color('#ffab57'), color('#33cbff'), night).mul(rim).mul(0.38))
    .add(color('#ff5323').mul(charge).mul(0.15))
    .add(color('#ffe8be').mul(flash))
  function joint(geo: T.BufferGeometry, parent: T.Object3D = rig) {
    const part = new T.Mesh(geo, surface)
    part.castShadow = true
    parent.add(part)
    return part
  }
  const wildlife = creatures(rig, surface)
  let digits: ReturnType<typeof damageLabel> | undefined
  const training = new T.Group()
  rig.add(training)
  joint(lantern(), training)
  const tail = joint(braid(), training)
  tail.position.y = -0.35
  const feather = blade()
  const wings = [-1, 1].map((sign) => {
    const hinge = new T.Group()
    hinge.scale.x = sign
    training.add(hinge)
    return { sign, hinge, feathers: [joint(feather, hinge), joint(feather, hinge), joint(feather, hinge)] }
  })

  const shade = new T.MeshBasicNodeMaterial({ color: 0x1d1016, transparent: true, depthWrite: false })
  const density = uniform(0.72)
  shade.opacityNode = smoothstep(0.015, 0.5, uv().sub(0.5).length()).oneMinus().mul(density)
  const contact = new T.Mesh(new T.PlaneGeometry(1.44, 1.1).rotateX(-PI / 2), shade)
  frame.add(contact)
  let falling = 0,
    landed = -Infinity,
    weight = 0

  return (p: RenderPose, future: boolean, reduced: boolean, camera?: T.Camera) => {
    root.visible = p.visible
    if (!root.visible) {
      falling = weight = 0
      return
    }
    frame.position.copy(p.position)
    frame.rotation.y = p.angle
    if (p.damageAge < 0.57 && !reduced && p.kind !== 'lantern' && !digits && typeof document !== 'undefined')
      digits = damageLabel(root)
    digits?.(p, future, reduced, camera)
    training.visible = p.kind === 'lantern'
    signal(p, reduced)
    const { phase, progress: q } = p
    const t = reduced ? 0 : p.time
    const motion = reduced ? 0.3 : 1
    const enter = phase === 'spawn' ? ease(q, 0.01, 0.86) : 1
    const fall = phase === 'dead' ? ease(q, 0, 1) : 0
    const stagger = phase === 'hit' ? sin(PI * Math.sqrt(q)) : 0
    const lash = phase === 'attack' ? ease(q, 0, 0.31) : 0
    const wind = phase === 'windup' ? ease(q, 0, 0.96) : phase === 'attack' ? 1 - lash : 0
    const snap = phase === 'recover' ? 1 - ease(q, 0, 0.55) : lash
    const sweep = phase === 'attack' ? lash * (1 - ease(q, 0.31, 1)) : 0
    const flashback = p.kind === 'lantern' ? 0 : sin(PI * ease(p.damageAge, 0, 0.21))
    const assassin = p.kind === 'moth' && !!p.assassin
    const enraged = p.kind === 'boss' && !!p.enraged
    const dash = assassin || (enraged && p.halfAngle < 0.5)
    const thrust = dash && phase === 'attack' ? ease(q, 0, 0.28) * (1 - ease(q, 0.75, 1)) * motion : 0
    const proportion =
      p.kind === 'boss'
        ? 1.36
        : assassin
          ? 1
          : p.kind === 'moth'
            ? 0.91
            : p.kind === 'lantern' && p.wave > 1
              ? 1.09
              : 1
    const size = (0.03 + 0.97 * enter) * (1 - ease(fall, 0.36, 1)) * proportion
    const beat = sin(4.1 * t)
    const grounded = p.kind === 'beetle' || assassin
    const lift = grounded
      ? 0.19 * sin(PI * Math.sqrt(fall)) * motion
      : 0.047 * beat + (0.12 * wind - 0.14 * snap) * motion
    night.value = Number(future)
    charge.value = wind + sweep + (enraged ? 0.24 + 0.09 * sin(7 * t) : 0)
    flash.value = p.flash * (reduced ? 0.3 : training.visible ? 0.95 : 0.63)

    // The court stays below the actor while the physics body leaves it.
    // Keep the contact shadow on the floor even during hit-stop.
    const height = p.court ? Math.max(0, p.position.y - p.court.h) : 0
    const air = ease(height, 0, 1.35)
    const boss = p.kind === 'boss' && !!p.court
    const velocity = p.velocity?.y ?? 0
    const suspended = ease(height, 0, 0.54) * motion
    const drag = T.MathUtils.clamp(velocity / 8, -1, 1) * suspended
    // The wings recoil after the shell lands. Sample simulation time so a
    // second draw of the same contact frame holds the exact same pose.
    if (!p.court || phase === 'spawn' || reduced || p.time < landed) {
      falling = weight = 0
      landed = -Infinity
    } else if (height > 0) {
      falling = ease(-velocity, 2, 13)
      weight = 0
    } else if (falling > 0) {
      weight = falling
      landed = p.time
      falling = 0
    }
    const age = p.time - landed
    const catchBeat = weight * ease(age, 0, 0.034) * (1 - ease(age, 0.034, 0.19))
    contact.position.y = 0.01 - height
    contact.scale.setScalar(size * (1 + 0.21 * air + 0.32 * catchBeat))
    density.value = 0.72 - 0.33 * air + 0.16 * catchBeat
    // Resolve knockback in the foe's local axes. A flank hit tilts the
    // shoulders sideways, a hit from the rear pitches them forward.
    const vx = p.velocity?.x ?? 0,
      vz = p.velocity?.z ?? 0
    const speed = Math.hypot(vx, vz)
    const side = speed > 0.01 ? (vx * cos(p.angle) - vz * sin(p.angle)) / speed : 0
    const push = speed > 0.01 ? (vx * sin(p.angle) + vz * cos(p.angle)) / speed : -1
    const recoil = (stagger + 0.46 * flashback) * motion
    const sink = grounded ? 0 : (boss ? 0.16 : 0.23) * catchBeat
    rig.scale.setScalar(size)
    rig.position.set(
      0.14 * side * recoil,
      1.03 + lift + 0.25 * (1 - enter) * motion + (training.visible ? -0.71 : 0.42) * fall - sink,
      (0.24 * sweep - 0.11 * wind) * motion + 0.18 * push * recoil,
    )
    rig.rotation.set(
      grounded ? 0 : (0.09 + 0.34 * snap - 0.29 * wind) * motion + 0.51 * push * recoil,
      -0.21 * side * recoil,
      (grounded ? 0 : 0.037 * sin(2.7 * t) + (0.2 - 0.41 * side) * recoil) + 2.7 * fall * motion,
    )
    if (p.court) {
      rig.rotation.x += -0.24 * drag + (grounded ? 0 : 0.24 * catchBeat)
      if (boss && phase === 'hit') rig.rotation.z *= 0.57 + 0.43 * suspended - 0.46 * catchBeat
    }
    wildlife(assassin ? 'assassin' : p.kind, {
      time: t,
      future,
      wind: wind * motion,
      strike: sweep * motion,
      reaction: (stagger + flashback) * motion,
      wingFold: 0.58 * suspended + 0.31 * drag - 0.43 * catchBeat,
      enraged,
      lunging: thrust,
      chase: !reduced && phase === 'chase',
      lift: suspended,
      landing: catchBeat,
      recoil: push * recoil,
      lateral: side * recoil,
    })
    if (!training.visible) return
    tail.rotation.set(
      (0.21 + 0.18 * sin(4.1 * t - 0.6) + 0.57 * sweep - 0.39 * wind) * motion,
      0,
      0.13 * sin(3.2 * t),
    )
    tail.scale.y = future ? 0.72 : 1
    for (const { sign, hinge, feathers } of wings) {
      hinge.position.set(sign * (0.329 + 0.09 * wind + 0.55 * fall), 0.061 - 0.19 * fall, -0.04)
      for (const [i, f] of feathers.entries()) {
        f.visible = i < 2 || p.wave > 1
        const scale = 1 - i * 0.23
        f.scale.set(scale * (0.84 + 0.35 * wind + 0.64 * sweep), scale, scale)
        f.position.set(0.025 * i, -0.087 * i, -0.066 * i)
        const open = (future ? 0.62 : 0.42) + 0.094 * beat + wind * 0.67
        const fan = open - i * (0.56 + 0.13 * wind)
        f.rotation.set(
          0.23 + snap * 0.92,
          0.35 + 0.11 * i + 0.44 * wind - 1.86 * sweep - 0.64 * snap,
          fan * (1 - snap) + snap * (-0.27 - i * 0.23) - 0.62 * stagger - 1.3 * (1 - enter) + 2.4 * fall,
          'YZX',
        )
      }
    }
  }
}

import * as T from 'three/webgpu'
import { loadCourier, loadSwordsman } from './courier'
import { lanterns } from './city-lanterns'
import { cityCostume } from './city-costume'
import { createHero } from './heroes'
import { rollPose } from './city-roll'
import { skillEffects } from './city-skill-fx'
import { skillPose, handoff } from './city-skill-pose'
import { sidearm } from './city-sidearm'
import { pulseTrace } from './city-tracer'
import { equip } from './weapons'
import { sentinel } from './sentinel'
import { DEFAULT_LAB } from './locomotion'
import { bursts, dashTrail } from './movement-effects'
import { type CityGame } from './city-game'
import { cityPose } from './city-motion'
import { building } from './city-buildings'
import { setting } from './city-setting'
import { street } from './city-street'
import { northArt } from './city-north-art'
import { portsArt } from './city-ports-art'
import { finale } from './city-finale'
import { cityImpact } from './city-impact'
import type { Finisher } from './run-combat'
import { strollers } from './city-strollers'
import { cityLights } from './city-lights'
import { routeOf } from './city-tours'
import { sites, top, type Site } from './city-map'
const { clamp, damp } = T.MathUtils
const { sin, cos, PI } = Math

function district(night: boolean) {
  const scene = new T.Scene()
  const update = setting(scene, night)
  const walls = street(scene, night)
  const north = northArt(scene, night)
  const ports = portsArt(scene, night)
  const fog = (scene.fog = new T.Fog(night ? 0x12485e : 0xe5d5b5, 19, 92))
  const blocks: { object: T.Object3D; bounds: T.Box3; site?: Site }[] = sites
    .filter((s) => !['wall', 'rail', 'bridge', 'arena'].includes(s.kind))
    .map((s) => {
      const object = building(s, night)
      scene.add(object)
      return {
        object,
        site: s,
        bounds: new T.Box3(
          new T.Vector3(s.x - s.w / 2, -0.1, s.z - s.d / 2),
          new T.Vector3(s.x + s.w / 2, s.h + s.rise, s.z + s.d / 2),
        ),
      }
    })
  lanterns(scene, night)
  for (const object of walls) {
    const bounds = new T.Box3().setFromObject(object)
    if (bounds.max.y < 2.8) bounds.min.y -= 0.48
    blocks.push({ object, bounds })
  }
  const sun = new T.DirectionalLight(night ? 0x8eccff : 0xffdfaa, night ? 2.22 : 3.62)
  sun.castShadow = true
  sun.shadow.mapSize.set(2048, 2048)
  Object.assign(sun.shadow.camera, { left: -26, right: 26, top: 26, bottom: -26, near: 0.1, far: 86 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.00035
  sun.shadow.normalBias = 0.025
  const dir = new T.Vector3(-27, 31, -22)
  const rim = new T.DirectionalLight(night ? 0xff479a : 0xffda99, night ? 2.34 : 0.58)
  rim.position.set(4, 2, -5)
  const ambient = new T.HemisphereLight(
    night ? 0x9ad4fc : 0xc9e6ff,
    night ? 0xa280b9 : 0xc3b4ac,
    night ? 1.31 : 1.24,
  )
  scene.add(sun, sun.target, ambient, rim)
  const ray = new T.Ray(),
    hit = new T.Vector3()
  function advance(game: CityGame, camera: T.Camera, reduced: boolean) {
    const p = game.player.position
    const ortho = game.lens === 'A'
    fog.near = ortho ? 49 : night ? 12 : 15
    fog.far = ortho ? 122 : night ? 66 : 76
    update(game.time, reduced, p)
    north(game.time, reduced, p)
    ports(game.time, reduced, p)
    // Stabilise the shadow frustum while the player is still within its centre.
    const x = Math.round(p.x / 8) * 8,
      z = Math.round(p.z / 8) * 8
    sun.target.position.set(x, 0, z)
    sun.position.copy(sun.target.position).add(dir)
    ray.origin.copy(p).y += 0.58
    ray.direction.subVectors(camera.position, ray.origin)
    const length = ray.direction.length()
    ray.direction.normalize()
    for (const b of blocks) {
      // Limit submission of distant groups to the portion visible beyond
      // the playable area. Use a larger range for the low chase camera.
      if (b.bounds.distanceToPoint(p) > (game.lens === 'C' ? 72 : 42)) {
        b.object.visible = false
        continue
      }
      // The ridge box includes air above the eaves. The supporting roof must
      // remain visible as the player crosses this space on the way down.
      const s = b.site
      const overRoof =
        s &&
        Math.abs(p.x - s.x) <= s.w / 2 + 0.24 &&
        Math.abs(p.z - s.z) <= s.d / 2 + 0.24 &&
        p.y >= top(s, p.x, p.z) - 0.015
      const blocked =
        !overRoof &&
        b.bounds.max.y > p.y + 0.01 &&
        ray.intersectBox(b.bounds, hit) &&
        hit.distanceTo(ray.origin) < length + 0.24
      b.object.visible = !blocked
    }
  }
  return { scene, advance }
}

// Trails follow the actual path, including the apex of a jump. Both actors
// leave a wake on the canal, but only the runner has a pair of rigid jets.
function wake(scene: T.Scene, game: CityGame) {
  const p = game.player,
    trail = new T.Group()
  const count = 21
  const ribbons = [-1, 1].map((side) => {
    const geo = new T.BufferGeometry(),
      indices = []
    const points = new T.BufferAttribute(new Float32Array(count * 6), 3)
    geo.setAttribute('position', points)
    for (let i = 0; i < count - 1; i++)
      indices.push(2 * i, 2 * i + 1, 2 * i + 2, 2 * i + 2, 2 * i + 1, 2 * i + 3)
    geo.setIndex(indices)
    const mesh = new T.Mesh(
      geo,
      new T.MeshBasicMaterial({
        side: T.DoubleSide,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    mesh.frustumCulled = false
    trail.add(mesh)
    return { points, mesh, side, path: Array.from({ length: count }, () => new T.Vector3()) }
  })
  scene.add(trail)
  // The swordsman puts alternating feet on the water. Leave two concentric
  // rings at each contact, fixed on the water while the runner moves on.
  const ripples = Array.from({ length: 6 }, () => {
    const mat = new T.MeshBasicMaterial({
      color: 0xfff9d5,
      depthWrite: false,
      transparent: true,
      side: T.DoubleSide,
      blending: T.AdditiveBlending,
    })
    const ring = new T.Mesh(new T.RingGeometry(0.945, 1, 46).rotateX(-PI / 2), mat)
    ring.add(new T.Mesh(new T.RingGeometry(0.659, 0.68, 46).rotateX(-PI / 2), mat))
    ring.visible = false
    scene.add(ring)
    return { ring, start: -1 }
  })
  let cursor = 0,
    next = 0
  let power = 0,
    last = -1
  return (dt: number, reduced: boolean) => {
    const time = game.time,
      active =
        p.traverse || p.gliding || p.grinding || p.skimming || p.flowWeight > 0 || Math.abs(p.spin) > 0.1
    const reset = last !== game.serial
    last = game.serial
    power = reset || reduced ? 0 : damp(power, active ? 1 : 0, 14, dt)
    trail.visible = power > 0.04
    const theta = p.gait.angle,
      c = cos(theta),
      s = sin(theta)
    if (reset || reduced) for (const r of ripples) r.start = -1
    if (!reduced && !game.tech && p.skimming && time > next) {
      next = time + 0.154
      const ripple = ripples[cursor++ % ripples.length]
      const dx = cursor % 2 ? 0.104 : -0.104
      ripple.ring.position.set(p.position.x + c * dx, 0.004, p.position.z - s * dx)
      ripple.start = time
    }
    for (const { ring, start } of ripples) {
      const age = (time - start) / 0.66
      ring.visible = age < 1
      if (ring.visible) {
        ring.scale.setScalar(0.08 + 0.64 * Math.sqrt(age))
        ring.material.opacity = 0.93 * (1 - age)
      }
    }
    for (const { mesh, points, side, path } of ribbons) {
      const root = p.position
      for (let i = count - 1; i > 0; i--) path[i].lerp(path[i - 1], Math.min(1, dt * 51))
      path[0].set(
        root.x + side * c * 0.15,
        root.y + (p.gliding && !game.tech ? 0.88 : 0.115),
        root.z - side * s * 0.15,
      )
      if (reset) path.forEach((point) => point.copy(path[0]))
      if (!trail.visible) continue
      mesh.material.color.set(game.tech ? (side > 0 ? 0x34eaff : 0x35acff) : 0xffe2ab)
      mesh.material.opacity = power * (game.tech ? 0.95 : p.skimming ? 0.23 : 0.68)
      for (let i = 0; i < count; i++) {
        const r = i / (count - 1),
          pt = path[i],
          width = (1 - r) * power * (game.tech ? 0.054 : 0.089)
        const wave = game.tech ? 0 : r * sin(time * 12 - r * 7 + side) * 0.38
        const dx = side * (p.skimming ? (game.tech ? r * 0.61 : r * 0.35 + wave * 0.25) : wave)
        for (const j of [0, 1]) {
          const d = dx + (2 * j - 1) * width
          points.setXYZ(
            i * 2 + j,
            pt.x + c * d,
            pt.y + (p.skimming ? 0.006 : width * j * 1.4 + Math.abs(wave) * 0.6),
            pt.z - s * d,
          )
        }
      }
      points.needsUpdate = true
    }
  }
}
export async function cityView(canvas: HTMLCanvasElement, game: CityGame, useGL: boolean) {
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, forceWebGL: useGL })
  await renderer.init()
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const [fighter, courier] = await Promise.all([
    loadSwordsman().catch(() => createHero(false)),
    loadCourier().catch(() => createHero(true)),
  ])
  const districts = [district(false), district(true)]
  const moving = new T.Scene()
  const actors = [fighter, courier]
  const costumes = actors.map((actor, i) => cityCostume(actor.root, actor.joints, i === 1))
  const blade = equip(fighter.root, fighter.joints, false, true)
  const side = sidearm(courier.root, courier.joints)
  const gun = game.street.pistol
  let lastActionTime = 0
  const showSkills = skillEffects(moving)
  const trace = pulseTrace(moving, side.muzzle, gun)
  moving.add(fighter.root, courier.root)
  const plumes = [5, 11].map((n) => {
    const jet = new T.Mesh(
      new T.ConeGeometry(0.074, 0.58, 8),
      new T.MeshBasicMaterial({
        color: 0x66fcff,
        transparent: true,
        opacity: 0.92,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    jet.position.set(0, -0.27, -0.06)
    jet.rotation.x = PI
    courier.joints[n].add(jet)
    return jet
  })
  const marker = new T.Mesh(
    new T.RingGeometry(0.28, 0.33, 40).rotateX(-PI / 2),
    new T.MeshBasicMaterial({ side: T.DoubleSide, transparent: true, depthWrite: false, opacity: 0.83 }),
  )
  moving.add(marker)
  const lightScene = cityLights(moving, game)
  const streetLife = strollers(moving, game)
  const beacons = Array.from(routeOf.keys()).map((site) => {
    const diamond = new T.Mesh(new T.OctahedronGeometry(0.16), new T.MeshBasicMaterial({ color: 0xffec9a }))
    diamond.scale.y = 1.65
    const rim = new T.Mesh(
      new T.TorusGeometry(0.25, 0.018, 5, 4),
      new T.MeshBasicMaterial({ color: 0xffbe5a }),
    )
    diamond.add(rim)
    moving.add(diamond)
    return { site, diamond }
  })
  const guards = game.fight.foes.map(() => sentinel(moving))
  const impact = cityImpact(moving, game)
  const finish = finale(moving, game)
  const effects = bursts(moving),
    dash = dashTrail(moving),
    plume = wake(moving, game)
  const ortho = new T.OrthographicCamera(-9, 9, 5, -5, 32, 320),
    perspective = new T.PerspectiveCamera(45, 1, 0.065, 320)
  const lastAt = new T.Vector3(),
    preview = new T.Vector3()
  const aim = new T.Vector3(),
    axis = new T.Vector3()
  let last = -1,
    lastLens = '',
    slow = 0,
    cap = 1.55,
    dpr = 0,
    w = 0,
    h = 0
  function draw(dt: number, reduced: boolean) {
    const p = game.player,
      at = p.position,
      tech = game.tech
    const district = districts[+game.night]
    if (moving.parent !== district.scene) district.scene.add(moving)
    if (dt > 1 / 28 && dt < 0.15 && ++slow >= 26) {
      cap = Math.max(0.85, cap - 0.21)
      slow = 0
    }
    const scale = Math.min(devicePixelRatio, cap, Math.sqrt(3300000 / (innerWidth * innerHeight)))
    if (w !== innerWidth || h !== innerHeight || dpr !== scale) {
      w = innerWidth
      h = innerHeight
      dpr = scale
      renderer.setPixelRatio(scale)
      renderer.setSize(w, h, false)
    }
    const aspect = w / h,
      chase = game.lens === 'C',
      classic = game.lens === 'A',
      yaw = game.yaw
    const camera = classic ? ortho : perspective
    const jump = game.serial !== last || game.lens !== lastLens
    const pitch = ((classic ? 47 : chase ? 20 : 35) * PI) / 180
    // Only frame inspection can zoom past 1.24. Bring the character into
    // the middle of the shot so low poses and blade tips stay in view.
    const close = T.MathUtils.smoothstep(game.zoom, 1.24, 1.84)
    const lead = (classic ? 0.4 : chase ? 2.2 : 1.95) * (1 - 0.94 * close)
    const target =
      (chase ? 1.12 : 0.85) + at.y - (p.grounded ? 0 : clamp((at.y - p.shadowHeight) * 0.22, 0, 0.56))
    const b = jump || reduced || dt === 0 ? 1 : 1 - Math.exp(-dt * 16)
    // The chosen isometric camera keeps the same pitch and distance. Ease
    // the framing toward travel, especially when coming back south.
    if (jump || reduced || game.lens !== 'B') preview.set(0, 0, 0)
    else if (dt > 0) {
      preview.x = damp(preview.x, clamp((at.x - lastAt.x) / dt, -6, 6) * 0.32, 4, dt)
      preview.z = damp(preview.z, clamp((at.z - lastAt.z) / dt, -3, 6) * 0.36, 4, dt)
    }
    lastAt.copy(at)
    aim.x += (at.x - lead * sin(yaw) + preview.x * (1 - close) - aim.x) * b
    aim.z += (at.z - lead * cos(yaw) + preview.z * (1 - close) - aim.z) * b
    aim.y = jump || dt === 0 ? target : damp(aim.y, target, p.grounded ? 12 : 8, dt)

    const beat = reduced
      ? 0
      : T.MathUtils.smoothstep(game.finishAge, 0, 0.135) *
        (1 - T.MathUtils.smoothstep(game.finishAge, 0.21, 0.76))
    const zoom = game.zoom * (1 + beat * (chase ? 0.065 : 0.17))
    const span = clamp(10.85 * aspect, 7.4, 23) / zoom
    ortho.left = -span / 2
    ortho.right = span / 2
    ortho.top = span / (aspect * 2)
    ortho.bottom = -ortho.top
    perspective.fov = (chase ? 57 : 43) + (aspect < 1 ? 8 : 0)
    perspective.aspect = aspect
    axis.set(sin(yaw) * cos(pitch), sin(pitch), cos(yaw) * cos(pitch))
    camera.position.copy(aim).addScaledVector(axis, classic ? 47 : (chase ? 7.65 : 14.6) / zoom)
    if (!reduced) camera.position.y += game.shake * sin(game.time * 96)
    camera.lookAt(aim)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    district.advance(game, camera, reduced)
    const elapsed = game.actionTime - lastActionTime
    lastActionTime = game.actionTime
    actors.forEach((actor, i) => {
      actor.root.visible = !!i === tech
      if (!actor.root.visible) {
        handoff(actor.joints, null, 0, false)
        return
      }
      costumes[i](p, reduced)
      actor.root.position.copy(at)
      actor.root.rotation.set(tech ? p.rollPitch : 0, p.gait.angle, 0, 'XYZ')
      if (tech && (gun.aiming || (gun.age < 0.085 && game.fight.facing === gun.heading))) {
        const delta = gun.heading - p.gait.angle
        const assist = Math.atan2(sin(delta), cos(delta))
        // Ease in a small aim correction, but leave large turns to the gait solver.
        actor.root.rotation.y += clamp(assist, -0.45, 0.45) * gun.aim
      }
      if (!tech && game.fight.facing !== undefined && p.grounded && game.fight.pose.strike >= 0) {
        const delta = game.fight.facing - p.gait.angle
        const contact = 1 - T.MathUtils.smoothstep(Math.abs(game.fight.pose.strike - 0.4), 0, 0.12)
        actor.root.rotation.y += clamp(Math.atan2(sin(delta), cos(delta)), -0.4, 0.4) * contact
      }
      const action = game.skills.action
      const blending = !jump && p.grounded && p.dash < 0 && p.roll < 0 && game.fight.pose.hurt < 0
      if (action && action.kind !== 'spin') {
        const delta = action.heading - p.gait.angle
        const align = 1 - T.MathUtils.smoothstep(Math.abs(action.age - action.contact), 0, 0.1)
        actor.root.rotation.y += clamp(Math.atan2(sin(delta), cos(delta)), -0.46, 0.46) * align
      }
      actor.update(game.time, p.gait, reduced ? 0.22 : 1, DEFAULT_LAB, () => {
        if (action) {
          cityPose(actor.joints, p, tech, reduced)
          skillPose(actor.joints, action, reduced, p.gait.moving, blade, side)
          handoff(actor.joints, action, elapsed, blending)
          return
        }
        const strike = game.street.cutLeft > 0 && !p.grounded && !p.diving
        const turn = 1 - game.street.cutLeft / 0.38
        const pose = game.fight.pose
        if (!tech)
          blade(
            strike ? { ...pose, combo: 0, ready: 1, strike: turn } : pose,
            reduced,
            p.gait.moving,
            p.grounded,
            p.grounded || game.pursuit ? game.fight.cutPitch : 0,
            p.grounded || game.pursuit ? game.fight.cutTrail : 0,
          )
        cityPose(actor.joints, p, tech, reduced)
        if (tech) {
          const hurt = pose.hurt < 0 ? 0 : sin(PI * Math.sqrt(pose.hurt))
          if (hurt > 0) {
            actor.joints[2].parent!.rotateX(-0.32 * hurt)
            actor.joints[2].rotateX(0.43 * hurt)
            actor.joints[0].rotateY(0.16 * hurt)
          }
          side.pose(
            gun.age,
            gun.aim,
            p.roll,
            p.gait.moving,
            reduced,
            gun.pitch,
            p.grounded || game.pursuit
              ? 0
              : T.MathUtils.smoothstep(p.airtime, 0, 0.12) *
                  (p.vy < 0 ? T.MathUtils.smoothstep(p.position.y - p.shadowHeight, 0, -p.vy * 0.09) : 1),
          )
          if (p.roll >= 0) rollPose(actor.joints, p.roll, reduced)
        }
        if (game.pursuit) {
          // Raise the leading knee, keep the other leg extended against the swing.
          const w =
            T.MathUtils.smoothstep(p.airtime, 0, 0.13) *
            T.MathUtils.smoothstep(at.y - p.shadowHeight, 0, 0.47)
          actor.joints[3].rotateX(-0.46 * w)
          actor.joints[4].rotateX(0.53 * w)
          actor.joints[9].rotateX(0.35 * w)
          actor.joints[0].rotateZ((game.airHits % 2 ? 0.19 : -0.14) * w)
        }
        if (strike) {
          const weight = sin(PI * turn)
          const hip = actor.joints[0]
          // The upper body leads the spin. Tuck the front leg and let the
          // trailing foot sweep round behind the pelvis before the descent.
          const sign = game.street.cutTech ? -1 : 1
          if (!reduced && !p.spin && p.flow !== 'flip') {
            hip.rotateY(sign * 2 * PI * T.MathUtils.smoothstep(turn, 0, 1))
            hip.rotateZ(sign * weight * (tech ? 0.54 : 0.24))
          }
          actor.joints[3].rotateX(-0.48 * weight)
          actor.joints[4].rotateX(0.61 * weight)
          actor.joints[9].rotateZ(0.39 * weight)
        }
        handoff(actor.joints, null, elapsed, blending)
      })
    })
    trace(reduced)
    showSkills(game.skills.cast, reduced)
    for (const jet of plumes) {
      jet.visible =
        !reduced &&
        p.roll < 0 &&
        (p.traverse || p.gliding || p.skimming || p.dash >= 0 || (!p.grounded && p.vy > 0) || p.grinding)
      jet.scale.y = 0.66 + sin(game.time * 54) * 0.14 + Math.max(0, p.vy) * 0.062 + (p.gliding ? 0.62 : 0)
      jet.rotation.x = PI + (p.gliding || p.skimming || p.grinding ? 0.81 : 0.17)
    }
    marker.visible = !p.grounded
    marker.position.set(at.x, p.shadowHeight + 0.075, at.z)
    marker.material.color.set(tech ? 0x44f6ff : 0xffedac)
    for (const { site, diamond } of beacons) {
      diamond.visible =
        game.tours.vendor < 0 && !game.places.has(site.id) && !game.tours.completed.has(routeOf.get(site)!)
      diamond.position.set(
        site.x,
        top(site, site.x, site.z) + 0.76 + (reduced ? 0 : sin(game.time * 3 + site.id) * 0.09),
        site.z,
      )
      diamond.rotation.y = reduced ? 0 : game.time * 1.5
    }
    guards.forEach((render, i) => {
      const f = game.fight.foes[i]
      render(
        f.visible && at.distanceToSquared(f.position) > 36 ** 2 ? { ...f, visible: false } : f,
        game.night,
        reduced,
        camera,
      )
    })
    impact.draw(reduced || jump)
    finish(camera, reduced)
    effects.draw(dt, reduced || game.serial !== last)
    dash.draw(dt, at, reduced || game.serial !== last)
    plume(dt, reduced)
    lightScene(reduced)
    streetLife(reduced)
    last = game.serial
    lastLens = game.lens
    renderer.render(district.scene, camera)
  }
  return {
    draw,
    cue(kind: string, at: T.Vector3) {
      if (kind === 'finish-chief') return
      if (kind === 'shot' || kind === 'charge' || kind === 'spin' || kind === 'pierce' || kind === 'drop')
        return
      if (game.tech && gun.age === 0 && kind.startsWith('finish-')) return
      if (kind.startsWith('finish-')) return impact.trigger(kind.slice(7) as Finisher, at)
      if (kind === 'hit') impact.flash(at)
      if (kind === 'dash') dash.launch(at, game.tech)
      effects.emit(kind, at, game.tech)
    },
  }
}

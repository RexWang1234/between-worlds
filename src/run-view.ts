import * as T from 'three/webgpu'
import { loadCourier, loadSwordsman } from './courier'
import { createHero } from './heroes'
import { equip } from './weapons'
import { sentinel } from './sentinel'
import { weather } from './weather'
import { DEFAULT_LAB, Locomotion } from './locomotion'
import { airPose } from './run-motion'
import { courseProps } from './run-props'
import { endGates } from './run-gates'
import { panorama, waymarks } from './run-stage'
import type { StreetGame, Echo } from './run-game'
import { dashTrail, bursts } from './movement-effects'
const { clamp, lerp, damp } = T.MathUtils

export async function runView(canvas: HTMLCanvasElement, game: StreetGame, webgl: boolean) {
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, forceWebGL: webgl })
  await renderer.init()
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene(),
    camera = new T.OrthographicCamera(-9, 9, 5, -5, 0.1, 120)
  const [back, fighter, courier] = await Promise.all([
    panorama(scene),
    loadSwordsman().catch(() => createHero(false)),
    loadCourier().catch(() => createHero(true)),
  ])
  const actors = [fighter, courier]
  const blades = actors.map((a, i) => equip(a.root, a.joints, !!i))
  const plumes = [5, 11].map((n) => {
    const jet = new T.Mesh(
      new T.ConeGeometry(0.062, 0.5, 8),
      new T.MeshBasicMaterial({
        color: 0x4fffff,
        transparent: true,
        opacity: 0.88,
        blending: T.AdditiveBlending,
        depthWrite: false,
      }),
    )
    jet.position.set(0, -0.29, -0.05)
    jet.rotation.x = Math.PI
    courier.joints[n].add(jet)
    return jet
  })
  const hero = game.player
  const wildlife = game.fight.foes.map(() => sentinel(scene))
  const gates = endGates(scene)
  const props = courseProps(scene, game.blocks),
    marks = waymarks(scene),
    sky = weather(scene)
  const sun = new T.DirectionalLight(0xffe4b5, 3.6)
  sun.castShadow = true
  sun.shadow.mapSize.set(1536, 1536)
  Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 11, bottom: -11, near: 0.1, far: 38 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.0005
  sun.shadow.normalBias = 0.022
  const ambient = new T.HemisphereLight(0xfff4df, 0xe1c8bc, 1.6),
    rim = new T.DirectionalLight(0xffefbf, 1.65)
  rim.position.set(-3, 2, -5)
  scene.add(sun, sun.target, rim, ambient, ...actors.map((a) => a.root))
  const sunDir = new T.Vector3(-5, 10, -5.5)
  const wind = new T.Vector3()
  const effects = bursts(scene),
    trail = dashTrail(scene)
  const axis = new T.Vector3(),
    screen = new T.Vector3()
  const aim = new T.Vector3()
  const settings = {
    reduced: matchMedia('(prefers-reduced-motion: reduce)').matches,
    zoom: 1,
    angle: 47,
    ghost: true,
  }
  let x = 0,
    y = 0,
    z = 0,
    ready = false
  let lastRealm = game.future,
    sweep = 1,
    shake = 0,
    time = 0
  let width = 0,
    height = 0,
    dpr = 0,
    slow = 0,
    cap = 1.65
  const light = new T.Color(0xffe4b5),
    moon = new T.Color(0xc1f4ff),
    blue = new T.Color(0x99dfff),
    warm = new T.Color(0xfff4df),
    pink = new T.Color(0xff669b),
    orange = new T.Color(0xffefbf)
  // A translucent second rig is only needed after a recorded timed run.
  const echoGait = new Locomotion()
  let echo: typeof courier | undefined,
    loading = false
  const shade = new T.MeshBasicMaterial({ color: 0x82e8ff, opacity: 0.25, transparent: true, depthWrite: false })
  function ghost(trace: Echo[], dt: number) {
    if (echo) echo.root.visible = false
    if (!trace.length || !settings.ghost || game.state !== 'active') return
    if (!echo) {
      if (!loading) {
        loading = true
        void loadCourier()
          .then((actor) => {
            echo = actor
            actor.root.traverse((node) => {
              if (node instanceof T.Mesh) {
                node.material = shade
                node.castShadow = false
              }
            })
            actor.root.visible = false
            scene.add(actor.root)
          })
          .catch(() => {})
      }
      return
    }
    const t = game.time * 12,
      idx = Math.floor(t),
      a = trace[idx],
      b = trace[idx + 1]
    if (!a || !b) return
    const f = t - idx,
      at = (n: number) => lerp(a[n], b[n], f) / 100
    echo.root.position.set(at(0), at(1), at(2))
    if (echo.root.position.distanceTo(hero.position) < 0.37) return
    echo.root.visible = true
    const delta = b[3] - a[3]
    echo.root.rotation.y = a[3] / 100 + Math.atan2(Math.sin(delta / 100), Math.cos(delta / 100)) * f
    shade.color.set(a[5] ? 0x62efff : 0xffdc8d)
    const heading = echo.root.rotation.y
    echoGait.advance(
      echo.root.position,
      axis.set(Math.sin(heading), 0, Math.cos(heading)),
      'run',
      dt,
      DEFAULT_LAB,
      (d) => d,
      heading,
      at(6) * 10,
    )
    const stride = (b[4] - a[4]) / 100
    echoGait.phase = a[4] / 100 + f * Math.atan2(Math.sin(stride), Math.cos(stride))
    echo.update(time, echoGait, 0.6, DEFAULT_LAB)
  }
  function project(px: number, py: number, pz: number) {
    screen.set(px, py, pz).project(camera)
    return { x: (1 + screen.x) * width * 0.5, y: (1 - screen.y) * height * 0.5 }
  }
  function draw(dt: number, trace: Echo[] = []) {
    const p = hero.position,
      reduced = settings.reduced
    if (dt > 1 / 26 && dt < 0.1 && ++slow >= 22) {
      cap = Math.max(0.85, cap - 0.25)
      slow = 0
    }
    const scale = Math.min(devicePixelRatio, cap, Math.sqrt(3650000 / (innerWidth * innerHeight)))
    if (width !== innerWidth || height !== innerHeight || dpr !== scale) {
      width = innerWidth
      height = innerHeight
      dpr = scale
      renderer.setPixelRatio(scale)
      renderer.setSize(width, height, false)
    }
    if (game.future !== lastRealm) {
      sweep = 0
      lastRealm = game.future
    }
    sweep = reduced ? 1 : Math.min(1, sweep + 2.72 * dt)
    const future = game.future
    const night = future ? T.MathUtils.smoothstep(sweep, 0, 0.49) : 1 - T.MathUtils.smoothstep(sweep, 0, 0.49)
    const actor = sweep > 0.088 ? Number(future) : Number(!future)
    const asp = width / height
    const viewW = clamp(10.85 * asp, 7.4, 23) / settings.zoom,
      viewH = viewW / asp
    const yaw = Math.PI / 10,
      pitch = (settings.angle * Math.PI) / 180
    const mass = ready && !reduced ? dt : 5
    x = damp(x, clamp(p.x, Math.min(4.05, viewW * 0.235), 54 - Math.min(4.05, viewW * 0.235)), 10, mass)
    z = damp(z, p.z * 0.8, 9, mass)
    y = damp(y, 0.88 + Math.max(p.y * 0.56, hero.shadowHeight * 0.86), 6, mass)
    ready = true
    time += dt
    shake = Math.max(0, shake - dt * 3)
    const shift = reduced ? 0 : shake ** 2
    aim.set(x + Math.sin(time * 95) * shift, y + Math.cos(time * 153) * shift, z)
    axis.set(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch))
    camera.position.copy(aim).addScaledVector(axis, 47)
    camera.left = -viewW / 2
    camera.right = viewW / 2
    camera.top = viewH / 2
    camera.bottom = -viewH / 2
    camera.lookAt(aim)
    camera.updateProjectionMatrix()
    camera.updateMatrixWorld()
    sun.target.position.copy(aim)
    sun.position.copy(aim).add(sunDir)
    sun.color.copy(light).lerp(moon, night)
    sun.intensity = 3.44 - 1.15 * night
    ambient.color.copy(warm).lerp(blue, night)
    rim.color.copy(orange).lerp(pink, night)
    rim.intensity = 1.31 + night * 1.36
    back(p, future, sweep, night)
    gates(night, reduced ? 0 : time)
    props(time, night, reduced, p, future)
    for (const [i, a] of actors.entries()) {
      a.root.visible = actor === i
      if (!a.root.visible) continue
      a.root.position.copy(p)
      a.root.rotation.y = hero.gait.angle
      a.update(time, hero.gait, reduced ? 0.22 : 1, DEFAULT_LAB, () => {
        blades[i](game.fight.pose, reduced, hero.gait.moving)
        airPose(a.joints, hero, !!i)
      })
    }
    for (const jet of plumes) {
      jet.visible = !reduced && (!hero.grounded || hero.dash >= 0)
      jet.scale.y = 0.67 + Math.sin(time * 39) * 0.14 + Math.max(0, hero.vy) * 0.085
    }
    ghost(trace, dt)
    wildlife.forEach((render, i) => {
      const foe = game.fight.foes[i]
      if (foe.visible && Math.abs(foe.position.x - p.x) > viewW * 0.78 + 4) {
        render({ ...foe, visible: false }, !!actor, reduced, camera)
      } else if (game.state === 'ready' && foe.visible)
        render({ ...foe, phase: 'idle', time }, !!actor, reduced, camera)
      else render(foe, !!actor, reduced, camera)
    })
    effects.draw(dt, reduced)
    trail.draw(dt, p, reduced)
    marks(game, time, reduced, camera)
    sky.update(time, night, 1, reduced, sweep, wind, false, { camera, player: p })
    renderer.render(scene, camera)
  }
  return {
    draw,
    project,
    settings,
    cue(kind: string, at: T.Vector3) {
      if (!settings.reduced) effects.emit(kind, at, game.future)
      if (kind === 'dash' && !settings.reduced) trail.launch(at, game.future)
      if (['hurt', 'slam', 'wall', 'launch'].includes(kind)) shake = 0.34
      else if (kind === 'hit') shake = Math.max(0.17, shake)
    },
    reset() {
      echoGait.reset()
      ready = false
      shake = 0
      sweep = 1
      lastRealm = game.future
      effects.draw(0, true)
      trail.draw(0, hero.position, true)
    },
    dispose() {
      const materials = new Set<T.Material>()
      scene.traverse((o) => {
        if (o instanceof T.Mesh || o instanceof T.Sprite) {
          o.geometry.dispose()
          if (o instanceof T.InstancedMesh) o.dispose()
          for (const m of Array.isArray(o.material) ? o.material : [o.material]) materials.add(m)
        }
      })
      for (const m of materials) {
        if ('map' in m && m.map instanceof T.Texture) m.map.dispose()
        m.dispose()
      }
      renderer.dispose()
    },
  }
}

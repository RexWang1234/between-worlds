import { diagnostics } from './diagnostics'
import type { LabSettings, Locomotion } from './locomotion'
import * as T from 'three/webgpu'
import { overheadRig, regionZoom } from './region-view'
import { addBridge, cameraRig, project } from './bridge'
import { loadCourier, loadSwordsman } from './courier'
import { sentinel } from './sentinel'
import { equip } from './weapons'
import { accents } from './impact'
import { ambientEnemy, type Combat } from './combat'
import type { Market } from './market'
import type { Journey } from './journey'
import { sites, vendors, type Area } from './world'
import { companions } from './companions'
import { pedestrians } from './pedestrians'
import { relics } from './relics'
import { waterworks } from './waterworks'
import { homecoming } from './homecoming'
import { street } from './street'
import { createHero } from './heroes'
import { weather } from './weather'

export type Pose = {
  position: T.Vector3
  lab: LabSettings
  labOpen: boolean
  gait: Locomotion
  fight: Combat
  journey: Journey
  market: Market
  future: boolean
  transition: number
  time: number
  zoom: number
  elevation: number
  wind: number
  mist: number
  reduced: boolean
}

export function activeRealm(p: Pose) {
  return p.transition > 0.118 ? p.future : !p.future
}

function contactShadow() {
  const c = document.createElement('canvas')
  c.width = c.height = 128
  const ctx = c.getContext('2d')!
  const grad = ctx.createRadialGradient(64, 64, 0, 64, 64, 64)
  grad.addColorStop(0, 'rgba(20,11,9,.8)')
  grad.addColorStop(0.4, 'rgba(20,11,9,.36)')
  grad.addColorStop(1, 'rgba(20,11,9,0)')
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, 128, 128)
  const s = new T.Mesh(
    new T.PlaneGeometry(1.03, 0.82),
    new T.MeshBasicMaterial({ map: new T.CanvasTexture(c), transparent: true, depthWrite: false }),
  )
  s.rotation.x = -Math.PI / 2
  return s
}

export async function startScene(canvas: HTMLCanvasElement, forceWebGL: boolean) {
  const renderer = new T.WebGPURenderer({ canvas, antialias: true, forceWebGL, alpha: false })
  await renderer.init()
  renderer.shadowMap.enabled = true
  renderer.shadowMap.type = T.PCFShadowMap
  const scene = new T.Scene()
  const rig = cameraRig(),
    overhead = overheadRig()
  let camera: T.PerspectiveCamera | T.OrthographicCamera = rig.camera
  const [bridge, courier, swordsman] = await Promise.all([
    addBridge(scene),
    loadCourier().catch((error) => {
      console.warn('角色资源未加载，使用备用动作', error)
      return createHero(true)
    }),
    loadSwordsman().catch((error) => {
      console.warn('剑客资源未加载，使用备用动作', error)
      return createHero(false)
    }),
  ])
  const cast = [swordsman, courier]
  const gear = cast.map((h, i) => equip(h.root, h.joints, Boolean(i)))
  const guard = sentinel(scene)
  const wildlife = [sentinel(scene), sentinel(scene), sentinel(scene)]
  const hidden = { ...ambientEnemy('moth', new T.Vector3(), 0), visible: false }
  const people = companions(scene)
  people.setShops(vendors)
  const residents = pedestrians(scene)
  const props = relics(scene)
  const machinery = waterworks(scene)
  const district = street(scene)
  const celebration = homecoming(scene)
  const jets = [5, 11].map((i) => {
    const jet = new T.Mesh(
      new T.ConeGeometry(0.042, 0.23, 8),
      new T.MeshBasicMaterial({
        color: 0x68f4ff,
        transparent: true,
        depthWrite: false,
        blending: T.AdditiveBlending,
      }),
    )
    jet.rotation.x = Math.PI
    jet.position.set(0, -0.21, 0.012)
    cast[1].joints[i].add(jet)
    return jet
  })
  let hover = 0,
    entered = true
  const sparks = accents(scene)
  const sun = new T.DirectionalLight('#ffdfa3', 3.3)
  const sky = new T.HemisphereLight(0xfff6eb, 0xd3bcad, 1.22)
  const rim = new T.DirectionalLight('#ffefd1', 1.25)
  rim.position.set(-2, 1, 3)
  sun.castShadow = true
  sun.shadow.mapSize.set(1024, 1024)
  Object.assign(sun.shadow.camera, { left: -3, right: 3, top: 3, bottom: -3, near: 0.1, far: 16 })
  sun.shadow.camera.updateProjectionMatrix()
  sun.shadow.bias = -0.0005
  sun.shadow.normalBias = 0.015
  sun.shadow.radius = 2
  const contact = contactShadow()
  scene.add(sun, sun.target, sky, rim, ...cast.map((h) => h.root), contact)
  const effects = weather(scene)
  const debug = diagnostics(scene)
  const lightFrom = new T.Vector3(-5, 3.55, -1.45)
  let width = 0,
    height = 0,
    dpr = 0
  const raycaster = new T.Raycaster()
  const plane = new T.Plane(new T.Vector3(0, 1, 0), 0)
  const flag = new T.Vector3()
  const focus = new T.Vector3()
  const warm = new T.Color(0xffe1af),
    cool = new T.Color(0xa6eaff)
  const amber = new T.Color(0xfff5ee),
    blue = new T.Color(0xb4caff)
  const gold = new T.Color(0xffebad),
    red = new T.Color(0xff663e)
  let budget = 1.6,
    slow = 0,
    elapsed = 0
  return {
    backend: 'isWebGPUBackend' in renderer.backend ? 'WebGPU' : 'WebGL 2',
    direction: overhead.direction,
    prepare: bridge.prepare,
    async change(id: Area) {
      const area = sites[id]
      await bridge.change(id, area.scale, area.bounds)
      people.reset()
      entered = true
    },
    screen(point: T.Vector3, lift: number) {
      const at = point.clone()
      at.y += lift
      at.project(camera)
      return [(at.x + 1) * width * 0.5, (1 - at.y) * height * 0.5]
    },
    groundAt(x: number, y: number) {
      // Unproject two points on the same ray for both orthographic and perspective lenses.
      const u = (x / width) * 2 - 1,
        v = 1 - (y / height) * 2
      const { origin, direction } = raycaster.ray
      origin.set(u, v, 0).unproject(camera)
      direction.set(u, v, 0.9).unproject(camera).sub(origin).normalize()
      return raycaster.ray.intersectPlane(plane, new T.Vector3())
    },
    render(p: Pose, dt: number, first = false) {
      if (!first && dt > 0 && dt < 0.15 && elapsed < 5) {
        elapsed += dt
        if (dt > 0.033) slow++
        if (slow > 24 && budget > 1) {
          budget -= 0.3
          slow = 0
        }
      }
      const scale = Math.min(devicePixelRatio, budget, Math.sqrt(4300000 / (innerWidth * innerHeight)))
      if (width !== innerWidth || height !== innerHeight || scale !== dpr) {
        width = innerWidth
        height = innerHeight
        dpr = scale
        renderer.setPixelRatio(scale)
        renderer.setSize(width, height, false)
        first = true
      }
      focus.copy(p.position)
      const enemy = p.fight.enemy
      if (width < height && enemy.visible && !p.reduced) {
        const enter = enemy.phase === 'spawn' ? enemy.progress : 1
        const fade = enemy.phase === 'dead' ? 1 - enemy.progress : 1
        focus.lerp(enemy.position, 0.34 * enter * fade)
      }
      const j = p.journey,
        id = j.area,
        onBridge = id === 'bridge',
        scaleRatio = sites[id].scale
      const followDt = first || entered || p.reduced ? 10 : dt
      if (onBridge) {
        camera = rig.camera
        rig.set(width, height, p.zoom, focus, followDt, p.lab.follow)
      } else {
        camera = overhead.camera
        const zoom = p.zoom * regionZoom(id)
        overhead.set(width, height, zoom, focus, followDt, p.lab.follow, scaleRatio, j.inCity, p.elevation)
      }
      entered = false
      bridge.update(p.position, p.time, p.transition, p.future, onBridge ? p.mist : 0, j.power)
      const lighting = T.MathUtils.smoothstep(p.transition, 0.02, 0.44)
      const night = p.future ? lighting : 1 - lighting
      const active = Number(activeRealm(p))
      const hovering =
        !!active && p.market.boots && !p.fight.active && p.fight.pose.strike < 0 && p.fight.pose.dash < 0
      hover = T.MathUtils.damp(hover, hovering ? 0.25 + Math.sin(p.time * 3) * 0.033 : 0, 17, dt)
      for (const jet of jets) {
        jet.visible = hover > 0.05
        jet.scale.y = hover * 4 * (0.86 + 0.12 * Math.sin(p.time * 37))
      }
      for (const [i, h] of cast.entries()) {
        h.root.visible = i === active
        if (h.root.visible) {
          h.root.position.copy(p.position)
          if (i) h.root.position.y += hover
          h.root.rotation.y = p.gait.angle
          h.update(p.time, p.gait, p.wind, p.lab, () => gear[i](p.fight.pose, p.reduced, p.gait.moving))
          debug(p, h.joints)
        }
      }
      const future = Boolean(active)
      people.update(
        p.position,
        p.gait.angle,
        future,
        p.time,
        dt,
        j.inCity,
        p.market.companion,
        p.reduced,
        j.inCity ? undefined : j.constrain,
      )
      props(id, future, p.time, p.reduced, j.caches.has(id), j.marks[id] === 3, j.cleared, p.fight.active)
      residents(id, future, p.time, p.reduced, j.power)
      machinery(id, future, p.time, p.reduced, j, p.position, camera)
      district(id, future, p.time, p.reduced, j.power)
      celebration(id, future, p.time, p.reduced, j.finished)
      guard(p.fight.enemy, future, p.reduced, camera)
      wildlife.forEach((draw, i) => draw(j.packs[i]?.pose ?? hidden, future, p.reduced, camera))
      sparks(p.fight, p.position, Boolean(active), p.reduced)
      contact.position.copy(p.position).y = 0.009
      sun.target.position.copy(p.position)
      sun.position.copy(p.position).add(lightFrom)
      sun.color.copy(warm).lerp(cool, night)
      sky.color.copy(amber).lerp(blue, night)
      rim.color.copy(gold).lerp(red, night)
      rim.intensity = 1.1 + 1.85 * night
      sun.intensity = 4.6 - 0.9 * night + Math.sin(p.transition * Math.PI) * 3
      if (onBridge) {
        const q = project(p.position)
        flag.set(q.x, q.y, 0)
      }
      effects.update(
        p.time,
        night,
        p.wind,
        p.reduced,
        p.transition,
        flag,
        onBridge,
        onBridge ? undefined : { camera: overhead.camera, player: p.position },
      )
      renderer.render(scene, camera)
    },
    dispose() {
      const materials = new Set<T.Material>()
      scene.traverse((m) => {
        if (m instanceof T.InstancedMesh) m.dispose()
        if (m instanceof T.Mesh || m instanceof T.LineSegments || m instanceof T.Points) {
          if (m instanceof T.SkinnedMesh) m.skeleton.dispose()
          m.geometry.dispose()
          materials.add(m.material)
        }
      })
      materials.forEach((m) => {
        if ('map' in m && m.map instanceof T.Texture) m.map.dispose()
        m.dispose()
      })
      bridge.dispose()
      sun.shadow.dispose()
      renderer.dispose()
    },
  }
}

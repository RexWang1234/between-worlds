import { GLTFLoader, type GLTF } from 'three/addons/loaders/GLTFLoader.js'
import * as T from 'three/webgpu'
import { landmarks } from './courier-rig.ts'
import { driveHero, heroMaterials } from './heroes.ts'

type Actor = Pick<GLTF, 'scene' | 'animations'>
function bindActor({ scene, animations }: Actor, future: boolean) {
  const bones = landmarks.map((name) => {
    const bone = scene.getObjectByName(name) as T.Bone
    if (!bone?.isBone) throw Error('Missing actor joint ' + name)
    return bone
  })
  const { fabric, glow } = heroMaterials(future)
  scene.traverse((node) => {
    const skin = node as T.SkinnedMesh
    if (!skin.isSkinnedMesh) return
    const old = skin.material as T.MeshStandardMaterial
    skin.material = old.name === 'Circuit' ? glow : fabric
    old.dispose()
    skin.castShadow = skin.receiveShadow = true
    skin.boundingSphere = new T.Sphere(new T.Vector3(0, 0.93, 0), 1.65)
  })

  // A separate sampling target prevents the mixer from overwriting the
  // stance solver or blending against a pose modified on the last frame.
  const reference = new T.Group()
  const pose = bones.map((b) => {
    const node = new T.Object3D()
    node.name = b.name
    if (b.name === 'Spine' || b.name === 'Head') node.rotation.order = 'YXZ'
    reference.add(node)
    return node
  })
  const mixer = new T.AnimationMixer(reference)
  const actions = ['Walk', 'Run'].map((name) => {
    const clip = T.AnimationClip.findByName(animations, name)
    if (!clip) throw Error('Missing actor animation ' + name)
    return mixer.clipAction(clip).play()
  })
  function sample(phase: number, run: number) {
    for (const [i, a] of actions.entries()) {
      a.time = phase * a.getClip().duration
      a.setEffectiveWeight(i ? run : 1 - run)
    }
    mixer.update(0)
    return pose
  }
  const pony = scene.getObjectByName('Ponytail') ?? null
  if (!future && !pony) throw Error('Missing swordsman ponytail')
  return driveHero(scene, future, bones.slice(0, 15), pony, fabric, sample)
}

export const bindCourier = (actor: Actor) => bindActor(actor, true)
export const bindSwordsman = (actor: Actor) => bindActor(actor, false)

async function loadActor(name: 'courier' | 'swordsman') {
  const data = document.getElementById(name + '-glb')?.textContent
  const loader = new GLTFLoader()
  return data
    ? await loader.parseAsync(Uint8Array.from(atob(data), (c) => c.charCodeAt(0)).buffer, '')
    : await loader.loadAsync(import.meta.env.BASE_URL + 'actors/' + name + '.glb')
}

export const loadCourier = async () => bindCourier(await loadActor('courier'))
export const loadSwordsman = async () => bindSwordsman(await loadActor('swordsman'))

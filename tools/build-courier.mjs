// Run with Node 22.18+ or node --experimental-strip-types.
// Bake both original actors into vertex-coloured skins with in-place clips.
import { mkdirSync, writeFileSync } from 'node:fs'
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js'
import { createHero } from '../src/heroes.ts'
import { landmarks } from '../src/courier-rig.ts'
import { retarget } from './retarget.mjs'

globalThis.FileReader ??= class {
  async readAsArrayBuffer(blob) {
    this.result = await blob.arrayBuffer()
    this.onloadend()
  }
}
async function build(future) {
  const source = createHero(future)
  const name = source.root.name
  const nodes = [...source.joints, source.joints[2].parent]
  const pony = source.root.getObjectByName('Ponytail')
  if (pony) nodes.push(pony)
  const root = new T.Group()
  root.name = name
  root.userData.motionSource =
    'CMU Graphics Lab Motion Capture Database, 02_01 and 09_01. NSF EIA-0196217. BVH conversion by Bruce Hahne.'
  source.root.updateMatrixWorld(true)
  const bones = nodes.map((node, i) => {
    const bone = new T.Bone()
    bone.name = landmarks[i] ?? node.name
    bone.position.copy(node.position)
    return bone
  })
  for (const [i, node] of nodes.entries()) {
    const parent = nodes.indexOf(node.parent)
    ;(parent < 0 ? root : bones[parent]).add(bones[i])
  }
  root.updateMatrixWorld(true)
  const skeleton = new T.Skeleton(bones)
  const groups = [[], []]
  source.root.traverse((mesh) => {
    // Scarf and robe skirts use the final combat pose and wind in game.
    if (!mesh.isMesh || mesh.geometry.attributes.position.usage === T.DynamicDrawUsage) return
    const index = nodes.indexOf(mesh.parent)
    if (index < 0) throw Error('Unbound detail')
    const geo = mesh.geometry.clone().applyMatrix4(mesh.matrixWorld)
    const p = mesh.geometry.attributes.position
    const indices = [],
      weights = []
    for (let k = 0; k < p.count; k++) {
      const y = p.getY(k)
      let a = index,
        b = 0,
        w = 1
      // The waistband follows the pelvis, while the collar follows the spine.
      // Blend the soft trouser top and sleeve seam but keep the plating rigid.
      if (index === 15) w = T.MathUtils.smoothstep(y, future ? 0.045 : 0.13, 0.26)
      if (index === 3 || index === 9) w = 1 - 0.78 * T.MathUtils.smoothstep(y, -0.09, 0.065)
      if (index === 6 || index === 12) {
        b = 15
        w = 1 - 0.32 * T.MathUtils.smoothstep(y, -0.055, 0.053)
      }
      if (index === 7 || index === 13) {
        b = index + 1
        w = 1 - T.MathUtils.smoothstep(-y, 0.24, 0.303)
      }
      indices.push(a, b, 0, 0)
      weights.push(w, 1 - w, 0, 0)
    }
    geo.setAttribute('skinIndex', new T.Uint16BufferAttribute(indices, 4))
    geo.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
    groups[mesh.material.emissiveIntensity === 0.9 ? 1 : 0].push(geo)
  })
  for (const [i, geometries] of groups.entries()) {
    if (!geometries.length) continue
    const geo = mergeGeometries(geometries)
    const mat = new T.MeshStandardMaterial({
      vertexColors: true,
      side: T.DoubleSide,
      roughness: i ? 0.24 : 0.72,
      emissive: i ? 0x45ede1 : 0x000000,
      emissiveIntensity: 0.9,
    })
    mat.name = i ? 'Circuit' : future ? 'Jacket' : 'Silk'
    const mesh = new T.SkinnedMesh(geo, mat)
    mesh.name = mat.name + 'Mesh'
    root.add(mesh)
    mesh.bind(skeleton, new T.Matrix4())
    console.log(mesh.name, geo.attributes.position.count, 'vertices', geo.index.count / 3, 'triangles')
  }
  const animations = [retarget(source, false), retarget(source, true)]
  const bytes = await new GLTFExporter().parseAsync(root, { binary: true, animations, trs: true })
  const dir = new URL('../public/actors/', import.meta.url)
  mkdirSync(dir, { recursive: true })
  const file = name.toLowerCase() + '.glb'
  writeFileSync(new URL(file, dir), new Uint8Array(bytes))
  console.log(file, bytes.byteLength, 'bytes', bones.length, 'bones')
}

await build(true)
await build(false)

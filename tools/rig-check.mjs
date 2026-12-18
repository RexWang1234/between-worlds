// CPU-only GLB acceptance check. No WebGL context, assets or network required.
import assert from 'node:assert/strict'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import * as T from 'three'
import { GLTFExporter } from 'three/addons/exporters/GLTFExporter.js'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'

async function fixture() {
  // GLTFExporter uses this one browser API to wrap its binary output.
  globalThis.FileReader ??= class {
    async readAsArrayBuffer(blob) {
      this.result = await blob.arrayBuffer()
      this.onloadend()
    }
  }
  const leg = new T.BoxGeometry(0.12, 0.9, 0.12, 1, 4, 1)
  const joints = [], weights = []
  const position = leg.attributes.position
  for (let i = 0; i < position.count; ++i) {
    const w = T.MathUtils.smoothstep(position.getY(i), -0.18, 0.18)
    joints.push(0, 1, 0, 0)
    weights.push(w, 1 - w, 0, 0)
  }
  leg.setAttribute('skinIndex', new T.Uint16BufferAttribute(joints, 4))
  leg.setAttribute('skinWeight', new T.Float32BufferAttribute(weights, 4))
  const mesh = new T.SkinnedMesh(leg, new T.MeshStandardMaterial({ color: 0x205652 }))
  const hip = new T.Bone(), knee = new T.Bone()
  hip.name = 'Hip'
  knee.name = 'Knee'
  hip.position.y = 0.45
  knee.position.y = -0.45
  mesh.add(hip)
  hip.add(knee)
  mesh.bind(new T.Skeleton([hip, knee]))

  function clip(name, duration, swing, bend) {
    function track(bone, angles) {
      const times = angles.map((_, i) => duration * i / 4)
      const rotations = angles.flatMap(a => [Math.sin(a / 2), 0, 0, Math.cos(a / 2)])
      return new T.QuaternionKeyframeTrack(bone.name + '.quaternion', times, rotations)
    }
    return new T.AnimationClip(name, duration, [
      track(hip, [0, swing, 0, -swing, 0]),
      track(knee, [0, bend, bend * 0.15, 0, 0]),
    ])
  }
  const animations = [clip('Walk', 0.8, 0.32, 0.4), clip('Run', 0.56, 0.6, 1.2)]
  const glb = await new GLTFExporter().parseAsync(mesh, { binary: true, animations })
  const dir = new URL('../output/rig-check/', import.meta.url)
  await mkdir(dir, { recursive: true })
  const path = new URL('leg.glb', dir)
  await writeFile(path, new Uint8Array(glb))
  return path
}

async function verify(file, walkName = 'Walk', runName = 'Run', isFixture = false) {
  const data = await readFile(file)
  assert.equal(data.toString('ascii', 0, 4), 'glTF', 'Expected binary .glb')
  const manager = new T.LoadingManager()
  manager.setURLModifier(() => { throw Error('Use a self-contained GLB with embedded buffers') })
  // The check deliberately skips all texture and material decoding.
  const loader = new GLTFLoader(manager).register(() => ({
    name: 'SkipMaterials',
    loadMaterial: async () => new T.MeshBasicMaterial(),
  }))
  const { scene, animations } = await loader.parseAsync(data.buffer.slice(data.byteOffset, data.byteOffset + data.byteLength), '')
  const meshes = []
  scene.traverse(node => { if (node.isSkinnedMesh) meshes.push(node) })
  assert.ok(meshes.length, 'No skinned meshes in the default scene')
  const mixer = new T.AnimationMixer(scene)
  const actions = [walkName, runName].map(name => {
    const clip = animations.find(a => a.name.toLowerCase() === name.toLowerCase())
    assert.ok(clip && clip.duration > 0, 'Missing clip ' + name + '. Found: ' + animations.map(a => a.name).join(', '))
    return mixer.clipAction(clip).play()
  })
  assert.notEqual(actions[0], actions[1], 'Select two distinct clips')
  // Freeze each clip at the same relative phase even when their durations differ.
  function sample(phase, blend) {
    actions.forEach((a, i) => {
      a.time = phase * a.getClip().duration
      a.setEffectiveWeight(i ? blend : 1 - blend)
    })
    mixer.update(0)
    scene.updateMatrixWorld(true)
    const xyz = [], v = new T.Vector3()
    for (const mesh of meshes) {
      const attr = mesh.geometry.attributes.position
      const step = Math.max(1, Math.floor(attr.count / 512))
      for (let i = 0; i < attr.count; i += step) {
        mesh.applyBoneTransform(i, v.fromBufferAttribute(attr, i))
        xyz.push(v.x, v.y, v.z)
      }
    }
    assert.ok(xyz.length && xyz.every(Number.isFinite), 'Invalid skinned coordinates')
    return xyz
  }
  const difference = (a, b) => a.reduce((max, n, i) => Math.max(max, Math.abs(n - b[i])), 0)
  const start = [sample(0, 0), sample(0, 1)]
  const peak = [0, 0]
  let blendDelta = 0
  for (let i = 0; i < 8; ++i) {
    const poses = [sample(i / 8, 0), sample(i / 8, 1)]
    const half = sample(i / 8, 0.5)
    poses.forEach((pose, j) => { peak[j] = Math.max(peak[j], difference(pose, start[j])) })
    blendDelta = Math.max(blendDelta, Math.min(...poses.map(p => difference(half, p))))
    if (isFixture && i === 2) {
      // The sample knee bends 0.4 and 1.2 radians at phase 1/4.
      assert.ok(Math.abs(scene.getObjectByName('Knee').rotation.x - 0.8) < 1e-5, 'Unexpected joint blend')
    }
  }
  assert.ok(peak.every(n => n > 1e-6), 'One clip causes no sampled skin motion')
  assert.ok(blendDelta > 1e-6, 'No distinct intermediate pose at 50% blend')
  console.log('PASS', { meshes: meshes.length, sampledVertices: start[0].length / 3, peak, blendDelta })
}

const [, , path, walk, run] = process.argv
await verify(path || await fixture(), walk, run, !path)

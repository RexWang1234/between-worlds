// Run with node --experimental-strip-types tools/pose-check.mjs
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { bindCourier } from '../src/courier.ts'
import { Vector3 } from 'three/webgpu'
import { createHero } from '../src/heroes.ts'
import { DEFAULT_LAB, Locomotion } from '../src/locomotion.ts'

// The same +Z side-view study used for the run comparison. Check the actual
// joint transforms so a pose change cannot pass by moving a target alone.
function test(hero) {
  const gait = new Locomotion()
  const forward = new Vector3(0, 0, 1)
  const stopped = new Vector3()
  const position = new Vector3()
  const step = 1 / 240
  const worldPos = (i) => hero.joints[i].getWorldPosition(new Vector3())
  const slide = (d) => {
    position.add(d)
    return d
  }
  function tick(input, render = true) {
    gait.advance(position, input, 'run', step, DEFAULT_LAB, slide)
    if (!render) return
    hero.update(0, gait, 1, DEFAULT_LAB)
    hero.root.updateMatrixWorld()
    for (const [i, foot] of gait.feet.entries()) {
      const ankle = worldPos(i === 0 ? 5 : 11)
      assert.ok(ankle.distanceTo(new Vector3(foot.x, foot.y, foot.z)) < 0.001, 'Ankle missed its target')
    }
  }

  let pushes = 0
  let minHeight = Infinity
  const leadFeet = new Set()
  for (let trial = 0; trial < 16; trial++) {
    gait.reset(0)
    for (let i = 0; i < 240; i++) tick(forward, false)
    for (let i = 0; i < 148 + trial * 9; i++) {
      tick(forward)
      const hip = worldPos(0)
      minHeight = Math.min(minHeight, hip.y)
      // Inspect the final instant of support on alternating legs.
      const phase = (gait.phase / (Math.PI * 2)) % 0.5
      if (phase > 0.26 && phase < 0.268) {
        const trailing = gait.phase < Math.PI ? 11 : 5
        const knee = worldPos(trailing === 11 ? 4 : 10)
        const ankle = worldPos(trailing)
        assert.ok(hip.z - ankle.z > 0.4, 'The hips must pass the rear ankle before toe-off')
        assert.ok(knee.z - hip.z > 0.36 && hip.y - knee.y < 0.18, 'The opposite knee should drive forward')
        assert.ok(hero.joints[trailing - 1].rotation.x < 0.55, 'The rear knee is still crouched')
        assert.ok(worldPos(2).z - hip.z < 0.27, 'The torso is folding over the hips')
        pushes++
      }
    }
    let lead
    for (let i = 0; i < 180; i++) {
      tick(stopped)
      if (gait.moving > 0.9) lead = Math.sign(gait.feet[1].z - gait.feet[0].z)
      assert.ok(worldPos(0).y > 0.88, 'The hips collapsed during braking')
    }
    assert.ok(gait.feet.every((f) => f.contact))
    const settled = Math.sign(gait.feet[1].z - gait.feet[0].z)
    assert.equal(settled, lead, 'Feet swapped at rest')
    leadFeet.add(settled)
  }
  assert.equal(leadFeet.size, 2)
  assert.ok(pushes > 20 && minHeight > 0.9)
  console.log(
    `${pushes} toe-offs checked, lowest running hip height ${minHeight.toFixed(3)} m. Both lead feet tested over 16 stops.`,
  )
}
console.log('Procedural baseline')
test(createHero(true))
const bytes = await readFile(new URL('../public/actors/courier.glb', import.meta.url))
const gltf = await new GLTFLoader().parseAsync(
  bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.byteLength),
  '',
)
console.log('Loaded courier')
const courier = bindCourier(gltf)
test(courier)

// Check both ends of the capture slider on the loaded, skinned character.
// Upper-body motion should change, while both foot targets must stay put.
for (const pace of ['walk', 'run']) {
  const gait = new Locomotion()
  gait.reset(0)
  const position = new Vector3(),
    dir = new Vector3(0, 0, 1)
  const sample = (capture) => {
    courier.update(0, gait, 1, { ...DEFAULT_LAB, capture })
    courier.root.updateMatrixWorld()
    return [5, 11, 8, 14, 4, 10].map((i) => courier.joints[i].getWorldPosition(new Vector3()))
  }
  let delta = 0,
    peak = 0,
    previous
  for (let i = 0; i < 360; i++) {
    gait.advance(position, dir, pace, 1 / 120, DEFAULT_LAB, (move) => {
      position.add(move)
      return move
    })
    if (i < 120) continue
    const base = sample(0),
      captured = sample(1)
    for (const side of [0, 1]) {
      assert.ok(base[side].distanceTo(captured[side]) < 0.001, 'Motion blend moved the ankle')
      delta = Math.max(delta, base[2 + side].distanceTo(captured[2 + side]))
      if (previous) peak = Math.max(peak, 120 * previous[4 + side].distanceTo(captured[4 + side]))
    }
    previous = captured
  }
  assert.ok(delta > 0.04, 'Motion blend did not affect the wrists')
  assert.ok(peak < 7, 'Knee motion no longer eases into extension')
  console.log(pace, 'peak wrist difference', delta.toFixed(3), 'm, peak knee speed', peak.toFixed(2), 'm/s')
}

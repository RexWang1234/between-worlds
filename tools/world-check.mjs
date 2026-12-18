import assert from 'node:assert/strict'
import { existsSync } from 'node:fs'
import { createMotion, project } from '../src/bridge.ts'
import { floorPixel } from '../src/region-view.ts'
import { sites, areas, entry } from '../src/world.ts'
import { Journey, landmarks, obstaclesFor, sealAreas } from '../src/journey.ts'
import { walkTo } from '../src/walk.ts'
import { Combat } from '../src/combat.ts'

const save = new Map()
Object.defineProperty(globalThis, 'localStorage', {
  value: { getItem: (key) => save.get(key), setItem: (key, value) => save.set(key, value) },
})
const trip = new Journey()
let pairs = 0
for (const area of areas) {
  const site = sites[area]
  const point = (p) => (area === 'bridge' ? project : floorPixel)(p, site.scale).toArray().map(Math.round)
  if (area !== 'bridge') {
    for (const suffix of ['', '-future']) assert.ok(existsSync('public/art/' + area + suffix + '.jpg'))
  }
  const obstacles = obstaclesFor(area)
  const motion = await createMotion(site.home, site.bounds, obstacles)
  const exits = site.stops.filter((s) => s.kind === 'gate')
  const starts = [entry(area)]
  for (const { dest } of exits) {
    assert.ok(sites[dest].stops.some((s) => s.kind === 'gate' && s.dest === area))
    starts.push(entry(area, dest))
  }
  for (const origin of starts) {
    for (const pack of site.packs)
      assert.ok(pack.at.distanceTo(origin) > 4.12, area + ' unsafe arrival at ' + point(origin))
    for (const at of obstacles)
      assert.ok(at.distanceTo(origin) > 0.62, area + ' spawn overlaps prop ' + point(at) + ' at ' + point(origin))
    for (const stop of [...site.stops, ...(landmarks[area] ?? [])]) {
      motion.reset(origin)
      const route = walkTo(area, origin, stop)
      let distance = 0
      for (const waypoint of route) {
        for (let count = 0; count < 1800; count++) {
          const step = waypoint.clone().sub(motion.position)
          if (step.length() < 0.1 || motion.position.distanceTo(stop.position) < 0.99) break
          distance += motion.slide(step.clampLength(0, 0.06)).length()
        }
      }
      assert.ok(
        motion.position.distanceTo(stop.position) < 1.23,
        area +
          ' from ' +
          point(origin) +
          ' to ' +
          stop.kind +
          ' ' +
          point(stop.position) +
          ' stuck at ' +
          point(motion.position),
      )
      if (area === 'market' && stop.dest === 'marsh' && origin.distanceTo(starts[1]) < 0.1) {
        assert.ok(distance > 48)
        console.log('East Gate to quay: ' + distance.toFixed(1) + ' m in one physics world')
      }
      pairs++
    }
  }
  if (area === 'vault') {
    const center = site.stops.find((s) => s.kind === 'altar').position
    const fight = new Combat()
    fight.encounter('dungeon', center, center, 100)
    assert.ok(fight.enemy.position.distanceTo(center) > 1.7)
  }
  trip.setArea(area)
  motion.dispose()
}
assert.equal(trip.light(true), 'waiting')
trip.cleared = true
trip.flow = trip.power = true
for (const area of sealAreas) trip.marks[area] = 1
assert.equal(trip.ready, false)
for (const area of sealAreas) trip.marks[area] |= 2
assert.equal(trip.bell, true)
assert.equal(trip.ready, true)
assert.equal(trip.light(true), 'needKeeper')
assert.equal(trip.light(false), 'needCourier')
const after = new Journey()
assert.equal(after.visited.size, areas.length)
assert.equal(after.light(true), 'rescued')
assert.equal(new Journey().light(true), 'revisit')
console.log(pairs + ' tap routes, paired gates, safe spawns, out-of-order seals, return and reload OK')

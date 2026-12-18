// Angles are in the runner's local frame. The leading shoulder opens before
// the point accelerates; the wrist keeps moving after the hips have settled.
export type Form = [
  twist: number,
  lean: number,
  aim: number,
  lift: number,
  bend: number,
  edge: number,
  rise: number,
]
type Key = [phase: number, pose: Form]

// Each finish doubles as the next preparation, including a pause for input.
const low: Form = [0.02, 0.13, -0.4, -0.66, 1.24, -0.6, 0.19]
const cross: Form = [0.47, 0.18, 0.85, -0.58, 1.12, 1.3, 0.09]
const high: Form = [-0.26, 0.1, -0.88, -0.16, 1.12, -1.42, 0.57]
export const finishes = [cross, high, low]

// Time is normalised to each attack's own duration. The three contact keys
// stay at 40% so the very first frozen frame shows a fully committed strike.
const cuts: Key[][] = [
  [
    // Forehand, rising from a loose low guard
    [0, low],
    [0.19, [-0.58, 0.08, -1.14, 0.02, 1.08, -1.82, 0.38]],
    [0.31, [-0.06, 0.22, -0.77, 0.04, 0.64, -1.41, 0.24]],
    [0.4, [0.5, 0.32, 0.19, -0.18, 0.24, 0.0, -0.06]],
    [0.51, [0.9, 0.28, 1.18, -0.46, 0.49, 1.56, -0.37]],
    [0.64, [0.92, 0.22, 1.34, -0.59, 0.79, 1.95, -0.41]],
    [0.81, [0.59, 0.2, 0.97, -0.67, 1.17, 1.67, -0.19]],
    [1, cross],
  ],
  [
    // Backhand sweeps up from the opposite hip
    [0, cross],
    [0.17, [0.86, 0.26, 1.31, -0.62, 1.03, 1.94, -0.26]],
    [0.31, [0.58, 0.31, 0.95, -0.48, 0.65, 1.52, -0.22]],
    [0.4, [0.22, 0.29, 0.23, -0.24, 0.28, 0.01, 0.04]],
    [0.52, [-0.56, 0.14, -1.02, 0.04, 0.38, -1.63, 0.36]],
    [0.65, [-0.7, 0.1, -1.38, 0.18, 0.59, -2.11, 0.55]],
    [0.82, [-0.38, 0.08, -1.04, -0.06, 1.04, -1.82, 0.64]],
    [1, high],
  ],
  [
    // Gather overhead, then drive down through the target
    [0, high],
    [0.18, [-0.54, -0.04, -0.95, 0.8, 1.33, -2.24, 1.17]],
    [0.31, [-0.12, 0.16, -0.62, 0.66, 0.83, -1.62, 0.98]],
    [0.4, [0.44, 0.44, 0.17, -0.12, 0.23, -0.01, -0.06]],
    [0.5, [0.77, 0.53, 0.93, -0.65, 0.35, 1.13, -0.71]],
    [0.61, [0.75, 0.5, 1.02, -0.75, 0.61, 1.28, -0.76]],
    [0.78, [0.29, 0.29, 0.41, -0.82, 1.05, 0.9, -0.49]],
    [1, low],
  ],
]

// Monotone Hermite tangents. Carry velocity through contact, brake at a
// joint's own change of direction, and never swing past a keyed angle.
const slopes = cuts.map((keys) =>
  keys.map(([t, pose], i) =>
    pose.map((v, j) => {
      if (!i || i === keys.length - 1) return 0
      const [before, a] = keys[i - 1],
        [after, b] = keys[i + 1]
      const u = (v - a[j]) / (t - before),
        w = (b[j] - v) / (after - t)
      return u * w > 0 ? (2 * u * w) / (u + w) : 0
    }),
  ),
)

export function cityStroke(out: Form, combo: number, phase: number) {
  const keys = cuts[combo],
    velocity = slopes[combo]
  let i = 0
  while (i < keys.length - 2 && phase > keys[i + 1][0]) i++
  const [start, a] = keys[i],
    [end, b] = keys[i + 1]
  const dt = end - start
  const f = Math.min(1, Math.max(0, (phase - start) / dt))
  const mix = f * f * (3 - 2 * f)
  for (let j = 0; j < out.length; j++) {
    const dv = (1 - f) * velocity[i][j] - f * velocity[i + 1][j]
    out[j] = a[j] + (b[j] - a[j]) * mix + dt * f * (1 - f) * dv
  }
}

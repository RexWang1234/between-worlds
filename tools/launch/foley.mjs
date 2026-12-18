// Original synthesized trailer effects. Run "node tools/launch/foley.mjs".
// Rendered independently of the game and free of external samples.
// Trigger every clip at its transient, no lookahead. 48 kHz / 16-bit stereo.
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'
import path from 'node:path'
const out = fileURLToPath(new URL('../../output/launch/sfx/', import.meta.url))
fs.mkdirSync(out, { recursive: true })
const sr = 48000
const { sin, cos, PI, exp, sqrt, abs, min, max, tanh, log10 } = Math,
  TAU = PI * 2
const db = (a) => 10 ** (a / 20)
const hz = 46.249302 // match the score's F♯ tonic
let seed = 0,
  lr
const rand = () => (seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0) / 4294967296
const bi = () => rand() * 2 - 1
const between = (a, b) => a + rand() * (b - a)
const clamp = (x) => min(1, max(0, x))
const smooth = (x) => clamp(x) ** 2 * (3 - 2 * clamp(x))
const bell = (t, w) => exp(-((t / w) ** 2))
const decay = (t, tau) => exp(-t / tau)
const shape = (t, r, tau) => smooth(t / r) * decay(t, tau)
const matrix = (n) => [new Float64Array(n), new Float64Array(n)]
const param = (d, t, u) => (typeof d === 'function' ? d(t, u) : d)

function effect(name, time, body, { room = 0.25, size = 0.8, drive = 1.25, peak = -3, hpf = 32 } = {}) {
  seed = name.split('').reduce((n, c) => n * 3 + c.charCodeAt(0), 123456) >>> 0
  let n = Math.round(sr * time)
  lr = matrix(n)
  body()
  for (let c = 0; c < 2; c++) {
    let low = 0
    for (let i = 0; i < n; i++) {
      low += ((TAU * hpf) / sr) * (lr[c][i] - low)
      lr[c][i] = tanh((lr[c][i] - low) * drive)
    }
  }
  if (room) space(room, size)
  let highest = 0,
    power = 0,
    dot = 0
  for (let i = 0; i < n; i++) {
    const gain = smooth(i / 48) * smooth((n - i - 1) / min(n * 0.17, sr * 0.175))
    for (const ch of lr) {
      ch[i] *= gain
      highest = max(highest, abs(ch[i]))
      power += ch[i] * ch[i]
    }
    dot += lr[0][i] * lr[1][i]
  }
  const scaling = db(peak) / highest
  const data = Buffer.alloc(44 + n * 4)
  data.write('RIFF')
  data.writeUInt32LE(36 + n * 4, 4)
  data.write('WAVEfmt ', 8)
  data.writeUInt32LE(16, 16)
  data.writeUInt16LE(1, 20)
  data.writeUInt16LE(2, 22)
  data.writeUInt32LE(sr, 24)
  data.writeUInt32LE(sr * 4, 28)
  data.writeUInt16LE(4, 32)
  data.writeUInt16LE(16, 34)
  data.write('data', 36)
  data.writeUInt32LE(n * 4, 40)
  for (let i = 0; i < n; i++) {
    for (let c = 0; c < 2; c++)
      data.writeInt16LE(Math.round(lr[c][i] * scaling * 32767 + (rand() - rand()) * 0.7), 44 + i * 4 + c * 2)
  }
  fs.writeFileSync(path.join(out, name + '.wav'), data)
  console.log(
    name.padEnd(9),
    time.toFixed(2),
    's   peak',
    peak,
    'dBFS   RMS',
    (20 * log10(scaling * sqrt(power / 2 / n))).toFixed(1),
    'dBFS    coherence',
    ((2 * dot) / power).toFixed(2),
  )
}

// Early specular reflections and damped diffusion through eight delay paths.
// Tails are stereo, with a bass roll-off to leave headroom for the score.
function space(room, size) {
  let n = lr[0].length
  let dry = lr.map((buf) => buf.slice())
  for (let ch = 0; ch < 2; ch++) {
    const dest = lr[ch]
    for (let slap = 0; slap < 6; slap++) {
      const delay = Math.round((0.014 + 0.011 * slap + rand() * 0.008) * sr * size)
      const gain = (room * 0.54) / (1 + slap * 0.51)
      const src = dry[(ch + slap) % 2]
      let state = 0
      for (let i = delay; i < n; i++) {
        state += 0.47 * (src[i - delay] - state)
        dest[i] += state * gain
      }
    }
  }
  const taps = [1433, 1667, 1759, 2017, 2161, 2311, 2539, 2833].map(
    (l) => new Float64Array(Math.round(l * size)),
  )
  let filtered = Array(8).fill(0),
    sum = 0,
    bass = 0
  for (let i = 0; i < n; i++) {
    const input = 0.5 * (dry[0][i] + dry[1][i])
    bass += 0.024 * (input - bass)
    let next = 0
    for (let j = 0; j < 8; j++) {
      const line = taps[j],
        q = i % line.length
      const damp = (filtered[j] += 0.46 * (line[q] - filtered[j]))
      next += damp
      line[q] = (input - bass) * (j & 2 ? 1 : -1) + 0.72 * (0.25 * sum - damp)
      lr[j % 2][i] += (j < 4 ? 1 : -1) * damp * room * 0.48
    }
    sum = next
  }
}
function voice(start, len, level, pan, fn) {
  const base = Math.round(sr * start),
    count = Math.round(sr * len),
    end = min(count, lr[0].length - base)
  for (let k = 0; k < end; k++) {
    const t = k / sr,
      u = k / count,
      i = k + base
    const a = fn(t, u) * level * smooth(k / 18) * smooth((count - k) / min(250, count * 0.19))
    const p = param(pan, t, u)
    lr[0][i] += a * sqrt(1 - p)
    lr[1][i] += a * sqrt(1 + p)
  }
}
function osc(start, len, level, pan, freq, env, pm = 0, phase = 0) {
  voice(start, len, level, pan, (t, u) => {
    phase += (TAU * param(freq, t, u)) / sr
    return sin(phase + param(pm, t, u)) * env(t, u)
  })
}
// Moving bandpass. A second section tightens resonances on fast sweeps.
function noise(start, len, level, pan, freq, q, env, order = 1) {
  let a1 = 0,
    a2 = 0,
    b1 = 0,
    b2 = 0
  voice(start, len, level, pan, (t, u) => {
    const w = (TAU * min(sr * 0.4, max(25, param(freq, t, u)))) / sr
    const alpha = sin(w) / (2 * param(q, t, u)),
      d = 1 / (1 + alpha),
      k = alpha * d
    const c = 2 * cos(w) * d,
      r = (1 - alpha) * d
    let x = bi() * 1.732
    let y = k * x + a1
    a1 = c * y + a2
    a2 = -k * x - r * y
    if (order === 2) {
      x = y
      y = k * x + b1
      b1 = c * y + b2
      b2 = -k * x - r * y
    }
    return (y * env(t, u) * (order === 2 ? 1.31 : 1)) / sqrt(k)
  })
}
function wide(start, len, level, freq, q, env, order = 1) {
  noise(start, len, level * 0.71, -0.8, freq, q, env, order)
  noise(start, len, level * 0.71, 0.8, freq, q, env, order)
}
function mode(start, f, tau, vol, pan, drift = 0.01, rise = 0.0008) {
  osc(
    start,
    tau * 6,
    vol,
    pan,
    (t) => f * (1 + drift * exp(-t * 76)),
    (t) => shape(t, rise, tau),
    0,
    rand() * TAU,
  )
}
function ring(start, f, d, vol, pan = 0) {
  const ratios = [1, 1.054, 2.67, 3.47, 4.916, 5.284, 7.214, 9.72]
  const amps = [1, 0.6, 0.52, 0.27, 0.41, 0.2, 0.19, 0.12]
  ratios.forEach((k, j) => {
    if (k * f < 14000)
      mode(start + rand() * 0.002, f * k, d / k ** 0.46, amps[j] * vol, pan + bi() * 0.18, 0.007)
  })
}
function punch(start, f, vol, time = 0.22) {
  osc(
    start,
    time * 5,
    vol,
    0,
    (t) => f * (1 + 1.86 * decay(t, 0.032) + 5.2 * decay(t, 0.005)),
    (t) => shape(t, 0.0025, time),
    (t) => 1.2 * sin(t * 1010) * decay(t, 0.013),
  )
  osc(
    start,
    time * 4,
    vol * 0.27,
    0,
    (t) => f * (2.02 + 0.84 * decay(t, 0.058)),
    (t) => shape(t, 0.006, time * 0.82),
  )
  noise(
    start,
    0.14,
    vol * 0.26,
    0,
    (t) => 267 + 1130 * decay(t, 0.006),
    0.85,
    (t) => shape(t, 0.0009, 0.024),
  )
}
function shatter(start, span, count, freq, level, scatter = 0.8) {
  for (let i = 0; i < count; i++) {
    const v = rand() ** 1.47,
      offset = start + span * v
    const pan = scatter * bi(),
      f = freq * between(0.62, 2.38)
    const amp = level * between(0.22, 1) * decay(v, 0.67)
    const tau = between(0.003, 0.028)
    noise(offset, 0.041, amp, pan, f * 1.47, 0.82, (t) => decay(t, 0.003))
    mode(offset, f, tau, amp, pan, 0.02)
    mode(offset + 0.0003, f * 2.73, tau * 0.62, amp * 0.49, pan, -0.01)
  }
}
function zip(start, len, vol, side = 1, pitch = 1) {
  const pan = (t, u) => side * (smooth(u * 1.54) - 0.5) * 1.62
  const bow = (t, u) => shape(t, 0.16 * len, 0.26 * len)
  noise(start, len, vol, pan, (t, u) => pitch * (132 + 760 * exp(-u * 7)), 1.3, bow, 2)
  noise(start, len, 0.44 * vol, pan, (t, u) => pitch * (660 + 3300 * exp(-u * 5)), 1.05, bow, 2)
  noise(start, len, 0.18 * vol, pan, (t, u) => pitch * (3100 + 4800 * exp(-u * 4)), 0.71, bow)
  osc(start, len, 0.3 * vol, pan, (t, u) => pitch * (99 + 500 * exp(-u * 8)), bow)
}

effect(
  'sword',
  1.52,
  () => {
    punch(0, 144, 0.19, 0.038)
    ring(0, 678, 0.066, 0.16, -0.25)
    ring(0.053, 1090, 0.046, 0.097, 0.19)
    const bow = (t, u) =>
      smooth(t / 0.018) * (0.83 + 0.14 * sin(184 * t) + 0.084 * sin(751 * t)) * smooth((1 - u) * 3)
    const swipe = (t, u) => -0.6 + u * 1.28
    noise(0.008, 0.245, 0.092, swipe, (t, u) => 1800 + 4100 * u, 2.5, bow, 2)
    noise(0.009, 0.23, 0.081, swipe, (t, u) => 445 + 1020 * u, 4, bow, 2)
    for (let i = 0; i < 12; i++) {
      const f = rand() * 4300 + 1720
      mode(0.008 + rand() * 0.176, f, 0.022, 0.041, bi() * 0.51)
    }
    for (const [i, f] of [740, 738, 1838, 2794, 3955, 5542, 5603, 7741].entries()) {
      const v = [0.093, 0.069, 0.065, 0.086, 0.054, 0.051, 0.043, 0.032][i]
      osc(
        0.078,
        1.4,
        v,
        bi() * 0.49,
        (t) => f * (1 - 0.077 * exp(-t / 0.031)),
        (t) => shape(t, 0.075, 0.34 / (1 + i * 0.12)),
        (t) => 0.16 * sin(t * 82),
      )
    }
    zip(0.063, 0.392, 0.135, 1, 0.8)
    wide(0.077, 0.593, 0.049, 3070, 1.18, (t) => shape(t, 0.097, 0.194))
    noise(0.145, 0.3, 0.102, 0.45, 7440, 0.72, (t) => shape(t, 0.012, 0.05))
    ring(0.164, 1480, 0.21, 0.077, 0.38)
  },
  { room: 0.32, size: 1.1, drive: 1.82 },
)

effect(
  'cut',
  0.67,
  () => {
    // A short steel nick followed by wet hide and a directional tail.
    punch(0, 85, 0.55, 0.053)
    noise(0, 0.09, 0.225, -0.1, 3620, 0.78, (t) => shape(t, 0.0008, 0.012))
    noise(0.008, 0.16, 0.38, 0.14, 520, 0.86, (t) => shape(t, 0.0018, 0.022), 2)
    noise(0.026, 0.18, 0.22, -0.16, 970, 1.25, (t) => shape(t, 0.003, 0.024), 2)
    ring(0.002, 989, 0.105, 0.118, -0.23)
    ring(0.01, 1810, 0.057, 0.088, 0.44)
    zip(0.002, 0.255, 0.38, -1, 1.27)
    shatter(0.009, 0.15, 17, 2450, 0.079)
  },
  { room: 0.22, size: 0.77, drive: 1.85 },
)

effect(
  'lift',
  0.89,
  () => {
    punch(0, 78, 0.55, 0.083)
    ring(0, hz * 16, 0.101, 0.12)
    ring(0.033, 1519, 0.112, 0.081)
    const env = (t, u) => smooth(t / 0.049) * smooth((1 - u) * 1.85)
    const pan = (t, u) => u * 1.48 - 0.72
    noise(0, 0.421, 0.161, pan, (t, u) => 210 + 1490 * u * u, 0.81, env, 2)
    noise(0, 0.452, 0.063, pan, (t, u) => 285 + 4020 * u * u, 1.77, env, 2)
    for (let i = 0; i < 3; i++) {
      osc(
        0.019 * i,
        0.334,
        0.048 / (i + 1),
        pan,
        (t, u) => hz * (i + 2) * 2 ** (3.1 * smooth(u)),
        env,
        (t) => 0.65 * sin(812 * t),
      )
    }
    ring(0.23, 2221, 0.133, 0.052, 0.4)
    noise(0.158, 0.24, 0.064, 0.46, 5330, 1.31, (t) => shape(t, 0.034, 0.085))
  },
  { room: 0.31, size: 0.9, drive: 2.15 },
)

effect(
  'slam',
  1.48,
  () => {
    punch(0, hz, 0.98, 0.237)
    punch(0.029, 82, 0.51, 0.072)
    noise(
      0.001,
      0.154,
      0.5,
      0,
      (t) => 400 + 1160 * exp(-t / 0.02),
      0.53,
      (t) => shape(t, 0.001, 0.029),
    )
    wide(0.009, 0.221, 0.32, 3850, 0.7, (t) => shape(t, 0.003, 0.032))
    noise(
      0.013,
      0.6,
      0.43,
      0,
      (t) => 77 + 231 * decay(t, 0.028),
      1.43,
      (t) => shape(t, 0.015, 0.126),
      2,
    )
    wide(
      0.033,
      1.25,
      0.232,
      (t) => 102 + 187 * decay(t, 0.19),
      0.72,
      (t) => shape(t, 0.039, 0.29),
      2,
    )
    noise(0.082, 0.47, 0.246, -0.38, 322, 0.66, (t) => shape(t, 0.014, 0.107))
    shatter(0.005, 0.21, 33, 460, 0.151)
    shatter(0.031, 0.84, 69, 1090, 0.102)
    shatter(0.35, 0.25, 12, 193, 0.065)
    shatter(0.17, 0.81, 24, 380, 0.14)
    ring(0.01, 628, 0.125, 0.16, 0.25)
  },
  { room: 0.29, size: 1.16, drive: 1.14, hpf: 26 },
)

effect(
  'swap',
  1.07,
  () => {
    punch(0, hz * 1.5, 0.52, 0.136)
    zip(0, 0.62, 0.23, -1, 0.91)
    for (let i = -1; i < 2; i++) {
      let ratio = 2 ** (i * 0.33)
      const pan = (t, u) => i * 0.64 * cos(u * 5.9)
      const env = (t, u) => shape(t, 0.03, 0.18) * smooth((1 - u) * 2.3)
      osc(
        0.002,
        0.456,
        0.039,
        pan,
        (t, u) => 146 * ratio * 2 ** (3.1 * smooth(u * 1.42)),
        env,
        (t, u) => 2.8 * sin(t * 1120) * decay(u, 0.54),
      )
      noise(0.005, 0.39, 0.071, pan, (t, u) => ratio * (4700 * exp(-u * 6) + 435), 3, env, 2)
    }
    for (let i = 0; i < 17; i++) {
      const f = hz * [8, 12, 16, 24, 32, 48, 72][Math.floor(rand() * 7)]
      const at = 0.002 + i * 0.005 + i * i * 0.00086
      osc(
        at,
        between(0.012, 0.049),
        0.095,
        bi() * 0.76,
        f,
        (t) => shape(t, 0.001, 0.013),
        (t) => 1.78 * sin(1.5 * f * TAU * t),
      )
      noise(at, 0.013, 0.12, bi() * 0.86, 6720, 1, (t) => shape(t, 0.00053, 0.005))
    }
    for (const [i, k] of [12, 16, 24, 48].entries())
      mode(0.122 + 0.024 * i, hz * k, 0.202, 0.038, bi() * 0.8, -0.08, 0.03)
    wide(
      0.114,
      0.69,
      0.088,
      (t) => 579 + 4310 * exp(-t * 3.4),
      1.13,
      (t) => shape(t, 0.088, 0.237),
    )
  },
  { size: 0.88, room: 0.3, drive: 1.82 },
)

effect(
  'gun',
  0.48,
  () => {
    punch(0, 98, 0.58, 0.048)
    noise(0, 0.065, 0.35, 0, 3440, 0.74, (t) => shape(t, 0.00055, 0.01))
    noise(
      0.003,
      0.138,
      0.35,
      0,
      (t) => 485 + 1700 * exp(-t / 0.011),
      1.04,
      (t) => shape(t, 0.002, 0.022),
      2,
    )
    osc(
      0.001,
      0.117,
      0.36,
      0,
      (t) => 183 + 2570 * exp(-t / 0.014),
      (t) => shape(t, 0.001, 0.03),
      (t) => 1.8 * sin(TAU * 810 * t) * decay(t, 0.019),
    )
    osc(
      0.001,
      0.21,
      0.29,
      0.21,
      (t) => 210 + 2290 * exp(-t / 0.027),
      (t) => shape(t, 0.001, 0.057),
    )
    ring(0.016, 1140, 0.054, 0.089, -0.29)
    noise(0.062, 0.15, 0.12, 0.22, 550, 0.9, (t) => shape(t, 0.001, 0.031))
  },
  { room: 0.19, size: 0.57, drive: 1.41 },
)

effect(
  'railgun',
  1.16,
  () => {
    punch(0, hz * 1.33, 0.84, 0.15)
    noise(0, 0.125, 0.48, 0, 3120, 0.69, (t) => shape(t, 0.00062, 0.018))
    noise(0.011, 0.254, 0.33, 0.07, 587, 1.08, (t) => shape(t, 0.005, 0.056), 2)
    for (let i = 0; i < 4; i++) {
      let side = i % 2 ? 1 : -1
      osc(
        i * 0.007,
        0.353,
        0.169,
        side * 0.35,
        (t) => (134 + 3820 * exp(-t / 0.031)) * (1 + 0.36 * i),
        (t) => shape(t, 0.002, 0.069),
        (t) => decay(t, 0.094) * (1.2 * sin(2610 * t) + 0.59 * sin(3960 * t)),
      )
    }
    for (let i = 0; i < 7; i++) {
      const side = i % 2 ? 1 : -1
      mode(0.02 + i * 0.023, hz * 12 * (i + 1), 0.059, 0.1 * exp(-0.17 * i), side * 0.55, 0.18)
      noise(0.013 + i * 0.027, 0.049, 0.174 * exp(-0.17 * i), side * 0.43, 3640, 0.73, (t) =>
        shape(t, 0.001, 0.009),
      )
    }
    const p = (t, u) => 0.78 * sin(10 * u)
    noise(
      0.037,
      0.41,
      0.168,
      p,
      (t, u) => 2710 * exp(-u * 4.64) + 227,
      5,
      (t) => shape(t, 0.016, 0.124),
      2,
    )
    wide(
      0.068,
      0.829,
      0.14,
      (t) => 765 + 3760 * exp(-t / 0.078),
      1.12,
      (t) => shape(t, 0.019, 0.169),
    )
    ring(0.063, 905, 0.145, 0.076, 0.43)
  },
  { room: 0.29, size: 1.19, drive: 1.44 },
)

effect(
  'land',
  0.73,
  () => {
    punch(0, 83, 0.56, 0.07)
    noise(0.004, 0.134, 0.29, 0.11, 413, 0.78, (t) => shape(t, 0.002, 0.028), 2)
    noise(0.009, 0.174, 0.135, -0.14, 1540, 0.82, (t) => shape(t, 0.003, 0.041))
    ring(0.006, 491, 0.046, 0.119, 0.18)
    ring(0.025, 754, 0.039, 0.1, -0.14)
    ring(0.042, 439, 0.032, 0.124, 0.11)
    ring(0.096, 1190, 0.049, 0.074, 0.29)
    noise(0.079, 0.157, 0.125, 0.13, 3440, 0.55, (t) => shape(t, 0.012, 0.031))
    shatter(0.047, 0.25, 29, 1145, 0.075)
  },
  { drive: 1.76, room: 0.175, size: 0.57 },
)

effect(
  'splash',
  0.98,
  () => {
    punch(0.001, 112, 0.31, 0.043)
    noise(
      0,
      0.206,
      0.28,
      -0.14,
      (t) => 736 * exp(-t / 0.062) + 236,
      1.04,
      (t) => shape(t, 0.005, 0.051),
      2,
    )
    wide(
      0.009,
      0.497,
      0.148,
      (t) => 1030 + 2150 * exp(-t / 0.16),
      0.64,
      (t) => shape(t, 0.036, 0.108),
    )
    wide(
      0.014,
      0.671,
      0.107,
      (t) => 3570 + 2170 * exp(-t / 0.11),
      0.97,
      (t) => shape(t, 0.042, 0.133),
    )
    for (let i = 0; i < 164; i++) {
      let v = rand() ** 2,
        at = 0.004 + 0.622 * v
      let f = between(305, 1300) * (1 + 2.3 * rand())
      const pan = bi() * 0.83,
        tau = between(0.008, 0.024)
      const amp = between(0.016, 0.073) * exp(-v * 1.93)
      osc(
        at,
        tau * 4.5,
        amp,
        pan,
        (t, u) => f * (1 + 0.62 * smooth(3 * u)),
        (t) => shape(t, 0.002, tau),
      )
      noise(at, 0.029, amp * 1.09, pan, 2.12 * f, 1.12, (t) => shape(t, 0.001, 0.004))
    }
  },
  { drive: 1.91, room: 0.112, size: 0.81 },
)

effect(
  'dash',
  0.57,
  () => {
    zip(0, 0.382, 0.338, 1, 0.91)
    noise(
      0,
      0.33,
      0.156,
      0,
      (t) => 103 + 207 * exp(-t / 0.023),
      0.75,
      (t) => shape(t, 0.016, 0.062),
      2,
    )
    zip(0.038, 0.218, 0.195, 1, 1.81)
    wide(0.061, 0.351, 0.082, 3310, 0.72, (t) => shape(t, 0.064, 0.082))
  },
  { drive: 1.84, room: 0.127, size: 0.62 },
)

effect(
  'boom',
  3.04,
  () => {
    punch(0, hz, 0.72, 0.51)
    punch(0.015, hz * 2, 0.375, 0.188)
    osc(
      0.026,
      2.462,
      0.34,
      0,
      (t) => hz + 0.6 * decay(t, 0.43),
      (t) => shape(t, 0.045, 0.482),
      (t) => 1.91 * sin(t * TAU * 2 * hz) * decay(t, 0.148),
    )
    noise(0, 0.138, 0.292, 0, 2250, 0.56, (t) => shape(t, 0.002, 0.04))
    wide(
      0.02,
      0.93,
      0.23,
      (t) => 188 + 486 * exp(-t / 0.22),
      0.86,
      (t) => shape(t, 0.01, 0.151),
    )
    wide(0.066, 1.821, 0.134, 193, 0.67, (t) => shape(t, 0.031, 0.364), 2)
    wide(
      0.087,
      2.31,
      0.056,
      (t) => 1635 + 3840 * exp(-t / 0.42),
      0.84,
      (t) => shape(t, 0.118, 0.521),
    )
    for (const [i, k] of [2, 3, 4, 6.06, 9.16, 12, 16, 24.2, 39.1, 71.2].entries()) {
      const amp = 0.13 / (1 + 0.23 * i)
      const tau = 0.62 - i * 0.036
      mode(0.002 + i * 0.00086, hz * k, tau, amp, i > 1 ? bi() * 0.73 : 0, 0.076)
      mode(0.03 + i * 0.0012, hz * k + 0.81, tau * 0.97, amp * 0.51, i > 1 ? bi() * 0.7 : 0, 0.088, 0.043)
    }
    ring(0.007, 740, 0.223, 0.091, 0.03)
  },
  { drive: 1.33, room: 0.37, size: 1.71, hpf: 27 },
)

effect(
  'boss',
  1.85,
  () => {
    punch(0, 77, 0.48, 0.147)
    ring(0, 386, 0.077, 0.105, 0.19)
    noise(0, 0.24, 0.175, -0.21, 1410, 0.66, (t) => shape(t, 0.0013, 0.036))
    for (let i = 0; i < 10; i++) {
      const y = i / 10,
        t = 0.003 + 0.53 * (1 - (1 - y) ** 1.54),
        p = bi() * 0.72
      noise(t, 0.079, 0.139, p, 367 + 1170 * y, 0.98, (u) => shape(u, 0.003, 0.019))
      ring(t + 0.01, 244 + 512 * y, 0.038, 0.063, p)
    }
    for (let i = 1; i <= 19; i++) {
      const pm = rand() * TAU
      osc(
        0.026,
        1.72,
        0.243 / i ** 0.77,
        i < 4 ? 0 : bi() * 0.53,
        (t) => i * hz * (0.78 + 0.6 * smooth(t / 0.536) - 0.37 * smooth((t - 0.536) / 0.72)),
        (t, u) =>
          smooth(t / 0.23) * smooth((1 - u) * 1.62) * (0.88 + 0.12 * sin(TAU * (15.1 * t + 3 * t * t))),
        (t) => 0.49 * sin(t * 283) * decay(t, 0.83) + 0.14 * sin(63 * t + pm),
        pm,
      )
    }
    for (let i = 0; i < 3; i++) {
      const p = i - 1
      osc(
        0,
        1.174,
        0.038,
        p * 0.59,
        (t) => (211 + 2120 * smooth(t / 0.752)) * (0.945 + 0.055 * i),
        (t) => shape(t, 0.378, 0.662),
        (t) => 0.41 * sin(t * 153),
      )
    }
    wide(
      0.073,
      1.413,
      0.122,
      (t) => 205 + 1670 * smooth(t / 0.674),
      1.82,
      (t) => shape(t, 0.33, 0.49),
    )
    noise(
      0.198,
      1.164,
      0.179,
      0.04,
      (t) => 94 + 303 * smooth(t / 0.357),
      2,
      (t) => shape(t, 0.196, 0.57),
      2,
    )
    punch(0.539, hz, 0.56, 0.194)
    ring(0.541, 557, 0.203, 0.107)
    ring(0.552, 1097, 0.147, 0.066, 0.24)
    wide(0.549, 0.91, 0.113, 3310, 0.59, (t) => shape(t, 0.02, 0.155))
    shatter(0.54, 0.35, 28, 1504, 0.061)
  },
  { drive: 1.42, room: 0.366, size: 1.14 },
)

effect(
  'wind',
  3.5,
  () => {
    const gust = (t) =>
      smooth(t / 0.186) *
      (0.32 + 0.56 * bell(t - 0.51, 0.33) + 0.67 * bell(t - 2.58, 0.728) + 0.111 * sin(t * 4.4))
    wide(0, 3.5, 0.137, (t) => 148 + 63 * sin(3.5 * t), 0.74, gust, 2)
    wide(
      0,
      3.5,
      0.077,
      (t) => 356 + 132 * cos(3.11 * t),
      1.51,
      (t) => gust(t) * (0.75 - 0.24 * sin(6.3 * t)),
      2,
    )
    wide(
      0,
      3.5,
      0.027,
      (t) => 1022 + 433 * sin(1.92 * t),
      0.94,
      (t) => 0.55 * gust(t) + 0.45 * bell(t - 1.52, 0.89),
      2,
    )
    wide(0, 3.5, 0.021, 3770, 0.62, (t) => gust(t) * (0.76 + 0.23 * sin(14 * t)))
    noise(
      0,
      3.5,
      0.019,
      (t) => 0.55 * sin(t * 1.95),
      (t) => 524 + 39 * sin(t * 2.65),
      23,
      (t) => gust(t) * 0.56,
      2,
    )
    wide(0, 3.5, 0.038, 280, 0.82, (t) => 0.68 + 0.24 * sin(5 * t))
    for (let i = 0; i < 166; i++) {
      const at = rand() * 3.5
      const e = between(0.012, 0.11),
        p = bi() * 0.89
      noise(
        at,
        e,
        0.029 * gust(at),
        p,
        between(1780, 8810),
        1.61,
        (t, u) => sin(PI * u) ** 2 * (1 + 0.42 * sin(t * 802)),
      )
    }
    for (const [start, pan, len] of [
      [0.43, 1, 0.64],
      [1.006, -1, 1.04],
      [2.59, 1, 0.74],
    ]) {
      noise(
        start,
        len,
        0.024,
        (t, u) => pan * (u - 0.5) * 1.83,
        (t, u) => 681 + 2350 * (1 - u),
        1.8,
        (t, u) => sin(PI * u) ** 2 * (0.71 + 0.24 * sin(t * 34)),
        2,
      )
    }
  },
  { room: 0.08, size: 1, drive: 0.88, peak: -10, hpf: 62 },
)

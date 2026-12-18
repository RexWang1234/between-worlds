import type { Cue } from './combat.ts'
// All voices share one clock. The ambience is generated only after opting in.
function createSoundscape() {
  const ctx = new AudioContext()
  const master = ctx.createGain()
  master.gain.value = 0
  master.connect(ctx.destination)
  const mountain = ctx.createGain()
  const city = ctx.createGain()
  mountain.connect(master)
  city.connect(master)
  city.gain.value = 0

  const air = ctx.createBuffer(2, ctx.sampleRate * 5, ctx.sampleRate)
  for (let channel = 0; channel < air.numberOfChannels; channel++) {
    const data = air.getChannelData(channel)
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1
  }

  function noise(frequency: number, q: number) {
    const source = ctx.createBufferSource()
    source.buffer = air
    source.loop = true
    const filter = ctx.createBiquadFilter()
    filter.type = 'bandpass'
    filter.frequency.value = frequency
    filter.Q.value = q
    source.connect(filter)
    return { source, output: filter }
  }

  function breathe(target: AudioNode, volume: number, rate: number) {
    const gain = ctx.createGain()
    gain.gain.value = volume
    gain.connect(target)
    const lfo = ctx.createOscillator()
    lfo.frequency.value = rate
    const depth = ctx.createGain()
    depth.gain.value = volume * 0.29
    lfo.connect(depth).connect(gain.gain)
    lfo.start()
    return gain
  }

  function bed(target: AudioNode, hz: number, level: number, drift: number) {
    const { source, output } = noise(hz, 0.86)
    source.playbackRate.value = 0.8 + drift
    output.connect(breathe(target, level, drift))
    source.start(0, Math.random() * air.duration)
  }

  // Gorge wind, soft spray, distant traffic, then the brighter hiss of rain.
  bed(mountain, 270, 0.135, 0.109)
  bed(mountain, 1480, 0.047, 0.053)
  bed(city, 170, 0.18, 0.079)
  bed(city, 3180, 0.039, 0.035)
  for (const hz of [110, 110.45, 164.81]) {
    const hum = ctx.createOscillator()
    hum.frequency.value = hz
    hum.connect(breathe(city, 0.009, hz / 1800))
    hum.start()
  }

  function pulse(
    target: AudioNode,
    hz: number,
    endHz: number,
    peak: number,
    duration: number,
    delay = 0,
    attack = 0.006,
    noisy = false,
  ) {
    const t = ctx.currentTime + delay
    const env = ctx.createGain()
    env.gain.setValueAtTime(0, t)
    env.gain.linearRampToValueAtTime(peak, t + attack)
    env.gain.exponentialRampToValueAtTime(0.00001, t + duration)
    env.connect(target)
    if (noisy) {
      const { source, output } = noise(hz, 0.8)
      output.frequency.setValueAtTime(hz, t)
      output.frequency.exponentialRampToValueAtTime(endHz, t + duration)
      output.connect(env)
      source.start(t, Math.random() * air.duration)
      source.stop(t + duration)
    } else {
      const tone = ctx.createOscillator()
      tone.frequency.setValueAtTime(hz, t)
      tone.frequency.exponentialRampToValueAtTime(endHz, t + duration)
      tone.connect(env)
      tone.start(t)
      tone.stop(t + duration)
    }
  }

  let lastMix = -1
  function mix(value: number) {
    if (value === lastMix) return
    lastMix = value
    const angle = (value * Math.PI) / 2
    mountain.gain.setTargetAtTime(Math.cos(angle), ctx.currentTime, 0.035)
    city.gain.setTargetAtTime(Math.sin(angle), ctx.currentTime, 0.035)
  }

  function step(speed: number) {
    const impact = Math.min(1.4, 0.5 + speed * 0.2)
    const pitch = 0.93 + Math.random() * 0.14
    pulse(master, 590, 140, 0.41 * impact, 0.14, 0, 0.007, true)
    pulse(mountain, 149 * pitch, 94, 0.064, 0.17)
    pulse(mountain, 304 * pitch, 278, 0.018, 0.095, 0.014)
    pulse(city, 204 * pitch, 159, 0.05, 0.19)
    pulse(city, 928 * pitch, 870, 0.014, 0.21, 0.012)
    pulse(city, 2600, 970, 0.13, 0.13, 0.024, 0.009, true)
  }

  function shift(future: boolean) {
    const [start, end] = future ? [210, 2150] : [2150, 210]
    pulse(master, start, end, 0.33, 0.54, 0, 0.14, true)
    pulse(master, 172, 69, 0.07, 0.55, 0.12, 0.022)
    pulse(master, future ? 660 : 440, future ? 880 : 330, 0.027, 1.24, 0.16, 0.06)
  }

  function accent() {
    const pitch = 1750 + Math.random() * 550
    pulse(mountain, pitch, pitch * 1.35, 0.008, 0.27, 0, 0.054)
    pulse(mountain, pitch * 1.2, pitch * 0.87, 0.006, 0.3, 0.18, 0.044)
    pulse(city, 1860, 2280, 0.007, 0.15)
    pulse(city, 1400, 1760, 0.006, 0.13, 0.26)
  }

  function combat(cue: Cue, future: boolean) {
    if (cue === 'finale') {
      pulse(master, 124, 32, 0.19, 0.7, 0, 0.006)
      pulse(master, 4200, 135, 0.33, 0.46, 0.045, 0.014, true)
      for (const [i, hz] of (future ? [330, 494, 740] : [294, 440, 587]).entries())
        pulse(master, hz * 1.01, hz, 0.048, 1.02, i * 0.065 + 0.09, 0.012)
    } else if (cue === 'charge') {
      pulse(master, future ? 195 : 520, future ? 1430 : 2200, future ? 0.034 : 0.12, 0.145, 0, 0.07, !future)
    } else if (cue === 'spin') {
      pulse(master, 160, 54, 0.1, 0.16, 0, 0.004)
      pulse(master, 460, 3400, 0.21, 0.21, 0, 0.013, true)
      pulse(master, future ? 1050 : 1720, future ? 180 : 1380, 0.036, 0.29, 0.029, 0.006)
    } else if (cue === 'drop') {
      pulse(master, future ? 1590 : 2700, 115, future ? 0.073 : 0.23, 0.145, 0, 0.002, !future)
      pulse(master, 155, 40, 0.19, 0.42, 0.056, 0.004)
      pulse(master, 3500, 230, 0.36, 0.21, 0.049, 0.003, true)
      pulse(master, future ? 440 : 980, future ? 85 : 710, 0.04, 0.34, 0.085, 0.005)
    } else if (cue === 'pierce') {
      pulse(master, 245, 49, 0.14, 0.27, 0, 0.002)
      pulse(master, 5100, 620, 0.3, 0.145, 0, 0.002, true)
      pulse(master, future ? 2360 : 1560, future ? 135 : 1110, 0.053, 0.34, 0.011, 0.002)
    } else if (cue === 'shot') {
      pulse(master, 218, 57, 0.115, 0.115, 0, 0.002)
      pulse(master, 4900, 570, 0.29, 0.076, 0, 0.002, true)
      pulse(master, 1580, 310, 0.049, 0.137, 0.007, 0.003)
    } else if (cue === 'slash' || cue === 'dash') {
      const slash = cue === 'slash'
      pulse(
        master,
        slash ? 3500 : 800,
        slash ? 340 : 120,
        0.34,
        slash ? 0.25 : 0.34,
        slash ? 0.065 : 0,
        0.066,
        true,
      )
      if (slash) pulse(master, future ? 1480 : 980, future ? 280 : 750, 0.025, 0.23, 0.091, 0.023)
    } else if (cue === 'hit' || cue === 'hurt') {
      pulse(master, 190, 48, 0.15, 0.21)
      pulse(master, 4200, 200, 0.57, 0.19, 0, 0.004, true)
      if (cue === 'hit') pulse(master, future ? 2100 : 1480, future ? 910 : 1340, 0.052, 0.42)
    } else if (cue === 'windup') {
      pulse(master, 185, 507, 0.05, 0.67, 0, 0.24)
    } else {
      const notes = {
        relay: [740, 1108],
        level: [440, 660, 880],
        win: [440, 660, 880, 1108, 1320],
        loss: [294, 220, 147],
        evade: [880, 1320],
      }
      notes[cue].forEach((hz, i) => pulse(master, hz, hz, 0.04, 0.62, i * 0.095, 0.018))
    }
  }

  function signal(bell: boolean) {
    if (bell) {
      for (const ratio of [1, 2.015, 2.97, 4.16]) {
        const pitch = 196 * ratio
        pulse(master, pitch, pitch * 0.998, 0.11 / ratio, 3.2 / Math.sqrt(ratio), 0, 0.009)
      }
    }
    for (const [i, at] of [0, 0.22, 0.58].entries()) {
      const length = i === 2 ? 0.82 : 0.16,
        hz = i === 2 ? 440 : 587
      const delay = at + (bell ? 0.92 : 0)
      pulse(master, 1200, 320, 0.23, 0.11, delay, 0.004, true)
      pulse(master, hz, hz * 0.997, 0.056, length, delay, 0.004)
    }
  }
  function link(count: number, future: boolean) {
    const notes = [392, 440, 523.25, 587.33, 659.25, 784, 880, 1046.5, 1174.66, 1318.51]
    const f = notes[Math.min(count - 2, notes.length - 1)]
    if (!f) return
    pulse(master, future ? f * 1.45 : f * 1.015, f, 0.038, 0.31, 0, 0.01)
    pulse(master, f * 2.01, f * 2, 0.011, 0.19, 0, 0.003)
    if (!(count % 4)) pulse(master, f * 1.5, f * 1.5, 0.028, 0.49, 0.08, 0.012)
  }
  return { ctx, master, mix, step, shift, accent, combat, signal, link }
}

export class BridgeAudio {
  private scene: ReturnType<typeof createSoundscape> | undefined
  private enabled = false
  private suspendTimer = 0
  private untilAccent = 3

  async setEnabled(enabled: boolean): Promise<void> {
    if (!enabled && !this.scene) return
    const { ctx, master } = (this.scene ??= createSoundscape())
    window.clearTimeout(this.suspendTimer)
    this.enabled = enabled
    master.gain.setTargetAtTime(enabled ? 1 : 0, ctx.currentTime, enabled ? 0.16 : 0.025)
    if (enabled) {
      await ctx.resume()
    } else {
      this.suspendTimer = window.setTimeout(() => void ctx.suspend(), 220)
    }
  }

  update(futureMix: number, speed: number, dt: number, struck: boolean): void {
    if (!this.enabled || !this.scene || this.scene.ctx.state !== 'running') return
    this.scene.mix(futureMix)
    if (struck) this.scene.step(speed)
    this.untilAccent -= dt
    if (this.untilAccent <= 0) {
      this.scene.accent()
      this.untilAccent = 5 + Math.random() * 8
    }
  }

  shift(toFuture: boolean): void {
    if (this.enabled) this.scene?.shift(toFuture)
  }

  combat(cue: Cue, future: boolean) {
    if (this.enabled) this.scene?.combat(cue, future)
  }

  link(count: number, future: boolean) {
    if (this.enabled) this.scene?.link(count, future)
  }

  signal(bell: boolean) {
    if (this.enabled) this.scene?.signal(bell)
  }

  dispose(): void {
    window.clearTimeout(this.suspendTimer)
    this.enabled = false
    void this.scene?.ctx.close()
    this.scene = undefined
  }
}

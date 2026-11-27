import { add, value } from './score.ts'
import type { Beat, Score } from './score.ts'
import type { Excerpt, Mapping } from './melody.ts'

export function tempoClock(score: Score) {
  const points = [{ at: 0, bpm: 120, seconds: 0 }]
  for (const tempo of [...score.tempos].sort((a, b) => value(a.at) - value(b.at))) {
    const at = value(tempo.at)
    const previous = points[points.length - 1]
    const seconds = previous.seconds + (at - previous.at) * 60 / previous.bpm
    points.push({ at, bpm: tempo.bpm, seconds })
  }
  return (beat: Beat) => {
    const at = value(beat)
    let low = 0
    let high = points.length
    while (low + 1 < high) {
      const middle = (low + high) >>> 1
      if (points[middle].at <= at) low = middle
      else high = middle
    }
    const point = points[low]
    return point.seconds + (at - point.at) * 60 / point.bpm
  }
}

export function playbackPlan(score: Score, excerpt: Excerpt, notes: Mapping[], adapted: boolean) {
  const time = tempoClock(score)
  const origin = time(excerpt.start)
  const duration = Math.min(30, time(excerpt.end) - origin)
  return {
    duration,
    events: notes.filter(note => !adapted || note.status === 'playable').map(({ note, pitch }) => ({
      start: time(note.start) - origin, duration: time(add(note.start, note.duration)) - time(note.start),
      pitch: adapted ? pitch : note.pitch,
    })).filter(event => event.start < duration),
  }
}

let context: AudioContext | undefined
let active: GainNode | undefined
let timer: ReturnType<typeof setTimeout> | undefined

export function stopPlayback() {
  if (active) {
    active.disconnect()
    active = undefined
  }
  clearTimeout(timer)
}

export async function play(plan: ReturnType<typeof playbackPlan>, ended: () => void) {
  stopPlayback()
  context ??= new AudioContext()
  const audio = context
  const volume = audio.createGain()
  volume.gain.value = 0.36
  active = volume
  volume.connect(audio.destination)
  try { await audio.resume() } catch { if (active === volume) stopPlayback(); throw Error('Audio playback is unavailable in this browser.') }
  if (active !== volume) return
  const base = audio.currentTime + 0.045
  for (const event of plan.events.slice(0, 1200)) {
    const start = base + event.start
    const duration = Math.min(Math.max(0.06, event.duration), plan.duration - event.start + 0.1)
    const frequency = 440 * 2 ** ((event.pitch - 69) / 12)
    const pluck = audio.createOscillator()
    const envelope = audio.createGain()
    pluck.type = 'triangle'
    pluck.frequency.value = frequency
    envelope.gain.setValueAtTime(0.0001, start)
    envelope.gain.exponentialRampToValueAtTime(0.55, start + 0.008)
    envelope.gain.exponentialRampToValueAtTime(0.0001, start + duration + 0.06)
    pluck.connect(envelope).connect(volume)
    pluck.start(start)
    pluck.stop(start + duration + 0.07)
  }
  timer = setTimeout(() => { stopPlayback(); ended() }, (plan.duration + 0.23) * 1000)
}

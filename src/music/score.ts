export type Beat = [number, number]

function gcd(a: number, b: number) {
  while (b) [a, b] = [b, a % b]
  return a
}
export function beat(n: number, d = 1): Beat {
  if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d) || d <= 0) throw Error('The score exceeds the supported timing precision.')
  const factor = gcd(Math.abs(n), d)
  return [n / factor, d / factor]
}
export const value = ([n, d]: Beat) => n / d
export function add([an, ad]: Beat, [bn, bd]: Beat) {
  const common = gcd(ad, bd)
  return beat(an * (bd / common) + bn * (ad / common), ad * (bd / common))
}
export const subtract = (a: Beat, b: Beat) => add(a, [-b[0], b[1]])
export const compare = (a: Beat, b: Beat) => value(a) - value(b)
export const zero: Beat = [0, 1]

export interface Note {
  id: string
  start: Beat
  duration: Beat
  pitch: number
  measure?: string
  position?: Beat
}
export interface Rest { start: Beat; duration: Beat }
export interface Part { id: string; label: string; percussion?: boolean; notes: Note[]; rests: Rest[] }
export interface Tempo { at: Beat; bpm: number }
export interface Meter { at: Beat; beats: number; unit: number }
export interface Measure { label: string; at: Beat }
export interface Score {
  title: string
  source: { name: string; url?: string }
  parts: Part[]
  tempos: Tempo[]
  meters: Meter[]
  measures: Measure[]
  end: Beat
  warnings: string[]
}

function isBeat(input: unknown, positive = false): input is Beat {
  return Array.isArray(input) && input.length === 2 && Number.isSafeInteger(input[0]) &&
    Number.isSafeInteger(input[1]) && input[1] > 0 && input[0] >= Number(positive) &&
    input[0] / input[1] <= 100_000
}
const isText = (input: unknown) => typeof input === 'string' && input.trim().length > 0

export function validateScore(input: unknown): Score {
  const score = input as Score
  if (!score || !isText(score.title) || !isText(score.source?.name) || !isBeat(score.end, true) ||
    !Array.isArray(score.parts) || !score.parts.length || !Array.isArray(score.tempos) ||
    !Array.isArray(score.meters) || !Array.isArray(score.measures) || !Array.isArray(score.warnings)) {
    throw Error('This score has invalid or missing melody data.')
  }
  const partIds = new Set<string>()
  const noteIds = new Set<string>()
  const validEvent = (event: Rest) => event && isBeat(event.start) && isBeat(event.duration, true) &&
    value(event.start) + value(event.duration) <= value(score.end) + 1e-9
  for (const part of score.parts) {
    if (!part || !isText(part.id) || partIds.has(part.id) || !isText(part.label) ||
      (part.percussion !== undefined && typeof part.percussion !== 'boolean') ||
      !Array.isArray(part.notes) || !Array.isArray(part.rests) || !part.rests.every(validEvent)) {
      throw Error('This score has invalid part or rest data.')
    }
    partIds.add(part.id)
    for (const note of part.notes) {
      if (!validEvent(note) || !isText(note.id) || noteIds.has(note.id) || !Number.isInteger(note.pitch) ||
        note.pitch < 0 || note.pitch > 127 || (note.measure !== undefined && !isText(note.measure)) ||
        (note.position !== undefined && !isBeat(note.position))) throw Error('This score has invalid note data.')
      noteIds.add(note.id)
    }
  }
  if (!noteIds.size || noteIds.size > 50_000) throw Error('The score must contain between 1 and 50,000 pitched notes.')
  if (!score.tempos.every(tempo => tempo && isBeat(tempo.at) && Number.isFinite(tempo.bpm) && tempo.bpm > 0) ||
    !score.meters.every(meter => meter && isBeat(meter.at) && Number.isSafeInteger(meter.beats) && meter.beats > 0 &&
      Number.isSafeInteger(meter.unit) && meter.unit > 0) ||
    !score.measures.every((measure, i) => measure && isText(measure.label) && isBeat(measure.at) &&
      compare(measure.at, score.end) < 0 && (!i || compare(measure.at, score.measures[i - 1].at) > 0)) ||
    !score.warnings.every(isText)) throw Error('This score has invalid timing data.')
  return score
}

export function measureAt(score: Score, at: Beat) {
  let low = 0
  let high = score.measures.length
  while (low < high) {
    const middle = (low + high) >>> 1
    if (compare(score.measures[middle].at, at) <= 0) low = middle + 1
    else high = middle
  }
  return score.measures[low - 1]
}

import type { Beat, Note, Part, Score } from './score.ts'
import { add, compare, measureAt, subtract, value } from './score.ts'
import type { HarpProfile } from '../harp/profile.ts'

export type Harmony = 'highest' | 'lowest'
export type Override = number | 'rest'
export type Mapping = {
  note: Note
  pitch: number
  string?: number
  status: 'playable' | 'chromatic' | 'register' | 'rest'
  edited: boolean
  octaveJump: boolean
}
export interface Excerpt { start: Beat; end: Beat }

export function selectNotes(part: Part, excerpt: Excerpt) {
  return part.notes.filter(note => compare(note.start, excerpt.start) >= 0 && compare(note.start, excerpt.end) < 0)
    .map(note => compare(add(note.start, note.duration), excerpt.end) <= 0 ? note :
      { ...note, duration: subtract(excerpt.end, note.start) })
    .sort((a, b) => compare(a.start, b.start) || b.pitch - a.pitch)
}

export function chooseMelody(notes: Note[], choice?: Harmony) {
  if (!notes.length) return { conflicts: 0, notes }
  const groups: Note[][] = []
  for (const note of notes) {
    const last = groups.at(-1)
    if (last && compare(last[0].start, note.start) === 0) last.push(note)
    else groups.push([note])
  }
  let end = notes[0].start
  let conflicts = 0
  for (const group of groups) {
    if (group.length > 1 || compare(group[0].start, end) < 0) conflicts++
    for (const note of group) {
      const finish = add(note.start, note.duration)
      if (compare(finish, end) > 0) end = finish
    }
  }
  if (!choice || !conflicts) return { conflicts, notes }
  return {
    conflicts,
    notes: groups.map((group, i) => {
      const note = choice === 'highest' ? group[0] : group[group.length - 1]
      const next = groups[i + 1]?.[0].start
      return next && compare(add(note.start, note.duration), next) > 0
        ? { ...note, duration: subtract(next, note.start) } : note
    }),
  }
}

export function rankShifts(notes: Note[], profile: HarpProfile) {
  const pitches = new Map<number, { count: number; duration: number }>()
  for (const note of notes) {
    const totals = pitches.get(note.pitch) ?? { count: 0, duration: 0 }
    totals.count++
    totals.duration += value(note.duration)
    pitches.set(note.pitch, totals)
  }
  const fits = new Map<number, { shift: number; count: number; duration: number }>([[0, { shift: 0, count: 0, duration: 0 }]])
  for (const [pitch, stats] of pitches) for (const string of profile.pitches) {
    const shift = string - pitch
    const candidate = fits.get(shift) ?? { shift, count: 0, duration: 0 }
    candidate.count += stats.count
    candidate.duration += stats.duration
    fits.set(shift, candidate)
  }
  return [...fits.values()].sort((a, b) => b.count - a.count || b.duration - a.duration ||
    Math.abs(a.shift) - Math.abs(b.shift) || a.shift - b.shift)
}

const pitchClass = (pitch: number) => ((pitch % 12) + 12) % 12

export function mapNotes(notes: Note[], profile: HarpProfile, shift: number, overrides: Record<string, Override>): Mapping[] {
  return notes.map(note => {
    const target = note.pitch + shift
    const override = overrides[note.id]
    const pitch = typeof override === 'number' ? override : target
    const string = profile.pitches.indexOf(pitch)
    const status = override === 'rest' ? 'rest' : string >= 0 ? 'playable' :
      profile.pitches.some(candidate => pitchClass(candidate) === pitchClass(pitch)) ? 'register' : 'chromatic'
    return { note, pitch, string: status === 'playable' ? string : undefined, status, edited: override !== undefined,
      octaveJump: typeof override === 'number' && override !== target && pitchClass(override) === pitchClass(target) }
  })
}

const noteNames = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'A♯', 'B']
export const pitchLabel = (pitch: number) => noteNames[pitchClass(pitch)] + (Math.floor(pitch / 12) - 1)
export const shiftLabel = (shift: number) => shift === 0 ? 'Original pitch' : (shift > 0 ? '+' : '') + shift + ' semitones'
export const diagnostic = (score: Score, note: Note) => {
  const measure = note.measure ?? measureAt(score, note.start)?.label
  return measure ? 'Measure ' + measure : 'Beat ' + (Math.round(value(note.start) * 100) / 100 + 1)
}

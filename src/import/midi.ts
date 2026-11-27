import * as midiLibrary from '@tonejs/midi'
import { beat, measureAt, validateScore } from '../music/score.ts'
import type { Part, Score } from '../music/score.ts'

// The browser bundle and Node's CommonJS interop expose the same constructor.
const Midi = midiLibrary.Midi ?? (midiLibrary as unknown as { default: typeof midiLibrary }).default.Midi

export function parseMidi(bytes: Uint8Array, fallback: string): Score {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  if (bytes.length < 14 || view.getUint32(0) !== 0x4d546864 || view.getUint32(4) !== 6) throw Error('This file has an invalid MIDI header.')
  const format = view.getUint16(8)
  const tracks = view.getUint16(10)
  const ppq = view.getUint16(12)
  if (format > 1) throw Error('Only MIDI formats 0 and 1 are supported.')
  if (!ppq || ppq & 0x8000) throw Error('This MIDI uses unsupported SMPTE or missing PPQ timing.')
  if (!tracks || (format === 0 && tracks !== 1) || tracks > 256) throw Error('This MIDI has an invalid or unsupported number of tracks.')
  let cursor = 14
  for (let track = 0; track < tracks; track++) {
    if (cursor + 8 > bytes.length || view.getUint32(cursor) !== 0x4d54726b) throw Error('This MIDI contains a missing or invalid track.')
    cursor += 8 + view.getUint32(cursor + 4)
    if (cursor > bytes.length) throw Error('A MIDI track ends before its declared length. Try exporting the file again.')
  }
  let file: InstanceType<typeof Midi>
  try { file = new Midi(bytes) } catch { throw Error('This MIDI could not be read. Try exporting it again.') }
  let endTicks = 0
  const parts: Part[] = file.tracks.flatMap((track, index) => {
    const notes = track.notes.filter(note => note.durationTicks > 0).map((note, noteIndex) => {
      endTicks = Math.max(endTicks, note.ticks + note.durationTicks)
      return { id: 'm' + index + '-' + noteIndex, start: beat(note.ticks, ppq), duration: beat(note.durationTicks, ppq), pitch: note.midi }
    })
    if (!notes.length) return []
    endTicks = Math.max(endTicks, track.endOfTrackTicks ?? 0)
    return [{
      id: 'midi-' + index, label: (track.name || track.instrument.name || 'Track ' + (index + 1)) + ' · Channel ' + (track.channel + 1),
      percussion: track.channel === 9, notes, rests: [],
    }]
  })
  if (!parts.some(part => !part.percussion)) throw Error('No pitched MIDI melody was found. Channel 10 is reserved for percussion.')
  if (endTicks / ppq > 100_000) throw Error('This MIDI is too long. Export a shorter excerpt.')
  const signatures = new Map([[0, { ticks: 0, timeSignature: [4, 4] }]])
  for (const meter of file.header.timeSignatures) signatures.set(meter.ticks, meter)
  const meters = [...signatures.values()].sort((a, b) => a.ticks - b.ticks)
  const score: Score = {
    title: file.name || fallback, source: { name: 'MIDI import' }, parts,
    tempos: file.header.tempos.map(tempo => ({ at: beat(tempo.ticks, ppq), bpm: tempo.bpm })),
    meters: meters.map(meter => ({ at: beat(meter.ticks, ppq), beats: meter.timeSignature[0], unit: meter.timeSignature[1] })),
    measures: [], end: beat(endTicks, ppq),
    warnings: parts.some(part => part.percussion) ? ['MIDI channel 10 percussion is excluded from melody choices.'] : [],
  }
  for (const [i, meter] of meters.entries()) {
    const [beats, unit] = meter.timeSignature
    const limit = Math.min(endTicks, meters[i + 1]?.ticks ?? endTicks)
    if (beats < 1 || unit < 1 || unit > 128) throw Error('This MIDI contains an unsupported time signature.')
    const step = ppq * beats * 4
    for (let at = meter.ticks * unit; at < limit * unit; at += step) {
      if (score.measures.length >= 100_000) throw Error('This MIDI has too many measures. Export a shorter excerpt.')
      score.measures.push({ label: String(score.measures.length + 1), at: beat(at, ppq * unit) })
    }
  }
  for (const part of parts) for (const note of part.notes) note.measure = measureAt(score, note.start)?.label
  return validateScore(score)
}

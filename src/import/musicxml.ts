import { add, beat, compare, subtract, validateScore, value, zero } from '../music/score.ts'
import type { Beat, Meter, Note, Part, Score, Tempo } from '../music/score.ts'

const children = (element: Element | undefined) => Array.from(element?.childNodes ?? [])
  .filter((node): node is Element => node.nodeType === 1)
const child = (element: Element | undefined, name: string) => children(element).find(node => node.localName === name)
const content = (element: Element | undefined, name: string) => child(element, name)?.textContent?.trim() || ''
const integer = (element: Element | undefined, name: string, fallback = 0) => {
  const text = content(element, name)
  const number = text ? Number(text) : fallback
  if (!Number.isSafeInteger(number)) throw Error('This MusicXML file contains invalid measure timing.')
  return number
}
const max = (a: Beat, b: Beat) => compare(a, b) >= 0 ? a : b
const steps: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 }

export function readXml(text: string) {
  // Accept the ordinary external MusicXML declaration without resolving its DTD.
  const safe = text.replace(/<!DOCTYPE\s+[^<>\[\]]+>/gi, '')
  if (/<!\s*(DOCTYPE|ENTITY)\b/i.test(safe)) throw Error('XML with custom entities or DTD subsets is unsupported.')
  try {
    const root = new DOMParser().parseFromString(safe, 'application/xml').documentElement
    if (!root || root.localName === 'parsererror' || root.getElementsByTagName('parsererror').length) throw Error()
    return root
  } catch { throw Error('The file contains invalid XML. Try exporting the score again.') }
}

export function parseMusicXml(text: string, filename: string): Score {
  const root = readXml(text)
  if (root.localName !== 'score-partwise') throw Error('Choose a partwise MusicXML score exported from your notation app.')
  const warnings = new Set<string>()
  const labels = new Map(children(child(root, 'part-list')).map(el => [el.getAttribute('id'), content(el, 'part-name')]))
  const score: Score = {
    title: content(child(root, 'work'), 'work-title') || content(root, 'movement-title') || filename,
    source: { name: 'MusicXML import' }, parts: [], tempos: [], meters: [], measures: [], warnings: [], end: zero,
  }
  let nextId = 0
  const parts = children(root).filter(el => el.localName === 'part')
  for (const [partIndex, part] of parts.entries()) {
    const voices = new Map<string, Part>()
    const openTies = new Map<string, Note>()
    const transpositions = new Map<string, number>()
    let divisions = 1
    let start = zero
    let meter: Meter = { at: zero, beats: 4, unit: 4 }
    const measures = children(part).filter(el => el.localName === 'measure')
    for (const [measureIndex, measure] of measures.entries()) {
      const label = measure.getAttribute('number') || String(measureIndex + 1)
      if (partIndex === 0 && (!score.measures.length || compare(start, score.measures[score.measures.length - 1].at) > 0)) score.measures.push({ label, at: start })
      let cursor = zero
      let extent = zero
      let previousStart = zero
      for (const item of children(measure)) {
        const name = item.localName
        if (name === 'attributes') {
          divisions = integer(item, 'divisions', divisions)
          if (divisions <= 0) throw Error('MusicXML divisions must be positive.')
          const time = child(item, 'time')
          const beats = content(time, 'beats').split('+').map(Number)
          const unit = integer(time, 'beat-type')
          if (time && beats.every(n => Number.isSafeInteger(n) && n > 0) && unit > 0) {
            meter = { at: add(start, cursor), beats: beats.reduce((a, b) => a + b), unit }
            if (partIndex === 0) score.meters.push(meter)
          } else if (time) warnings.add('A nonstandard time signature was kept in written order.')
          for (const transpose of children(item).filter(el => el.localName === 'transpose')) {
            if (!content(transpose, 'chromatic')) warnings.add('A transposition without a chromatic offset was read as written.')
            transpositions.set(transpose.getAttribute('number') || '*',
              integer(transpose, 'chromatic') + integer(transpose, 'octave-change') * 12)
            if (child(transpose, 'double')) warnings.add('An octave doubling instruction was omitted.')
          }
          continue
        }
        if (name === 'barline' && (child(item, 'repeat') || child(item, 'ending'))) {
          warnings.add('Repeats and alternate endings are shown once in written order.')
        }
        if (name === 'sound' || name === 'direction') {
          const sound = name === 'sound' ? item : child(item, 'sound')
          const direction = child(item, 'direction-type')
          if (child(direction, 'segno') || child(direction, 'coda') ||
            ['dacapo', 'dalsegno', 'tocoda', 'fine', 'segno', 'coda', 'forward-repeat'].some(attr => sound?.hasAttribute(attr))) {
            warnings.add('Navigation marks are omitted. The excerpt plays in written order.')
          }
          const metronome = child(direction, 'metronome')
          const unitValue: Record<string, number> = { whole: 4, half: 2, quarter: 1, eighth: 0.5, '16th': 0.25, '32nd': 0.125 }
          const dots = children(metronome).filter(el => el.localName === 'beat-unit-dot').length
          const bpm = Number(sound?.getAttribute('tempo')) || Number(content(metronome, 'per-minute')) *
            (unitValue[content(metronome, 'beat-unit')] ?? 0) * (2 - 2 ** -dots)
          const offset = child(sound, 'offset') ? integer(sound, 'offset') :
            child(item, 'offset')?.getAttribute('sound') === 'yes' ? integer(item, 'offset') : 0
          const at = add(add(start, cursor), beat(offset, divisions))
          if (Number.isFinite(bpm) && bpm > 0 && compare(at, zero) >= 0) score.tempos.push({ at, bpm })
        }
        if (name !== 'note' && name !== 'backup' && name !== 'forward') continue
        const duration = beat(integer(item, 'duration'), divisions)
        if (compare(duration, zero) < 0) throw Error('MusicXML contains a negative event duration.')
        if (name !== 'note') {
          cursor = name === 'backup' ? subtract(cursor, duration) : add(cursor, duration)
          if (compare(cursor, zero) < 0) throw Error('A MusicXML voice starts before its measure.')
          extent = max(extent, cursor)
          continue
        }
        if (child(item, 'grace') || !value(duration)) {
          warnings.add('Grace notes and notes without a duration were omitted.')
          continue
        }
        const chord = !!child(item, 'chord')
        if (!chord) previousStart = cursor
        const position = chord ? previousStart : cursor
        if (!chord) cursor = add(cursor, duration)
        extent = max(extent, add(position, duration))
        const voice = content(item, 'voice') || '1'
        const staff = content(item, 'staff') || '1'
        const key = staff + ':' + voice
        const track = voices.get(key) ?? {
          id: 'xml-' + partIndex + '-' + key,
          label: (labels.get(part.getAttribute('id')) || 'Part ' + (partIndex + 1)) + ' · Staff ' + staff + ' · Voice ' + voice,
          notes: [], rests: [],
        }
        voices.set(key, track)
        const at = add(start, position)
        if (child(item, 'rest')) {
          track.rests.push({ start: at, duration })
          continue
        }
        const pitch = child(item, 'pitch')
        if (!pitch) {
          warnings.add('Unpitched or percussion notes were omitted.')
          continue
        }
        const alter = Number(content(pitch, 'alter') || 0)
        if (!Number.isInteger(alter)) {
          warnings.add('Microtonal notes were omitted. Their timing was preserved.')
          continue
        }
        const midi = 12 * (integer(pitch, 'octave') + 1) + steps[content(pitch, 'step')] + alter +
          (transpositions.get(staff) ?? transpositions.get('*') ?? 0)
        if (!Number.isInteger(midi) || midi < 0 || midi > 127) {
          warnings.add('Pitches outside the MIDI range were omitted.')
          continue
        }
        const types = [...children(item), ...children(child(item, 'notations'))]
          .filter(el => el.localName === 'tie' || el.localName === 'tied').map(el => el.getAttribute('type'))
        const tieKey = key + ':' + midi
        const last = types.includes('stop') ? openTies.get(tieKey) : undefined
        let note: Note
        if (last && compare(add(last.start, last.duration), at) === 0) {
          last.duration = add(last.duration, duration)
          note = last
        } else {
          if (types.includes('stop')) warnings.add('A tie without a contiguous starting note was treated as a new pluck.')
          note = { id: 'x' + ++nextId, start: at, duration, pitch: midi, measure: label, position }
          track.notes.push(note)
          if (nextId > 50_000) throw Error('This score has more than 50,000 notes. Export a shorter excerpt.')
        }
        if (types.includes('start') || types.includes('continue')) openTies.set(tieKey, note)
        else openTies.delete(tieKey)
      }
      // The actual duration preserves pickups. An empty measure uses its written meter.
      start = add(start, value(extent) ? extent : beat(meter.beats * 4, meter.unit))
    }
    score.end = max(score.end, start)
    score.parts.push(...[...voices.values()].filter(voice => voice.notes.length))
  }
  if (!score.parts.length) throw Error('No pitched melody was found in this MusicXML file.')
  score.tempos.sort((a: Tempo, b: Tempo) => compare(a.at, b.at))
  score.warnings = [...warnings]
  return validateScore(score)
}

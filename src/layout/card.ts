import { bounds, letter, stringY } from '../harp/profile.ts'
import type { HarpProfile, Point } from '../harp/profile.ts'
import type { Excerpt, Mapping } from '../music/melody.ts'
import { add, compare, measureAt, subtract, value } from '../music/score.ts'
import type { Beat, Score } from '../music/score.ts'

export type Shape =
  | { kind: 'line'; a: Point; b: Point; ink: string; width: number; guide?: boolean; dashed?: boolean }
  | { kind: 'polygon'; points: Point[]; ink: string; width: number }
  | { kind: 'dot'; at: Point; radius: number; ink: string; id?: string }
  | { kind: 'text'; at: Point; text: string; size: number; ink: string; bold?: boolean }

export interface Card {
  shapes: Shape[]
  width: number
  height: number
  index: number
  total: number
  title: string
  from: string
  through: string
  calibration: boolean
}

const ink = '#251c30'
const quiet = '#51475a'
const guide = '#dfd7e5'
const line = (a: Point, b: Point, color = ink, width = 0.42, isGuide = false): Shape =>
  ({ kind: 'line', a, b, ink: color, width, guide: isGuide })
const dot = (at: Point, radius: number, id?: string): Shape => ({ kind: 'dot', at, radius, ink, id })
const text = (x: number, y: number, label: string, size = 2.8, bold = false): Shape =>
  ({ kind: 'text', at: { x, y }, text: label, size, ink: bold ? ink : quiet, bold })
const short = (label: string, length = 53) => label.length <= length ? label : label.slice(0, length - 1) + '…'
const durationLabel = (duration: Beat) => duration[1] === 1 ? String(duration[0]) : duration.join('/')

function base(profile: HarpProfile) {
  const { width, height } = bounds(profile)
  const x = (letter.width - width) / 2
  const y = (letter.height - height) / 2
  const place = (p: Point) => ({ x: x + p.x, y: y + p.y })
  const shapes: Shape[] = [
    { kind: 'polygon', points: profile.outline.map(place), ink: quiet, width: 0.3 },
    text(letter.width - profile.margin - 43, y + height + 5, 'Insert from the ' + profile.insertion),
  ]
  const page = { shapes, width: letter.width, height: letter.height }
  return { page, shapes, y, height, place }
}

type Event = { at: Beat; duration: Beat; note?: Mapping; measure: string; space: number }

function timeEvents(score: Score, excerpt: Excerpt, mappings: Mapping[]) {
  const events: Event[] = []
  const addEvent = (at: Beat, duration: Beat, note?: Mapping) => {
    const measure = measureAt(score, at)?.label ?? note?.note.measure ?? '1'
    const length = value(duration)
    events.push({ at, duration, note, measure, space: (note ? 8.5 : 16) + Math.min(14, length * 2.8) })
  }
  let cursor = excerpt.start
  for (const mapping of mappings) {
    const { start, duration } = mapping.note
    if (compare(start, cursor) > 0) addEvent(cursor, subtract(start, cursor))
    addEvent(start, duration, mapping.status === 'rest' ? undefined : mapping)
    const end = add(start, duration)
    if (compare(end, cursor) > 0) cursor = end
  }
  if (compare(excerpt.end, cursor) > 0) addEvent(cursor, subtract(excerpt.end, cursor))
  return events
}

function paginate(events: Event[], available: number) {
  const groups: Event[][] = []
  for (const event of events) {
    const last = groups.at(-1)
    if (last?.[0].measure === event.measure) last.push(event)
    else groups.push([event])
  }
  const pages: Event[][] = []
  let page: Event[] = []
  let used = 0
  const flush = () => {
    if (page.length) pages.push(page)
    page = []
    used = 0
  }
  for (const group of groups) {
    const width = group.reduce((sum, event) => sum + event.space, 0)
    if (used + width > available) flush()
    for (const event of group) {
      if (used + event.space > available) flush()
      page.push(event)
      used += event.space
    }
  }
  flush()
  return pages
}

export function layoutCards(score: Score, excerpt: Excerpt, mappings: Mapping[], profile: HarpProfile, attribution?: string): Card[] {
  const { left, right } = bounds(profile)
  const pages = paginate(timeEvents(score, excerpt, mappings), right - left - 8)
  return pages.map((events, i) => {
    const { page, shapes, y, height, place } = base(profile)
    const x = profile.margin
    const top = y - 5
    const continued = i > 0 && pages[i - 1].at(-1)?.measure === events[0].measure
    const continues = i < pages.length - 1 && pages[i + 1][0].measure === events.at(-1)?.measure
    shapes.push(text(x, top - 6, short(score.title), 4.5, true))
    shapes.push(text(x, top, 'Card ' + (i + 1) + ' / ' + pages.length + (continued ? '  ·  Measure continued' : '') +
      (attribution ? '  ·  ' + short(attribution, 42) : '')))
    shapes.push(text(x, y + height + 5, 'Cut along outline. US Letter landscape · Actual Size / 100%.'))
    shapes.push(text(x, y + height + 10, '● Pluck  ·  Numbers = quarter-note beats  ·  R = rest' +
      (continues ? '  ·  Measure continues on next card' : '')))
    if (profile.status === 'provisional') shapes.push(text(letter.width - profile.margin - 49, top, 'DEMO · provisional alignment', 2.8, true))
    for (const string of profile.strings) shapes.push(line(place(string.a), place(string.b), guide, 0.22, true))
    const marks: Shape[] = []
    const paths: Shape[] = []
    let previous: { at: Point; rest: boolean } | undefined
    let first: Point | undefined
    let last: Point | undefined
    let position = left + 4
    for (const event of events) {
      const string = event.note?.string
      const rest = string === undefined
      const at = place({ x: position, y: stringY(profile.strings[string ?? 7], position) })
      if (previous) paths.push({ kind: 'line', a: previous.at, b: at, ink, width: 0.42, dashed: previous.rest || rest })
      if (event.note && !rest) {
        marks.push(dot(at, 1.65, event.note.note.id))
        if (value(event.duration) !== 1) marks.push(text(at.x + 2.15, at.y - 2, durationLabel(event.duration), 2.5))
        first ??= at
        last = at
      } else {
        const label = event.note ? 'Skip?' : 'R ' + durationLabel(event.duration)
        marks.push(text(at.x - 1.1, at.y - 1.8, label, 2.5, true))
        marks.push(line({ x: at.x - 1.1, y: at.y }, { x: at.x + 1.1, y: at.y }, quiet, 0.55))
      }
      previous = { at, rest }
      position += event.space
    }
    if (first) marks.push(text(first.x, first.y - 3.3, i === 0 ? 'Start' : 'Continue', 2.5, true))
    if (last) marks.push(text(last.x, last.y + 4.8, i === pages.length - 1 ? 'End' : 'Next card', 2.5, true))
    shapes.push(...paths, ...marks)
    return { ...page, index: i + 1, total: pages.length, title: score.title, from: events[0].measure,
      through: events.at(-1)!.measure, calibration: false }
  })
}

export function calibrationCard(profile: HarpProfile): Card {
  const { page, shapes, y, height, place } = base(profile)
  const x = profile.margin
  const start = { x, y: y + height + 10 }
  const end = { x: x + 100, y: start.y }
  shapes.push(text(x, y - 11, 'Music Maker · alignment test', 4.5, true))
  shapes.push(text(x, y - 5, 'US Letter landscape · Actual Size / 100% · Measure the bar before cutting.'))
  shapes.push(text(x + 110, start.y + 0.8, '100 mm · Accept 99–101 mm', 2.8, true))
  shapes.push(line(start, end))
  for (const p of [start, end]) shapes.push(line({ x: p.x, y: p.y - 2 }, { x: p.x, y: p.y + 2 }))
  shapes.push(text(x, y + height + 5, 'Seat the cut card and check both dots on each string.'))
  for (const string of profile.strings) {
    shapes.push(line(place(string.a), place(string.b), guide, 0.22), dot(place(string.a), 0.8), dot(place(string.b), 0.8))
  }
  return { ...page, index: 1, total: 1, title: 'Music Maker alignment test', from: '', through: '', calibration: true }
}

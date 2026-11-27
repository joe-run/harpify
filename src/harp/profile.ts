export interface Point { x: number; y: number }
export interface Line { a: Point; b: Point }
export interface HarpProfile {
  id: string
  name: string
  pitches: number[]
  outline: Point[]
  strings: Line[]
  insertion: 'left' | 'right'
  status: 'provisional' | 'calibrated'
  margin: number
}
export const letter = { width: 279.4, height: 215.9 }
const offsets = [0, 2, 4, 5, 7, 9, 11, 12, 14, 16, 17, 19, 21, 23, 24]
export const defaultProfile: HarpProfile = {
  id: 'music-maker-provisional', name: 'Music Maker · provisional', pitches: offsets.map(offset => offset + 55),
  outline: [{ x: 0, y: 12 }, { x: 252, y: 0 }, { x: 252, y: 148 }, { x: 0, y: 136 }],
  strings: offsets.map((_, i) => ({ a: { x: 10, y: 126 - i * 7.35 }, b: { x: 242, y: 139 - i * 9.25 } })),
  insertion: 'left', status: 'provisional', margin: 8,
}
const point = (p: Point) => p && Number.isFinite(p.x) && Number.isFinite(p.y) && p.x >= 0 && p.y >= 0

export const stringY = ({ a, b }: Line, x: number) => a.y + (b.y - a.y) * (x - a.x) / (b.x - a.x)

export function bounds(profile: HarpProfile) {
  return {
    width: Math.max(...profile.outline.map(p => p.x)), height: Math.max(...profile.outline.map(p => p.y)),
    left: Math.max(...profile.strings.map(line => line.a.x)), right: Math.min(...profile.strings.map(line => line.b.x)),
  }
}

const cross = (a: Point, b: Point, c: Point) => (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x)
function onSegment(a: Point, b: Point, p: Point) {
  return Math.abs(cross(a, b, p)) < 1e-8 && p.x >= Math.min(a.x, b.x) - 1e-8 &&
    p.x <= Math.max(a.x, b.x) + 1e-8 && p.y >= Math.min(a.y, b.y) - 1e-8 && p.y <= Math.max(a.y, b.y) + 1e-8
}
function crosses(a: Point, b: Point, c: Point, d: Point) {
  return cross(a, b, c) * cross(a, b, d) < 0 && cross(c, d, a) * cross(c, d, b) < 0
}
function contains(outline: Point[], p: Point) {
  let inside = false
  for (const [i, a] of outline.entries()) {
    const b = outline[(i + 1) % outline.length]
    if (onSegment(a, b, p)) return true
    if ((a.y > p.y) !== (b.y > p.y) && p.x < (b.x - a.x) * (p.y - a.y) / (b.y - a.y) + a.x) inside = !inside
  }
  return inside
}

export function validateProfile(input: unknown): HarpProfile {
  const profile = input as HarpProfile
  if (!profile || typeof profile.id !== 'string' || !profile.id || typeof profile.name !== 'string' ||
    !profile.name.trim() || profile.name.length > 100 || !['left', 'right'].includes(profile.insertion) ||
    !['provisional', 'calibrated'].includes(profile.status) || !Number.isFinite(profile.margin) ||
    profile.margin < 5 || profile.margin > 45) throw Error('Enter a profile name, an insertion edge, and a printer margin of 5–45 mm.')
  if (!Array.isArray(profile.pitches) || profile.pitches.length !== 15 ||
    !profile.pitches.every((pitch, i) => Number.isInteger(pitch) && pitch >= 0 && pitch <= 127 &&
      (i === 0 || pitch > profile.pitches[i - 1]))) throw Error('Enter 15 distinct MIDI pitches from lowest to highest.')
  if (!Array.isArray(profile.outline) || profile.outline.length < 3 || profile.outline.length > 32 ||
    !profile.outline.every(point) || Math.min(...profile.outline.map(p => p.x)) !== 0 ||
    Math.min(...profile.outline.map(p => p.y)) !== 0) throw Error('The cut outline needs 3–32 vertices and an upper-left origin at (0, 0).')
  const edges = profile.outline.map((a, i) => ({ a, b: profile.outline[(i + 1) % profile.outline.length] }))
  if (Math.abs(edges.reduce((area, { a, b }) => area + a.x * b.y - a.y * b.x, 0)) < 2 ||
    new Set(profile.outline.map(p => p.x + ',' + p.y)).size !== profile.outline.length ||
    edges.some(({ a, b }, i) => edges.slice(i + 2, i === 0 ? -1 : edges.length).some(edge =>
      crosses(a, b, edge.a, edge.b) || onSegment(a, b, edge.a) || onSegment(a, b, edge.b) ||
      onSegment(edge.a, edge.b, a) || onSegment(edge.a, edge.b, b)))) throw Error('The outline must be a simple polygon with a usable area.')
  if (!Array.isArray(profile.strings) || profile.strings.length !== 15 ||
    !profile.strings.every(line => line && point(line.a) && point(line.b) && line.a.x < line.b.x &&
      contains(profile.outline, line.a) && contains(profile.outline, line.b) &&
      !edges.some(edge => crosses(line.a, line.b, edge.a, edge.b)))) {
    throw Error('Enter two left-to-right points for each of 15 strings, inside the cut outline.')
  }
  const { width, height, left, right } = bounds(profile)
  const descending = stringY(profile.strings[0], left) > stringY(profile.strings[1], left)
  if (right - left < 48 || ![left, right].every(x => profile.strings.every((line, i) => i === 0 ||
    (stringY(line, x) - stringY(profile.strings[i - 1], x)) * (descending ? -1 : 1) >= 0.1))) {
    throw Error('String lines must have a common playable span of at least 48 mm and stay ordered without crossing.')
  }
  if (width + profile.margin * 2 > letter.width + 1e-7 || height + profile.margin * 2 + 29 > letter.height + 1e-7) {
    throw Error('The outline and instructions exceed the Letter print area. Adjust the printer margins or use a shorter measured outline that still fits your harp.')
  }
  return profile
}

const storageKey = 'harpify-custom-profile-v1'
export function readProfile(): HarpProfile | undefined {
  try { return validateProfile(JSON.parse(localStorage.getItem(storageKey) ?? 'null')) } catch { return undefined }
}
export function saveProfile(profile: HarpProfile) {
  const validated = validateProfile(profile)
  localStorage.setItem(storageKey, JSON.stringify(validated))
  return validated
}

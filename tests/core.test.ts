import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { DOMParser } from '@xmldom/xmldom'
import { PDFDocument, PrintScaling } from 'pdf-lib'
import { parseMusicXml } from '../src/import/musicxml.ts'
import { readMxl } from '../src/import/mxl.ts'
import { parseMidi } from '../src/import/midi.ts'
import { importScore } from '../src/import/index.ts'
import { beat, validateScore, zero } from '../src/music/score.ts'
import { chooseMelody, mapNotes, rankShifts, selectNotes } from '../src/music/melody.ts'
import { playbackPlan, tempoClock } from '../src/music/playback.ts'
import { bounds, defaultProfile, stringY, validateProfile } from '../src/harp/profile.ts'
import { calibrationCard, layoutCards } from '../src/layout/card.ts'
import { cardPdf, points } from '../src/export/pdf.ts'
import { group, providerFor, search } from '../src/catalog/catalog.ts'

Object.defineProperty(globalThis, 'DOMParser', { value: DOMParser })
const fixture = (name: string) => new URL('fixtures/' + name, import.meta.url)
const melody = async (name: string) => validateScore(JSON.parse(await readFile(new URL('../catalog/melodies/' + name + '.json', import.meta.url), 'utf8')))

test('MusicXML preserves pickup, voices, overlaps, sounding pitches, rests, and a tie across a barline', async () => {
  const score = parseMusicXml(await readFile(fixture('voices.musicxml'), 'utf8'), 'test')
  assert.equal(score.title, 'Two Voices Study')
  assert.deepEqual(score.measures.map(m => m.at), [[0, 1], [1, 1]])
  assert.equal(score.parts.length, 2)
  assert.equal(score.parts[0].notes.length, 2)
  assert.equal(score.parts[0].notes[0].pitch, 67)
  assert.deepEqual(score.parts[0].notes[0].duration, [3, 1])
  assert.deepEqual(score.parts[0].rests, [{ start: [3, 1], duration: [1, 1] }])
  assert.deepEqual(score.parts[1].notes.map(n => n.start), [[1, 1], [1, 1]])
  assert.match(score.warnings.join(' '), /written order/)
  const excerpt = { start: zero, end: score.end }
  const two = selectNotes(score.parts[1], excerpt)
  assert.equal(chooseMelody(two).conflicts, 1)
  assert.equal(chooseMelody(two, 'highest').notes[0].pitch, 65)
  const time = tempoClock(score)
  assert.ok(Math.abs(time(beat(4)) - 2.5) < 1e-8)
  const plan = playbackPlan(score, excerpt, mapNotes(score.parts[0].notes, defaultProfile, 0, {}), false)
  assert.equal(plan.events.length, 2)
  assert.ok(plan.events[0].start + plan.events[0].duration < plan.events[1].start)
})

test('MXL follows container.xml and importer rejects custom entities, invalid files and unsupported provenance', async () => {
  const archive = Uint8Array.from(await readFile(fixture('voices.mxl')))
  assert.equal(await readMxl(archive), await readFile(fixture('voices.musicxml'), 'utf8'))
  const badSize = new DataView(archive.buffer)
  for (let i = 0; i < archive.length - 24; i++) {
    if (badSize.getUint32(i, true) === 0x02014b50) { badSize.setUint32(i + 24, 0x1000001, true); break }
  }
  await assert.rejects(readMxl(archive), /exceeds 16 MB/)
  assert.throws(() => parseMusicXml('<!DOCTYPE score-partwise [<!ENTITY x SYSTEM "file:///secret">]><score-partwise/>', 'test'), /entities/)
  await assert.rejects(importScore(new File(['broken'], 'score.pdf')), /PDF recognition/)
  await assert.rejects(importScore(new File(['broken'], 'score.xml')), /invalid XML|partwise/)
  await assert.rejects(importScore(new File(['broken'], 'score.xml'), 'http://www.hooktheory.com/'), /HTTPS/)
})

test('PPQ MIDI formats 0 and 1 separate melody and percussion and reject SMPTE timing', async () => {
  for (const name of ['multitrack.mid', 'format-zero.mid']) {
    const bytes = await readFile(fixture(name))
    const score = parseMidi(bytes, 'test')
    assert.ok(score.parts.some(part => part.percussion && part.label.includes('Channel 10')))
    const lead = score.parts.find(part => !part.percussion)!
    assert.equal(lead.notes[0].pitch, 67)
    if (name === 'multitrack.mid') {
      assert.equal(lead.notes.length, 3)
      assert.equal(lead.label, 'Lead · Channel 1')
      assert.equal(score.tempos.length, 2)
      assert.deepEqual(lead.notes[1].start, [1, 1])
      assert.deepEqual(score.measures[1].at, [4, 1])
    }
    bytes[12] = 0xe8
    assert.throws(() => parseMidi(bytes, 'test'), /SMPTE/)
  }
})

test('transposition preserves original notes, and explicit replacement and rest update playback', async () => {
  const ode = await melody('ode-to-joy')
  const clean = ode.parts[0].notes
  const fit = rankShifts(clean, defaultProfile)[0]
  assert.notEqual(fit.shift, 0)
  assert.equal(fit.count, clean.length)
  const score = parseMusicXml(await readFile(fixture('chromatic.musicxml'), 'utf8'), 'test')
  const notes = score.parts[0].notes
  const shift = rankShifts(notes, defaultProfile)[0].shift
  const initial = mapNotes(notes, defaultProfile, shift, {})
  const issue = initial.find(m => m.status === 'chromatic')!
  assert.ok(issue)
  const excerpt = { start: zero, end: score.end }
  const edited = mapNotes(notes, defaultProfile, shift, { [issue.note.id]: 67, [notes[0].id]: 'rest' })
  assert.equal(edited.find(m => m.note.id === issue.note.id)?.pitch, 67)
  const original = playbackPlan(score, excerpt, edited, false)
  const adapted = playbackPlan(score, excerpt, edited, true)
  assert.equal(original.events.length, adapted.events.length + 1)
  assert.equal(original.events[0].start, 0)
  assert.equal(adapted.events[0].start, 0.5)
  assert.equal(adapted.events.at(-1)?.pitch, 67)
  const card = layoutCards(score, excerpt, edited, defaultProfile)[0]
  assert.ok(card.shapes.some(shape => shape.kind === 'text' && shape.text === 'R 1'))
  assert.ok(card.shapes.some(shape => shape.kind === 'line' && shape.dashed))
})

test('PDF uses Letter dimensions and dot centers follow string slopes through all page breaks', async () => {
  const score = await melody('paper-waltz')
  const profile = validateProfile(defaultProfile)
  const excerpt = { start: zero, end: score.end }
  const notes = score.parts[0].notes
  const mapped = mapNotes(notes, profile, rankShifts(notes, profile)[0].shift, {})
  const pages = layoutCards(score, excerpt, mapped, profile)
  assert.ok(pages.length > 1)
  const dots = pages.flatMap(page => page.shapes.filter(shape => shape.kind === 'dot'))
  assert.deepEqual(dots.map(shape => shape.id), notes.map(note => note.id))
  const x = (279.4 - bounds(profile).width) / 2
  const y = (215.9 - bounds(profile).height) / 2
  for (const [i, dot] of dots.entries()) {
    assert.ok(Math.abs(dot.at.y - y - stringY(profile.strings[mapped[i].string!], dot.at.x - x)) < 1e-8)
  }
  const document = await PDFDocument.load(await cardPdf(pages, true))
  assert.deepEqual(document.getPages().map(page => page.getSize()), pages.map(() => ({ width: 792, height: 612 })))
  assert.equal(document.catalog.getViewerPreferences()?.getPrintScaling(), PrintScaling.None)
})

test('an overlong measure continues without duplicating sustained notes', async () => {
  const score = await melody('paper-waltz')
  score.measures = [{ label: '1', at: zero }]
  const notes = score.parts[0].notes
  const mapped = mapNotes(notes, defaultProfile, rankShifts(notes, defaultProfile)[0].shift, {})
  const pages = layoutCards(score, { start: zero, end: score.end }, mapped, defaultProfile)
  assert.ok(pages.length > 1)
  assert.ok(pages[1].shapes.some(shape => shape.kind === 'text' && shape.text.includes('Measure continued')))
  assert.deepEqual(pages.flatMap(page => page.shapes.filter(s => s.kind === 'dot').map(s => s.id)), notes.map(note => note.id))
})

test('calibration bar preserves scale and geometry rejects crossing strings or clipping', async () => {
  const page = calibrationCard(defaultProfile)
  const bar = page.shapes.find(shape => shape.kind === 'line' && shape.a.y === shape.b.y && shape.b.x - shape.a.x === 100)
  assert.ok(bar)
  assert.equal(page.shapes.filter(shape => shape.kind === 'dot').length, 30)
  assert.ok(Math.abs(points(100) - 283.4645669) < 0.0001)
  const profile = structuredClone(defaultProfile)
  profile.strings[1].b.y = profile.strings[0].b.y + 1
  assert.throws(() => validateProfile(profile), /crossing/)
  assert.throws(() => validateProfile({ ...defaultProfile, margin: 25 }), /exceed/)
})

test('catalog search ignores accents, punctuation and case and groups external arrangements', async () => {
  const { entries } = JSON.parse(await readFile(new URL('../catalog/manifest.json', import.meta.url), 'utf8'))
  assert.equal(search(entries, 'FRERE—jacques')[0].id, 'frere-jacques')
  assert.equal(search(entries, 'King Gizzard and the Lizard Wizard').length, 3)
  assert.equal(group(search(entries, 'apple'))[0].length, 2)
  assert.equal(providerFor('https://musescore.com.evil.test/'), undefined)
  assert.equal(providerFor('https://www.hooktheory.com/theorytab'), 'Hooktheory')
})

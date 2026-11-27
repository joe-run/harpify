import { readFile, readdir } from 'node:fs/promises'
import { providerFor } from '../src/catalog/catalog.ts'
import { validateScore, zero } from '../src/music/score.ts'
import { defaultProfile } from '../src/harp/profile.ts'
import { chooseMelody, rankShifts, selectNotes } from '../src/music/melody.ts'

const root = new URL('../catalog/', import.meta.url)
const manifest = JSON.parse(await readFile(new URL('manifest.json', root), 'utf8'))
const ids = new Set()
const assets = new Set()
const nonempty = value => typeof value === 'string' && value.trim().length > 0
const slug = value => nonempty(value) && /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(value)
if (manifest.version !== 1 || !Array.isArray(manifest.entries)) throw Error('Expected catalog manifest version 1.')
for (const entry of manifest.entries) {
  const { id, workId, availability, provider, sourceUrl, asset, provenance } = entry
  if (!slug(id) || !slug(workId) || ids.has(id) ||
    ![entry.title, entry.artist, entry.section, entry.description].every(nonempty) ||
    !Array.isArray(entry.aliases) || !entry.aliases.every(nonempty)) throw Error('Invalid catalog entry ' + id)
  ids.add(id)
  if (sourceUrl && providerFor(sourceUrl) !== provider) throw Error('Invalid source URL for ' + id)
  if (availability === 'external') {
    if (!nonempty(sourceUrl) || !providerFor(sourceUrl) || asset !== undefined) throw Error('Invalid external entry ' + id)
    continue
  }
  if (availability !== 'ready' || !['Harpify', 'MuseScore', 'Hooktheory', 'GoTabs'].includes(provider) ||
    (provider !== 'Harpify' && !sourceUrl) ||
    !['lilac', 'peach', 'mint', 'gold', 'blue', 'rose'].includes(entry.theme) ||
    !['Beginner', 'Intermediate'].includes(entry.level) ||
    typeof asset !== 'string' || !/^\/catalog\/melodies\/[a-z0-9-]+\.json$/.test(asset) || assets.has(asset)) {
    throw Error('Invalid ready entry ' + id)
  }
  if (provenance?.reviewed !== true ||
    ![provenance.source, provenance.workRights, provenance.arrangementRights, provenance.attribution].every(nonempty)) {
    throw Error('Missing reviewed provenance for ' + id)
  }
  const score = validateScore(JSON.parse(await readFile(new URL(asset.slice('/catalog/'.length), root), 'utf8')))
  const melody = score.parts.find(part => !part.percussion && part.notes.length)
  if (score.title !== entry.title || !melody ||
    chooseMelody(selectNotes(melody, { start: zero, end: score.end })).conflicts ||
    rankShifts(melody.notes, defaultProfile)[0].count !== melody.notes.length) {
    throw Error('The default melody cannot be printed without edits for ' + id)
  }
  assets.add(asset)
}
if (assets.size < 5) throw Error('Include at least five ready melodies.')
for (const name of await readdir(new URL('melodies/', root))) {
  if (!assets.has('/catalog/melodies/' + name)) throw Error('Unlisted melody asset ' + name)
}
console.log('Catalog valid with ' + assets.size + ' ready melodies and ' + (ids.size - assets.size) + ' external listings.')

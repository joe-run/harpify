import { providerFor } from '../catalog/catalog.ts'
import type { Score } from '../music/score.ts'

export async function importScore(file: File, sourceUrl?: string): Promise<Score> {
  const extension = file.name.split('.').at(-1)?.toLowerCase()
  if (extension === 'pdf') throw Error('Export MusicXML or MIDI from the source score. PDF recognition is not supported.')
  if (extension === 'mscz' || extension === 'mscx') throw Error('Open this score in MuseScore Studio and export it as MusicXML.')
  if (!['xml', 'musicxml', 'mxl', 'mid', 'midi'].includes(extension ?? '')) {
    throw Error('Choose a MusicXML (.musicxml, .mxl, .xml) or MIDI (.mid, .midi) file.')
  }
  if (!file.size || file.size > 5 * 1024 * 1024) throw Error('Choose a file between 1 byte and 5 MB.')
  const provider = sourceUrl && providerFor(sourceUrl)
  if (sourceUrl && !provider) throw Error('Enter an HTTPS URL from MuseScore, Hooktheory, or GoTabs.')
  const title = file.name.replace(/\.[^.]+$/, '')
  let score: Score
  if (extension === 'mid' || extension === 'midi') {
    const { parseMidi } = await import('./midi.ts')
    score = parseMidi(new Uint8Array(await file.arrayBuffer()), title)
  } else {
    const { parseMusicXml } = await import('./musicxml.ts')
    const text = extension === 'mxl'
      ? await (await import('./mxl.ts')).readMxl(new Uint8Array(await file.arrayBuffer()))
      : await file.text()
    score = parseMusicXml(text, title)
  }
  if (sourceUrl && provider) score.source = { name: provider, url: sourceUrl }
  return score
}

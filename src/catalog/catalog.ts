export type Provider = 'Harpify' | 'MuseScore' | 'Hooktheory' | 'GoTabs'

interface Arrangement {
  id: string
  workId: string
  title: string
  artist: string
  aliases: string[]
  section: string
  description: string
  provider: Provider
  sourceUrl?: string
}
export interface Ready extends Arrangement {
  availability: 'ready'
  asset: string
  theme: 'lilac' | 'peach' | 'mint' | 'gold' | 'blue' | 'rose'
  level: 'Beginner' | 'Intermediate'
  provenance: { source: string; workRights: string; arrangementRights: string; attribution: string; reviewed: true }
}
export interface External extends Arrangement {
  availability: 'external'
  sourceUrl: string
  provider: Exclude<Provider, 'Harpify'>
}
export type Entry = Ready | External
const hosts = {
  MuseScore: ['musescore.com', 'www.musescore.com', 'musescore.org', 'handbook.musescore.org'],
  Hooktheory: ['hooktheory.com', 'www.hooktheory.com'],
  GoTabs: ['gotabs.com', 'www.gotabs.com'],
}
export function providerFor(input: string): Exclude<Provider, 'Harpify'> | undefined {
  try {
    const url = new URL(input)
    if (url.protocol !== 'https:' || url.username || url.password || url.port) return
    return (Object.keys(hosts) as (keyof typeof hosts)[]).find(name => hosts[name].includes(url.hostname))
  } catch { return undefined }
}
export const normalize = (text: string) => text.normalize('NFKD').replace(/\p{M}/gu, '').toLowerCase()
  .replace(/['’]/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim()

export function search(entries: Entry[], query: string) {
  const needle = normalize(query)
  const tokens = needle.split(' ').filter(Boolean)
  return entries.map(entry => {
    const primary = [entry.title, entry.artist, ...entry.aliases].map(normalize)
    const text = [...primary, normalize(entry.section)].join(' ')
    const matches = tokens.every(token => text.includes(token))
    const rank = primary.includes(needle) ? 2 : primary.some(field => field.startsWith(needle)) ? 1 : 0
    return { entry, matches, rank }
  }).filter(result => result.matches).sort((a, b) =>
    Number(b.entry.availability === 'ready') - Number(a.entry.availability === 'ready') || b.rank - a.rank,
  ).map(result => result.entry)
}

export function group<T extends Entry>(entries: T[]) {
  const grouped = new Map<string, T[]>()
  for (const entry of entries) {
    const versions = grouped.get(entry.workId) ?? []
    versions.push(entry)
    grouped.set(entry.workId, versions)
  }
  return [...grouped.values()]
}

export function providerSearch(query: string) {
  return [
    { name: 'MuseScore', url: 'https://musescore.com/sheetmusic?text=' + encodeURIComponent(query) },
    { name: 'Hooktheory', url: 'https://www.hooktheory.com/theorytab' },
  ]
}

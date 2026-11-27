import { readXml } from './musicxml.ts'

const maxExpanded = 16 * 1024 * 1024
const decode = new TextDecoder('utf-8', { fatal: true })

export async function readMxl(bytes: Uint8Array<ArrayBuffer>) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength)
  const u16 = (at: number) => view.getUint16(at, true)
  const u32 = (at: number) => view.getUint32(at, true)
  const invalid = () => Error('This MXL archive is invalid or uses an unsupported ZIP format.')
  let end = bytes.length - 22
  const minimum = Math.max(0, end - 65_535)
  while (end >= minimum && (u32(end) !== 0x06054b50 || end + 22 + u16(end + 20) !== bytes.length)) end--
  if (end < minimum || u16(end + 4) || u16(end + 6) || u16(end + 8) !== u16(end + 10)) throw invalid()
  const count = u16(end + 10)
  let offset = u32(end + 16)
  if (count > 256 || offset + u32(end + 12) !== end) throw invalid()
  const entries = new Map<string, { size: number; compressed: number; method: number; local: number; flags: number }>()
  let total = 0
  for (let i = 0; i < count; i++) {
    if (offset + 46 > end || u32(offset) !== 0x02014b50) throw invalid()
    const nameLength = u16(offset + 28)
    const next = offset + 46 + nameLength + u16(offset + 30) + u16(offset + 32)
    if (next > end) throw invalid()
    const path = decode.decode(bytes.subarray(offset + 46, offset + 46 + nameLength))
    const entry = { flags: u16(offset + 8), method: u16(offset + 10), compressed: u32(offset + 20),
      size: u32(offset + 24), local: u32(offset + 42) }
    total += entry.size
    if (total > maxExpanded) throw Error('The expanded MusicXML archive exceeds 16 MB.')
    if (entries.has(path)) throw invalid()
    entries.set(path, entry)
    offset = next
  }
  if (offset !== end) throw invalid()
  const extract = async (path: string) => {
    const entry = entries.get(path)
    if (!entry || entry.flags & 1 || ![0, 8].includes(entry.method) ||
      entry.local + 30 > end || u32(entry.local) !== 0x04034b50) throw invalid()
    const start = entry.local + 30 + u16(entry.local + 26) + u16(entry.local + 28)
    if (start + entry.compressed > end) throw invalid()
    const data = bytes.subarray(start, start + entry.compressed)
    if (entry.method === 0) {
      if (data.length !== entry.size) throw invalid()
      return decode.decode(data)
    }
    if (typeof DecompressionStream === 'undefined') throw Error('This browser cannot open MXL. Export uncompressed MusicXML instead.')
    const reader = new Blob([data]).stream().pipeThrough(new DecompressionStream('deflate-raw')).getReader()
    const output = new Uint8Array(entry.size)
    let written = 0
    try {
      for (;;) {
        const { done, value } = await reader.read()
        if (done) break
        if (written + value.length > entry.size) throw invalid()
        output.set(value, written)
        written += value.length
      }
    } catch (error) {
      await reader.cancel().catch(() => {})
      throw error
    }
    if (written !== entry.size) throw invalid()
    return decode.decode(output)
  }
  const root = readXml(await extract('META-INF/container.xml'))
  if (root.localName !== 'container') throw invalid()
  const records = Array.from(root.getElementsByTagNameNS('*', 'rootfile'))
  const score = records.find(el => el.getAttribute('media-type') === 'application/vnd.recordare.musicxml+xml') ??
    records.find(el => !el.getAttribute('media-type'))
  const path = score?.getAttribute('full-path')
  if (!path || path.startsWith('/') || path.includes('\\') || path.split('/').includes('..')) throw invalid()
  return extract(path)
}

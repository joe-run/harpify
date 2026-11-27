import { readFile } from 'node:fs/promises'
import { basename } from 'node:path'
import { DOMParser } from '@xmldom/xmldom'
import { importScore } from '../src/import/index.ts'

const [, , path, url] = process.argv
if (!path) throw Error('Usage: node server/normalize-score.mjs <score-file> [source-url]')
Object.defineProperty(globalThis, 'DOMParser', {
  value: class extends DOMParser {
    constructor() { super({ onError: (level, message) => { if (level !== 'warning') throw Error(message) } }) }
  },
})
const score = await importScore(new File([await readFile(path)], basename(path)), url)
process.stdout.write(JSON.stringify(score, null, 2) + '\n')

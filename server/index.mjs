import { createServer } from 'node:http'
import { access, readFile, stat } from 'node:fs/promises'
import { constants, createReadStream } from 'node:fs'
import { extname, resolve, sep } from 'node:path'
import { fileURLToPath } from 'node:url'

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
  '.ico': 'image/x-icon',
  '.png': 'image/png',
  '.txt': 'text/plain; charset=utf-8',
}
const root = fileURLToPath(new URL('..', import.meta.url))
const inside = (dir, path) => path.startsWith(dir + sep)

export function appServer({ dist = resolve(root, 'dist'), catalog = resolve(root, 'catalog') } = {}) {
  return createServer(async (req, res) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin')
    const send = (status, body) => {
      res.writeHead(status, { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store' })
      res.end(req.method === 'HEAD' ? undefined : JSON.stringify(body))
    }
    if (req.method !== 'GET' && req.method !== 'HEAD') {
      res.setHeader('Allow', 'GET, HEAD')
      return send(405, { error: 'Method not allowed' })
    }
    let path
    try {
      path = decodeURIComponent(new URL(req.url, 'http://localhost').pathname)
      if (path.includes('\0') || path.includes('\\')) throw Error()
    } catch { return send(400, { error: 'Invalid URL' }) }
    if (path === '/healthz') {
      try {
        await access(resolve(dist, 'index.html'), constants.R_OK)
        const manifest = JSON.parse(await readFile(resolve(catalog, 'manifest.json'), 'utf8'))
        if (manifest.version !== 1 || !Array.isArray(manifest.entries)) throw Error()
        await Promise.all(manifest.entries.filter(entry => entry.availability === 'ready').map(entry => {
          if (typeof entry.asset !== 'string' || !/^\/catalog\/melodies\/[a-z0-9-]+\.json$/.test(entry.asset)) throw Error()
          return access(resolve(catalog, entry.asset.slice('/catalog/'.length)), constants.R_OK)
        }))
        return send(200, { status: 'ok' })
      } catch { return send(503, { status: 'unavailable' }) }
    }
    let file
    let immutable = false
    if (/^\/catalog\/(manifest\.json|melodies\/[a-z0-9-]+\.json)$/.test(path)) {
      file = resolve(catalog, path.slice('/catalog/'.length))
    } else if (/^\/assets\/[a-z0-9_.-]+$/i.test(path)) {
      file = resolve(dist, '.' + path)
      immutable = /-[a-zA-Z0-9_-]{8}\.[a-z0-9]+$/.test(path)
    } else if (/^\/(?:library|import|calibrate)?\/?$/.test(path)) {
      file = resolve(dist, 'index.html')
    }
    if (!file || (!inside(dist, file) && !inside(catalog, file))) return send(404, { error: 'Not found' })
    try {
      const info = await stat(file)
      if (!info.isFile()) return send(404, { error: 'Not found' })
      res.writeHead(200, { 'Content-Length': info.size, 'Content-Type': mime[extname(file)] || 'application/octet-stream',
        'Cache-Control': immutable ? 'public, max-age=31536000, immutable' : 'no-cache' })
      if (req.method === 'HEAD') res.end()
      else {
        const stream = createReadStream(file)
        stream.on('error', () => res.destroy())
        res.on('close', () => stream.destroy())
        stream.pipe(res)
      }
    } catch { send(404, { error: 'Not found' }) }
  })
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const port = Number(process.env.PORT || 3000)
  if (!Number.isInteger(port) || port <= 0 || port > 65535) throw Error('PORT must be between 1 and 65535.')
  appServer().listen(port, '0.0.0.0', () => console.log('Harpify is listening on port ' + port))
}

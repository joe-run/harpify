import { test } from 'node:test'
import assert from 'node:assert/strict'
import { once } from 'node:events'
import { mkdir, mkdtemp, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { appServer } from '../server/index.mjs'

test('production server checks runtime catalog assets, caches bundles and handles app routes', async t => {
  const root = await mkdtemp(join(tmpdir(), 'harpify-test-'))
  const dist = join(root, 'dist')
  const catalog = join(root, 'catalog')
  await mkdir(join(dist, 'assets'), { recursive: true })
  await mkdir(join(catalog, 'melodies'), { recursive: true })
  await writeFile(join(dist, 'index.html'), '<html>Harpify</html>')
  const file = 'test.json'
  await writeFile(join(catalog, 'manifest.json'), JSON.stringify({ version: 1, entries: [{ availability: 'ready', asset: '/catalog/melodies/' + file }] }))
  const server = appServer({ dist, catalog }).listen(0, '127.0.0.1')
  await once(server, 'listening')
  t.after(async () => {
    await new Promise(resolve => server.close(resolve))
    await rm(root, { recursive: true, force: true })
  })
  const get = (url, init) => fetch('http://127.0.0.1:' + server.address().port + url, init)
  assert.equal((await get('/healthz')).status, 503)
  await writeFile(join(catalog, 'melodies', file), '{}')
  await writeFile(join(dist, 'assets', 'main-C1B2A3D4.js'), 'void 0')
  assert.deepEqual(await (await get('/healthz')).json(), { status: 'ok' })
  assert.equal(await (await get('/import')).text(), '<html>Harpify</html>')
  assert.equal((await get('/catalog/manifest.json')).headers.get('cache-control'), 'no-cache')
  assert.match((await get('/assets/main-C1B2A3D4.js')).headers.get('cache-control'), /immutable/)
  assert.equal((await get('/assets/missing.js')).status, 404)
  assert.equal((await get('/catalog/melodies/missing.json')).status, 404)
  assert.equal((await get('/unknown-service')).status, 404)
  assert.equal((await get('/healthz', { method: 'POST' })).status, 405)
})

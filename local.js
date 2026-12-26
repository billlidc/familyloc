import { prepareLeaflet, demoPage } from './lib/leaflet.js'
import { fromNode } from './lib/http.js'
import { smoke, verifyHttp } from './smoke.js'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync, existsSync } from 'node:fs'
import { createServer } from 'node:http'
import { handle, hash } from './api.js'
import { pathToFileURL } from 'node:url'

export function localStore(path = ':memory:') {
  const db = new DatabaseSync(path)
  db.exec(readFileSync(new URL('./schema.sql', import.meta.url), 'utf8'))
  const insert = db.prepare('INSERT OR IGNORE INTO members VALUES (?,?,?,?,?,?,?,?,?,?)')
  for (const [id, name, family, age, lat, lng] of [
    ['a', '小满', 'home', null],
    ['b', '林叔', 'home', 2, 31.239, 121.493],
    ['c', '阿梨', 'home', 52, 31.226, 121.48],
    ['d', '安安', 'other', 4, 49.282, -123.12]
  ]) {
    const t = age ? Date.now() - age * 60000 : 0
    insert.run(
      id,
      family,
      name,
      hash(hash('demo-' + id)),
      t ? hash('fixture-' + id) : null,
      t,
      t,
      lat ?? null,
      lng ?? null,
      t ? 18 : null
    )
  }
  const family = db.prepare(`
   SELECT m.id,m.name,m.lat,m.lng,m.accuracy,m.stamp,
          m.device_hash IS NOT NULL AS active, m.id=owner.id AS is_self
   FROM members owner JOIN members m ON m.family=owner.family
   WHERE owner.access_hash=?`)
  const device = db.prepare('SELECT 1 FROM members WHERE device_hash=?')
  const sharing = db.prepare(`
   UPDATE members SET device_hash=?,since=?,stamp=0,lat=NULL,lng=NULL,accuracy=NULL
   WHERE access_hash=?`)
  const latest = db.prepare(`
   UPDATE members SET lat=?,lng=?,accuracy=?,stamp=?
   WHERE device_hash=? AND stamp<? AND since<=?`)
  return {
    familyFor: (digest) => family.all(digest),
    hasDevice: (digest) => Boolean(device.get(digest)),
    setSharing: (digest, deviceHash, since) => sharing.run(deviceHash, since, digest).changes === 1,
    saveLatest: (digest, { lat, lng, accuracy, stamp }) =>
      latest.run(lat, lng, accuracy, stamp, digest, stamp, stamp).changes === 1,
    close: () => db.close()
  }
}
export function server(store, env) {
  return createServer(async (req, res) => {
    try {
      if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host || '')) {
        res.writeHead(403).end()
        return
      }
      if (req.url === '/api/family') {
        const r = await handle(fromNode(req), store, env)
        res
          .writeHead(r.status, Object.fromEntries(r.headers))
          .end(Buffer.from(await r.arrayBuffer()))
        return
      }
      const type = {
        '/': 'text/html',
        '/app.js': 'text/javascript',
        '/locations.js': 'text/javascript',
        '/map.js': 'text/javascript',
        '/leaflet/leaflet.js': 'text/javascript',
        '/leaflet/leaflet.css': 'text/css',
        '/leaflet/LICENSE.txt': 'text/plain',
        '/style.css': 'text/css'
      }[req.url]
      if (
        !type ||
        typeof type !== 'string' ||
        (req.url.startsWith('/leaflet/') && !existsSync('public' + req.url))
      ) {
        res.writeHead(404).end()
        return
      }
      res
        .writeHead(200, { 'Content-Type': type + '; charset=utf-8', 'Cache-Control': 'no-store' })
        .end(
          req.url === '/'
            ? demoPage(readFileSync('public/index.html', 'utf8'))
            : readFileSync('public' + req.url)
        )
    } catch {
      res.writeHead(500).end()
    }
  })
}
if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  prepareLeaflet()
  if (process.argv.includes('--verify-http')) {
    const store = localStore()
    try {
      await verifyHttp(server(store, { demo: true }))
    } finally {
      store.close()
    }
  } else {
    if (process.argv.includes('--phone-test')) await import('./lan-receiver.js')
    const port = Number(process.env.PORT || 8787)
    server(localStore(process.argv.includes('--memory') ? ':memory:' : 'demo.sqlite'), {
      demo: true,
      AMAP_KEY: process.env.AMAP_KEY
    }).listen(port, '127.0.0.1', () => {
      smoke(port).catch((e) => {
        console.error(e)
        process.exit(1)
      })
      console.log('http://127.0.0.1:' + port)
      for (const id of 'abcd') console.log(id, hash('demo-' + id))
    })
  }
}

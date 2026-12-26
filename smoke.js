import assert from 'node:assert/strict'
import { hash } from './api.js'
export async function smoke(port) {
  const base = 'http://127.0.0.1:' + port
  for (const path of ['/', '/app.js', '/style.css', '/locations.js', '/map.js']) {
    const r = await fetch(base + path)
    assert.equal(r.status, 200)
    assert((await r.text()).length > 200)
  }
  for (const path of ['/api.js', '/.env', '/demo.sqlite'])
    assert.equal((await fetch(base + path)).status, 404)
  const r = await fetch(base + '/api/family', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + hash('demo-a') },
    body: '{"action":"list"}'
  })
  assert.equal(r.status, 200)
  assert.equal((await r.json()).members.length, 3)
  console.log('HTTP smoke test passed')
}

// Exercise real HTTP on an ephemeral loopback port, with an isolated in-memory DB.
export async function verifyHttp(instance) {
  const { once } = await import('node:events')
  instance.listen(0, '127.0.0.1')
  await once(instance, 'listening')
  const { port } = instance.address()
  try {
    await smoke(port)
    const url = 'http://127.0.0.1:' + port + '/api/family'
    async function post(key, body, status = 200) {
      const result = await fetch(url, {
        method: 'POST',
        headers: {
          Authorization: 'Bearer ' + key,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify(body)
      })
      assert.equal(result.status, status)
      assert.match(result.headers.get('cache-control'), /no-store/)
      return result.json()
    }
    const owner = hash('demo-a')
    const { device, since } = await post(owner, { action: 'resume' })
    const payload = {
      locations: [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [-123, 49] },
          properties: { timestamp: new Date(since).toISOString(), horizontal_accuracy: 16 }
        }
      ]
    }
    assert.deepEqual(await post(device, payload), { result: 'ok' })
    const read = async () => (await post(hash('demo-b'), { action: 'list' })).members[0]
    const m = await read()
    assert.deepEqual([m.lng, m.lat, m.stamp], [-123, 49, since])
    await post(owner, { action: 'pause' })
    await post(device, payload, 401)
    assert.equal((await read()).lat, null)
    console.log('Real HTTP pairing, Overland, family read, pause and revocation passed')
  } finally {
    await new Promise((resolve) => instance.close(resolve))
  }
}

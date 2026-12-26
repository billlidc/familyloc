import { createHash, randomBytes } from 'node:crypto'
import { parseBody, reply, fail } from './lib/http.js'
import { mapImage } from './lib/amap.js'
import { latestPoint, validPoint } from './overland.js'

export const hash = (s) => createHash('sha256').update(s).digest('hex')
export const token = () => randomBytes(32).toString('hex')

function authenticate(header) {
  const bearer = /^Bearer ([a-f0-9]{64})$/.exec(header)
  if (bearer) return { digest: hash(bearer[1]), ownTracks: false }

  const basic = /^Basic ([A-Za-z0-9+/]+=*)$/.exec(header)
  if (!basic) return null
  const credentials = Buffer.from(basic[1], 'base64').toString('utf8')
  const match = /^[^:]*:([a-f0-9]{64})$/.exec(credentials)
  return match ? { digest: hash(match[1]), ownTracks: true } : null
}

async function upload(store, { digest, ownTracks }, body, now) {
  const overland = !ownTracks && Array.isArray(body.locations)
  if (ownTracks && body._type !== 'location') {
    return (await store.hasDevice(digest)) ? reply([]) : fail(401)
  }
  let point = body
  if (ownTracks) {
    point = {
      lat: body.lat,
      lng: body.lon,
      accuracy: body.acc,
      stamp: Number.isSafeInteger(body.tst) ? body.tst * 1000 : NaN
    }
  } else if (overland) {
    point = latestPoint(body, now)
  }
  if (!point || !validPoint(point, now)) return fail(400)
  const { lat, lng, accuracy, stamp } = point
  // Both databases atomically check device, consent time and sample order.
  const accepted = await store.saveLatest(digest, { lat, lng, accuracy, stamp })
  if (!accepted && !(await store.hasDevice(digest))) return fail(401)
  // Acknowledge stale native retries so the client can drain its offline queue.
  if (overland) return reply({ result: 'ok' })
  return reply(ownTracks ? [] : { accepted })
}

async function viewFamily(store, digest, body, env) {
  const rows = await store.familyFor(digest)
  const me = rows.find((row) => row.is_self)
  if (!me) return fail(401)
  const members = rows
    .map(({ id, name, lat, lng, accuracy, stamp, active }) => ({
      id,
      name,
      lat,
      lng,
      accuracy,
      stamp,
      active: Boolean(active)
    }))
    .sort((a, b) => a.id.localeCompare(b.id))
  if (body.action === 'map') return mapImage(members, body.id, body.zoom, env.AMAP_KEY)
  return reply({
    me: me.id,
    members,
    now: Date.now(),
    demo: env.demo === true,
    map: !!env.AMAP_KEY
  })
}

export async function handle(req, store, env = {}) {
  try {
    if (req.method !== 'POST') return fail(405)
    const auth = authenticate(req.headers.get('authorization') || '')
    if (!auth) return fail(401)
    const body = await parseBody(req)
    if (body instanceof Response) return body
    const now = Date.now()
    if (auth.ownTracks || Array.isArray(body.locations) || body.action === 'report') {
      return await upload(store, auth, body, now)
    }
    switch (body.action) {
      case 'pause':
      case 'resume': {
        const device = body.action === 'resume' ? token() : null
        const ok = await store.setSharing(auth.digest, device ? hash(device) : null, now)
        return ok ? reply({ device, since: now }) : fail(401)
      }
      case 'list':
      case 'map':
        return await viewFamily(store, auth.digest, body, env)
      default:
        return fail(400)
    }
  } catch {
    // A database or upstream error must never echo secrets or coordinates.
    return fail(500)
  }
}

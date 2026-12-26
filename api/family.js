import { handle } from '../api.js'

// Send filters in POST bodies to keep credential digests out of gateway URLs.
export function supabaseStore({ SUPABASE_URL: url, SUPABASE_SECRET_KEY: key }) {
  async function rpc(name, params) {
    const response = await fetch(url.replace(/\/$/, '') + '/rest/v1/rpc/familyloc_' + name, {
      method: 'POST',
      redirect: 'error',
      signal: AbortSignal.timeout(5000),
      headers: { apikey: key, 'Content-Type': 'application/json' },
      body: JSON.stringify(params)
    })
    if (!response.ok) throw Error('Database request failed')
    return response.json()
  }
  return {
    familyFor: (access_hash) => rpc('read', { criteria: { access_hash } }),
    hasDevice: async (device_hash) =>
      (await rpc('read', { criteria: { device_hash } })).length === 1,
    setSharing: (access_hash, device_hash, since) =>
      rpc('update', { criteria: { access_hash }, changes: { device_hash, since } }),
    saveLatest: (device_hash, changes) => rpc('update', { criteria: { device_hash }, changes })
  }
}

export default {
  async fetch(request) {
    const { SUPABASE_URL, SUPABASE_SECRET_KEY, AMAP_KEY } = process.env
    if (
      !/^https:\/\/[a-z0-9-]+\.supabase\.co\/?$/.test(SUPABASE_URL || '') ||
      !SUPABASE_SECRET_KEY?.startsWith('sb_secret_')
    ) {
      return Response.json(
        { error: 'Service not configured' },
        { status: 503, headers: { 'Cache-Control': 'no-store' } }
      )
    }
    return handle(request, supabaseStore({ SUPABASE_URL, SUPABASE_SECRET_KEY }), { AMAP_KEY })
  }
}

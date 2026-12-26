import { headers, fail } from './http.js'
const within = (x, a, b) => Number.isFinite(x) && x >= a && x <= b

export async function mapImage(rows, id, zoom, key) {
  const target = rows.find((m) => m.id === id && m.stamp)
  if (!target || ![4, 10, 14, 16].includes(zoom)) return fail(400)
  if (!key) return fail(503)
  const amap = (path, params) =>
    fetch('https://restapi.amap.com/v3/' + path + '?' + new URLSearchParams({ ...params, key }), {
      signal: AbortSignal.timeout(6000),
      redirect: 'error'
    })
  const visible = rows
    .filter((m) => m.stamp)
    .sort((a, b) => Number(b.id === id) - Number(a.id === id))
    .slice(0, 10)
  const points = visible.map((m) => [m.lng, m.lat].map((n) => n.toFixed(6)).join(','))
  // 加拿大在西半球，不能套用中国境内偏移。东半球交给高德 GPS 转换。
  const east = visible.flatMap((m, i) => (m.lng > 0 ? [i] : []))
  if (east.length) {
    const result = await (
      await amap('assistant/coordinate/convert', {
        locations: east.map((i) => points[i]).join('|'),
        coordsys: 'gps'
      })
    ).json()
    if (result.status !== '1' || typeof result.locations !== 'string') return fail(502)
    const converted = result.locations.split(';')
    if (converted.length !== east.length) return fail(502)
    for (const [j, i] of east.entries()) {
      const pair = converted[j].split(',').map(Number)
      if (pair.length !== 2 || !within(pair[0], -180, 180) || !within(pair[1], -90, 90))
        return fail(502)
      points[i] = pair.map((n) => n.toFixed(6)).join(',')
    }
  }
  const markers = points
    .map(
      (pt, i) =>
        'mid,' +
        (i ? '0x596780' : '0x007966') +
        ',' +
        String.fromCharCode(65 + rows.indexOf(visible[i])) +
        ':' +
        pt
    )
    .join('|')
  const res = await amap('staticmap', { location: points[0], zoom, size: '720*420', markers })
  const mime = res.headers.get('content-type')?.split(';')[0]
  if (!res.ok || !['image/png', 'image/jpeg', 'image/gif'].includes(mime)) return fail(502)
  return new Response(res.body, { headers: { ...headers, 'Content-Type': mime } })
}

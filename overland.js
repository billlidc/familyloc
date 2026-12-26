// https://overland.p3k.app/api — never persist trips or the full batch.
export function latestPoint(payload, now) {
  let newest = null
  for (const feature of [...payload.locations, payload.current]) {
    if (feature?.type !== 'Feature' || feature.geometry?.type !== 'Point') continue
    const coords = feature.geometry.coordinates
    if (!Array.isArray(coords)) continue
    const [lng, lat] = coords
    const { timestamp, horizontal_accuracy: accuracy } = feature.properties || {}
    if (
      typeof timestamp !== 'string' ||
      !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|[+-]\d\d:?\d\d)$/.test(timestamp)
    )
      continue
    const stamp = Date.parse(timestamp)
    const point = { lat, lng, accuracy, stamp }
    if (validPoint(point, now) && (!newest || stamp > newest.stamp)) newest = point
  }
  return newest
}

export function validPoint({ lat, lng, accuracy, stamp }, now) {
  return (
    Number.isFinite(lat) &&
    Math.abs(lat) <= 90 &&
    Number.isFinite(lng) &&
    Math.abs(lng) <= 180 &&
    Number.isFinite(accuracy) &&
    accuracy >= 0 &&
    accuracy <= 100000 &&
    Number.isSafeInteger(stamp) &&
    stamp > 0 &&
    stamp <= now + 30000
  )
}

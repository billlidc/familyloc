// WGS84 throughout. Only the AMap marker URI expects longitude first.
export function fixStatus(member, now) {
  if (!member?.active) return { label: '已暂停', tone: 'off' }
  if (!member.stamp) return { label: '等待定位', tone: 'off' }
  const minutes = Math.max(0, Math.floor((now - member.stamp) / 60000))
  const age =
    minutes < 1
      ? '刚刚'
      : minutes < 60
        ? minutes + ' 分钟前'
        : minutes < 1440
          ? Math.floor(minutes / 60) + ' 小时前'
          : Math.floor(minutes / 1440) + ' 天前'
  if (minutes >= 30) return { label: '已过期', tone: 'stale', age }
  if (minutes >= 5) return { label: '较早更新', tone: 'aging', age }
  return { label: '近期更新', tone: 'fresh', age }
}

export function coordinates(member) {
  return [member.lat.toFixed(6), member.lng.toFixed(6)]
}

export function locationText(member) {
  const [lat, lng] = coordinates(member)
  return [
    member.name + ' · 最后已知位置',
    'WGS84 · ' + lat + ', ' + lng,
    '定位精度 ±' + Math.ceil(member.accuracy) + ' 米',
    new Date(member.stamp).toISOString()
  ].join('\n')
}

export function destinations(member) {
  const [lat, lng] = coordinates(member)
  const point = lat + ',' + lng
  return [
    [
      '高德地图 · 标记位置',
      'https://uri.amap.com/marker?' +
        new URLSearchParams({
          position: lng + ',' + lat,
          name: '目的地',
          coordinate: 'wgs84',
          callnative: '1',
          src: 'FamilyLoc'
        })
    ],
    ['Apple 地图', 'https://maps.apple.com/?' + new URLSearchParams({ daddr: point })],
    [
      'Google Maps',
      'https://www.google.com/maps/dir/?' + new URLSearchParams({ api: '1', destination: point })
    ]
  ]
}

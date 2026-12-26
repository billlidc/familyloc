import test from 'node:test'
import assert from 'node:assert/strict'
import { coordinates, fixStatus, destinations, locationText } from './public/locations.js'

const point = {
  name: 'Example',
  lat: 31.239,
  lng: 121.493,
  stamp: 1700000000000,
  accuracy: 12.3,
  active: true
}
test('status distinguishes inactive and waiting from 5/30 minute boundaries', () => {
  for (const [seconds, tone] of [
    [-1, 'fresh'],
    [299, 'fresh'],
    [300, 'aging'],
    [1799, 'aging'],
    [1800, 'stale']
  ]) {
    assert.equal(fixStatus(point, point.stamp + seconds * 1000).tone, tone)
  }
  assert.equal(fixStatus({ ...point, active: false }, Date.now()).label, '已暂停')
  assert.equal(fixStatus({ ...point, stamp: 0 }, Date.now()).label, '等待定位')
})
test('map links use provider coordinate order without identifying the member', () => {
  const [amap, apple, google] = destinations(point).map(([, url]) => new URL(url))
  assert.equal(amap.hostname, 'uri.amap.com')
  assert.equal(amap.searchParams.get('coordinate'), 'wgs84')
  assert.equal(amap.searchParams.get('position'), '121.493000,31.239000')
  assert.equal(apple.searchParams.get('daddr'), '31.239000,121.493000')
  assert.equal(google.searchParams.get('destination'), '31.239000,121.493000')
  for (const u of [amap, apple, google]) assert(!u.href.includes(point.name))
})
test('copy includes WGS84, accuracy and an unambiguous timestamp for a western longitude', () => {
  const fix = { ...point, lat: 49.28, lng: -123.12 }
  assert.deepEqual(coordinates(fix), ['49.280000', '-123.120000'])
  assert.match(
    locationText(fix),
    /WGS84 · 49.280000, -123.120000\n定位精度 ±13 米\n2023-11-14T22:13:20.000Z/
  )
})

test('map fits sharing members, focuses a chosen fix and clears on pause', async (t) => {
  const { familyMap } = await import('./public/map.js')
  const fit = {},
    caption = {},
    plot = { replaceChildren() {} }
  const layers = [],
    events = {}
  let bounds,
    center,
    removed = false
  const map = {
    on() {},
    fitBounds(points) {
      bounds = points
    },
    setView(p) {
      center = p
    },
    remove() {
      removed = true
    }
  }
  const L = {
    map: () => map,
    control: { zoom: () => ({ addTo() {} }) },
    layerGroup: () => ({
      addTo: () => ({
        clearLayers() {
          layers.length = 0
        }
      })
    }),
    tileLayer: () => ({
      on(name, fn) {
        events[name] = fn
      },
      addTo() {}
    }),
    circle: (coords, opts) => ({
      addTo() {
        layers.push({ coords, radius: opts.radius })
      }
    }),
    divIcon: (opts) => opts,
    marker: (coords, opts) => ({
      addTo() {
        assert(bounds)
        layers.push({ coords, opts })
        return this
      },
      on() {
        return this
      },
      getElement() {
        return null
      }
    })
  }
  globalThis.window = { L }
  globalThis.document = { getElementById: () => fit }
  t.after(() => {
    delete globalThis.window
    delete globalThis.document
  })
  const view = familyMap(plot, caption, () => {})
  t.after(() => view.clear())
  const rows = [
    { ...point, id: 'a' },
    { ...point, id: 'b', lat: 49, lng: -123 },
    { ...point, id: 'c', active: false }
  ]
  view.show(rows, 'a', point.stamp)
  assert.deepEqual(bounds, [
    [31.239, 121.493],
    [49, -123]
  ])
  assert.equal(layers.length, 3)
  assert.equal(layers[0].radius, point.accuracy)
  events.tileerror()
  assert.match(caption.textContent, /底图/)
  view.show(rows, 'b', point.stamp + 1800000, true)
  assert.deepEqual(center, [49, -123])
  assert.match(layers[2].opts.icon.className, /stale selected/)
  fit.onclick()
  view.show([], null, point.stamp)
  assert(removed)
  assert(fit.hidden)
  assert.equal(plot.textContent, '暂无共享位置')
})

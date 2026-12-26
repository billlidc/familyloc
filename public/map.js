import { fixStatus } from './locations.js'

const colors = { fresh: '#097362', aging: '#aa6207', stale: '#b23632' }
const coords = (m) => [m.lat, m.lng]
export function familyMap(plot, caption, select) {
  let map, layer, focused, tiles, timer
  const fit = document.getElementById('fit')
  const error = '底图暂时无法加载，仍可复制坐标或打开导航。'
  function clear() {
    clearTimeout(timer)
    if (map) map.remove()
    plot.className = ''
    map = layer = focused = tiles = null
    plot.replaceChildren()
    caption.textContent = ''
    fit.hidden = true
    fit.onclick = null
  }
  function init(L) {
    plot.replaceChildren()
    map = L.map(plot, { zoomControl: false, scrollWheelZoom: true, attributionControl: true })
    L.control.zoom({ position: 'topright' }).addTo(map)
    layer = L.layerGroup().addTo(map)
    tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      maxZoom: 19,
      referrerPolicy: 'strict-origin',
      updateWhenIdle: true,
      attribution:
        '&copy; <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener">OpenStreetMap</a> contributors'
    })
    tiles.on('tileerror', () => {
      caption.textContent = error
    })
    tiles.on('tileload', () => {
      clearTimeout(timer)
      caption.textContent = ''
    })
    timer = setTimeout(() => {
      caption.textContent = error
    }, 9000)
    tiles.addTo(map)
    map.on('dragstart zoomstart', (event) => {
      if (event.originalEvent || event.type === 'dragstart') focused = null
    })
  }
  function show(rows, id, now, center = false) {
    const visible = rows.filter((m) => m.active && m.stamp)
    const current = visible.find((m) => m.id === id)
    if (!visible.length) {
      clear()
      plot.textContent = '暂无共享位置'
      return
    }
    const L = window.L
    if (!L) {
      plot.textContent = '地图未加载'
      caption.textContent = error
      return
    }
    const initial = !map
    if (initial) init(L)
    const all = () =>
      map.fitBounds(visible.map(coords), { padding: [42, 42], maxZoom: 16, animate: false })
    fit.hidden = false
    fit.onclick = () => {
      focused = null
      all()
    }
    // Leaflet mounts marker elements only once the initial view has been set.
    if (center && current) {
      focused = id
      map.setView(coords(current), 16, { animate: false })
    } else if (initial) all()
    else if (current && focused === id) map.panTo(coords(current), { animate: false })
    layer.clearLayers()
    if (current) {
      const color = colors[fixStatus(current, now).tone]
      L.circle(coords(current), {
        radius: current.accuracy,
        color,
        weight: 1.5,
        fillOpacity: 0.13,
        interactive: false
      }).addTo(layer)
    }
    for (const m of visible) {
      const selected = m === current
      const { tone, label } = fixStatus(m, now)
      const icon = L.divIcon({
        className: 'map-pin ' + tone + (selected ? ' selected' : ''),
        iconSize: [34, 34],
        html: String.fromCharCode(65 + rows.indexOf(m))
      })
      const marker = L.marker(coords(m), {
        icon,
        title: m.name + ' · ' + label,
        zIndexOffset: selected ? 1000 : 0
      })
        .addTo(layer)
        .on('click', () => select(m.id))
      marker.getElement()?.setAttribute('aria-label', m.name + ' · ' + label)
    }
  }
  return { clear, show }
}

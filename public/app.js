import { fixStatus, coordinates, locationText, destinations } from './locations.js'
import { familyMap } from './map.js'
const $ = (id) => document.getElementById(id)
let access,
  device,
  state,
  selected,
  watch,
  version = 0,
  offset = 0
const viewer = familyMap($('plot'), $('caption'), select)
const demoHost = ['localhost', '127.0.0.1'].includes(location.hostname)
$('demo').hidden = !demoHost
const msg = (s) => ($('msg').textContent = s)
async function api(action, data = {}, key = access) {
  const r = await fetch('/api/family', {
    method: 'POST',
    headers: { Authorization: 'Bearer ' + key, 'Content-Type': 'application/json' },
    body: JSON.stringify({ action, ...data }),
    signal: AbortSignal.timeout?.(24000)
  })
  if (!r.ok) {
    const error = new Error(
      r.status === 401 ? '访问码或设备码无效' : '请求未完成，请检查网络和服务配置'
    )
    error.status = r.status
    throw error
  }
  return r.json()
}
function select(id) {
  selected = id
  render(true)
}

function toggleNavigation(open) {
  $('navigate').setAttribute('aria-expanded', String(open))
  $('destinations').hidden = !open
}

function clearFix() {
  $('fix').hidden = true
  $('manual').hidden = true
  $('manual').value = ''
  for (const id of ['lat', 'lng', 'when', 'who', 'status']) $(id).textContent = ''
  $('destinations').querySelector('nav').replaceChildren()
  $('copyFix').textContent = '复制位置'
  toggleNavigation(false)
}

function showFix(m, now) {
  const panel = $('fix')
  if (!m?.active || !m.stamp) {
    clearFix()
    delete panel.dataset.sample
    return
  }
  const sample = m.id + '-' + m.stamp
  if (panel.dataset.sample !== sample) {
    clearFix()
    panel.dataset.sample = sample
    const nav = $('destinations').querySelector('nav')
    for (const [name, url] of destinations(m)) {
      const link = document.createElement('a')
      link.href = url
      link.textContent = name + ' ↗'
      link.rel = 'noopener noreferrer'
      link.target = '_blank'
      nav.append(link)
    }
  }
  panel.hidden = false
  const status = fixStatus(m, now)
  $('who').textContent = m.name + ' · 最后已知位置'
  $('status').textContent = status.label
  $('status').className = status.tone
  $('warning').hidden = status.tone !== 'stale'
  $('when').textContent =
    status.age + ' · ' + new Date(m.stamp).toLocaleString() + ' · ±' + Math.ceil(m.accuracy) + ' 米'
  const [lat, lng] = coordinates(m)
  $('lat').textContent = lat
  $('lng').textContent = lng
}
$('navigate').onclick = () => toggleNavigation($('destinations').hidden)
$('copyFix').onclick = async () => {
  const m = state?.members.find((x) => x.id === selected)
  if (!m?.active || !m.stamp) return
  const text = locationText(m)
  try {
    await navigator.clipboard.writeText(text)
    if (state?.members.includes(m) && selected === m.id) $('copyFix').textContent = '已复制'
  } catch {
    if (!state?.members.includes(m) || selected !== m.id) return
    $('manual').value = text
    $('manual').hidden = false
    $('manual').select()
  }
}

function render(center = false) {
  const now = Date.now() + offset
  const rows = state.members,
    me = rows.find((x) => x.id === state.me)
  $('members').replaceChildren()
  rows.forEach((x, i) => {
    const b = document.createElement('button')
    b.className = 'person' + (selected === x.id ? ' on' : '')
    b.innerHTML = '<i></i><span><b></b><small></small><small></small></span><em></em>'
    b.querySelector('i').textContent = String.fromCharCode(65 + i)
    b.querySelector('b').textContent = x.name + (me === x ? ' · 我' : '')
    const status = fixStatus(x, now)
    const tag = b.querySelector('em')
    tag.textContent = status.label
    tag.className = status.tone
    if (x.stamp) {
      const [a, c] = b.querySelectorAll('small')
      a.textContent = status.age + ' · ±' + Math.ceil(x.accuracy) + ' 米'
      c.textContent = new Date(x.stamp).toLocaleString()
    }
    b.onclick = () => select(x.id)
    $('members').append(b)
  })
  showFix(
    rows.find((x) => x.id === selected),
    now
  )
  try {
    viewer.show(rows, selected, now, center)
  } catch {
    viewer.clear()
    $('caption').textContent = '地图暂时不可用，仍可复制坐标或打开导航。'
  }
  $('start').textContent = state.demo
    ? '共享模拟位置'
    : me.active
      ? '用本机重新授权'
      : '允许并开始共享'
  $('pause').hidden = !me.active
  $('native').hidden = state.demo
  $('hint').textContent = state.demo
    ? '演示模式只使用虚构位置。'
    : (me.active ? '已开启。重新授权会替换设备并清空原位置。' : '默认关闭。') +
      '网页仅在前台定位，刷新或关闭后停止采集，最后位置保留至暂停。家人可查看坐标，加载地图时 OpenStreetMap 会收到地图区域请求。'
}
function clearCredentials() {
  $('secret').type = 'password'
  $('secret').value = ''
  $('credentials').hidden = true
  $('copy').textContent = '复制设备码'
}
$('hide').onclick = clearCredentials
$('endpoint').onclick = (e) => e.target.select()
$('copy').onclick = async () => {
  try {
    await navigator.clipboard.writeText($('secret').value)
    $('copy').textContent = '已复制'
  } catch {
    $('secret').type = 'text'
    $('secret').select()
    msg('请手动复制设备码')
  }
}
function stop() {
  if (watch != null) navigator.geolocation.clearWatch(watch)
  watch = device = null
  clearCredentials()
}
function clearLocations() {
  viewer.clear()
  clearFix()
  delete $('fix').dataset.sample
  $('members').replaceChildren()
  state = null
}
function logout() {
  ++version
  stop()
  clearLocations()
  access = selected = null
  $('home').hidden = $('out').hidden = true
  $('login').hidden = false
  msg('')
}
async function refresh() {
  const seq = ++version
  try {
    const next = await api('list')
    if (seq !== version) return
    state = next
    offset = next.now - Date.now()
    $('sync').textContent =
      '已同步 ' + new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    if (!next.members.find((m) => m.id === next.me)?.active) stop()
    const chosen = next.members.find((m) => m.id === selected)
    if (!chosen || (!chosen.stamp && next.members.some((m) => m.stamp))) {
      selected =
        next.members.filter((m) => m.stamp).sort((a, b) => b.stamp - a.stamp)[0]?.id || next.me
    }
    $('home').hidden = $('out').hidden = false
    $('login').hidden = true
    render()
  } catch (e) {
    if (seq !== version) return
    $('sync').textContent = '同步失败'
    if (e.status === 401) {
      logout()
      msg(e.message)
      return
    }
    clearLocations()
    msg(e.message + '，请重新刷新')
  }
}
$('login').onsubmit = (e) => {
  e.preventDefault()
  access = $('code').value.trim()
  $('code').value = ''
  msg('')
  refresh()
}
$('demo').onclick = async () => {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('demo-a'))
  $('code').value = Array.from(new Uint8Array(bytes), (n) => n.toString(16).padStart(2, '0')).join(
    ''
  )
  $('login').requestSubmit()
}
$('out').onclick = logout
$('refresh').onclick = () => {
  if (!busy) {
    msg('')
    refresh()
  }
}
// A denied permission request must leave an already paired phone untouched.
// Discard the permission probe. Only samples after server consent may be sent.
function checkLocationPermission() {
  return new Promise((resolve, reject) => {
    if (!navigator.geolocation?.watchPosition) {
      reject(Error('此浏览器无法定位'))
      return
    }
    navigator.geolocation.getCurrentPosition(
      () => resolve(),
      () => reject(Error('未获得位置，请检查定位权限。原有共享设置未变。')),
      { maximumAge: 0, timeout: 15000 }
    )
  })
}
async function startWebSharing(result, demo) {
  device = result.device
  selected = state.me
  const send = async (data) => {
    if (device !== result.device) return
    try {
      await api('report', data, device)
      if (device === result.device && !busy) await refresh()
    } catch (e) {
      if (device === result.device) {
        if (e.status === 401) stop()
        msg(e.message)
      }
    }
  }
  if (demo) await send({ lat: 31.231, lng: 121.473, accuracy: 12, stamp: result.since })
  else {
    let last = 0
    watch = navigator.geolocation.watchPosition(
      (p) => {
        if (p.timestamp < result.since || p.timestamp - last < 60000) return
        last = p.timestamp
        send({
          lat: p.coords.latitude,
          lng: p.coords.longitude,
          accuracy: p.coords.accuracy,
          stamp: Math.floor(p.timestamp)
        })
      },
      () => {
        if (device === result.device) msg('未获得位置，请检查定位权限或暂停共享')
      },
      { maximumAge: 0, timeout: 30000 }
    )
  }
}
let busy = false
function setBusy(value) {
  busy = value
  for (const id of ['pair', 'start', 'pause', 'refresh']) $(id).disabled = value
}
async function change(mode) {
  if (busy || (!state && mode !== 'pause')) return
  setBusy(true)
  const seq = ++version
  const demo = state?.demo
  msg('')
  try {
    if (mode === 'web' && !demo) {
      try {
        await checkLocationPermission()
      } catch (error) {
        if (seq === version) msg(error.message)
        return
      }
    }
    if (seq !== version) return
    stop()
    const result = await api(mode === 'pause' ? 'pause' : 'resume')
    if (seq !== version) return
    if (mode === 'pause') {
      clearLocations()
      selected = null
    }
    if (mode === 'pair') {
      $('endpoint').value = location.origin + '/api/family'
      $('secret').value = result.device
      $('credentials').hidden = false
    }
    if (mode === 'web') {
      await startWebSharing(result, demo)
    }
    await refresh()
  } catch (e) {
    if (seq === version) msg(e.message + '。服务端状态未确认，请联网刷新后重试。')
  } finally {
    setBusy(false)
  }
}
$('start').onclick = () => change('web')
$('pair').onclick = () => change('pair')
$('pause').onclick = () => change('pause')
setInterval(() => {
  if (access && !document.hidden && !busy && $('login').hidden) refresh()
}, 30000)
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && access && $('login').hidden && !busy) refresh()
})

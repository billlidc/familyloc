// Temporary LAN-only Overland test. No persistent storage or outbound requests.
import { createServer } from 'node:http'
import { networkInterfaces } from 'node:os'
import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { parseBody, fromNode } from './lib/http.js'
import { latestPoint } from './overland.js'

let localName = ''
if (process.platform === 'darwin') {
  try {
    const name = execFileSync('/usr/sbin/scutil', ['--get', 'LocalHostName'], {
      encoding: 'utf8'
    }).trim()
    if (/^[a-z0-9-]+$/i.test(name)) localName = name.toLowerCase() + '.local'
  } catch {}
}
let diagnostic = '尚未收到其他设备的连接'
function mark(socket, message) {
  if (socket.localAddress === '127.0.0.1' || hosts.includes(socket.remoteAddress)) return
  diagnostic = new Date().toLocaleTimeString() + ' · ' + message
  console.log(diagnostic)
}
const hosts = Object.values(networkInterfaces())
  .flat()
  .filter((n) => n.family === 'IPv4' && /^192\.168\.\d+\.\d+$/.test(n.address))
  .map((n) => n.address)
if (!hosts.length) throw Error('No 192.168.x.x LAN interface available')
const port = 8788,
  code = randomBytes(8).toString('hex')
const expires = Date.now() + 30 * 60 * 1000
let count = 0,
  last = 'Waiting for your iPhone'
// Store only the most recent timestamp in memory, never coordinates.
let newestStamp = 0,
  freshCount = 0
const endpoint = (ip) => 'http://' + ip + ':' + port + '/api/family'
const page = (
  local
) => `<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="8"><title>FamilyLoc test</title>
<style>body{font:17px/1.6 system-ui;color:#103e36;background:#eff7f4;max-width:580px;margin:8vh auto;padding:20px}code{display:block;user-select:all;background:white;padding:10px;overflow-wrap:anywhere}b{color:#007660}</style>
<h1>FamilyLoc</h1><b>Local receiver connected</b>
${
  local
    ? `<p>局域网检测 · ${diagnostic}</p><h2>${last}</h2><p>Valid uploads: ${count} · Newer samples: ${freshCount}</p>
<p>Overland Server URL (choose the address reachable in iPhone Safari)</p>${[...hosts, ...(localName ? [localName] : [])].map((ip) => '<code>' + endpoint(ip) + '</code>').join('')}
<p>Temporary Access Token</p><code>${code}</code>
<p>Only Latest · Send Now · No location saved. This page refreshes every 8 seconds.</p>`
    : '<p>Your phone can reach the Mac. Return to Overland to send a test point. Check the Mac for confirmation.</p>'
}
<p>Trusted Wi-Fi only. HTTP is unencrypted. Test ends at ${new Date(expires).toLocaleTimeString()}.</p>`

async function receive(req, res, host) {
  res.setHeader('Cache-Control', 'no-store')
  res.setHeader(
    'Content-Security-Policy',
    "default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'"
  )
  const local = host === '127.0.0.1'
  const authority = req.headers.host?.toLowerCase()
  if (
    authority !== host + ':' + port &&
    (local || !localName || authority !== localName + ':' + port)
  )
    return res.writeHead(403).end()
  mark(req.socket, req.method === 'GET' ? '收到网页访问' : '收到上传请求')
  if (req.method === 'GET' && req.url === '/')
    return res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8' }).end(page(local))
  if (req.method !== 'POST' || req.url !== '/api/family') return res.writeHead(404).end()
  if (req.headers.authorization !== 'Bearer ' + code) return res.writeHead(401).end()
  const body = await parseBody(fromNode(req))
  if (body instanceof Response) return res.writeHead(body.status).end()
  const point = Array.isArray(body.locations) && latestPoint(body, Date.now())
  if (!point) {
    last = 'Invalid Overland sample'
    return res.writeHead(400).end()
  }
  count++
  const fresh = point.stamp > newestStamp
  if (fresh) {
    newestStamp = point.stamp
    freshCount++
  }
  last =
    (fresh ? 'New sample' : 'Duplicate or older sample') +
    ' received at ' +
    new Date().toLocaleTimeString()
  console.log(last)
  res.writeHead(200, { 'Content-Type': 'application/json' }).end(JSON.stringify({ result: 'ok' }))
}
for (const host of ['127.0.0.1', ...hosts]) {
  const server = createServer({ requestTimeout: 15000 }, (req, res) => receive(req, res, host))
  server.on('connection', (socket) => mark(socket, '已建立 TCP 连接'))
  server.on('clientError', (err, socket) => {
    mark(
      socket,
      err.rawPacket?.[0] === 22 ? '设备尝试使用 HTTPS，请改为 HTTP' : '无法解析 HTTP 请求'
    )
    socket.destroy()
  })
  server.on('error', (err) => console.error('Receiver unavailable on', host, err.code))
  server.listen(port, host, async () => {
    const base = 'http://' + host + ':' + port
    const result = await fetch(base + '/')
    if (host !== '127.0.0.1' && localName) {
      const { get } = await import('node:http')
      get(base + '/', { headers: { Host: localName + ':' + port } }, (res) => {
        console.log('Local hostname HTTP check', localName, res.statusCode)
        res.resume()
      })
    }
    const denied = await fetch(endpoint(host), { method: 'POST' })
    console.log(base, 'status', result.status, 'unauthorized upload', denied.status)
    if (host === '127.0.0.1') {
      const locations = [
        {
          type: 'Feature',
          geometry: { type: 'Point', coordinates: [0, 0] },
          properties: { horizontal_accuracy: 30, timestamp: new Date().toISOString() }
        }
      ]
      const check = await fetch(endpoint(host), {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + code },
        body: JSON.stringify({ locations })
      })
      if ((await check.json()).result !== 'ok') throw Error('Upload test failed')
      count = 0
      freshCount = 0
      newestStamp = 0
      last = 'Waiting for your iPhone'
      console.log('Synthetic upload passed. Waiting for iPhone.')
    }
  })
}
setTimeout(() => process.exit(0), 30 * 60 * 1000)

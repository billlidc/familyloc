// Optional DOM check. Pass a local jsdom module through JSDOM_MODULE if needed.
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
import { handle, hash } from '../api.js'
import { localStore } from '../local.js'
const { JSDOM } = await import(process.env.JSDOM_MODULE || 'jsdom')
const store = localStore()
const dom = new JSDOM(readFileSync('public/index.html', 'utf8'), {
  url: 'https://example.test/',
  runScripts: 'outside-only'
})
const { window } = dom
const el = (id) => window.document.getElementById(id)
const actions = []
window.fetch = async (path, options) => {
  actions.push(JSON.parse(options.body).action)
  return handle(new Request(new URL(path, window.location.href), options), store)
}
Object.defineProperty(window.navigator, 'geolocation', {
  value: {
    watchPosition: () => assert.fail('denied permission must not start a watcher'),
    getCurrentPosition: (_ok, deny) => deny({ code: 1 })
  }
})
async function waitFor(predicate) {
  for (let i = 0; i < 80; i++) {
    if (predicate()) return
    await new Promise((resolve) => setTimeout(resolve, 5))
  }
  assert.fail('UI did not settle')
}
try {
  window.eval(readFileSync('public/app.js', 'utf8'))
  assert(el('demo').hidden)
  el('code').value = hash('demo-a')
  el('login').dispatchEvent(new window.Event('submit', { cancelable: true }))
  await waitFor(() => !el('home').hidden)
  assert.equal(el('members').children.length, 3)
  assert.match(el('members').textContent, /已过期/)
  assert.match(el('members').textContent, /近期更新/)
  await el('pair').onclick()
  const phone = el('secret').value
  assert.equal(phone.length, 64)
  assert.equal(el('endpoint').value, 'https://example.test/api/family')
  await el('start').onclick()
  assert.equal(actions.filter((x) => x === 'resume').length, 1)
  assert.equal(el('secret').value, phone)
  assert(store.hasDevice(hash(phone)))
  await el('pause').onclick()
  assert(!store.hasDevice(hash(phone)))
  assert.equal(el('secret').value, '')
  el('out').click()
  assert(el('home').hidden)
  assert.equal(el('members').children.length, 0)
  assert.equal(el('plot').children.length, 0)
  console.log('DOM login, statuses, pairing, denied location, pause and logout passed')
} finally {
  window.close()
  store.close()
}

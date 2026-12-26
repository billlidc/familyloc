import { prepareLeaflet } from './lib/leaflet.js'
import { readdirSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
// Check every project entry point, including local tools and tests.
for (const dir of ['.', 'api', 'lib', 'public', 'checks']) {
  for (const file of readdirSync(dir).filter((name) => /\.m?js$/.test(name))) {
    execFileSync(process.execPath, ['--check', dir + '/' + file])
  }
}
prepareLeaflet()
const assets = readdirSync('public', { recursive: true, withFileTypes: true })
  .filter((f) => !f.isDirectory())
  .map((f) => f.parentPath + '/' + f.name)
for (const asset of assets)
  assert.ok(
    /^public\/(app\.js|map\.js|locations\.js|index\.html|style\.css|leaflet\/(leaflet\.(css|js)|LICENSE\.txt))$/.test(
      asset
    ),
    asset
  )
for (const name of ['app.js', 'index.html', 'style.css', 'locations.js', 'map.js'])
  assert.ok(assets.includes('public/' + name))
assert.deepEqual(readdirSync('api'), ['family.js'])
assert.equal(JSON.parse(readFileSync('vercel.json')).outputDirectory, 'public')
for (const file of assets) {
  assert.doesNotMatch(readFileSync(file, 'utf8'), /sb_secret_|SUPABASE_SECRET_KEY|AMAP_KEY/)
}

const handler = (await import('./api/family.js')).default
assert.equal(typeof handler.fetch, 'function')
console.log('FamilyLoc static files and Vercel entry point checked')

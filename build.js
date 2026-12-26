import { readdirSync, readFileSync } from 'node:fs'
import { execFileSync } from 'node:child_process'
import assert from 'node:assert/strict'
// Check every project entry point, including local tools and tests.
for (const dir of ['.', 'api', 'lib', 'public', 'checks']) {
  for (const file of readdirSync(dir).filter((name) => /\.m?js$/.test(name))) {
    execFileSync(process.execPath, ['--check', dir + '/' + file])
  }
}
assert.deepEqual(readdirSync('public').sort(), ['app.js', 'index.html', 'style.css'])
assert.deepEqual(readdirSync('api'), ['family.js'])
assert.equal(JSON.parse(readFileSync('vercel.json')).outputDirectory, 'public')
for (const file of readdirSync('public')) {
  assert.doesNotMatch(
    readFileSync('public/' + file, 'utf8'),
    /sb_secret_|SUPABASE_SECRET_KEY|AMAP_KEY/
  )
}

const handler = (await import('./api/family.js')).default
assert.equal(typeof handler.fetch, 'function')
console.log('FamilyLoc static files and Vercel entry point checked')

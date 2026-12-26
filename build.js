import {readdirSync,readFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import assert from 'node:assert/strict'
for(const file of ['api.js','api/family.js','public/app.js','overland.js']){
  execFileSync(process.execPath,['--check',file])
}
assert.deepEqual(readdirSync('public').sort(),['app.js','index.html','style.css'])
assert.deepEqual(readdirSync('api'),['family.js'])
assert.equal(JSON.parse(readFileSync('vercel.json')).outputDirectory,'public')
for(const file of readdirSync('public')){
  assert.doesNotMatch(readFileSync('public/'+file,'utf8'),/sb_secret_|SUPABASE_SECRET_KEY|AMAP_KEY/)
}
console.log('FamilyLoc static files and Vercel entry point checked')

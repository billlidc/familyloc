import assert from 'node:assert/strict'
import {hash} from './api.js'
export async function smoke(port){
 const base='http://127.0.0.1:'+port
 for(const path of ['/','/app.js','/style.css']){
  const r=await fetch(base+path)
  assert.equal(r.status,200)
  assert((await r.text()).length>200)
 }
 for(const path of ['/api.js','/.env','/demo.sqlite'])assert.equal((await fetch(base+path)).status,404)
 const r=await fetch(base+'/api/family',{method:'POST',headers:{Authorization:'Bearer '+hash('demo-a')},body:'{"action":"list"}'})
 assert.equal(r.status,200)
 assert.equal((await r.json()).members.length,3)
 console.log('HTTP smoke test passed')
}

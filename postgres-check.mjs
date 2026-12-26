// Optional local PostgreSQL integration test. Set PGLITE_MODULE to an installed module path.
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {hash} from './api.js'
import endpoint from './api/family.js'
const {PGlite}=await import(process.env.PGLITE_MODULE||'@electric-sql/pglite')
const db=new PGlite()
await db.exec('create role anon; create role authenticated; create role service_role bypassrls;')
const sql=readFileSync('supabase/setup.sql','utf8')
await db.exec(sql)
await db.exec(sql)
const key=hash('synthetic')
await db.query("insert into familyloc.members(id,family,name,access_hash) values ('a','one','Test',$1),('b','two','Other','unused')",[hash(key)])
for(const role of ['anon','authenticated']){
  await db.exec('set role '+role)
  for(const query of ["select * from familyloc.members","select public.familyloc_read('{}')","select public.familyloc_update('{}','{}')"]){
    await assert.rejects(db.query(query),/permission denied/)
  }
  await db.exec('reset role')
}
await db.exec('set role service_role')
process.env.SUPABASE_URL='https://example.supabase.co'
process.env.SUPABASE_SECRET_KEY='sb_secret_synthetic'
globalThis.fetch=async(url,options)=>{
  assert.equal(options.headers.apikey,'sb_secret_synthetic')
  assert.equal(options.method,'POST')
  const {criteria,changes}=JSON.parse(options.body)
  const read=url.endsWith('/familyloc_read')
  assert.equal(url,'https://example.supabase.co/rest/v1/rpc/familyloc_'+(read?'read':'update'))
  const {rows}=await db.query(read?'select public.familyloc_read($1) as result':'select public.familyloc_update($1,$2) as result',read?[criteria]:[criteria,changes])
  return Response.json(rows[0].result)
}
async function call(body,secret=key,status=200){
 const res=await endpoint.fetch(new Request('https://example.org/api/family',{method:'POST',headers:{Authorization:'Bearer '+secret},body:JSON.stringify(body)}))
 assert.equal(res.status,status)
 return res.json()
}
const {device,since}=await call({action:'resume'})
const point={action:'report',lat:31,lng:121,accuracy:10,stamp:since+1}
assert.equal((await call(point,device)).accepted,true)
assert.equal((await call({...point,lat:30,stamp:since},device)).accepted,false)
const {members}=await call({action:'list'})
assert.equal(members.length,1)
assert.equal(members[0].active,true)
assert.equal(members[0].lat,31)
await call({action:'pause'})
await call(point,device,401)
assert.equal((await call({action:'list'})).members[0].lat,null)
await db.close()
console.log('PostgreSQL grants, RPC, Vercel handler + mocked transport passed')

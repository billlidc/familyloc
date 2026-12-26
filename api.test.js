import test from 'node:test'
import assert from 'node:assert/strict'
import {handle,hash,mapImage} from './api.js'
import {localStore} from './local.js'
const a=hash('demo-a'),b=hash('demo-b'),d=hash('demo-d')
function setup(){
 const store=localStore()
 return async(key,action,params={},status=200,native=false)=>{
  const authorization=native?'Basic '+Buffer.from('family:'+key).toString('base64'):'Bearer '+key
  const r=await handle(new Request('https://test/api/family',{method:'POST',headers:{authorization},body:JSON.stringify({action,...params})}),store)
  assert.equal(r.status,status)
  assert.match(r.headers.get('cache-control'),/no-store/)
  return r.json()
 }
}
const pos=stamp=>({lat:31,lng:121,accuracy:9,stamp})
test('family scope and secret redaction',async()=>{
 const call=setup()
 await call('','list',{},401)
 await call(hash('invalid'),'list',{},401)
 const r=await call(a,'list',{family:'other'})
 assert.deepEqual(r.members.map(m=>m.id),['a','b','c'])
 assert.doesNotMatch(JSON.stringify(r),/hash|device|other/)
 assert.equal((await call(d,'list')).members.length,1)
 await call(a,'map',{id:'d',zoom:14},400)
})
test('device can only report for owner, invalid input rejected',async()=>{
 const call=setup(),{device,since}=await call(a,'resume')
 for(const action of ['pause','list','resume'])await call(device,action,{},401)
 await call(a,'report',pos(since),401)
 for(const value of [{lat:null},{lng:181},{accuracy:-1},{stamp:since+60000},{lat:'31'}])
  await call(device,'report',{...pos(since),...value},400)
 await call(device,'report',{...pos(since),id:'b'})
 const rows=(await call(b,'list')).members
 assert.equal(rows[0].lat,31);assert.notEqual(rows[1].lat,31)
})
test('concurrent, duplicate, offline replay and consent boundary',async()=>{
 const call=setup(),{device,since}=await call(a,'resume')
 assert.equal((await call(device,'report',pos(since-1))).accepted,false)
 await Promise.all([200,50,400,300].map(n=>call(device,'report',pos(since+n))))
 for(const n of [400,200])assert.equal((await call(device,'report',{...pos(since+n),lat:12})).accepted,false)
 const row=(await call(b,'list')).members[0]
 assert.equal(row.stamp,since+400);assert.equal(row.lat,31)
 await call(a,'pause')
 const m=(await call(b,'list')).members[0]
 assert.deepEqual([m.active,m.lat,m.lng,m.stamp,m.accuracy],[false,null,null,0,null])
 await call(device,'report',pos(since+500),401)
 const fresh=await call(a,'resume')
 assert.notEqual(device,fresh.device)
 await call(device,'report',pos(since+600),401)
})
test('OwnTracks Basic POST ignores caller identity and acknowledges duplicates',async()=>{
 const call=setup(),{device,since}=await call(a,'resume')
 const body={_type:'location',lat:49,lon:-123,tst:Math.ceil(since/1000),acc:12,tid:'d'}
 for(let i=0;i<2;i++)assert.deepEqual(await call(device,null,body,200,true),[])
 assert.equal((await call(b,'list')).members[0].lng,-123)
 await call(a,'pause')
 await call(device,null,body,401,true)
})
test('map sends GPS in lng,lat order once and leaves Canada unchanged',async t=>{
 const urls=[]
 t.mock.method(globalThis,'fetch',async url=>{
  urls.push(new URL(url))
  return urls.length===1?Response.json({status:'1',locations:'121.005,30.998'}):new Response('image',{headers:{'Content-Type':'image/png'}})
 })
 const r=await mapImage([{...pos(1),id:'a'},{lat:49,lng:-123,stamp:1,id:'b'}],'b',14,'mock')
 assert.equal(r.status,200)
 assert.equal(urls[0].searchParams.get('locations'),'121.000000,31.000000')
 assert.equal(urls[1].searchParams.get('location'),'-123.000000,49.000000')
 assert.match(urls[1].searchParams.get('markers'),/121.005000,30.998000/)
})
test('method, bad JSON, oversized input and missing map key',async()=>{
 for(const [body,status] of [[undefined,405],['{',400],[JSON.stringify({data:'x'.repeat(9000)}),413]]){
  const req=new Request('https://test/',{method:body?'POST':'GET',headers:{authorization:'Bearer '+a},body})
  assert.equal((await handle(req,localStore())).status,status)
 }
 await setup()(a,'map',{id:'b',zoom:14},503)
})

const feature=(stamp,lat=31)=>({
 type:'Feature',geometry:{type:'Point',coordinates:[121,lat]},
 properties:{timestamp:new Date(stamp).toISOString(),horizontal_accuracy:15,device_id:'other'}
})
test('Overland batch, current point, offline replay and revoked token',async()=>{
 const call=setup()
 const {device,since}=await call(a,'resume')
 const payload={locations:Array.from({length:200},(_,i)=>feature(since+200-i)),current:feature(since+300,32)}
 await call(a,undefined,payload,401)
 assert.deepEqual(await call(device,undefined,payload),{result:'ok'})
 assert.deepEqual(await call(device,undefined,{locations:[feature(since+50)]}),{result:'ok'})
 const m=(await call(b,'list')).members[0]
 assert.deepEqual([m.stamp,m.lat,m.lng,m.accuracy],[since+300,32,121,15])
 await call(a,'pause')
 await call(device,undefined,payload,401)
})
test('Overland picks newest valid point and rejects malformed samples',async()=>{
 const call=setup()
 const {device,since}=await call(a,'resume')
 const invalid=[null,{},feature(since+100000),feature(since+1,95)]
 await call(device,undefined,{locations:invalid},400)
 const good=feature(since+20,30)
 good.properties.timestamp=good.properties.timestamp.replace('Z','+0000')
 await call(device,undefined,{locations:[...invalid,good,feature(since+5)]})
 assert.equal((await call(b,'list')).members[0].lat,30)
})
test('Vercel endpoint fails closed without a secret',async t=>{
 const endpoint=(await import('./api/family.js')).default
 const saved=process.env.SUPABASE_SECRET_KEY
 delete process.env.SUPABASE_SECRET_KEY
 t.after(()=>{if(saved!==undefined)process.env.SUPABASE_SECRET_KEY=saved})
 const response=await endpoint.fetch(new Request('https://example.test/api/family'))
 assert.equal(response.status,503)
})

import {latestPoint,validPoint} from './overland.js'
import {createHash,randomBytes} from 'node:crypto'
export const hash = s => createHash('sha256').update(s).digest('hex')
export const token = () => randomBytes(32).toString('hex')
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'}
const reply=(data,status=200)=>Response.json(data,{status,headers})
const fail=status=>reply({error:status},status)
const within=(x,a,b)=>Number.isFinite(x)&&x>=a&&x<=b

export async function mapImage(rows,id,zoom,key) {
  const target=rows.find(m=>m.id===id && m.stamp)
  if(!target || ![4,10,14,16].includes(zoom)) return fail(400)
  if(!key) return fail(503)
  const amap=(path,params)=>fetch('https://restapi.amap.com/v3/'+path+'?'+new URLSearchParams({...params,key}),
    {signal:AbortSignal.timeout(6000),redirect:'error'})
  const visible=rows.filter(m=>m.stamp).sort((a,b)=>Number(b.id===id)-Number(a.id===id)).slice(0,10)
  const points=visible.map(m=>[m.lng,m.lat].map(n=>n.toFixed(6)).join(','))
  // 加拿大在西半球，不能套用中国境内偏移。东半球交给高德 GPS 转换。
  const east=visible.flatMap((m,i)=>m.lng>0?[i]:[])
  if(east.length){
    const result=await (await amap('assistant/coordinate/convert',{locations:east.map(i=>points[i]).join('|'),coordsys:'gps'})).json()
    if(result.status!=='1') return fail(502)
    const converted=result.locations.split(';')
    if(converted.length!==east.length) return fail(502)
    for(const [j,i] of east.entries()){
      const pair=converted[j].split(',').map(Number)
      if(pair.length!==2||!within(pair[0],-180,180)||!within(pair[1],-90,90)) return fail(502)
      points[i]=pair.map(n=>n.toFixed(6)).join(',')
    }
  }
  const markers=points.map((pt,i)=>'mid,'+(i?'0x596780':'0x007966')+','+String.fromCharCode(65+rows.indexOf(visible[i]))+':'+pt).join('|')
  const res=await amap('staticmap',{location:points[0],zoom,size:'720*420',markers})
  const mime=res.headers.get('content-type')?.split(';')[0]
  if(!res.ok||!['image/png','image/jpeg','image/gif'].includes(mime)) return fail(502)
  return new Response(res.body,{headers:{...headers,'Content-Type':mime}})
}

export async function handle(req,store,env={}) {
 try {
  if(req.method!=='POST') return fail(405)
  const auth=req.headers.get('authorization')||''
  const native=auth.startsWith('Basic ')
  const secret=native?Buffer.from(auth.slice(6),'base64').toString().split(':')[1]:auth.match(/^Bearer ([a-f0-9]{64})$/)?.[1]
  if(!/^[a-f0-9]{64}$/.test(secret||'')) return fail(401)
  if(Number(req.headers.get('content-length'))>1048576) return fail(413)
  const raw=await req.text()
  if(Buffer.byteLength(raw)>1048576)return fail(413)
  let b
  try { b=JSON.parse(raw) } catch {return fail(400)}
  if(!b||typeof b!=='object'||Array.isArray(b)) return fail(400)
  const now=Date.now()
  const overland=!native && Array.isArray(b.locations)
  if(!overland&&raw.length>8192)return fail(413)
  if(native||overland||b.action==='report'){
    const device_hash=hash(secret)
    const [m]=await store.read({device_hash})
    if(!m) return fail(401)
    if(native&&b._type!=='location') return reply([])
    const point=overland?latestPoint(b,now):native?{lat:b.lat,lng:b.lon,accuracy:b.acc,stamp:b.tst*1000}:b
    if(!point||!validPoint(point,now))return fail(400)
    const {lat,lng,accuracy,stamp}=point
    // Recheck the current device and both time bounds in the write itself.
    const changed=await store.update({device_hash},{lat,lng,accuracy,stamp},{stamp}, {since:stamp})
    return reply(overland?{result:'ok'}:native?[]:{accepted:changed})
  }
  const access_hash=hash(secret)
  const [me]=await store.read({access_hash})
  if(!me) return fail(401)
  if(b.action==='pause'||b.action==='resume'){
    const device=b.action==='resume'?token():null
    const ok=await store.update({access_hash},{device_hash:device?hash(device):null,since:now,stamp:0,lat:null,lng:null,accuracy:null})
    return ok?reply({device,since:now}):fail(401)
  }
  if(!['list','map'].includes(b.action)) return fail(400)
  const members=(await store.read({family:me.family})).sort((a,b)=>a.id.localeCompare(b.id))
    .map(({id,name,lat,lng,accuracy,stamp,device_hash,active})=>({id,name,lat,lng,accuracy,stamp,active:active??!!device_hash}))
  if(b.action==='map') return await mapImage(members,b.id,b.zoom,env.AMAP_KEY)
  return reply({me:me.id,members,now,demo:env.demo===true,map:!!env.AMAP_KEY})
 } catch {return fail(500)}
}

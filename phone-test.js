// Temporary LAN-only Overland test. No persistent storage or outbound requests.
import {createServer} from 'node:http'
import {networkInterfaces} from 'node:os'
import {randomBytes} from 'node:crypto'
import {handle,hash,token} from './api.js'

const hosts=Object.values(networkInterfaces()).flat()
  .filter(n=>n.family==='IPv4'&&/^192\.168\.\d+\.\d+$/.test(n.address))
  .map(n=>n.address)
if(!hosts.length)throw Error('No 192.168.x.x LAN interface available')
const port=8788, code=randomBytes(8).toString('hex'), device=token()
const expires=Date.now()+30*60*1000
let count=0, last='Waiting for your iPhone'
const sink={
  read:({device_hash})=>device_hash===hash(device)?[{}]:[],
  update:()=>true
}
const endpoint=ip=>'http://'+ip+':'+port+'/api/family'
const page=(local)=>`<!doctype html><meta name="viewport" content="width=device-width, initial-scale=1"><meta http-equiv="refresh" content="8"><title>FamilyLoc test</title>
<style>body{font:17px/1.6 system-ui;color:#103e36;background:#eff7f4;max-width:580px;margin:8vh auto;padding:20px}code{display:block;user-select:all;background:white;padding:10px;overflow-wrap:anywhere}b{color:#007660}</style>
<h1>FamilyLoc</h1><b>Local receiver connected</b>
${local?`<h2>${last}</h2><p>Accepted uploads: ${count}</p>
<p>Overland Server URL (choose the address reachable in iPhone Safari)</p>${hosts.map(ip=>'<code>'+endpoint(ip)+'</code>').join('')}
<p>Temporary Access Token</p><code>${code}</code>
<p>Only Latest · Send Now · No location saved. This page refreshes every 8 seconds.</p>`:'<p>Your phone can reach the Mac. Return to Overland to send a test point. Check the Mac for confirmation.</p>'}
<p>Trusted Wi-Fi only. HTTP is unencrypted. Test ends at ${new Date(expires).toLocaleTimeString()}.</p>`

async function receive(req,res,host){
  res.setHeader('Cache-Control','no-store')
  res.setHeader('Content-Security-Policy',"default-src 'none'; style-src 'unsafe-inline'; frame-ancestors 'none'")
  const local=host==='127.0.0.1'
  if(req.headers.host!==host+':'+port)return res.writeHead(403).end()
  if(req.method==='GET'&&req.url==='/')return res.writeHead(200,{'Content-Type':'text/html; charset=utf-8'}).end(page(local))
  if(req.method!=='POST'||req.url!=='/api/family')return res.writeHead(404).end()
  if(req.headers.authorization!=='Bearer '+code)return res.writeHead(401).end()
  let body=''
  try{
    req.setEncoding('utf8')
    for await(const part of req){
      body+=part
      if(body.length>1048576)return res.writeHead(413).end()
    }
    if(!Array.isArray(JSON.parse(body)?.locations))throw Error()
    const request=new Request('http://localhost/api/family',{method:'POST',headers:{Authorization:'Bearer '+device},body})
    const r=await handle(request,sink)
    if(r.ok)count++
    last=r.ok?'Upload received at '+new Date().toLocaleTimeString():'No valid point (HTTP '+r.status+')'
    console.log(last)
    res.writeHead(r.status,{'Content-Type':'application/json'}).end(await r.text())
  }catch{last='Invalid Overland JSON';res.writeHead(400).end()}
}
for(const host of ['127.0.0.1',...hosts]){
 const server=createServer({requestTimeout:15000},(req,res)=>receive(req,res,host))
 server.on('error',err=>console.error('Receiver unavailable on',host,err.code))
 server.listen(port,host,async()=>{
  const base='http://'+host+':'+port
  const result=await fetch(base+'/')
  const denied=await fetch(endpoint(host),{method:'POST'})
  console.log(base,'status',result.status,'unauthorized upload',denied.status)
  if(host==='127.0.0.1'){
    const locations=[{type:'Feature',geometry:{type:'Point',coordinates:[0,0]},properties:{horizontal_accuracy:30,timestamp:new Date().toISOString()}}]
    const check=await fetch(endpoint(host),{method:'POST',headers:{Authorization:'Bearer '+code},body:JSON.stringify({locations})})
    if((await check.json()).result!=='ok')throw Error('Upload test failed')
    count=0;last='Waiting for your iPhone'
    console.log('Synthetic upload passed. Waiting for iPhone.')
  }
 })
}
setTimeout(()=>process.exit(0),30*60*1000)

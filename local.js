import {smoke} from './smoke.js'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {createServer} from 'node:http'
import {handle,hash} from './api.js'
import {pathToFileURL} from 'node:url'

export function localStore(path=':memory:'){
 const db=new DatabaseSync(path)
 db.exec(readFileSync(new URL('./schema.sql',import.meta.url),'utf8'))
 const insert=db.prepare('INSERT OR IGNORE INTO members VALUES (?,?,?,?,?,?,?,?,?,?)')
 for(const [id,name,family,age,lat,lng] of [
  ['a','小满','home',null],['b','林叔','home',2,31.239,121.493],
  ['c','阿梨','home',52,31.226,121.48],['d','安安','other',4,49.282,-123.12]]){
  const t=age?Date.now()-age*60000:0
  insert.run(id,family,name,hash(hash('demo-'+id)),t?hash('fixture-'+id):null,t,t,lat??null,lng??null,t?18:null)
 }
 const clause=(o,op)=>Object.keys(o).map(k=>k+op+'?')
 return {
  read(where){return db.prepare('SELECT * FROM members WHERE '+clause(where,'=').join(' AND ')).all(...Object.values(where))},
  update(where,data,lt={},lte={}){
   const filters=[...clause(where,'='),...clause(lt,'<'),...clause(lte,'<=')]
   return db.prepare('UPDATE members SET '+clause(data,'=').join(',')+' WHERE '+filters.join(' AND '))
     .run(...[data,where,lt,lte].flatMap(Object.values)).changes===1
  }
 }
}
export function server(store,env){
 return createServer(async(req,res)=>{
  try{
   if(!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(req.headers.host||'')){res.writeHead(403).end();return}
   if(req.url==='/api/family'){
    let body=''
    req.setEncoding('utf8')
    for await(const chunk of req){body+=chunk;if(body.length>1048576){res.writeHead(413).end();return}}
    const r=await handle(new Request('http://localhost/api/family',{method:req.method,headers:req.headers,body:req.method==='POST'?body:undefined}),store,env)
    res.writeHead(r.status,Object.fromEntries(r.headers)).end(Buffer.from(await r.arrayBuffer()))
    return
   }
   const type={'/':'text/html','/app.js':'text/javascript','/style.css':'text/css'}[req.url]
   if(!type||typeof type!=='string'){res.writeHead(404).end();return}
   res.writeHead(200,{'Content-Type':type+'; charset=utf-8','Cache-Control':'no-store'}).end(readFileSync('public'+(req.url==='/'?'/index.html':req.url)))
  }catch{res.writeHead(500).end()}
 })
}
if(import.meta.url===pathToFileURL(process.argv[1]).href){
 if(process.argv.includes('--phone-test'))await import('./lan-receiver.js')
 const port=Number(process.env.PORT||8787)
 server(localStore('demo.sqlite'),{demo:true,AMAP_KEY:process.env.AMAP_KEY}).listen(port,'127.0.0.1',()=>{
  smoke(port).catch(e=>{console.error(e);process.exit(1)})
  console.log('http://127.0.0.1:'+port)
  for(const id of 'abcd') console.log(id,hash('demo-'+id))
 })
}

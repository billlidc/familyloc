const $=id=>document.getElementById(id)
let access,device,state,selected,watch,objectURL,version=0,draw=0,level=2,offset=0
const zooms=[4,10,14,16]
const demoHost=['localhost','127.0.0.1'].includes(location.hostname)
$('demo').hidden=!demoHost
const msg=s=>$('msg').textContent=s
async function api(action,data={},key=access){
 const r=await fetch('/api/family',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json'},body:JSON.stringify({action,...data}),signal:AbortSignal.timeout?.(24000)})
 if(!r.ok) throw Error(r.status===401?'访问码或设备码无效':'请求未完成，请检查网络和服务配置')
 return action==='map'?r.blob():r.json()
}
function clearMap(){
 if(objectURL) URL.revokeObjectURL(objectURL)
 objectURL=null
 $('plot').replaceChildren()
 $('caption').textContent=''
}
async function map(){
 const seq=++draw
 clearMap()
 const rows=state.members
 const m=rows.find(x=>x.id===selected)
 $('tools').hidden=!m?.stamp
 $('plus').disabled=level===3
 $('minus').disabled=level===0
 if(!m?.stamp){$('plot').textContent='暂无共享位置';return}
 const caption=$('caption')
 if(state.map){
  try{
   const blob=await api('map',{id:selected,zoom:zooms[level]})
   if(seq!==draw)return
   const img=new Image()
   img.alt='高德地图 · '+m.name
   img.src=objectURL=URL.createObjectURL(blob)
   $('plot').append(img)
   return
  }catch{if(seq!==draw)return}
 }
 caption.textContent=(state.demo?'模拟位置 · ':'')+'相对位置示意（无底图） · 北 ↑'
 const factor=2**(zooms[level]-14)*1800
 rows.forEach((x,i)=>{
  if(!x.stamp)return
  const left=50+(x.lng-m.lng)*factor*Math.cos(m.lat*Math.PI/180)
  const top=50-(x.lat-m.lat)*factor*12/7
  if(left<6||left>94||top<10||top>89)return
  const b=document.createElement('button')
  b.textContent=String.fromCharCode(65+i)
  b.title=x.name
  b.className='pin'+(x===m?' on':'')
  b.style.left=left+'%';b.style.top=top+'%'
  b.onclick=()=>select(x.id)
  $('plot').append(b)
 })
}
function select(id){selected=id;render();map()}
function render(){
 const rows=state.members,me=rows.find(x=>x.id===state.me)
 $('members').replaceChildren()
 rows.forEach((x,i)=>{
  const b=document.createElement('button')
  b.className='person'+(selected===x.id?' on':'')
  b.innerHTML='<i></i><span><b></b><small></small><small></small></span><em></em>'
  b.querySelector('i').textContent=String.fromCharCode(65+i)
  b.querySelector('b').textContent=x.name+(me===x?' · 我':'')
  const age=Math.max(0,Math.floor((Date.now()+offset-x.stamp)/60000))
  const tag=b.querySelector('em')
  tag.textContent=!x.active?'已暂停':!x.stamp?'等待定位':age>=15?'已过期':'近期更新'
  tag.className=!x.stamp?'off':age<15?'fresh':''
  if(x.stamp){
   const [a,c]=b.querySelectorAll('small')
   a.textContent=(age?age+' 分钟前':'刚刚')+' · ±'+Math.round(x.accuracy)+' 米'
   c.textContent=new Date(x.stamp).toLocaleString()+' · '+x.lat.toFixed(5)+', '+x.lng.toFixed(5)
  }
  b.onclick=()=>select(x.id)
  $('members').append(b)
 })
 $('start').textContent=state.demo?'共享模拟位置':me.active?'用本机重新授权':'允许并开始共享'
 $('pause').hidden=!me.active
 $('native').hidden=state.demo
 $('hint').textContent=state.demo?'演示模式只使用虚构位置。':(me.active?'已开启。重新授权会替换设备并清空原位置。':'默认关闭。')+'网页仅在前台定位，刷新或关闭后停止采集，最后位置保留至暂停。家人可查看坐标，启用高德时坐标会发送至高德绘图。'
}
function clearCredentials(){
 $('secret').type='password';$('secret').value=''
 $('credentials').hidden=true
 $('copy').textContent='复制设备码'
}
$('hide').onclick=clearCredentials
$('endpoint').onclick=e=>e.target.select()
$('copy').onclick=async()=>{
 try{
  await navigator.clipboard.writeText($('secret').value)
  $('copy').textContent='已复制'
 }catch{
  $('secret').type='text'
  $('secret').select()
  msg('请手动复制设备码')
 }
}
function stop(){
 if(watch!=null)navigator.geolocation.clearWatch(watch)
 watch=device=null
 clearCredentials()
}
function logout(){
 ++version;++draw;stop();clearMap()
 access=state=selected=null
 $('members').replaceChildren()
 $('home').hidden=$('out').hidden=true
 $('login').hidden=false;msg('')
}
async function refresh(){
 const seq=++version
 try{
  const next=await api('list')
  if(seq!==version)return
  const old=state
  state=next;offset=next.now-Date.now()
  $('sync').textContent='已同步 '+new Date().toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})
  if(!next.members.find(m=>m.id===next.me)?.active&&!busy)stop()
  if(!next.members.some(m=>m.id===selected))selected=next.members.find(m=>m.stamp)?.id||next.me
  $('home').hidden=$('out').hidden=false;$('login').hidden=true
  render()
  if(JSON.stringify(old?.members)!==JSON.stringify(next.members))map()
 }catch(e){
  if(seq!==version)return
  $('sync').textContent='同步失败'
  if(state){++draw;clearMap();$('tools').hidden=true;$('members').replaceChildren();state=null}
  msg(e.message+'，请重新刷新')
 }
}
$('login').onsubmit=e=>{e.preventDefault();access=$('code').value.trim();$('code').value='';msg('');refresh()}
$('demo').onclick=async()=>{
 const bytes=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('demo-a'))
 $('code').value=Array.from(new Uint8Array(bytes),n=>n.toString(16).padStart(2,'0')).join('')
 $('login').requestSubmit()
}
$('out').onclick=logout
$('refresh').onclick=()=>{msg('');refresh()}
$('plus').onclick=()=>{level=Math.min(3,level+1);map()}
$('minus').onclick=()=>{level=Math.max(0,level-1);map()}
let busy=false
async function change(mode){
 if(busy||(!state&&mode!=='pause'))return
 busy=true
 ++version
 const key=access, demo=state?.demo
 stop();msg('')
 try{
  if(mode==='web'&&!demo&&!navigator.geolocation)throw Error('此浏览器无法定位')
  const result=await api(mode==='pause'?'pause':'resume')
  if(access!==key)return
  if(mode==='pause'){++draw;clearMap();$('members').replaceChildren();state=null;selected=null}
  if(mode==='pair'){
   $('endpoint').value=location.origin+'/api/family'
   $('secret').value=result.device
   $('credentials').hidden=false
  }
  if(mode==='web'){
   device=result.device;selected=state.me
   const send=async data=>{
    if(device!==result.device)return
    try{await api('report',data,device);if(device===result.device)refresh()}
    catch(e){if(device===result.device)msg(e.message)}
   }
   if(demo)await send({lat:31.231,lng:121.473,accuracy:12,stamp:result.since})
   else {
    let last=0
    watch=navigator.geolocation.watchPosition(p=>{
     if(p.timestamp-last<60000)return
     last=p.timestamp
     send({lat:p.coords.latitude,lng:p.coords.longitude,accuracy:p.coords.accuracy,stamp:Math.floor(p.timestamp)})
    },
    ()=>msg('未获得位置，请检查定位权限或暂停共享'),{maximumAge:0,timeout:30000})
   }
  }
  await refresh()
 }catch(e){msg(e.message+'。服务端状态未确认，请联网刷新后重试。')}
 finally{busy=false}
}
$('start').onclick=()=>change('web')
$('pair').onclick=()=>change('pair')
$('pause').onclick=()=>change('pause')
setInterval(()=>{if(access&&!document.hidden&&!busy&&$('login').hidden)refresh()},30000)
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&access&&$('login').hidden&&!busy)refresh()})

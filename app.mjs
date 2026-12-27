import {analyze,files,parse} from './io.mjs'
import {detail} from './engine.mjs'
import * as samples from './samples.mjs'
import {drawing,highlight} from './map.mjs'

const $=id=>document.getElementById(id)
const put=(id,s)=>{$(id).textContent=s}
const pressed=(id,v)=>$(id).setAttribute('aria-pressed',v)
const labels=[...document.querySelectorAll('[data-zh]')].map(e=>[e,e.textContent])
const num=x=>Math.abs(x)>0&&Math.abs(x)<0.005?x.toExponential(1):x.toLocaleString('en-US',{maximumFractionDigits:2})
const signed=x=>(x>0?'+':'')+num(x)
let zh=false,result,index,side=0,k=5
const t=(en,cn)=>zh?cn:en
const pos=v=>t('R'+(v.r+1)+' C'+(v.c+1),'第'+(v.r+1)+'行 '+(v.c+1)+'列')
function start(job,keep=false){
  const next=analyze(job,keep?result.selected.shift:undefined)
  result=next
  for(const key of ['imports','exports'])$(key).value=job[key]
  $('caps').open=false
  const {data}=result
  if(!keep){
    index=Math.max(0,data.rows.indexOf(data.priority[0]))
    side=0;k=5
  }
  k=Math.min(k,data.priority.length)
  $('k').max=data.priority.length
  for(const id of ['slide','mm'])[$(id).min,$(id).max]=job.range
  render()
}
function shift(v){
  const {model}=result
  result.selected=model.evaluate(v)
  result.data=detail(model.ctx,v)
  render()
}
function render(){
  const {model:{ctx},solution:s,selected:q,data}=result
  const {size,j}=ctx, e=data.ends[side]
  $('slide').value=$('mm').value=q.shift
  $('extent').innerHTML=j.range.map(v=>'<span>'+signed(v)+' mm</span>').join('')
  $('optimal').innerHTML=t('Minimax','最小化最坏值')+'<b>'+signed(s.shift)+' mm</b>'
  $('allowed').innerHTML=t('Best within limits','限额内最优')+'<b>'+(s.window?signed(s.allowed)+' mm':'—')+'</b>'
  $('allowed').disabled=!s.window
  pressed('optimal',q.shift===s.shift);pressed('allowed',q.shift===s.allowed)
  $('status').classList.toggle('warn',!q.fits)
  put('status',s.window?((q.fits?t('Within limits','满足限额'):t('Over limit','超出限额'))+
    t(' · feasible ',' · 可行范围 ')+s.window.map(signed).join(' … ')+' mm'):t('No shift meets both limits','范围内没有满足两项限额的偏移量'))
  put('limits',t('Import cap ','运入上限 ')+num(j.imports)+(q.importOK?' ✓':' ✕')+t(' · export cap ',' · 运出上限 ')+num(j.exports)+(q.exportOK?' ✓':' ✕')+' m³')
  const options=[]
  for(const key of ['imports','exports']){
    const v=s.alternatives[key]
    if(v)options.push((key==='imports'?t('Import ','运入 '):t('Export ','运出 '))+num(v.cap)+' m³ ('+signed(v.shift)+' mm)')
  }
  put('alternatives',s.window?'':options.length?
    t('Minimum single-cap changes · ','仅修改一项时所需的最低上限 · ')+options.join(t(' or ',' 或 ')):
    t('Changing one cap cannot fix this within input limits.','在输入范围内，仅修改一项限额无法满足要求。'))
  for(const [i,id] of ['low','high'].entries()){
    $(id).innerHTML=(i?t('Upper','上界'):t('Lower','下界'))+'<b>'+signed(data.ends[i].net)+'</b>'
    pressed(id,side===i)
  }
  $('totals').innerHTML='<div class="row"><b>'+t('Bank cut ','原状挖方 ')+num(e.cut)+' m³</b><b>'+
    t('Placed fill ','压实填方 ')+num(e.fill)+' m³</b></div>'+t('Height error ','高程误差 ')+signed(e.error)+
    ' mm · '+t('yield ','利用率 ')+num(e.yield/10)+'%'
  put('surface',side?t('Upper bound surface','上界地形'):t('Lower bound surface','下界地形'))
  put('stats',size.w+' × '+size.h+' · '+num(size.area)+' m² · '+size.unknown+t(' unknown',' 个未知'))
  put('source',(j.credit?'©swisstopo · ':'')+t('Grid step ','网格间距 ')+j.dx/1000+' × '+j.dy/1000+' m'+t(' · NW grade ',' · 西北角设计标高 ')+(j.base+q.shift)/1000+' m')
  $('map').setAttribute('aria-label',t('Earthwork grid. Arrow keys move across active cells.','土方网格，按方向键在有效单元间移动。'))
  $('map').setAttribute('viewBox','0 0 '+size.w+' '+size.h)
  $('map').innerHTML=drawing(ctx,e,q.shift)+'<g id="pins"></g>'
  rank()
}
function rank(){
  $('k').value=k
  const a=result.data.priority.slice(0,k)
  const gain=a.reduce((sum,v)=>sum+v.gain,0)
  put('gain',t('Min. reduction ≈ ','最小缩减量约 ')+num(gain)+' m³')
  $('rank').replaceChildren()
  a.slice(0,10).forEach((v,i)=>{
    const b=document.createElement('button')
    b.textContent=(i+1)+' · '+pos(v)+'  '+num(v.gain)
    b.onclick=()=>select(v)
    $('rank').append(b)
  })
  if(k>10)$('rank').append(t('First 10 shown. Full list in report.json.','仅显示前 10 项，完整列表见 report.json。'))
  focusCell()
}
function focusCell(){
  const {data}=result,v=data.rows[index],amount=side?v.right:v.left
  put('missing','')
  $('row').value=v.r+1
  $('col').value=v.c+1
  $('row').max=result.model.ctx.size.h
  $('col').max=result.model.ctx.size.w
  $('pins').innerHTML=highlight(v,data.priority,k)
  $('cell').innerHTML='<b>'+pos(v)+' · '+v.mode+' → '+(side?v.high:v.low)+'</b><br>'+
    t('Cut ','挖 ')+num(amount.cut)+t(' · fill ',' · 填 ')+num(amount.fill)+' m³'
  for(const [id,mode] of [['D','D'],['U','U'],['unknown','?']])pressed(id,v.mode===mode)
}
function select(v){
  if(!v)return
  index=result.data.rows.indexOf(v)
  focusCell()
}
$('find').onclick=()=>{
  const r=$('row').valueAsNumber-1,c=$('col').valueAsNumber-1
  const v=result.data.rows.find(a=>a.r===r&&a.c===c)
  if(v)select(v)
  else put('missing',t('No active cell here','此处没有有效单元'))
}
$('map').onclick=event=>{
  const p=new DOMPoint(event.clientX,event.clientY).matrixTransform($('map').getScreenCTM().inverse())
  select(result.data.rows.find(v=>v.r===Math.floor(p.y)&&v.c===Math.floor(p.x)))
}
$('map').onkeydown=event=>{
  if(event.key==='['||event.key===']'){
    event.preventDefault()
    const rows=result.data.rows
    return select(rows[(index+(event.key==='['?-1:1)+rows.length)%rows.length])
  }
  const move={ArrowUp:[-1,0],ArrowDown:[1,0],ArrowLeft:[0,-1],ArrowRight:[0,1]}[event.key]
  if(!move)return
  event.preventDefault()
  const rows=result.data.rows,v=rows[index]
  for(let i=1;i<=80;i++){
    const found=rows.find(w=>w.r===v.r+move[0]*i&&w.c===v.c+move[1]*i)
    if(found)return select(found)
  }
}
for(const [id,mode] of [['D','D'],['U','U'],['unknown','?']])$(id).onclick=()=>{
  const j=structuredClone(result.model.ctx.j),{r,c}=result.data.rows[index]
  j.mask[r]=j.mask[r].slice(0,c)+mode+j.mask[r].slice(c+1)
  $('site').value='custom'
  start(j,true)
}
$('budget').onsubmit=event=>{
  event.preventDefault()
  const j=structuredClone(result.model.ctx.j)
  for(const key of ['imports','exports'])j[key]=$(key).valueAsNumber
  $('site').value='custom'
  start(j,true)
  $('caps').querySelector('summary').focus()
}
$('site').onchange=()=>start(samples[$('site').value])
$('optimal').onclick=()=>shift(result.solution.shift)
$('allowed').onclick=()=>shift(result.solution.allowed)
$('slide').oninput=e=>shift(e.target.valueAsNumber)
$('mm').onchange=e=>{
  if(e.target.value&&e.target.validity.valid)shift(e.target.valueAsNumber)
  else e.target.value=result.selected.shift
}
$('k').onchange=e=>{
  if(e.target.value&&e.target.validity.valid)k=e.target.valueAsNumber
  rank()
}
$('low').onclick=()=>{side=0;render()}
$('high').onclick=()=>{side=1;render()}
$('lang').onclick=()=>{
  zh=!zh
  document.documentElement.lang=t('en','zh-Hans')
  document.title='GradeFold · '+t('Earthworks','土方平衡')
  for(const [el,en] of labels)el.textContent=t(en,el.dataset.zh)
  put('lang',t('简体中文','English'))
  render()
}
let requireCredit=false,readId=0
$('edit').onclick=()=>{
  const {z,mask,...rest}=result.model.ctx.j
  $('raw').value=JSON.stringify(rest,null,2).slice(0,-2)+',\n  "mask": '+JSON.stringify(mask)+
    ',\n  "z": [\n    '+z.map(r=>JSON.stringify(r)).join(',\n    ')+'\n  ]\n}'
  $('file').value=''
  readId++
  requireCredit=!!result.model.ctx.j.credit
  $('apply').disabled=$('file').disabled=$('raw').disabled=false
  put('error','')
  $('editor').showModal()
}
$('cancel').onclick=()=>$('editor').close()
$('file').onchange=async e=>{
  const file=e.target.files[0]
  if(!file)return
  const id=++readId
  $('raw').value=''
  $('apply').disabled=true
  if(file.size>131072)return put('error',t('Maximum 128 KiB','上限 128 KiB'))
  $('raw').disabled=$('file').disabled=true
  try{
    const raw=await file.text()
    if(id!==readId)return
    $('raw').value=raw
    requireCredit=raw.includes('©swisstopo')
    $('apply').disabled=false
    put('error','')
  }catch{put('error',t('Read failed','读取失败'))}
  finally{if(id===readId)$('raw').disabled=$('file').disabled=false}
}
$('raw').oninput=()=>{
  $('apply').disabled=!$('raw').value.trim()
  if($('raw').value.includes('©swisstopo'))requireCredit=true
}
$('apply').onclick=()=>{
  try{
    const j=parse($('raw').value)
    if(requireCredit&&!j.credit)throw Error('©swisstopo')
    start(j)
    $('site').value='custom'
    $('editor').close()
  }catch(e){put('error',t('Check input · ','请检查输入 · ')+(e instanceof SyntaxError?'JSON':e.message))}
}
for(const [id,name] of [['job','job.json'],['report','report.json'],['cells','cells.csv']]){
  $(id).onclick=()=>{
    const blob=new Blob([files(result)[name]],{type:id==='cells'?'text/csv':'application/json'})
    const a=document.createElement('a')
    a.href=URL.createObjectURL(blob)
    a.download=name
    a.click()
    setTimeout(()=>URL.revokeObjectURL(a.href),5000)
  }
}
start(samples.yard)

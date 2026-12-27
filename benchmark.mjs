import {solver,detail,solve} from './engine.mjs'
import {swiss,yard,saddle} from './samples.mjs'
import {json} from './io.mjs'
import {cpus} from 'node:os'
import assert from 'node:assert/strict'

const seed=976213
let state=seed
function rand(m){state=(Math.imul(state,1664525)+1013904223)>>>0;return state%m}
function random(n,i,stress=false){
  const row=()=>Array.from({length:n+1},()=>rand(stress?20000001:4001)-(stress?10000000:2000))
  return {...yard,imports:stress?260:300+110*(i%6),exports:stress?230:400+90*(i%4),base:0,dx:stress?100000:3500,dy:stress?100000:6000,
    z:Array.from({length:n+1},row),error:i%5*35,east:i*3,south:-12,
    yield:[600+2*i,980+2*i],range:stress?[-100000,100000]:[-950,950],
    mask:Array.from({length:n},()=>stress?'?'.repeat(n):
      Array.from({length:n},()=> '???????.DU'[rand(10)]).join(''))}
}
function stress(){
  const records=[]
  for(let i=0;i<4;i++){
    const job=random(80,i,true)
    if(i===0){
      for(const row of job.z){
        row[40]=0
        for(let c=41;c<=80;c++)row[c]=-row[80-c]
      }
      Object.assign(job,{mask:Array(80).fill('D'.repeat(40)+'U'.repeat(40)),south:0,
        yield:[1000,1000],imports:0,exports:0})
    }
    if(i===1)job.z=job.z.map(row=>row.map(v=>v%100))
    if(i===2)job.z=job.z.map((r,y)=>r.map((v,x)=>(x+y)%2?9999999:-9999999))
    const start=performance.now(),m=solver(job),s=m.solve(),d=detail(m.ctx,s.shift)
    const ms=performance.now()-start,MiB=process.resourceUsage().maxRSS/1024
    assert.equal(d.rows.length,6400)
    assert.equal(d.priority.length,i?6400:0)
    assert.equal(d.ends[0].net,s.lo)
    if(!i)assert.deepEqual(s.window,[0,0])
    assert.ok(ms<=5000&&MiB<256)
    records.push({i,shift:s.shift,window:s.window,ms,MiB})
  }
  return {seed,node:process.version,cpu:cpus()[0].model,records}
}
// Equal-area four-corner average of signed ground minus grade.
// The common area cancels. Round half down and clamp to the same bounds.
function benchmark(){
  const results=[]
  function compare(name,job){
    const m=solver(job),opt=m.solve(),d=detail(m.ctx,opt.shift)
    const y=Math.floor((job.yield[0]+job.yield[1])/2)
    const fixed=diag=>solve({...job,error:0,yield:[y,y],mask:job.mask.map(r=>r.replaceAll('?',diag))}).shift
    const mean=m.ctx.cells.reduce((a,v)=>a+v.a+v.b+v.d+v.e,0)/(4*m.ctx.cells.length)
    const corner=Math.max(job.range[0],Math.min(Math.ceil(mean-0.5),job.range[1]))
    const warp=d.rows.filter(v=>v.mode==='?').sort((a,b)=>Math.abs(b.warp)-Math.abs(a.warp))
    const gain=a=>a.slice(0,5).reduce((s,v)=>s+v.gain,0)
    const item={name,credit:job.credit,opt:m.evaluate(opt.shift),allowed:opt.allowed,
      D:m.evaluate(fixed('D')),U:m.evaluate(fixed('U')),corner:m.evaluate(corner),
      k:Math.min(warp.length,5),gain:gain(d.priority),warp:gain(warp)}
    assert.ok(item.gain+1e-7>=item.warp)
    results.push(item)
  }
  for(let i=0;i<48;i++)compare(String(i),random(10,i))
  compare('yard',yard);compare('swiss',swiss);compare('saddle',saddle)
  const summary={}
  for(const key of ['opt','D','U','corner']){
    const delta=results.map(v=>v[key].loss-v.opt.loss)
    assert.ok(delta.every(x=>x>=-1e-7))
    summary[key]={strict:delta.filter(x=>x>1e-7).length,
      violations:results.filter(v=>!v[key].fits).length,
      meanRegret:delta.reduce((a,b)=>a+b)/delta.length,maxRegret:Math.max(...delta)}
  }
  summary.visits={strict:results.filter(v=>v.gain>v.warp+1e-7).length,
    extra:results.reduce((s,v)=>s+v.gain-v.warp,0)}
  return {seed,summary,results}
}
process.stdout.write(json(process.argv[2]==='--stress'?stress():benchmark()))

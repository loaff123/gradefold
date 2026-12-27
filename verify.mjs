import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {parse,files,analyze} from './io.mjs'
import {solve,solver,validate,triangle} from './engine.mjs'
import * as samples from './samples.mjs'
const {yard,swiss,saddle}=samples
const near=(a,b)=>assert.ok(Math.abs(a-b)<=1e-7+1e-11*Math.abs(b),a+' vs '+b)
test('shipped inputs and credit',()=>{
  for(const [name,j] of Object.entries(samples)){
    assert.deepEqual(parse(readFileSync('examples/'+name+'.json','utf8')),j)
    assert.deepEqual(parse(files(analyze(j))['job.json']),j)
  }
  assert.equal(createHash('sha256').update(JSON.stringify(swiss.z)+'\n').digest('hex'),
    '667e490102168a66d6eae081b03cbbe855cb65c0ff3fae9a64c16f3dae04bd6a')
  for(const f of Object.values(files(analyze(swiss))))assert.ok(f.includes('©swisstopo'))
})
test('strict parser and grid limits',()=>{
  const raw=JSON.stringify(yard)
  for(const v of ['5e3','5000.0000000000000001','5000,"dx":5000','null','false'])
    assert.throws(()=>parse(raw.replace('5000',v)))
  for(const patch of [{dx:99},{base:NaN},{yield:[900,899]},{mask:['.']},{mask:['😀']},
    {exports:-1},{imports:0.1},{range:[1,0]},{error:5001},{x:1},{credit:'wrong'},
    {z:[[0,0],[0]]},{z:Array(82).fill([1,2])}])assert.throws(()=>validate({...saddle,...patch}))
  assert.throws(()=>analyze(yard,701))
})
test('saddle volume and exact limits',()=>{
  const {model,solution,data}=analyze(saddle)
  assert.equal(solution.shift,0)
  near(solution.loss,100/3)
  assert.deepEqual(solution.window,[-16,16])
  near(data.ends[0].cut,100/12)
  near(data.ends[0].fill,500/12)
  near(data.priority[0].gain,200/3)
  assert.equal(model.evaluate(17).fits,false)
  assert.equal(solve({...saddle,imports:0,exports:0}).allowed,null)
  assert.equal(solve({...saddle,range:[12,12]}).allowed,12)
})
test('asymmetric constraints and reproducible low/high witnesses',()=>{
  assert.deepEqual(solve(yard).window,[-3,1])
  assert.equal(solve(yard).allowed,-3)
  for(const j of Object.values(samples)){
    const {model,data,selected}=analyze(j)
    let prev=Infinity
    for(let i=0;i<=20;i++){
      const s=Math.round(j.range[0]+i*(j.range[1]-j.range[0])/20)
      const {lo,hi}=model.evaluate(s)
      assert.ok(lo<=hi&&hi<prev);prev=hi
    }
    for(const [k,e] of data.ends.entries()){
      const end=analyze({...j,z:j.z.map(a=>a.map(v=>v+e.error)),error:0,yield:[e.yield,e.yield],mask:e.mask},selected.shift)
      near(end.selected.hi,e.net)
      near(end.selected.lo,k?selected.hi:selected.lo)
      near(e.cut*e.yield/1000-e.fill,e.net)
    }
  }
})
test('cancellation cannot defeat a zero export cap',()=>{
  const j={...saddle,dx:1000,dy:1000,z:[[1,-9999997,3333332,3333332],[-9999997,-9999996,3333332,3333332]],
    mask:['D.D'],yield:[2000,2000],range:[0,1],imports:1,exports:0}
  const {solution,selected,data}=analyze(j,0)
  assert.deepEqual(solution.window,[1,1])
  assert.equal(selected.fits,false)
  assert.ok(data.ends[1].net>0&&data.ends[1].net<1e-16)
  const tri=triangle(-10000000,0,10000000)
  near(tri.cut,tri.fill)
})
test('all inspection subsets and results on 36 grids of four cells',()=>{
  let seed=50132
  const next=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)%4001)-2000
  for(let n=0;n<36;n++){
    const j={...saddle,z:Array.from({length:3},()=>Array.from({length:3},next)),mask:['??','??'],
      error:n*7,yield:[420+n,1120+n],east:n*5}
    const s=next()%500
    const {selected,data}=analyze(j,s),width=selected.hi-selected.lo
    const best=Array(5).fill(Infinity)
    for(let subset=0;subset<16;subset++){
      let worst=0
      for(let outcome=subset;;outcome=(outcome-1)&subset){
        const mask=[0,2].map(i=>[i,i+1].map(b=>subset&(1<<b)?outcome&(1<<b)?'D':'U':'?').join(''))
        const v=solver({...j,mask}).evaluate(s)
        worst=Math.max(worst,v.hi-v.lo)
        if(!outcome)break
      }
      const k=subset.toString(2).split('1').length-1
      best[k]=Math.min(best[k],worst)
      const chosen=data.priority.filter(v=>subset&(1<<(v.r*2+v.c)))
      near(worst,width-chosen.reduce((sum,v)=>sum+v.gain,0))
    }
    best.forEach((v,k)=>near(v,width-data.priority.slice(0,k).reduce((sum,a)=>sum+a.gain,0)))
  }
})
test('CLI verifies every byte and never overwrites',()=>{
  const tmp=mkdtempSync(join(tmpdir(),'gradefold-')),dir=join(tmp,'export')
  const run=op=>spawnSync(process.execPath,['cli.mjs',op,'examples/yard.json',dir,'-3']).status
  try{
    assert.equal(run('export'),0);assert.equal(run('export'),1)
    assert.equal(run('check'),0)
    for(const name of ['job.json','report.json','cells.csv']){
      const f=join(dir,name),b=readFileSync(f)
      writeFileSync(f,Buffer.alloc(b.length,32))
      assert.equal(run('check'),1)
      writeFileSync(f,b)
    }
  }finally{rmSync(tmp,{recursive:true})}
})
test('exact zero after summing opposing rational volumes',()=>{
  const j={...saddle,dx:100000,dy:100000,
    z:[[...Array(9).fill([1,-2]).flat(),4,4],[...Array(9).fill([-2,-2]).flat(),4,5]],
    mask:['D.'.repeat(9)+'D'],yield:[2000,2000],imports:0,exports:0}
  const a=analyze(j)
  assert.equal(a.selected.lo,0)
  assert.equal(a.selected.fits,true)
})
test('near cancellation preserves sign in the witness',()=>{
  const cells=[...Array(27).fill([1,-2,-2]),[999,999,999],[1,-9991457,-9991457],[6000000,7000000,7000000]]
  const job={...saddle,dx:100000,dy:100000,
    z:[cells.flatMap(([a,b])=>[a,b]),cells.flatMap(([,b,c])=>[b,c])],
    mask:['D.'.repeat(29)+'D'],yield:[999,999],imports:0,exports:0}
  const a=analyze(job,0)
  assert.ok(Math.abs(a.selected.hi*300*9991458**2+1)<1e-12)
  assert.equal(a.data.ends[0].net,a.selected.hi)
  assert.equal(a.selected.fits,false)
})
test('minimal one-cap repairs and impossible budgets',()=>{
  const job={...saddle,imports:0,exports:0}
  const {alternatives}=solve(job)
  for(const key of ['imports','exports']){
    const {cap,shift}=alternatives[key]
    assert.equal(cap,67)
    assert.ok(solver({...job,[key]:cap}).evaluate(shift).fits)
    assert.equal(solve({...job,[key]:cap-1}).window,null)
  }
  const huge={...job,dx:100000,dy:100000,z:Array.from({length:81},()=>Array(81).fill(10000000)),
    base:-10000000,range:[0,0],yield:[2000,2000],mask:Array(80).fill('D'.repeat(80))}
  assert.deepEqual(solve(huge).alternatives,{imports:null,exports:null})
})

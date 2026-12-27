// Lengths are integer mm. Export/import are expressed in compacted m³.
export const CREDIT='©swisstopo'
const KEYS='base dx dy east error exports imports mask range south yield z'
const SCALE=1n<<48n
const DEN=6000000000000n
const int=(v,lo,hi)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi
function need(cond,key){if(!cond)throw Error(key)}
export function validate(j){
  need(j && typeof j==='object' && !Array.isArray(j)&&Object.keys(j).filter(key=>key!=='credit').sort().join('|')===KEYS.replaceAll(' ','|'),'fields')
  if(Object.hasOwn(j,'credit'))need(j.credit===CREDIT,'credit')
  const {dx,dy,z,mask,base,east,south,error,range}=j
  need(int(dx,100,100000)&&int(dy,100,100000),'spacing')
  need(int(base,-10000000,10000000)&&[east,south].every(v=>int(v,-10000,10000)),'plane')
  need(int(error,0,5000),'error')
  for(const [key,lo,hi] of [['range',-100000,100000],['yield',100,2000]]){
    const a=j[key]
    need(Array.isArray(a)&&a.length===2&&int(a[0],lo,hi)&&int(a[1],a[0],hi),key)
  }
  need(int(j.imports,0,1e12)&&int(j.exports,0,1e12),'limits')
  need(Array.isArray(z)&&int(z.length,2,81)&&Array.isArray(z[0])&&int(z[0].length,2,81),'size')
  const w=z[0].length-1, h=z.length-1
  for(const row of z){
    need(Array.isArray(row)&&row.length===w+1,'grid')
    for(const v of row)need(int(v,-10000000,10000000),'height')
  }
  need(Array.isArray(mask)&&mask.length===h,'mask')
  let count=0,unknown=0
  for(const row of mask){
    need(typeof row==='string'&&row.length===w&&!/[^DU?.]/.test(row),'mask')
    for(const c of row){count+=Number(c!=='.');unknown+=Number(c==='?')}
  }
  need(count>0,'empty')
  return {w,h,count,unknown,area:count*dx*dy/1e6}
}
export function prepare(j){
  const size=validate(j), cells=[]
  const z=j.z.map((row,y)=>row.map((v,x)=>v-j.base-x*j.east-y*j.south))
  for(let r=0;r<size.h;r++)for(let c=0;c<size.w;c++){
    const mode=j.mask[r][c]
    if(mode==='.')continue
    const a=z[r][c],b=z[r][c+1],d=z[r+1][c],e=z[r+1][c+1]
    // D joins NW to SE. Both triangulations agree on the edges.
    const warp=a+e-b-d
    const low=mode==='?'?(warp>0?'U':'D'):mode
    const high=mode==='?'?(warp>0?'D':'U'):mode
    cells.push({r,c,mode,a,b,e,d,warp,low,high})
  }
  return {j,size,cells,area:BigInt(j.dx)*BigInt(j.dy)}
}
// Three times the mean cut and fill depths on a triangle have
// numerator p and n and common denominator d. All quantities in mm.
function parts(a,b,c){
  if(a>b){const t=a;a=b;b=t}
  if(b>c){const t=b;b=c;c=t}
  if(a>b){const t=a;a=b;b=t}
  const sum=BigInt(a+b+c)
  if(a>=0)return [sum,0n,1n]
  if(c<=0)return [0n,-sum,1n]
  if(b<=0){
    const m=BigInt(c), p=m*m*m, d=BigInt(c-a)*BigInt(c-b)
    return [p,p-sum*d,d]
  }
  const m=BigInt(-a), n=m*m*m, d=BigInt(b-a)*BigInt(c-a)
  return [n+sum*d,n,d]
}
export function triangle(a,b,c){
  const [p,n,d]=parts(a,b,c)
  return {cut:Number(p)/Number(d)/3000,fill:Number(n)/Number(d)/3000}
}
function each(cell,diag,t,fn){
  const a=cell.a-t,b=cell.b-t,e=cell.e-t,d=cell.d-t
  if(diag==='D'){fn(a,b,e);fn(a,e,d)}
  else {fn(a,b,d);fn(b,e,d)}
}
function visit(ctx,side,s,fn){
  const t=s+(side===0?ctx.j.error:-ctx.j.error)
  for(const cell of ctx.cells)each(cell,side===0?cell.low:cell.high,t,fn)
}
// Enclose every fractional term. Truncation toward zero costs less
// than one fixed-point unit per inexact division.
function bound(ctx,side,s){
  let x=0n,err=0n
  const y=BigInt(ctx.j.yield[side])
  visit(ctx,side,s,(a,b,c)=>{
    const [p,n,d]=parts(a,b,c)
    const v=(p*y-n*1000n)*SCALE
    x+=v/d
    if(d!==1n)err++
  })
  return {side,s,x,err}
}
function sumFractions(terms){
  while(terms.length>1){
    const tmp=[]
    for(let i=0;i<terms.length;i+=2){
      if(i+1===terms.length){tmp.push(terms[i]);continue}
      const [a,b]=terms[i], [c,d]=terms[i+1]
      tmp.push([a*d+b*c,b*d])
    }
    terms=tmp
  }
  return terms[0]
}
const sign=x=>x===0n?0:x>0n?1:-1
function compare(ctx,values,target){
  let v=-BigInt(target)*DEN*SCALE,e=0n
  for(const a of values){v+=a.x*ctx.area;e+=a.err*ctx.area}
  if(v>e || v< -e || !e)return sign(v)
  // Exact equality and nearly coincident thresholds use balanced
  // rational summation. Group equal denominators before multiplying.
  return sign(exact(ctx,values,target)[0])
}
function exact(ctx,values,target){
  const sums=new Map([[1n,-BigInt(target)*DEN]])
  for(const {side,s} of values){
    const y=BigInt(ctx.j.yield[side])
    visit(ctx,side,s,(a,b,c)=>{
      const [p,n,d]=parts(a,b,c)
      sums.set(d,(sums.get(d)??0n)+(p*y-n*1000n)*ctx.area)
    })
  }
  return sumFractions([...sums].map(([d,num])=>[num,d]))
}
function display(ctx,v){
  if(v.err&&v.x<=v.err&&v.x>=-v.err){
    const [a,b]=exact(ctx,[v],0)
    return Number((a<<160n)/b)/2**160/Number(DEN)
  }
  return Number(v.x*ctx.area)/Number(DEN*SCALE)
}
function firstTrue(left,right,predicate){
  let a=left,b=right+1
  while(a<b){
    const mid=Math.floor((a+b)/2)
    if(predicate(mid))b=mid
    else a=mid+1
  }
  return a
}
export function solver(job){
  job=structuredClone(job)
  const ctx=prepare(job),[a,b]=job.range
  const cache=[new Map(),new Map()]
  const at=(side,s)=>{
    const map=cache[side]
    if(!map.has(s))map.set(s,bound(ctx,side,s))
    return map.get(s)
  }
  function evaluate(s){
    need(int(s,a,b),'shift')
    const [low,high]=[at(0,s),at(1,s)]
    const [lo,hi]=[low,high].map(v=>display(ctx,v))
    const importOK=compare(ctx,[low],-job.imports)>=0
    const exportOK=compare(ctx,[high],job.exports)<=0
    return {shift:s,lo,hi,loss:Math.max(-lo,hi),importOK,exportOK,fits:importOK&&exportOK}
  }
  function solve(){
    const pivot=firstTrue(a,b,s=>compare(ctx,[at(0,s),at(1,s)],0)<=0)
    const shift=pivot===a?a:pivot>b?b:
      compare(ctx,[at(1,pivot-1),at(0,pivot)],0)<=0?pivot-1:pivot
    const first=firstTrue(a,b,s=>compare(ctx,[at(1,s)],job.exports)<=0)
    const last=firstTrue(a,b,s=>compare(ctx,[at(0,s)],-job.imports)<0)-1
    const window=first<=last?[first,last]:null
    const allowed=window?Math.min(last,Math.max(first,shift)):null
    // At the first shift respecting exports the import requirement is
    // smallest. Dually the last import-safe shift needs least export.
    function replace(side,s){
      if(s<a||s>b)return null
      const value=at(side,s)
      const cap=firstTrue(0,1e12,v=>side===0?compare(ctx,[value],-v)>=0:compare(ctx,[value],v)<=0)
      return cap<=1e12?{cap,shift:s}:null
    }
    const alternatives=window?{}:{imports:replace(0,first),exports:replace(1,last)}
    return {...evaluate(shift),window,allowed,pivot,alternatives,
      checks:[...new Set([a,b,shift-1,shift,shift+1,first-1,first,last,last+1])]
        .filter(x=>x>=a&&x<=b).sort((x,y)=>x-y).map(evaluate)}
  }
  return {ctx,evaluate,solve}
}
export const solve=job=>solver(job).solve()
export function amount(ctx,cell,side,shift,diag){
  let cut=0,fill=0
  const j=ctx.j
  each(cell,diag,shift+(side===0?j.error:-j.error),(a,b,c)=>{
    const [p,n,d]=parts(a,b,c)
    cut+=Number(p)/Number(d)
    fill+=Number(n)/Number(d)
  })
  const factor=j.dx*j.dy/6e9
  cut*=factor;fill*=factor
  return {cut,fill,net:cut*j.yield[side]/1000-fill}
}
// Difference between the two triangulations at one endpoint.
// A common factor dx*dy/DEN cancels in the ordering.
function difference(ctx,cell,side,shift){
  const terms=[], y=BigInt(ctx.j.yield[side])
  const t=shift+(side===0?ctx.j.error:-ctx.j.error)
  for(const diag of [cell.low,cell.high]){
    each(cell,diag,t,(a,b,c)=>{
      const [p,n,d]=parts(a,b,c)
      terms.push([(p*y-n*1000n)*(diag===cell.low?-1n:1n),d])
    })
  }
  return sumFractions(terms)
}
const cmp=([a,b],[c,d])=>sign(a*d-b*c)
export function detail(ctx,shift){
  need(int(shift,...ctx.j.range),'shift')
  const rows=[],priority=[],keys=new Map()
  const ends=[0,1].map(side=>({cut:0,fill:0,error:side?ctx.j.error:-ctx.j.error,
    yield:ctx.j.yield[side],mask:ctx.j.mask.map(r=>[...r])}))
  for(const cell of ctx.cells){
    const {r,c,mode,warp,low,high}=cell
    const left=amount(ctx,cell,0,shift,low),right=amount(ctx,cell,1,shift,high)
    let rise=0,drop=0,weight=[0n,1n]
    if(mode==='?'&&warp!==0){
      const l=difference(ctx,cell,0,shift),h=difference(ctx,cell,1,shift)
      const value=([a,b])=>Number(a*ctx.area)/Number(b*DEN)
      rise=value(l);drop=value(h)
      weight=cmp(l,h)<0?l:h
    }
    const row={r,c,mode,warp,low,high,left,right,rise,drop,gain:Math.min(rise,drop)}
    if(mode==='?')keys.set(row,weight)
    rows.push(row)
    if(mode==='?')priority.push(row)
    for(let side=0;side<2;side++){
      const v=side?right:left, out=ends[side]
      out.cut+=v.cut;out.fill+=v.fill
      out.mask[r][c]=side?high:low
    }
  }
  for(const end of ends){
    end.mask=end.mask.map(r=>r.join(''))
    end.net=display(ctx,bound(ctx,Number(end===ends[1]),shift))
  }
  priority.sort((a,b)=>cmp(keys.get(b),keys.get(a))||a.r-b.r||a.c-b.c)
  return {shift,ends,rows,priority}
}

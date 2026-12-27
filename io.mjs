import {solver,validate,detail} from './engine.mjs'
export function parse(raw){
  if(raw.length>131072||raw.includes('\\'))throw Error('encoding')
  const job=JSON.parse(raw)
  const outside=raw.replace(/"[^"]*"/g,'')
  if(/[eE.]/.test(outside)||outside.split(':').length!==Object.keys(job).length+1)
    throw Error('numeric syntax or duplicate key')
  validate(job)
  return job
}
export const json=obj=>JSON.stringify(obj,null,2)+'\n'
export function analyze(job,s){
  const model=solver(job),solution=model.solve()
  const shift=s??solution.shift
  const selected=model.evaluate(shift)
  const data=detail(model.ctx,shift)
  return {model,solution,selected,data}
}
export function files({model,solution,selected,data}){
  const {j,size}=model.ctx, credit=j.credit||''
  const report={model:'GradeFold 1',indexBase:0,credit,size,solution,selected,ends:data.ends,
    visits:data.priority.map(({r,c,gain})=>({r,c,gain}))}
  const table=['row0,col0,mode,warp_mm,low,low_cut_m3,low_fill_m3,low_net_m3,high,high_cut_m3,high_fill_m3,high_net_m3,rise_m3,drop_m3,gain_m3,shift_mm,credit']
  for(const {r,c,mode,warp,low,high,left,right,rise,drop,gain} of data.rows)
    table.push([r,c,mode,warp,low,left.cut,left.fill,left.net,high,right.cut,right.fill,right.net,rise,drop,gain,selected.shift,credit].join(','))
  return {'job.json':JSON.stringify(j)+'\n','report.json':json(report),'cells.csv':table.join('\n')+'\n'}
}

// Draw each half-plane clipped to a mesh triangle. Coordinates use one
// diagram unit per grid cell so narrow cells are still selectable.
function region(tri,sign){
  let d=''
  const add=(x,y)=>{d+=(d?'L':'M')+x+' '+y}
  for(let i=0;i<3;i++){
    const [x,y,h]=tri[i],[u,v,z]=tri[(i+1)%3]
    if(sign*h>=0)add(x,y)
    if(h*z<0){
      const f=h/(h-z)
      add(x+f*(u-x),y+f*(v-y))
    }
  }
  return d?d+'Z':''
}
export function drawing(ctx,end,shift){
  let cut='',fill='',lines='',level=''
  const t=shift-end.error
  for(const {r,c,a,b,e,d} of ctx.cells){
    const A=[c,r,a-t],B=[c+1,r,b-t],C=[c+1,r+1,e-t],D=[c,r+1,d-t]
    const down=end.mask[r][c]==='D'
    lines+='M'+c+' '+r+'h1v1h-1Z'+(down?'l1 1':'m0 1l1 -1')
    for(const tri of down?[[A,B,C],[A,C,D]]:[[A,B,D],[B,C,D]]){
      if(tri.every(v=>v[2]===0))level+=region(tri,1)
      else {cut+=region(tri,1);fill+=region(tri,-1)}
    }
  }
  return '<path class="orange" d="'+cut+'"/><path class="blue" d="'+fill+
    '"/><path class="grey" d="'+level+'"/><path class="lines" d="'+lines+'"/>'
}
export function highlight({r,c},priority,k){
  let d='<rect x="'+(c+0.035)+'" y="'+(r+0.035)+'" width=".93" height=".93"/>'
  priority.slice(0,Math.min(k,10)).forEach((cell,i)=>{
    d+='<g transform="translate('+(cell.c+.5)+' '+(cell.r+.5)+')">'+
      '<circle r=".285"/><text y=".105">'+(i+1)+'</text></g>'
  })
  return d
}

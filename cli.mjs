import {readFileSync,writeFileSync,mkdirSync,readdirSync,lstatSync} from 'node:fs'
import {join} from 'node:path'
import {parse,analyze,files} from './io.mjs'
import {yard} from './samples.mjs'
function run([op,path,dir,shift,...rest]){
  if(op==='demo'&&path===undefined){
    process.stdout.write(files(analyze(yard))['report.json'])
    return
  }
  const solve=op==='solve'
  if(!path||rest.length||(solve?shift!==undefined:(!dir||!['export','check'].includes(op))))
    throw Error('demo | solve FILE [MM] | export FILE NEW_DIR [MM] | check FILE DIR [MM]')
  if(solve)shift=dir
  if(shift!==undefined&&!/^-?\d+$/.test(shift))throw Error('integer mm')
  const stat=lstatSync(path)
  if(!stat.isFile()||stat.size>131072)throw Error('job file')
  const bundle=files(analyze(parse(readFileSync(path,'utf8')),shift===undefined?undefined:Number(shift)))
  if(solve)return process.stdout.write(bundle['report.json'])
  if(op==='export')mkdirSync(dir)
  else if(!lstatSync(dir).isDirectory()||readdirSync(dir).length!==Object.keys(bundle).length)throw Error('directory')
  for(const [name,value] of Object.entries(bundle)){
    const f=join(dir,name),bytes=Buffer.from(value)
    if(op==='export')writeFileSync(f,bytes,{flag:'wx'})
    else {
      const info=lstatSync(f)
      if(!info.isFile()||info.size!==bytes.length||!readFileSync(f).equals(bytes))throw Error('mismatch '+name)
    }
  }
  console.log(op+' OK')
}
try{run(process.argv.slice(2))}catch(e){console.error(e.message);process.exitCode=1}

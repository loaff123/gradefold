import {readFileSync} from 'node:fs'
import {triangle,solve} from './engine.mjs'
const cases=JSON.parse(readFileSync(0,'utf8'))
console.log(JSON.stringify(cases.map(({tri,job})=>tri?triangle(...tri):solve(job))))

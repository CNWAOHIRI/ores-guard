import fs from 'node:fs'
import {createInterface} from 'node:readline'
import {Guard} from './guard.mjs'
export async function audit(file){
 const stat=fs.lstatSync(file)
 if(!stat.isFile()||stat.size>32*1024*1024)throw Error('Expected regular JSONL file up to 32 MiB')
 let now=0
 const g=new Guard({mode:'enforce',dailyBudgetUSD:1e6,clock:()=>now})
 const out={events:0,totalMicros:0,candidateMicros:0,reused:0,blocked:0,conflicts:0}
 try{
 for await(const line of createInterface({input:fs.createReadStream(file),crlfDelay:Infinity})){
 if(!line.trim())continue
 let e
 try{e=JSON.parse(line)}catch{}
 const bad=()=>{throw Error('Invalid log event '+(out.events+1))}
 if(!e||!Number.isSafeInteger(e.ts)||e.ts<now||e.ts>8640000000000000||!Number.isSafeInteger(e.costMicros)||e.costMicros<0||e.costMicros>1e9||!['ok','verified','permanent','cacheable'].every(k=>typeof e[k]==='boolean')||!['scope','state','action'].every(k=>typeof e[k]==='string'&&e[k].trim()&&e[k].length<=256)||e.verified&&!e.ok||e.ok&&e.permanent)bad()
 now=e.ts
 const eligible=e.cacheable&&typeof e.resultId==='string'&&e.resultId.length>0&&e.resultId.length<=256
 const r=await g.run({scope:e.scope,action:e.action,state:e.state,cacheable:eligible,maxMicros:0},()=>({ok:e.ok,verified:e.verified,permanent:e.permanent,value:e.resultId,costMicros:0}))
 out.events++;out.totalMicros+=e.costMicros
 if(r.status!=='executed'){
 out[r.status]++
 if(r.status==='blocked'?e.ok:!e.ok||!e.verified||e.resultId!==r.result.value)out.conflicts++
 else out.candidateMicros+=e.costMicros
 }
 }
 if(!out.events)throw Error('Empty log')
 return out
 }finally{g.close()}
}

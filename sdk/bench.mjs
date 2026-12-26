import {Fleet} from './fleet.mjs'
import fs from 'node:fs'
import assert from 'node:assert/strict'
import {setImmediate as tick} from 'node:timers/promises'
const arms=['private','shared','singleflight','ores']
async function run(n,pattern,arm){
 const cap=pattern==='limited'?Math.floor(n/4)*10:1000000
 const f=arm==='ores'?new Fleet({mode:'enforce',dailyBudgetUSD:cap/1e6}):null
 const cache=new Map(),pending=new Map()
 let calls=0,correct=0,blocked=0,spent=0
 const t=performance.now()
 for(let w=0;w<4;w++){
 await Promise.all(Array.from({length:n},async(_,i)=>{
 const scope='tenant'+i%2
 const state=String(pattern==='unique'?w*n+i:pattern==='burst'?w*n+Math.floor(i/10):pattern==='warm'?i:Math.floor(i/4))
 const req={scope,action:'inspect',state,maxMicros:10,cacheable:true}
 const key=JSON.stringify([scope,req.action,state,10,arm==='private'?i:null])
 const value=scope+'-'+state
 async function work(){calls++;await tick();return {ok:true,verified:true,costMicros:10,value}}
 async function simple(){
 if(cache.has(key))return structuredClone(cache.get(key))
 if(arm==='singleflight'&&pending.has(key))return structuredClone(await pending.get(key))
 if(spent+10>cap)return null
 spent+=10
 const p=work()
 if(arm==='singleflight')pending.set(key,p)
 try{const r=await p;if(r.ok&&r.verified)cache.set(key,structuredClone(r));return r}
 finally{pending.delete(key)}
 }
 const r=f?(await f.run(req,work)).result:await simple()
 if(!r)blocked++
 else {assert.equal(r.value,value);correct++}
 }))
 }
 const ms=performance.now()-t
 if(f){spent=f.report().spent;f.close()}
 assert.equal(spent,calls*10);assert(spent<=cap)
 if(pattern!=='limited')assert.equal(correct,n*4)
 return {n,pattern,arm,calls,correct,blocked,spent,ms}
}
const rows=[]
for(const n of [10,25,50,100]){
 for(const pattern of ['unique','warm','burst','mixed','limited']){
 const series=arms.map(()=>[])
 for(let round=0;round<5;round++)for(let j=0;j<4;j++){
 const i=(round+j)%4
 series[i].push(await run(n,pattern,arms[i]))
 }
 for(const s of series){
 assert(s.every(r=>r.calls===s[0].calls&&r.correct===s[0].correct))
 rows.push({...s[0],ms:+s.map(r=>r.ms).sort((a,b)=>a-b)[2].toFixed(3)})
 }
 }
 console.log(n,'agents complete')
}
const comparisons=rows.filter(r=>r.arm==='ores').map(r=>{
 const find=arm=>rows.find(x=>x.n===r.n&&x.pattern===r.pattern&&x.arm===arm)
 const b=find('singleflight')
 return {agents:r.n,pattern:r.pattern,private:find('private').calls,shared:find('shared').calls,singleflight:b.calls,ores:r.calls,served:r.correct,blocked:r.blocked,deltaServed:r.correct-b.correct,baselineMs:b.ms,oresMs:r.ms}
})
const wins=comparisons.filter(r=>r.ores<r.singleflight&&r.deltaServed>=0).length
const ties=comparisons.filter(r=>r.ores===r.singleflight&&r.deltaServed===0).length
console.table(comparisons)
console.log({wins,ties})
fs.writeFileSync('summary.json',JSON.stringify({wins,ties,comparisons,rows},null,2))
fs.writeFileSync('dashboard.html',`<!doctype html><meta charset=utf-8><meta name=viewport content="width=device-width, initial-scale=1"><title>Ores Tech | Fleet</title><style>body{background:#10232b;color:#effaf8;max-width:1160px;margin:5vh auto;padding:16px;font:16px/1.5 system-ui}strong,th{color:#70e1c3}div{overflow:auto}table{width:100%;border-collapse:collapse;background:#18333d}td,th{padding:9px;text-align:right;font-variant-numeric:tabular-nums;border-bottom:1px solid #33505a}p{color:#bfd2d7}</style><strong>ORES TECH / GUARD 0.4</strong><h1>${wins} of 20 comparisons won · ${ties} tied</h1><p>A win requires fewer calls with at least as many valid responses as shared caching with concurrent request merging. Ties compare calls and valid responses only.</p><div><table><tr>${Object.keys(comparisons[0]).map(k=>'<th>'+k+'</th>').join('')}</tr>${comparisons.map(r=>'<tr>'+Object.values(r).map(v=>'<td>'+v+'</td>').join('')+'</tr>').join('')}</table></div><p>Four waves per trial. Call counts by strategy, Guard requests served and blocked, difference in served requests versus singleflight, median elapsed milliseconds over five trials. Limited workloads include denied requests. Shared budgets apply to every strategy. Simulated read-only agents in one Node process. No API billing.</p>`)

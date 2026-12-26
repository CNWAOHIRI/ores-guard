import test from 'node:test'
import assert from 'node:assert/strict'
import {Guard} from './guard.mjs'
import fs from 'node:fs'
import os from 'node:os'
const x={scope:'tenant1',action:'read',state:'v1',maxMicros:10}
const good=()=>({ok:true,verified:true,costMicros:7,value:{a:1}})
const fail=()=>({ok:false,permanent:true,costMicros:8})
const run=(g,f=good,p={})=>g.run({...x,...p},f)
const guard=p=>new Guard({mode:'enforce',...p})
test('shadow always executes and counts once',async()=>{
 const g=new Guard({dailyBudgetUSD:0})
 await run(g,fail);assert.equal((await run(g)).status,'executed');assert.equal(g.report().potential,15)
})
test('permanent repeat, changed input and scope',async()=>{
 const g=guard();await run(g,fail)
 assert.equal((await run(g)).reason,'unchanged')
 for(const p of [{state:'v2'},{scope:'tenant2'}])assert.equal((await run(g,good,p)).status,'executed')
})
test('alternation',async()=>{
 const g=guard();await run(g,fail);await run(g,fail,{action:'build'})
 assert.equal((await run(g)).reason,'cycle')
})
test('transient retries bounded',async()=>{
 const g=guard({maxRetries:1,retryPolicy:'block'}),f=()=>({ok:false,costMicros:0})
 await run(g,f);assert.equal((await run(g,f)).status,'executed')
 assert.equal((await run(g)).reason,'retryLimit')
})
test('recovered retry clears failure',async()=>{
 const g=guard();await run(g,()=>({ok:false,costMicros:1}));await run(g)
 assert.equal((await run(g)).reason,null)
})
test('verified opt-in cache, copy isolation and expiry',async()=>{
 let time=0;const g=guard({clock:()=>time,ttlMs:20}),p={cacheable:true}
 await run(g,()=>({...good(),verified:false}),p)
 const a=await run(g,good,p);assert.equal(a.status,'executed');a.result.value.a=2
 const b=await run(g,good,p);assert.equal(b.status,'reused');assert.equal(b.result.value.a,1);assert.equal(b.result.costMicros,0)
 time=21;assert.equal((await run(g,good,p)).status,'executed')
 assert.equal((await run(g)).status,'executed')
})
test('parallel reservations, exact limit and refund',async()=>{
 const g=guard({dailyBudgetUSD:.000010})
 const a=run(g);assert.equal((await run(g)).reason,'budget');await a
 assert.equal((await run(g,()=>({ok:true,costMicros:3}),{maxMicros:3})).status,'executed')
})
test('restart and UTC reset',async()=>{
 const dir=fs.mkdtempSync(os.tmpdir()+'/guard-')
 let time=0;const p={dailyBudgetUSD:.000010,file:dir+'/g.sqlite',clock:()=>time}
 let g=guard(p);await run(g);g.close();g=guard(p)
 assert.equal((await run(g)).reason,'budget');time+=86400000
 assert.equal((await run(g)).status,'executed');g.close();fs.rmSync(dir,{recursive:true})
})
test('unknown charge retained',async()=>{
 const g=guard({dailyBudgetUSD:.000010})
 await assert.rejects(run(g,()=>{throw Error('offline')}))
 assert.equal((await run(g)).reason,'budget');assert.equal(g.report().unknownCharges,1)
})
test('invalid input and overrun',async()=>{
 const g=guard();await assert.rejects(run(g,good,{maxMicros:-1}))
 await run(g,good,{maxMicros:1});assert.equal(g.report().overruns,1)
})
test('three-step and five-step cycles',async()=>{
 for(const size of [3,5]){
 const g=guard()
 for(let i=0;i<size;i++)await run(g,fail,{action:String(i)})
 assert.equal((await run(g,fail,{action:'0'})).reason,'cycle');g.close()
 }
})
test('budget stop is reported separately',async()=>{
 const g=new Guard({dailyBudgetUSD:0});await run(g)
 assert.equal(g.report().budgetSuccess,1);assert.equal(g.report().flaggedSuccessful,0)
})
test('third attempt recovers with default policy',async()=>{
 const g=guard();for(let i=0;i<2;i++)await run(g,()=>({ok:false,costMicros:1}))
 assert.equal((await run(g)).result.ok,true)
})
test('100 simultaneous reservations fit ten slots',async()=>{
 const g=guard({dailyBudgetUSD:0.0001})
 const rows=await Promise.all(Array.from({length:100},(_,i)=>run(g,good,{state:String(i)})))
 assert.equal(rows.filter(r=>r.status==='executed').length,10)
 assert.equal(g.report().spent,70);g.close()
})
test('warning policy permits late recovery',async()=>{
 const g=guard()
 for(let i=0;i<6;i++)await run(g,()=>({ok:false,costMicros:1}))
 assert.equal((await run(g)).result.ok,true);assert(g.report().warnings>0)
})
test('cache ignores changed revision, action and tenant',async()=>{
 const g=guard(),p={cacheable:true}
 await run(g,good,p)
 for(const change of [{scope:'second'},{action:'write'},{state:'updated'}])
 assert.equal((await run(g,good,{...p,...change})).status,'executed')
})
test('aggregate report omits payloads and identifiers',async()=>{
 const g=guard()
 await run(g,()=>({...good(),value:'PRIVATE'}),{scope:'PRIVATE',cacheable:true})
 assert(!JSON.stringify(g.report()).includes('PRIVATE'))
})
test('bad charge cannot release reserved budget',async()=>{
 const g=guard({dailyBudgetUSD:.00001})
 await assert.rejects(run(g,()=>({ok:true,costMicros:-1})))
 assert.equal((await run(g)).reason,'budget')
})

import test from 'node:test'
import assert from 'node:assert/strict'
import {Fleet} from './fleet.mjs'
const x={scope:'team',action:'read',state:'v1',cacheable:true,maxMicros:5}
const ok=()=>({ok:true,verified:true,value:{n:1},costMicros:5})
const setup=()=>new Fleet({mode:'enforce'})
test('100 callers share one charge and isolated copies',async()=>{
 const f=setup(),a=await Promise.all(Array.from({length:100},()=>f.run(x,ok)))
 assert.equal(f.report().executed,1);assert.equal(a.reduce((n,r)=>n+r.result.costMicros,0),5)
 a[1].result.value.n=0;assert.equal(a[2].result.value.n,1);f.close()
})
test('concurrent tenant, revision and action boundaries',async()=>{
 const f=setup()
 const a=await Promise.all([{}, {scope:'other'},{state:'v2'},{action:'fetch'}].map((p,i)=>f.run({...x,...p},()=>({...ok(),value:i}))))
 assert.deepEqual(a.map(r=>r.result.value),[0,1,2,3]);f.close()
})
test('no merging in shadow or for writes',async()=>{
 for(const mode of ['shadow','enforce']){
 const f=new Fleet({mode});await Promise.all([1,2].map(()=>f.run({...x,cacheable:mode==='shadow'},ok)))
 assert.equal(f.report().executed,2);f.close()
 }})
test('unverified leader never serves followers',async()=>{
 const f=setup()
 const a=await Promise.all([1,2].map(()=>f.run(x,()=>({...ok(),verified:false}))))
 assert.equal(a[1].status,'retry');assert.equal((await f.run(x,ok)).status,'executed');f.close()
})
test('failed leader releases slot, conservatively charges once',async()=>{
 const f=setup()
 const a=await Promise.allSettled([1,2].map(()=>f.run(x,()=>{throw Error('offline')})))
 assert(a.every(r=>r.status==='rejected'));assert.equal(f.report().spent,5)
 assert.equal((await f.run(x,ok)).status,'executed');f.close()
})
test('shared 50 micro budget across 100 unique reads',async()=>{
 const f=new Fleet({mode:'enforce',dailyBudgetUSD:.00005})
 const a=await Promise.all(Array.from({length:100},(_,i)=>f.run({...x,state:String(i)},ok)))
 assert.equal(a.filter(r=>r.status==='blocked').length,90);assert.equal(f.report().spent,50);f.close()
})

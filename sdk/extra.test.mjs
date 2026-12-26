import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import {audit} from './audit.mjs'
import {Guard} from './guard.mjs'
import {localCall} from './ollama.mjs'
const tmp=fs.mkdtempSync(os.tmpdir()+'/ores-')
process.on('exit',()=>fs.rmSync(tmp,{recursive:true,force:true}))
const e={ts:1,scope:'hidden',state:'a',action:'read',costMicros:5,ok:true,cacheable:true,verified:true,permanent:false,resultId:'a'}
test('audit isolates stale results and later recoveries',async()=>{
 const bad={...e,state:'b',ok:false,permanent:true,verified:false}
 const rows=[e,e,{...e,resultId:'changed'},bad,bad,{...e,state:'b'},{...e,ts:70000}]
 fs.writeFileSync(tmp+'/a',rows.map(r=>JSON.stringify(r)).join('\n'))
 const a=await audit(tmp+'/a')
 assert.equal(a.conflicts,2);assert.equal(a.candidateMicros,10);assert(!JSON.stringify(a).includes('hidden'))
})
test('malformed logs fail without echoing content',async()=>{
 fs.writeFileSync(tmp+'/b','bad hidden')
 await assert.rejects(audit(tmp+'/b'),/Invalid log event 1/)
})
test('shared file reservations across two instances',async()=>{
 const opts={mode:'enforce',file:tmp+'/ledger',dailyBudgetUSD:.000005}
 const a=new Guard(opts),b=new Guard(opts)
 const x={...e,maxMicros:5}
 const pending=a.run(x,()=>e)
 assert.equal((await b.run(x,()=>e)).reason,'budget')
 await pending;a.close();b.close()
})
test('adapter using stubbed transport caches only verified prompts',async()=>{
 const before=global.fetch
 const g=new Guard({mode:'enforce'})
 try{
 global.fetch=async url=>{assert.equal(url,'http://127.0.0.1:11434/api/generate');return {ok:true,json:async()=>({response:'ok',prompt_eval_count:3,eval_count:1})}}
 const p={scope:'a',revision:'1',model:'qwen3.5:4b',prompt:'hello',verify:v=>v==='ok',cacheable:true}
 await localCall(g,p);assert.equal((await localCall(g,p)).status,'reused')
 assert.equal((await localCall(g,{...p,revision:'2'})).status,'executed')
 await assert.rejects(localCall(g,{...p,model:'other'}))
 }finally{global.fetch=before;g.close()}
})

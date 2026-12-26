// Ores Tech | Local execution guard
import {DatabaseSync} from 'node:sqlite'
import assert from 'node:assert/strict'
const money=n=>assert(Number.isSafeInteger(n)&&n>=0&&n<=1e12,'Invalid micro-USD amount')
const label=x=>typeof x==='string'&&x.trim().length>0
export class Guard {
 #db; #states=new Map(); #history=[]; #clock; #policy
 constructor({mode='shadow',dailyBudgetUSD=10,retryPolicy='warn',maxRetries=3,ttlMs=60000,file=':memory:',clock=Date.now}={}){
  assert(['shadow','enforce'].includes(mode))
  assert(typeof dailyBudgetUSD==='number'&&dailyBudgetUSD>=0)
  const cap=Math.round(dailyBudgetUSD*1e6)
  money(cap);money(maxRetries);money(ttlMs)
  assert(['warn','block'].includes(retryPolicy));this.#policy={retryPolicy,mode,cap,maxRetries,ttlMs}
  this.#clock=clock
  this.#db=new DatabaseSync(file)
  this.#db.exec('PRAGMA busy_timeout=3000; CREATE TABLE IF NOT EXISTS ledger(day TEXT PRIMARY KEY, used INTEGER NOT NULL)')
 }
 stats={warnings:0,attempts:0,executed:0,blocked:0,reused:0,spent:0,budgetSuccess:0,flaggedSuccessful:0,flagged:0,potential:0,avoided:0,unknownCharges:0,overruns:0,reasons:{}}
 report(){return structuredClone({...this.#policy,...this.stats})}
 close(){this.#db.close()}
 async run({scope,action,state,maxMicros,cacheable=false},execute){
  assert([scope,action,state].every(label)&&typeof cacheable==='boolean'&&typeof execute==='function')
  money(maxMicros)
  const {mode,cap,maxRetries,ttlMs}=this.#policy
  const now=this.#clock(),day=new Date(now).toISOString().slice(0,10)
  const key=JSON.stringify([scope,action,state])
  const prior=this.#states.get(key)
  const active=prior?.until>now?prior:null
  const h=this.#history
  const path=h.slice(h.lastIndexOf(key))
  const cycle=active?.failure==='permanent'&&path[0]===key&&path.length>1&&
   path.every(k=>JSON.parse(k)[0]===scope&&this.#states.get(k)?.until>now)
  let reason=cacheable&&active?.verified?'cache':cycle?'cycle':
   active?.failure==='permanent'?'unchanged':active?.count>maxRetries?'retryLimit':null
  if(reason==='retryLimit'&&this.#policy.retryPolicy==='warn'){this.stats.warnings++;reason=null}
  const t=this.stats,db=this.#db
  db.exec('BEGIN IMMEDIATE')
  try{
   const used=db.prepare('SELECT used FROM ledger WHERE day=?').get(day)?.used??0
   if(used+maxMicros>cap&&reason!=='cache')reason='budget'
   if(!reason||mode==='shadow')db.prepare('INSERT INTO ledger VALUES (?,?) ON CONFLICT(day) DO UPDATE SET used=used+excluded.used').run(day,maxMicros)
   db.exec('COMMIT')
  }catch(e){db.exec('ROLLBACK');throw e}
  t.attempts++
  if(reason){
   t.flagged++;t.reasons[reason]=(t.reasons[reason]??0)+1
   if(mode==='enforce'){
    if(reason==='cache'){t.reused++;t.avoided+=maxMicros;return {status:'reused',reason,result:structuredClone(active.value)}}
    t.blocked++;t.avoided+=maxMicros;return {status:'blocked',reason}
   }
  }
  t.executed++
  let charge=maxMicros,known=false
  try{
   const result=await execute()
   assert(typeof result?.ok==='boolean')
   money(result.costMicros);charge=result.costMicros;known=true
   if(charge>maxMicros)t.overruns++
   if(reason){t.potential+=charge;if(result.ok&&reason==='budget')t.budgetSuccess++;else if(result.ok&&reason!=='cache')t.flaggedSuccessful++}
   const record={until:this.#clock()+ttlMs}
   if(result.ok){
    this.#history=[]
    if(cacheable&&result.verified===true){
     record.value=structuredClone(result);record.value.costMicros=0;record.verified=true
    }
   }else{
    record.count=(active?.count??0)+1
    record.failure=result.permanent===true?'permanent':'transient'
    this.#history=record.failure==='permanent'?[...h,key].slice(-16):[]
   }
   this.#states.delete(key);this.#states.set(key,record)
   if(this.#states.size>1024)this.#states.delete(this.#states.keys().next().value)
   return {status:'executed',reason,result}
  }finally{
   if(!known){t.unknownCharges++;this.#states.delete(key);this.#history=[]}
   t.spent+=charge
   db.prepare('UPDATE ledger SET used=used+? WHERE day=?').run(charge-maxMicros,day)
  }
 }
}

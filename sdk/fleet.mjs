// Ores Tech | process-local coordination for verified, deterministic reads
import {Guard} from './guard.mjs'
export class Fleet{
 #pending=new Map()
 #guard
 #enforce
 constructor(options={}){
 this.#guard=new Guard(options)
 this.#enforce=options.mode==='enforce'
 }
 async run(req,fn){
 const {scope,action,state,maxMicros,cacheable}=req
 if(!this.#enforce||cacheable!==true)return this.#guard.run(req,fn)
 if(maxMicros<0||maxMicros>1e12||![scope,action,state].every(v=>typeof v==='string'&&v.trim())||!Number.isSafeInteger(maxMicros)||typeof fn!=='function')throw Error('Invalid shared read')
 const key=JSON.stringify([scope,action,state,maxMicros])
 const current=this.#pending.get(key)
 if(current){
 const r=await current
 if(r.result?.ok&&r.result.verified===true)return {status:'joined',result:{...structuredClone(r.result),costMicros:0}}
 if(r.status==='blocked')return structuredClone(r)
 return {status:'retry',reason:'unverified leader'}
 }
 const promise=Promise.resolve().then(()=>this.#guard.run({scope,action,state,maxMicros,cacheable},fn))
 this.#pending.set(key,promise)
 try{return await promise}finally{this.#pending.delete(key)}
 }
 report(){return this.#guard.report()}
 close(){if(this.#pending.size)throw Error('Pending reads');this.#guard.close()}
}

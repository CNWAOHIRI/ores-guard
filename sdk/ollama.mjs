import {createHash} from 'node:crypto'
export async function localCall(g,{model,scope,prompt,revision,verify,cacheable=false,maxMicros=100000}){
 if(!['qwen3.5:4b','qwen3.5:9b'].includes(model)||!revision||typeof verify!=='function')throw Error('Invalid local request')
 const state=createHash('sha256').update(JSON.stringify([model,prompt,revision])).digest('hex')
 const invoke=async()=>{
 const r=await fetch('http://127.0.0.1:11434/api/generate',{method:'POST',redirect:'error',signal:AbortSignal.timeout(120000),headers:{'content-type':'application/json'},body:JSON.stringify({model,prompt,stream:false,think:false,options:{temperature:0,seed:42,num_predict:40}})})
 if(!r.ok)throw Error('Local inference unavailable')
 const d=await r.json()
 const ok=await verify(d.response)
 return {value:d.response,ok,verified:ok,costMicros:3*d.prompt_eval_count+15*d.eval_count}
 }
 return g?g.run({scope,action:'ollama',state,cacheable,maxMicros},invoke):{status:'executed',result:await invoke()}
}

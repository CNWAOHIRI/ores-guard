import {test} from 'node:test'
import assert from 'node:assert/strict'
import {Fleet} from './fleet.mjs'
const read={scope:'A',state:'1',action:'lookup',cacheable:true,maxMicros:10}
const answer=value=>({ok:true,verified:true,costMicros:1,value})
test('queued read keeps original scope',async()=>{
 const fleet=new Fleet({mode:'enforce'})
 const req={...read}
 const pending=fleet.run(req,()=>answer('A'))
 req.scope='B'
 await pending
 assert.equal((await fleet.run(req,()=>answer('B'))).result.value,'B')
 fleet.close()
})
test('invalid reservations never execute',async()=>{
 const fleet=new Fleet({mode:'enforce'})
 let calls=0
 for(const maxMicros of [-1,1e12+1,NaN])await assert.rejects(fleet.run({...read,maxMicros},()=>{calls++}))
 assert.equal(calls,0)
 fleet.close()
})

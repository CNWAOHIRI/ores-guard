import {Guard} from './guard.mjs'
import {createInterface} from 'node:readline'
const lines=createInterface({input:process.stdin,crlfDelay:Infinity})[Symbol.asyncIterator]()
const read=async()=>JSON.parse((await lines.next()).value)
const send=x=>console.log(JSON.stringify(x))
const g=new Guard(await read())
send('ready')
for await (const line of lines){
 const req=JSON.parse(line)
 if(req==='close')break
 if(req==='report'){send(g.report());continue}
 try{send(await g.run(req,async()=>{send('execute');return await read()}))}
 catch{send('invalid')}
}
g.close()

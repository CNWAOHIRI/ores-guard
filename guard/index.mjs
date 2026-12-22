// Ores Tech | Agent Services
import {DatabaseSync} from 'node:sqlite'

// Single local sandbox. Policy belongs to the operator, never the incoming request.
export function createGuard(file,cap=10000,perAction=6000){
  if(![cap,perAction].every(n=>Number.isSafeInteger(n)&&n>=0)) throw Error('Invalid limits')
  const db=new DatabaseSync(file)
  db.exec('PRAGMA busy_timeout=2000; CREATE TABLE IF NOT EXISTS reservations (id TEXT PRIMARY KEY, tool TEXT NOT NULL, amount INTEGER NOT NULL)')
  function reserve({id,tool,amountMicros}){
    if(typeof id!=='string'||!/^[a-zA-Z0-9_-]{1,100}$/.test(id)||typeof tool!=='string'||
      !Number.isSafeInteger(amountMicros)||amountMicros<0) throw Error('Invalid reservation')
    db.exec('BEGIN IMMEDIATE')
    try{
      const used=db.prepare('SELECT coalesce(sum(amount),0) AS total FROM reservations').get().total
      const prior=db.prepare('SELECT * FROM reservations WHERE id=?').get(id)
      let reason='reserved'
      if(prior) reason=prior.tool===tool&&prior.amount===amountMicros?'duplicate':'id_conflict'
      else if(!['reader','distill','entity','parse'].includes(tool)) reason='tool_denied'
      else if(amountMicros>perAction) reason='action_limit'
      else if(amountMicros>cap-used) reason='budget_limit'
      const approved=reason==='reserved'
      if(approved) db.prepare('INSERT INTO reservations VALUES (?,?,?)').run(id,tool,amountMicros)
      db.exec('COMMIT')
      return {id,approved,reason,remainingMicros:cap-used-(approved?amountMicros:0)}
    }catch(error){db.exec('ROLLBACK');throw error}
  }
  return {reserve,close:()=>db.close()}
}
let local
export function guard(input){
  local??=createGuard(process.env.LAB_DB || new URL('./sandbox.sqlite',import.meta.url))
  return local.reserve(input)
}

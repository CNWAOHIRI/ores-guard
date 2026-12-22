import test from 'node:test'
import assert from 'node:assert/strict'
import {guard} from './guard/index.mjs'
process.env.LAB_DB=':memory:'
test("reserve",async()=>{
  assert.ok((r=>r.approved)(await guard({"id":"one","amountMicros":1,"tool":"reader"})))
})
test("duplicate",async()=>{
  assert.ok((r=>r.reason==='duplicate')(await guard({"id":"one","amountMicros":1,"tool":"reader"})))
})
test("forbidden",async()=>{
  assert.ok((r=>r.reason==='tool_denied')(await guard({"id":"two","amountMicros":1,"tool":"send"})))
})

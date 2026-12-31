import test from "node:test"
import assert from "node:assert/strict"
import { localBroker } from "../scripts/kafka/broker.mjs"
import { openDisposableBank } from "../scripts/disposable-bank.mjs"
test("KAFKA-GUARD-01: only explicitly pinned loopback TCP broker accepted",()=>{
  assert.deepEqual(localBroker(),{address:"127.0.0.1:19092",port:19092})
  for(const target of ["localhost:9092","127.0.0.1:0","127.0.0.1:65536","example.com:9092","192.168.1.1:9092","https://127.0.0.1:9092","127.0.0.1:9092,example.com:9092"])
    assert.throws(()=>localBroker(target),/loopback|127\.0\.0\.1/)
})
test("KAFKA-GUARD-02: hosted fixture refuses to open database",async()=>{
  const previous=process.env.FINTEST_ENVIRONMENT
  process.env.FINTEST_ENVIRONMENT="qa"
  try{await assert.rejects(openDisposableBank(),/outside hosted/)}
  finally{if(previous===undefined)delete process.env.FINTEST_ENVIRONMENT;else process.env.FINTEST_ENVIRONMENT=previous}
})

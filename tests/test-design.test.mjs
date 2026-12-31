import test from "node:test"
import assert from "node:assert/strict"
import {generateTestDesign} from "../shared/test-design.ts"

const numeric=(technique,lower,upper,precision=2)=>({technique,field:"amount",lower,upper,precision})
const values=sheet=>sheet.rows.map(r=>r.cells[0].value)
test("DESIGN-01: exact decimal, inclusive boundary and deduplication",()=>{
  const result=generateTestDesign(numeric("boundary","0.10","0.20"))
  assert.deepEqual(values(result),["0.09","0.10","0.11","0.19","0.20","0.21"])
  assert.deepEqual(result.rows.map(r=>r.classification),["below","inside","inside","inside","inside","above"])
  assert.deepEqual(values(generateTestDesign(numeric("boundary","-1","-1",0))),["-2","-1","0"])
  assert.deepEqual(values(generateTestDesign(numeric("boundary","0","0"))),["-0.01","0.00","0.01"])
  assert.deepEqual(values(generateTestDesign(numeric("boundary","1","2",0))),["0","1","2","3"])
  for(const spec of [numeric("boundary","2","1"),numeric("boundary","1.001","2"),numeric("boundary","0.1","1",0),numeric("boundary","NaN","2"),numeric("boundary","1e3","2000"),numeric("boundary","10000000","10000001")]) assert.throws(()=>generateTestDesign(spec),/DESIGN_/)
})
test("DESIGN-02: three numeric equivalence representatives, no fabricated expected result",()=>{
  const result=generateTestDesign(numeric("equivalence","-2","2",0))
  assert.deepEqual(values(result),["-3","0","3"])
  assert.deepEqual(result.rows.map(r=>r.classification),["below","inside","above"])
  assert.ok(result.rows.every(r=>!("expected" in r)&&!("status" in r)))
})
test("DESIGN-03: all Boolean decisions, all state/event combinations and validation",()=>{
  const decision=generateTestDesign({technique:"decision",conditions:["A","B","C","D"]})
  assert.equal(decision.rows.length,16)
  assert.equal(new Set(decision.rows.map(r=>JSON.stringify(r.cells))).size,16)
  assert.ok(decision.rows.every(r=>r.cells.every(c=>["true","false"].includes(c.value))))
  const state=generateTestDesign({technique:"state",states:["A","B","C"],events:["X","Y"]})
  assert.equal(state.rows.length,6)
  assert.deepEqual(state.rows[5].cells,[{field:"state",value:"C"},{field:"event",value:"Y"}])
  for(const spec of [{technique:"decision",conditions:["A","a"]},{technique:"decision",conditions:["A"]},{technique:"state",states:["A","A"],events:["X"]},{technique:"state",states:["A","B"],events:["X","X"]},{technique:"state",states:["A","B"],events:[""]},{technique:"decision",conditions:["A","B"],expected:"foo"}])assert.throws(()=>generateTestDesign(spec),/DESIGN_/)
})
test("DESIGN-04: independently verify all pair combinations, determinism and limits",()=>{
  for(const sizes of [[2,2],[2,3,4],[4,4,4,4],[2,4,2,3]]){
    const factors=sizes.map((size,i)=>({name:"F"+i,values:Array.from({length:size},(_,j)=>"V"+j)}))
    const spec={technique:"pairwise",factors}
    const r=generateTestDesign(spec)
    let required=0
    for(let i=0;i<factors.length;i++)for(let j=i+1;j<factors.length;j++){
      for(const x of factors[i].values)for(const y of factors[j].values){
        required++
        assert.ok(r.rows.some(row=>row.cells[i].value===x&&row.cells[j].value===y),[i,x,j,y].join(":"))
      }
    }
    assert.equal(r.coverage.totalPairs,required);assert.equal(r.coverage.coveredPairs,required)
    assert.equal(r.coverage.exhaustiveCombinations,sizes.reduce((a,b)=>a*b,1))
    assert.ok(r.rows.length<=r.coverage.exhaustiveCombinations)
    if(sizes.length===4)assert.ok(r.rows.length<r.coverage.exhaustiveCombinations)
    assert.deepEqual(generateTestDesign(spec),r)
  }
  for(const f of [[{name:"A",values:["1","1"]},{name:"B",values:["1","2"]}],[{name:"A",values:["1","2"]},{name:"a",values:["1","2"]}],Array.from({length:5},(_,i)=>({name:"A"+i,values:["1","2"]}))]) assert.throws(()=>generateTestDesign({technique:"pairwise",factors:f}),/DESIGN_/)
})

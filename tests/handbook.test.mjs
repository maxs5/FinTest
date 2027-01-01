import test from "node:test"
import assert from "node:assert/strict"
import { readFile } from "node:fs/promises"
import { exercises } from "../src/features/lab/handbook-exercises.ts"
import { guideSections, guideMarkdown, guideText } from "../src/features/lab/user-guide-content.ts"

test("HANDBOOK-01: every active workspace page and every chapter has an applicable practical exercise",async()=>{
  const shell=await readFile("src/components/AppShell.tsx","utf8")
  const pages=shell.match(/export type PageId = ([^\n]+)/)[1].match(/"[^"]+"/g).map(value=>JSON.parse(value))
  assert.equal(guideSections.length,13)
  assert.ok(exercises.length>=30)
  assert.equal(new Set(exercises.map(x=>x.id)).size,exercises.length)
  for(const page of pages.filter(x=>x!=="user-guide")){
    assert.ok(exercises.some(x=>x.pages.includes(page)), "Missing exercise for "+page)
  }
  for(const chapter of guideSections){
    assert.ok(exercises.filter(x=>x.chapter===chapter.id).length>=2,"Missing depth for "+chapter.id)
  }
  for(const exercise of exercises){
    assert.ok(guideSections.some(x=>x.id===exercise.chapter))
    assert.ok(exercise.pages.every(x=>pages.includes(x)))
    assert.ok(exercise.actions.length>=3)
    for(const pair of [exercise.title,exercise.preparation,exercise.expected,exercise.evidence,...exercise.actions,...(exercise.cleanup?[exercise.cleanup]:[])]){
      assert.equal(pair.length,2)
      assert.ok(pair.every(x=>typeof x==="string"&&x.trim().length>2))
    }
    if(exercise.snippet?.language==="json")JSON.parse(exercise.snippet.code)
  }
})
test("HANDBOOK-02: complete bilingual export contains every exercise and relevant code snippet",()=>{
  for(const lang of ["en","ru"]){
    const markdown=guideMarkdown(lang)
    for(const item of exercises){
      assert.ok(markdown.includes("### "+guideText(item.title,lang)))
      assert.ok(markdown.includes(guideText(item.expected,lang)))
      assert.ok(markdown.includes(guideText(item.evidence,lang)))
      if(item.snippet)assert.ok(markdown.includes((lang==="ru"?item.snippet.codeRu:undefined)??item.snippet.code))
    }
    assert.ok(markdown.includes("100000"))
    assert.ok(markdown.length>30000)
    assert.ok(!markdown.includes("BL-01"))
  }
})

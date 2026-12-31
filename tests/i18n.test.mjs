import test from "node:test"
import assert from "node:assert/strict"
import ts from "typescript"
import {readFile,readdir} from "node:fs/promises"
import {join} from "node:path"
import {ruUi} from "../src/i18n/ru-ui.ts"
import {ruPractice} from "../src/i18n/ru-practice.ts"
import {practiceTasks} from "../server/practice-catalog.ts"
import {sqlExamples} from "../shared/sql-lab-schema.ts"
const ru={...ruUi,...ruPractice}
const check=(key)=>assert.ok(typeof ru[key.trim()]==="string"&&ru[key.trim()].length>0,"Missing RU translation: "+key)
test("I18N-01: every literal translation call and every exercise title/contract is covered",async()=>{
  async function walk(dir){
    for(const entry of await readdir(dir,{withFileTypes:true})){
      const file=join(dir,entry.name)
      if(entry.isDirectory()){await walk(file);continue}
      if(!file.endsWith(".tsx")||file.includes("src/i18n"))continue
      const source=ts.createSourceFile(file,await readFile(file,"utf8"),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
      function visit(node){
        if(ts.isCallExpression(node)&&(node.expression.getText(source)==="tr"||node.expression.getText(source)==="this.context.t")&&node.arguments.length&&ts.isStringLiteral(node.arguments[0])) check(node.arguments[0].text)
        ts.forEachChild(node,visit)
      }
      visit(source)
    }
  }
  await walk("src")
  for(const task of practiceTasks)for(const key of [task.title,task.area,task.level,task.objective,...task.contract,task.deliverable])check(key)
  for(const example of sqlExamples)check(example.title)
})

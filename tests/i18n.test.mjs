import test from "node:test"
import assert from "node:assert/strict"
import ts from "typescript"
import {readFile,readdir} from "node:fs/promises"
import {join} from "node:path"
import {ruUi} from "../src/i18n/ru-ui.ts"
import {ruPractice} from "../src/i18n/ru-practice.ts"
import {practiceTasks} from "../server/practice-catalog.ts"
import {candidateOperations,candidateRequirements} from "../shared/blind-candidate-contract.ts"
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
  for(const op of candidateOperations)check(op.label)
  for(const req of candidateRequirements){check(req.title);check(req.rules)}
})

test("UI-CONTROLS-01: active pages have no button without an action and no dummy links",async()=>{
  const files=["src/App.tsx","src/components/AppShell.tsx","src/components/WorkspaceToolbar.tsx","src/pages/Auth.tsx","src/i18n/Language.tsx",...(await readdir("src/features/lab")).filter(f=>f.endsWith(".tsx")).map(f=>"src/features/lab/"+f)]
  for(const file of files){
    const source=ts.createSourceFile(file,await readFile(file,"utf8"),ts.ScriptTarget.Latest,true,ts.ScriptKind.TSX)
    function visit(n){
      if(ts.isJsxOpeningElement(n)||ts.isJsxSelfClosingElement(n)){
        const tag=n.tagName.getText(source),props=n.attributes.properties.filter(ts.isJsxAttribute)
        const attr=name=>props.find(x=>x.name.getText(source)===name)
        if(["button","Button","IconButton"].includes(tag)){
          assert.ok(attr("onClick")||attr("type")?.initializer?.getText(source)==='"submit"',file+":"+source.getLineAndCharacterOfPosition(n.getStart(source)).line+" inactive button")
        }
        if(tag==="a")assert.ok(attr("href")&&attr("href").initializer?.getText(source)!=='"#"',file+" dummy anchor")
      }
      ts.forEachChild(n,visit)
    }
    visit(source)
  }
})

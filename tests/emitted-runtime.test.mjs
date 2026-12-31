// Regression for Vercel's ESM function runtime, independent of native TS loading.
// Compile all API/server files to JS, then exercise actual emitted JS entry points.
import {test} from "node:test"
import assert from "node:assert/strict"
import {mkdtemp,readdir,readFile,mkdir,writeFile,rm} from "node:fs/promises"
import {join,resolve} from "node:path"
import {pathToFileURL} from "node:url"
import {createServer} from "node:http"
import ts from "typescript"

test("DEPLOY-01: emitted JS imports resolve and APIs fail closed without QA credentials",async()=>{
  const root=resolve(import.meta.dirname,"..")
  const temp=await mkdtemp(join(root,"node_modules",".fintest-runtime-"))
  let server
  const environment=process.env.FINTEST_ENVIRONMENT
  delete process.env.FINTEST_ENVIRONMENT
  try{
    const {config,error}=ts.readConfigFile(join(root,"tsconfig.json"),ts.sys.readFile)
    assert.equal(error,undefined)
    const {options,errors}=ts.convertCompilerOptionsFromJson(config.compilerOptions,root)
    assert.deepEqual(errors,[])
    assert.equal(options.rewriteRelativeImportExtensions,true)
    await writeFile(join(temp,"package.json"),'{"type":"module"}')
    for(const folder of ["api","server","shared"]){
      await mkdir(join(temp,folder))
      for(const file of (await readdir(join(root,folder))).filter(n=>n.endsWith(".ts"))){
        const source=await readFile(join(root,folder,file),"utf8")
        const {outputText,diagnostics}=ts.transpileModule(source,{compilerOptions:{...options,noEmit:false},fileName:file,reportDiagnostics:true})
        assert.ok(!diagnostics?.some(d=>d.category===ts.DiagnosticCategory.Error))
        assert.doesNotMatch(outputText,/from\s+["']\.{1,2}\/[^"']+\.ts["']/)
        await writeFile(join(temp,folder,file.replace(/\.ts$/,".js")),outputText)
      }
    }
    const modules=Object.fromEntries(await Promise.all(["health","db-health","gateway"].map(async name=>[name,(await import(pathToFileURL(join(temp,"api",name+".js")))).default])))
    server=createServer((req,res)=>modules[req.url.slice(1)](req,res))
    await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve))
    const origin="http://127.0.0.1:"+server.address().port
    for(const [path,status] of [["health",200],["db-health",503],["gateway",503]]){
      const response=await fetch(origin+"/"+path)
      assert.equal(response.status,status)
      assert.match(response.headers.get("content-type"),/application\/json/)
      assert.ok(await response.json())
    }
  }finally{
    if(environment===undefined)delete process.env.FINTEST_ENVIRONMENT
    else process.env.FINTEST_ENVIRONMENT=environment
    if(server)await new Promise(resolve=>server.close(resolve))
    await rm(temp,{recursive:true,force:true})
  }
})

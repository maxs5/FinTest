// A local, explicitly labelled single-node Basic cluster only. No credentials or remote URLs.
import assert from "node:assert/strict"
import { randomUUID } from "node:crypto"

export const clusterName="fintest-qa-logs"
export const elasticVersion="9.6.0"
export function localOrigin(value,defaultPort){
  const target=value??"http://127.0.0.1:"+defaultPort
  const match=/^http:\/\/127\.0\.0\.1:([1-9][0-9]{0,4})$/.exec(target)
  if(!match||Number(match[1])>65535)throw Error("Log lab accepts only http://127.0.0.1:PORT")
  return target
}

export function verifyKibanaStatus(status){
  // Kibana 9.6 returns a redacted status to anonymous callers by default.
  // In our dedicated loopback lab status.allowAnonymous is explicitly enabled.
  assert.equal(status.version?.number,elasticVersion,"Kibana version unavailable or wrong; enable full status only in the dedicated loopback lab")
  assert.equal(status.status?.core?.elasticsearch?.level,"available","Kibana Elasticsearch service not ready")
  assert.equal(status.status?.core?.savedObjects?.level,"available","Kibana saved objects service not ready")
  return {version:status.version.number,overall:status.status.overall?.level}
}
export async function readJsonResponse(response,method,path){
  if(!response.ok)throw Error(method+" "+path+" failed: HTTP "+response.status)
  const body=await response.text()
  // Kibana DELETE may return HTTP 200 without a body (not only 204).
  if(!body.trim()){
    if(method==="DELETE")return {}
    throw Error(method+" "+path+" returned no JSON")
  }
  return JSON.parse(body)
}
export async function openElasticLab({elasticUrl,kibanaUrl}={}){
  if(process.env.VERCEL||process.env.FINTEST_ENVIRONMENT)throw Error("Log lab is local disposable only")
  const elastic=localOrigin(elasticUrl,19200),kibana=localOrigin(kibanaUrl,15601)
  const runId=randomUUID(),index="fintest-qa-logs-"+runId
  let dataViewId=null,indexCreated=false
  const request=async(origin,path,method="GET",body)=>{
    const ndjson=typeof body==="string"
    const response=await fetch(origin+path,{
      method,redirect:"error",signal:AbortSignal.timeout(15000),
      headers:{Accept:"application/json",...(origin===kibana?{"kbn-xsrf":"fintest-local"}:{}),...(body===undefined?{}:{"Content-Type":ndjson?"application/x-ndjson":"application/json"})},
      ...(body===undefined?{}:{body:ndjson?body:JSON.stringify(body)})
    })
    return readJsonResponse(response,method,path)
  }
  const es=(...args)=>request(elastic,...args),kb=(...args)=>request(kibana,...args)
  // Verify both service identities, version and an active free license before any write.
  const info=await es("/")
  assert.equal(info.cluster_name,clusterName,"Refusing unfamiliar local cluster")
  assert.equal(info.version.number,elasticVersion,"Elasticsearch version mismatch")
  const health=await es("/_cluster/health")
  assert.equal(health.number_of_nodes,1,"Use a dedicated single-node lab")
  assert.notEqual(health.status,"red")
  const {license}=await es("/_license")
  assert.equal(license.type,"basic","Trial and paid licenses are refused")
  assert.equal(license.status,"active")
  const status=await kb("/api/status")
  const kibanaStatus=verifyKibanaStatus(status)
  const props={
    "@timestamp":{type:"date"},runId:{type:"keyword"},requestId:{type:"keyword"},sourceRequestId:{type:"keyword"},operationId:{type:"keyword"},eventId:{type:"keyword"},
    component:{type:"keyword"},action:{type:"keyword"},level:{type:"keyword"},message:{type:"text"},
    httpStatus:{type:"integer"},method:{type:"keyword"},route:{type:"keyword"},durationMs:{type:"integer"},errorCode:{type:"keyword"},
    resultStatus:{type:"keyword"},attempt:{type:"integer"},responseLost:{type:"boolean"},replayed:{type:"boolean"},
    brokerRunId:{type:"keyword"},topic:{type:"keyword"},partition:{type:"integer"},offset:{type:"keyword"},committedOffset:{type:"keyword"},phase:{type:"keyword"}
  }
  async function create(){
    await es("/"+index,"PUT",{settings:{number_of_shards:1,number_of_replicas:0},mappings:{dynamic:"strict",properties:props}})
    indexCreated=true
  }
  async function bulk(documents){
    assert.ok(indexCreated&&documents.length>0&&documents.length<=100)
    const body=documents.flatMap(({id,document})=>[{index:{_id:id}},{...document,runId}]).map(x=>JSON.stringify(x)).join("\n")+"\n"
    const result=await es("/"+index+"/_bulk?refresh=wait_for","POST",body)
    assert.equal(result.errors,false,"Bulk item error")
    assert.equal(result.items.length,documents.length)
    assert.ok(result.items.every(i=>[200,201].includes(i.index.status)))
    return result
  }
  async function search(query){
    assert.ok(indexCreated)
    const result=await es("/"+index+"/_search","POST",{query,track_total_hits:true,size:100,sort:[{"@timestamp":"asc"}]})
    return {total:result.hits.total.value,rows:result.hits.hits.map(h=>h._source)}
  }
  async function createView(){
    assert.ok(indexCreated)
    const result=await kb("/api/data_views/data_view","POST",{data_view:{title:index,name:"FinTest logs "+runId,timeFieldName:"@timestamp"}})
    dataViewId=result.data_view?.id
    assert.ok(typeof dataViewId==="string"&&dataViewId.length>0)
    const {data_view:view}=await kb("/api/data_views/data_view/"+encodeURIComponent(dataViewId))
    assert.equal(view.title,index);assert.equal(view.timeFieldName,"@timestamp")
    return {id:dataViewId,title:view.title,discoverUrl:kibana+"/app/discover",kibanaVersion:kibanaStatus.version,kibanaOverallStatus:kibanaStatus.overall}
  }
  async function close(keep){
    if(keep)return {status:"KEPT",index,dataViewId}
    const errors=[]
    // Only the exact objects created by this instance, never wildcard deletion.
    if(dataViewId)try{
      const path="/api/data_views/data_view/"+encodeURIComponent(dataViewId)
      await kb(path,"DELETE")
      await assert.rejects(kb(path),/HTTP 404/,"Created Kibana Data View must be absent")
    }catch(e){errors.push(String(e.message))}
    if(indexCreated)try{
      const path="/"+index
      await es(path,"DELETE")
      await assert.rejects(es(path),/HTTP 404/,"Created Elasticsearch index must be absent")
    }catch(e){errors.push(String(e.message))}
    return {status:errors.length?"INCOMPLETE":"CLEANED",errors}
  }
  return {runId,index,elastic,kibana,clusterId:info.cluster_uuid,version:info.version.number,license:license.type,create,bulk,search,createView,close}
}

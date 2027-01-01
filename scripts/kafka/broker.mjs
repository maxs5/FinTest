// Only loopback and a unique topic namespace; never connect to a cloud broker.
import { connect } from "node:net"
import { Kafka, logLevel } from "kafkajs"
import { randomUUID } from "node:crypto"
import assert from "node:assert/strict"

export function localBroker(value="127.0.0.1:19092"){
  const match=/^127\.0\.0\.1:([1-9][0-9]{0,4})$/.exec(value)
  if(!match||Number(match[1])>65535)throw Error("FINTEST_KAFKA_BROKER must be 127.0.0.1:PORT")
  return {address:value,port:Number(match[1])}
}

export async function openKafkaBroker(address,keepTopics=false){
  const broker=localBroker(address),runId=randomUUID(),prefix="fintest-qa-"+runId
  const topics={outbox:prefix+".outbox",retry:prefix+".retry",dead:prefix+".dead"}
  const group=prefix+".consumer"
  const kafka=new Kafka({
    clientId:prefix,brokers:[broker.address],logLevel:logLevel.NOTHING,
    connectionTimeout:5000,requestTimeout:10000,retry:{retries:2},
    socketFactory:({host,port,ssl,onConnect})=>{
      if(host!=="127.0.0.1"||port!==broker.port||ssl)throw Error("Kafka advertised a non-approved broker")
      return connect({host,port},onConnect)
    }
  })
  const admin=kafka.admin(),producer=kafka.producer({allowAutoTopicCreation:false}),consumer=kafka.consumer({groupId:group,allowAutoTopicCreation:false})
  let created=false
  const records=[]
  async function publish(kind,event){
    assert.ok(Object.hasOwn(topics,kind),"Unknown topic")
    const [meta]=await producer.send({topic:topics[kind],acks:-1,messages:[{key:event.eventId,value:JSON.stringify(event),headers:{sourceRequestId:event.sourceRequestId}}]})
    records.push({timestamp:new Date().toISOString(),phase:event.phase,action:"produced",topic:meta.topicName,partition:meta.partition,offset:meta.baseOffset,eventId:event.eventId,sourceRequestId:event.sourceRequestId,attempt:event.attempt})
  }
  async function start(handle,onError){
    await consumer.connect()
    await consumer.subscribe({topics:Object.values(topics),fromBeginning:true})
    await consumer.run({autoCommit:false,eachMessage:async({topic,partition,message})=>{
      try{
        const kind=Object.keys(topics).find(k=>topics[k]===topic)
        assert.ok(kind)
        const event=JSON.parse(message.value.toString("utf8"))
        assert.equal(message.key.toString(),event.eventId)
        assert.equal(message.headers.sourceRequestId.toString(),event.sourceRequestId)
        const outcome=await handle(kind,event)
        // Process DB or publish the retry/DLQ first, then commit the next offset.
        const next=(BigInt(message.offset)+1n).toString()
        await consumer.commitOffsets([{topic,partition,offset:next}])
        records.push({timestamp:new Date().toISOString(),phase:event.phase,action:"consumed",topic,partition,offset:message.offset,committedOffset:next,eventId:event.eventId,sourceRequestId:event.sourceRequestId,attempt:event.attempt,...outcome})
      }catch(e){onError(e);throw e}
    }})
  }
  async function close(){
    await consumer.disconnect().catch(()=>{})
    await producer.disconnect().catch(()=>{})
    if(created&&!keepTopics){
      await admin.deleteGroups([group]).catch(()=>{})
      await admin.deleteTopics({topics:Object.values(topics)}).catch(()=>{})
    }
    await admin.disconnect().catch(()=>{})
  }
  try{
    await admin.connect()
    const info=await admin.describeCluster()
    assert.ok(info.clusterId&&info.brokers.length,"No real Kafka cluster")
    await admin.createTopics({waitForLeaders:true,topics:Object.values(topics).map(topic=>({topic,numPartitions:1,replicationFactor:1,configEntries:[{name:"retention.ms",value:"900000"}]}))})
    created=true
    await producer.connect()
    return {runId,broker:broker.address,clusterId:info.clusterId,topics,group,records,publish,start,close,offsets:()=>admin.fetchOffsets({groupId:group,topics:Object.values(topics)})}
  }catch(e){await close();throw e}
}

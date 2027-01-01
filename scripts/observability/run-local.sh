#!/usr/bin/env bash
# Disposable, loopback-only Elastic Basic learning stack. No cloud, no credentials.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
KEEP_OPEN=false
CORRELATION=false
case "${1:-}" in "") ;; --keep-open) KEEP_OPEN=true ;; --correlation) CORRELATION=true ;; --correlation-keep-open) CORRELATION=true; KEEP_OPEN=true ;; *) echo "Usage: run-local.sh [--keep-open|--correlation|--correlation-keep-open]" >&2; exit 2 ;; esac
[[ "$#" -le 1 ]] || exit 2
: "${ELASTIC_HOME:?Set ELASTIC_HOME to verified Elasticsearch 9.6.0}"
: "${KIBANA_HOME:?Set KIBANA_HOME to verified Kibana 9.6.0}"
ELASTIC_HOME="$(cd "$ELASTIC_HOME" && pwd)"
KIBANA_HOME="$(cd "$KIBANA_HOME" && pwd)"
test -x "$ELASTIC_HOME/bin/elasticsearch"
test -x "$KIBANA_HOME/bin/kibana"
# Refuse existing services rather than connect to them.
node --input-type=module - <<'JS'
import { createServer } from 'node:net'
for(const port of [19200,19300,15601]){
  const server=createServer()
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(port,'127.0.0.1',resolve)})
  await new Promise(resolve=>server.close(resolve))
}
JS
DIR="$(mktemp -d)"
epid="" kpid=""
cleanup(){
  if [[ -n "$kpid" ]]; then kill "$kpid" 2>/dev/null || true; wait "$kpid" 2>/dev/null || true; fi
  if [[ -n "$epid" ]]; then kill "$epid" 2>/dev/null || true; wait "$epid" 2>/dev/null || true; fi
  rm -rf -- "$DIR"
}
trap cleanup EXIT
trap 'exit 130' INT TERM
mkdir -p "$DIR/es-conf" "$DIR/es-data" "$DIR/es-logs" "$DIR/kibana-data"
cp -a "$ELASTIC_HOME/config/." "$DIR/es-conf/"
cat > "$DIR/es-conf/elasticsearch.yml" <<CONFIG
cluster.name: fintest-qa-logs
node.name: fintest-local
network.host: 127.0.0.1
http.port: 19200
transport.port: 19300
discovery.type: single-node
path.data: $DIR/es-data
path.logs: $DIR/es-logs
node.store.allow_mmap: false
xpack.security.enabled: false
xpack.license.self_generated.type: basic
xpack.ml.enabled: false
CONFIG
cat > "$DIR/kibana.yml" <<CONFIG
server.host: "127.0.0.1"
server.port: 15601
elasticsearch.hosts: ["http://127.0.0.1:19200"]
path.data: "$DIR/kibana-data"
telemetry.enabled: false
status.allowAnonymous: true
xpack.fleet.isAirGapped: true
CONFIG
wait_service(){
  local pid="$1" url="$2" log="$3" service="$4"
  for ((i=0;i<120;i++)); do
    if ! kill -0 "$pid" 2>/dev/null; then tail -35 "$log" >&2; exit 1; fi
    if curl --noproxy '*' -fsS --max-time 2 "$url" 2>/dev/null | node -e 'let s="";process.stdin.on("data",x=>s+=x);process.stdin.on("end",()=>{try{const j=JSON.parse(s);process.exitCode=process.argv[1]==="elastic"?(j.cluster_name==="fintest-qa-logs"?0:1):(j.status?.core?.elasticsearch?.level==="available"&&j.status?.core?.savedObjects?.level==="available"?0:1)}catch{process.exitCode=1}})' "$service"; then return; fi
    sleep 1
  done
  tail -35 "$log" >&2; exit 1
}
ES_PATH_CONF="$DIR/es-conf" ES_JAVA_OPTS="-Xms768m -Xmx768m" "$ELASTIC_HOME/bin/elasticsearch" > "$DIR/es.log" 2>&1 &
epid=$!
wait_service "$epid" "http://127.0.0.1:19200/" "$DIR/es.log" "elastic"
NODE_OPTIONS="--max-old-space-size=1536" "$KIBANA_HOME/bin/kibana" --config "$DIR/kibana.yml" > "$DIR/kibana.log" 2>&1 &
kpid=$!
wait_service "$kpid" "http://127.0.0.1:15601/api/status" "$DIR/kibana.log" "kibana"
cd "$ROOT"
export FINTEST_ELASTIC_URL="http://127.0.0.1:19200" FINTEST_KIBANA_URL="http://127.0.0.1:15601"
if [[ "$KEEP_OPEN" == true ]]; then
  if [[ "$CORRELATION" == true ]]; then
    node scripts/qa-agent.mjs run correlation --keep
  else
    node --experimental-transform-types scripts/log-lab.mjs --keep-index
  fi
  echo "Open http://127.0.0.1:15601/app/discover; stop with Ctrl+C" >&2
  while kill -0 "$epid" 2>/dev/null && kill -0 "$kpid" 2>/dev/null; do sleep 5; done
  exit 1
else
  if [[ "$CORRELATION" == true ]]; then
    node scripts/qa-agent.mjs run correlation
    node --experimental-transform-types --test tests/correlation-mcp.test.mjs >&2
  else
    node scripts/qa-agent.mjs run logs
    node --experimental-transform-types --test tests/logs-mcp.test.mjs >&2
  fi
fi

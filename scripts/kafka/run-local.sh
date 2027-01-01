#!/usr/bin/env bash
# Start a dedicated KRaft broker, run real checks, then stop only this process.
set -euo pipefail
ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
MODE="${1:-}"
case "$MODE" in ""|--correlate|--correlate-keep-open) ;; *) echo "Usage: run-local.sh [--correlate|--correlate-keep-open]" >&2; exit 2 ;; esac
[[ "$#" -le 1 ]] || exit 2
: "${KAFKA_HOME:?Set KAFKA_HOME to a verified Apache Kafka 4.4.0 distribution}"
KAFKA_HOME="$(cd "$KAFKA_HOME" && pwd)"
test -x "$KAFKA_HOME/bin/kafka-storage.sh"
test -x "$KAFKA_HOME/bin/kafka-server-start.sh"
node --input-type=module - <<'JS'
import { createServer } from "node:net"
for(const port of [19092,19093]){
 const server=createServer()
 await new Promise((resolve,reject)=>{server.once("error",reject);server.listen(port,"127.0.0.1",resolve)})
 await new Promise(resolve=>server.close(resolve))
}
JS
DIR="$(mktemp -d)"
pid=""
cleanup() {
  if [[ -n "$pid" ]]; then kill "$pid" 2>/dev/null || true; wait "$pid" 2>/dev/null || true; fi
  rm -rf -- "$DIR"
}
trap cleanup EXIT
# No existing broker or real data directory is reused. Only fixed loopback ports.
cat > "$DIR/server.properties" <<PROPERTIES
process.roles=broker,controller
node.id=1
controller.quorum.bootstrap.servers=127.0.0.1:19093
listeners=PLAINTEXT://127.0.0.1:19092,CONTROLLER://127.0.0.1:19093
advertised.listeners=PLAINTEXT://127.0.0.1:19092,CONTROLLER://127.0.0.1:19093
inter.broker.listener.name=PLAINTEXT
controller.listener.names=CONTROLLER
listener.security.protocol.map=CONTROLLER:PLAINTEXT,PLAINTEXT:PLAINTEXT
log.dirs=$DIR/storage
offsets.topic.replication.factor=1
transaction.state.log.replication.factor=1
transaction.state.log.min.isr=1
auto.create.topics.enable=false
group.initial.rebalance.delay.ms=0
PROPERTIES
export KAFKA_HEAP_OPTS="-Xms256M -Xmx512M" LOG_DIR="$DIR/logs"
"$KAFKA_HOME/bin/kafka-storage.sh" format --standalone -t "$("$KAFKA_HOME/bin/kafka-storage.sh" random-uuid)" -c "$DIR/server.properties" >&2
"$KAFKA_HOME/bin/kafka-server-start.sh" "$DIR/server.properties" > "$DIR/broker.log" 2>&1 &
pid=$!
for ((i=0;i<45;i++)); do
  if grep -q "Kafka Server started" "$DIR/broker.log"; then break; fi
  if ! kill -0 "$pid" 2>/dev/null; then tail -30 "$DIR/broker.log" >&2; exit 1; fi
  sleep 1
done
grep -q "Kafka Server started" "$DIR/broker.log" || { tail -30 "$DIR/broker.log" >&2; exit 1; }
cd "$ROOT"
export FINTEST_KAFKA_BROKER="127.0.0.1:19092"
case "$MODE" in
 --correlate) bash scripts/observability/run-local.sh --correlation ;;
 --correlate-keep-open) bash scripts/observability/run-local.sh --correlation-keep-open ;;
 *) node scripts/qa-agent.mjs run kafka; node --experimental-transform-types --test tests/kafka-mcp.test.mjs >&2 ;;
esac

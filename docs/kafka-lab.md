# Практика Kafka в FinTest (локально, бесплатно)

Здесь **настоящий Apache Kafka**, не имитация брокера. Облачный FinTest продолжает работать на Neon + Vercel Hobby и не открывает сетевой доступ к Kafka. Kafka-проверки работают только с одноразовой PGlite и синтетическим учеником, никогда с личными данными/Neon.

## 1. Запустить на компьютере

1. Скачайте [бинарный Apache Kafka 4.4.0](https://kafka.apache.org/downloads/) и сверьте SHA512. Нужна Java 17+ (проверено на 21), Node 22+, pnpm. [Официальный quickstart](https://kafka.apache.org/44/getting-started/quickstart/).
2. В checkout этой ветки: `pnpm install --frozen-lockfile --ignore-scripts`.
3. Linux/macOS (или WSL): `KAFKA_HOME=/path/to/kafka_2.13-4.4.0 bash scripts/kafka/run-local.sh > qa-kafka-report.json`. Скрипт создаёт новый временный KRaft-узел и отдельные topic/group, запускает сценарий и останавливает только свой брокер. Порты 19092/19093 должны быть свободны.
4. Windows без WSL: в распакованном Kafka скопируйте `config/server.properties` в отдельный `config/fintest-qa.properties`, **до запуска** задайте:

```properties
controller.quorum.bootstrap.servers=127.0.0.1:19093
listeners=PLAINTEXT://127.0.0.1:19092,CONTROLLER://127.0.0.1:19093
advertised.listeners=PLAINTEXT://127.0.0.1:19092,CONTROLLER://127.0.0.1:19093
log.dirs=C:/fintest-kafka-sandbox/storage
auto.create.topics.enable=false
```

Оставьте остальные параметры дистрибутива single-node KRaft как есть. Новая папка log.dirs должна быть пустой. PowerShell из каталога Kafka:

```powershell
$cluster = & .\bin\windows\kafka-storage.bat random-uuid
& .\bin\windows\kafka-storage.bat format --standalone -t $cluster -c config/fintest-qa.properties
& .\bin\windows\kafka-server-start.bat config/fintest-qa.properties
```

Во втором терминале из checkout:

```powershell
$env:FINTEST_KAFKA_BROKER = '127.0.0.1:19092'
pnpm --silent qa:agent run kafka > qa-kafka-report.json
```

Не форматируйте повторно существующее хранилище. Брокер остановить Ctrl+C в его терминале. Не открывать Kafka наружу.

## 2. Что проверяет настоящий сценарий

| Шаг | Реальная проверка |
|---|---|
| 1 | Два HTTP-перевода → два WAITING outbox события в БД. |
| 2 | Producer отправляет дубль в .outbox: разные offsets, одна доставка уведомления. |
| 3 | Три попытки обработки второго события: 2 сообщения в .retry, затем .dead. Сбой задан контролируемым режимом FinTest. |
| 4 | До redrive уведомления нет. REQUEUE → доставка SUCCESS → ровно одно уведомление. |
| 5 | HTTP request ID проходит через headers Kafka, retry/DLQ и trace; сверяются реальные две проводки. |
| 6 | Consumer коммитит offset только после обработки и публикации retry/DLQ; admin fetchOffsets проверяет результат для трёх topic. |
| 7 | Доставка событий не изменяет баланс после банковской операции. |

В брокере создаются уникальные `fintest-qa-<UUID>.outbox`, `.retry`, `.dead` и consumer group. Retry здесь учебный, без задержек; повторная доставка допустима, бизнес-операция идемпотентна. Это ручной relay из уже существующего outbox, не постоянно работающий production-публикатор и не гарантия exactly-once между PostgreSQL и Kafka. По умолчанию runner запрашивает удаление только своих topics после теста; run-local.sh дополнительно останавливает одноразовый брокер. При запуске `pnpm lab:kafka --keep-topics` на своём запущенном брокере их можно изучать после прогона:

```sh
bin/kafka-topics.sh --bootstrap-server 127.0.0.1:19092 --list
bin/kafka-consumer-groups.sh --bootstrap-server 127.0.0.1:19092 --describe --group <consumerGroup>
bin/kafka-console-consumer.sh --bootstrap-server 127.0.0.1:19092 --topic <topic> --from-beginning --property print.key=true --property print.headers=true --property print.offset=true
```

Точные имена и offsets в JSON. Retention 15 минут; Ctrl+C останавливает чтение. Удаляйте только созданные этим прогоном topics, не чужие.

## 3. Автоматизация и агент

- `pnpm --silent qa:agent list` показывает suite kafka.
- `pnpm --silent qa:agent run kafka` выдаёт машиночитаемый pass/fail + `kafkaEvidence`; без брокера не объявляет успех.
- Локальный stdio MCP `qa_run_automated(suite=kafka)` запускает реальный тест и сохраняет результаты как IMPORTED в отдельном learner workspace. Для MCP укажите `FINTEST_KAFKA_BROKER=127.0.0.1:19092` в окружении клиента; удалённый MCP может только импортировать результат, не запускать TCP-брокер.
- В GitHub Actions Kafka job выполняется при push ветки `feat/fin-test-kafka-*` или ручном запуске общего QA workflow; стандартный бесплатный Linux runner, pinned 4.4.0 archive, SHA512, auto cleanup. Отдельная SDK-проверка подтверждает, что MCP запускает suite и импортирует 11 результатов в workspace, не затрагивая другого ученика.
- `kafkaEvidence.records` содержит структурированные записи producer/consumer, topic/partition/offset и request ID. Их можно искать программно или в отдельно настроенном log stack. Обычный Kafka-отчёт не индексируется автоматически. Для обратной связи используйте [общий прогон Kafka/Kibana](kafka-kibana-correlation.md), индексирующий те же реальные записи с одним Request ID. [Отдельный log lab](logs-lab.md) по-прежнему использует собственный fixture; не называем JSON Kibana.

Справка: [Kafka producer/consumer CLI](https://kafka.apache.org/44/getting-started/quickstart/), [KafkaJS consumer offsets](https://kafka.js.org/docs/consuming), [KafkaJS producer](https://kafka.js.org/docs/producing).

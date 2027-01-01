import { useState } from "react"
import { ArrowRight } from "lucide-react"
import {
  Badge,
  Button,
  Card,
  Field,
  inputClass,
  PageHeader,
} from "../../components/ui"
import { useTranslation } from "../../i18n/Language"
import type { PageId } from "../../components/AppShell"
import type { Workspace } from "./QaWorkspace"
import { useRead, ErrorText } from "./BankingPages"
import { api } from "./client"
import { sprintProgress } from "./sprintProgress"
import { SprintAssignment } from "./SprintAssignment"

type Selection = {
  release: string
  requirement: string
}
const empty: Selection = { release: "", requirement: "" }
function initialSelection(key: string): Selection {
  try {
    const found = JSON.parse(sessionStorage.getItem(key) ?? "null")
    if (
      typeof found?.release === "string" &&
      typeof found?.requirement === "string"
    )
      return found
  } catch {
    /* Selection is optional. */
  }
  return empty
}
export function GuidedSprint({
  userId,
  onNavigate,
}: {
  userId: string
  onNavigate: (page: PageId, itemId?: string) => void
}) {
  const tr = useTranslation()
  const read = useRead<Workspace>("/api/qa")
  const key = "fintest.sprint." + userId
  const [selection, setSelection] = useState<Selection>(() =>
    initialSelection(key),
  )
  const [title, setTitle] = useState("")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const p = read.data
    ? sprintProgress(read.data, selection.release, selection.requirement)
    : null
  function select(next: Selection) {
    setSelection(next)
    try {
      sessionStorage.setItem(key, JSON.stringify(next))
    } catch {
      /* Optional local selection. */
    }
  }
  async function createRelease() {
    if (!title.trim() || busy) return
    setBusy(true)
    setError("")
    try {
      const release = await api<{ id: string }>("/api/qa", {
        method: "POST",
        body: JSON.stringify({
          action: "release.create",
          title: title.trim(),
          notes: "Guided QA sprint — scoped practice, not a deployment",
        }),
      })
      select({ ...selection, release: release.id })
      setTitle("")
      await read.reload()
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e))
    } finally {
      setBusy(false)
    }
  }
  const link = (label: string, page: PageId, itemId?: string) => (
    <Button
      variant="secondary"
      className="justify-start"
      onClick={() => onNavigate(page, itemId)}
    >
      {tr(label)} <ArrowRight size={14} />
    </Button>
  )
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={tr("Start here")}
        title={tr("Guided QA sprint")}
        description={tr(
          "Work like a tester on a release: investigate, design tests, collect facts, report real defects, retest and automate. No hidden answers.",
        )}
      />
      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">{tr("Sprint brief")}</h2>
        <p className="text-sm">
          {tr(
            "Team lead: verify the banking release candidate against its published contract. Choose your own scenarios and boundaries. Do not assume every failure is a defect or every 200 is correct.",
          )}
        </p>
        <p className="text-xs text-muted">
          {tr(
            "Use only synthetic data. Candidate releases have independent state; bank SQL, Kafka and Kibana labs are a separate backend exercise, not evidence of the same candidate.",
          )}
        </p>
        {link("Release candidate lab", "candidate")}
      </Card>
      {read.data && (
        <SprintAssignment
          workspace={read.data}
          onSaved={async (id) => {
            select({ ...selection, requirement: id })
            await read.reload()
          }}
        />
      )}
      <Card className="p-5 space-y-3">
        <h2 className="font-semibold">{tr("Select your sprint scope")}</h2>
        <p className="text-xs text-muted">
          {tr(
            "Select one existing release plan and requirement. Progress uses only those stored QA records; it is not a grade or release sign-off.",
          )}
        </p>
        <ErrorText message={read.error || error} />
        {read.loading && <p role="status">{tr("Loading workspace…")}</p>}
        {read.data && (
          <>
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label={tr("Release plan")}>
                <select
                  className={inputClass}
                  value={p?.release?.id ?? ""}
                  onChange={(e) =>
                    select({ ...selection, release: e.target.value })
                  }
                >
                  <option value="">{tr("Choose release")}</option>
                  {read.data.releases.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </Field>
              <Field label={tr("Requirement")}>
                <select
                  className={inputClass}
                  value={p?.requirement?.id ?? ""}
                  onChange={(e) =>
                    select({ ...selection, requirement: e.target.value })
                  }
                >
                  <option value="">{tr("Choose requirement")}</option>
                  {read.data.requirements.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.title}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
            <form
              className="flex flex-wrap items-end gap-2"
              onSubmit={(e) => {
                e.preventDefault()
                void createRelease()
              }}
            >
              <div className="flex-1 min-w-48">
                <Field label={tr("New sprint release name")}>
                  <input
                    className={inputClass}
                    maxLength={160}
                    required
                    value={title}
                    onChange={(e) => setTitle(e.target.value)}
                  />
                </Field>
              </div>
              <Button type="submit" disabled={busy || !title.trim()}>
                {tr("Create sprint plan")}
              </Button>
            </form>
            <div className="flex flex-wrap gap-2">
              {link("Requirements", "requirements")}
              {link("Release plans", "releases")}
            </div>
          </>
        )}
      </Card>
      <div className="grid gap-3 lg:grid-cols-2">
        <Card className="p-4 space-y-2">
          <h2 className="font-semibold">1. {tr("Analyze the requirement")}</h2>
          <p className="text-sm">
            {tr(
              "Read the candidate contract. Write expected behavior, unknowns and questions before testing.",
            )}
          </p>
          {p?.requirement && <Badge>{p.requirement.status}</Badge>}
          {link("Requirements", "requirements", p?.requirement?.id)}
        </Card>
        <Card className="p-4 space-y-2">
          <h2 className="font-semibold">2. {tr("Design test cases")}</h2>
          <p className="text-sm">
            {tr(
              "Apply boundaries, equivalence classes, state transitions or decision tables. Link cases to the selected requirement.",
            )}
          </p>
          <p className="text-xs text-muted">
            {tr("Linked cases")}: {p?.cases ?? "—"}
          </p>
          <div className="flex flex-wrap gap-2">
            {link("Test design lab", "test-design")}
            {link("Test cases", "test-cases", p?.requirement?.id)}
          </div>
        </Card>
        <Card className="p-4 space-y-2">
          <h2 className="font-semibold">
            3. {tr("Run tests and record facts")}
          </h2>
          <p className="text-sm">
            {tr(
              "Create a manual test run for the selected release. Compare status, response and expected behavior; record evidence and Request ID.",
            )}
          </p>
          <p className="text-xs text-muted">
            {tr("Manual runs")}: {p?.manualRuns ?? "—"} ·{" "}
            {tr("Recorded results with evidence")}: {p?.recorded ?? "—"} ·
            Request ID: {p?.withRequestId ?? "—"}
          </p>
          <div className="flex flex-wrap gap-2">
            {link("Release candidate lab", "candidate")}
            {link("API playground", "api")}
            {link("Test runs", "test-runs", p?.release?.id)}
          </div>
        </Card>
        <Card className="p-4 space-y-2">
          <h2 className="font-semibold">
            4. {tr("Report and retest defects")}
          </h2>
          <p className="text-sm">
            {tr(
              "If observed behavior differs, report the defect with reproducible steps. Retest on the next candidate only after a fix; reopen if still failing.",
            )}
          </p>
          <p className="text-xs text-muted">
            {tr("Documented failures")}: {p?.documentedFailures ?? "—"}/
            {p?.failures ?? "—"} · {tr("Verified retests")}:{" "}
            {p?.verifiedRetests ?? "—"}/{p?.bugs ?? "—"}
          </p>
          <div className="flex flex-wrap gap-2">
            {link("Bugs", "bugs")}
            {link("Request trace", "trace")}
          </div>
        </Card>
        <Card className="p-4 space-y-2 lg:col-span-2">
          <h2 className="font-semibold">
            5. {tr("Automate and compare releases")}
          </h2>
          <p className="text-sm">
            {tr(
              "Use an agent to design a bounded scenario, execute it, inspect evidence and import it to a linked case. Compare release readiness and gaps; imported JSON is supplied evidence.",
            )}
          </p>
          <p className="text-xs text-muted">
            {tr("Linked imported results")}: {p?.linkedImportedResults ?? "—"}
          </p>
          <div className="flex flex-wrap gap-2">
            {link("Custom automation", "custom-automation")}
            {link("Automation & agents", "agent-qa")}
            {link("Reports", "reports")}
          </div>
        </Card>
      </div>
      <Card className="p-5 space-y-4">
        <h2 className="font-semibold">
          {tr("Backend tools · separate practical exercise")}
        </h2>
        <ol className="list-decimal pl-5 text-sm space-y-3">
          <li>
            <strong>Postman / OpenAPI</strong> —{" "}
            {tr(
              "Import the starter collection, sign in with a synthetic account, compare actual responses. The default target is a local lab; explicitly choose QA only for your own training account. Send individual requests.",
            )}{" "}
            <div className="mt-2 flex flex-wrap gap-4">
              <a
                className="underline"
                href="/postman/FinTest-QA.postman_collection.json"
                download
              >
                {tr("Download Postman collection")}
              </a>
              <a
                className="underline"
                href="/openapi.json"
                target="_blank"
                rel="noreferrer"
              >
                OpenAPI JSON
              </a>
            </div>
          </li>
          <li>
            <strong>SQL / Request ID</strong> —{" "}
            {tr(
              "Create a synthetic transfer, read the ledger and outbox in SQL Lab, then inspect the exact Request ID in trace. The hosted outbox uses PostgreSQL, not Kafka.",
            )}
            <div className="mt-2 flex flex-wrap gap-2">
              {link("SQL Lab", "sql-lab")}
              {link("Async events", "events")}
              {link("Request trace", "trace")}
            </div>
          </li>
          <li>
            <strong>Kafka / Kibana</strong> —{" "}
            {tr(
              "Run the integrated local correlation suite or the individual labs. In the integrated run, search the same source Request ID in Kibana and match real Kafka topic, partition and offset. Their disposable IDs differ from the hosted bank. Import the JSON into this release.",
            )}
            <div className="mt-2 flex flex-wrap gap-4">
              <a
                className="underline"
                href="https://github.com/maxs5/FinTest/blob/feat/fin-test-guided-sprint/docs/kafka-lab.md"
                target="_blank"
                rel="noreferrer"
              >
                Kafka
              </a>
              <a
                className="underline"
                href="https://github.com/maxs5/FinTest/blob/feat/fin-test-guided-sprint/docs/logs-lab.md"
                target="_blank"
                rel="noreferrer"
              >
                Kibana
              </a>
              <a
                className="underline"
                href="https://github.com/maxs5/FinTest/blob/feat/fin-test-kafka-kibana-correlation/docs/kafka-kibana-correlation.md"
                target="_blank"
                rel="noreferrer"
              >
                {tr("Integrated correlation lab")}
              </a>
            </div>
            <p className="mt-2 text-xs text-muted">
              {tr("Supplied suite reports for selected release")}:{" "}
              {p?.importedSuites
                .map((s) => s.suite + " " + s.count)
                .join(" · ") ?? "—"}
            </p>
          </li>
        </ol>
        <a
          className="text-sm underline"
          href="https://github.com/maxs5/FinTest/blob/feat/fin-test-guided-sprint/docs/guided-sprint.md"
          target="_blank"
          rel="noreferrer"
        >
          {tr("Full sprint walkthrough")}
        </a>
      </Card>
    </div>
  )
}

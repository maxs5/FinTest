import { useState, type FormEvent } from "react"
import { Button, Card, inputClass } from "../../components/ui"
import { useTranslation } from "../../i18n/Language"
import type { DesignRow } from "../../../shared/test-design"
import type { Workspace } from "./QaWorkspace"
import { useRead } from "./BankingPages"
import { api } from "./client"

export function DesignCaseForm({
  row,
  technique,
}: {
  row: DesignRow
  technique: string
}) {
  const tr = useTranslation()
  const workspace = useRead<Workspace>("/api/qa")
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState("")
  const [created, setCreated] = useState<string | null>(null)
  const data = row.cells
    .map((cell) => cell.field + " = " + cell.value)
    .join("; ")
  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (busy || created) return
    const form = new FormData(e.currentTarget)
    const value = (key: string) => String(form.get(key) ?? "").trim()
    if (
      !value("title") ||
      !value("steps") ||
      !value("expected") ||
      !value("requirementId")
    ) {
      setError("DESIGN_CASE_REQUIRED")
      return
    }
    setError("")
    setBusy(true)
    try {
      const result = await api<{ id: string }>("/api/qa", {
        method: "POST",
        body: JSON.stringify({
          action: "case.create",
          requirementId: value("requirementId"),
          title: value("title"),
          priority: value("priority"),
          preconditions: value("preconditions"),
          postconditions: value("postconditions"),
          steps:
            tr(technique) +
            " · " +
            tr("Test design data") +
            ": " +
            data +
            "\n" +
            value("steps"),
          expected: value("expected"),
        }),
      })
      setCreated(result.id)
    } catch (e) {
      setError(e instanceof Error ? e.message : "Request failed")
    } finally {
      setBusy(false)
    }
  }
  return (
    <Card className="p-4 space-y-3">
      <h2 className="font-semibold">
        {tr("Create a test case from row")} {row.id}
      </h2>
      <p className="text-sm text-muted">
        {tr(technique)} · {data}
      </p>
      {workspace.error && (
        <p role="alert" className="text-danger">
          {tr(workspace.error)}
        </p>
      )}
      {workspace.loading && (
        <p role="status" className="text-sm">
          {tr("Loading workspace…")}
        </p>
      )}
      {workspace.data && !workspace.data.requirements.length && (
        <p className="text-sm">
          <a className="underline text-accent-strong" href="#/requirements">
            {tr("Create a requirement first")}
          </a>
        </p>
      )}
      {created ? (
        <p role="status" className="text-success">
          <a
            className="underline"
            href={"#/test-cases?item=" + encodeURIComponent(created)}
          >
            {tr("Test case saved — open it")}
          </a>
        </p>
      ) : (
        <form onSubmit={save} className="space-y-3">
          <label className="block text-sm">
            {tr("Requirement")}
            <select
              required
              name="requirementId"
              aria-label={tr("Requirement")}
              className={inputClass + " mt-1"}
            >
              <option value="">{tr("Select…")}</option>
              {workspace.data?.requirements.map((r) => (
                <option key={r.id} value={r.id}>
                  {r.title}
                </option>
              ))}
            </select>
          </label>
          <label className="block text-sm">
            {tr("Case title")}
            <input
              name="title"
              required
              maxLength={160}
              aria-label={tr("Case title")}
              className={inputClass + " mt-1"}
            />
          </label>
          <label className="block text-sm">
            {tr("Priority")}
            <select
              name="priority"
              aria-label={tr("Priority")}
              className={inputClass + " mt-1"}
              defaultValue="MEDIUM"
            >
              {["LOW", "MEDIUM", "HIGH", "CRITICAL"].map((p) => (
                <option key={p}>{p}</option>
              ))}
            </select>
          </label>
          {["Preconditions", "Steps", "Expected result", "Postconditions"].map(
            (label, index) => (
              <label key={label} className="block text-sm">
                {tr(label)}
                <textarea
                  name={
                    ["preconditions", "steps", "expected", "postconditions"][
                      index
                    ]
                  }
                  required={index === 1 || index === 2}
                  maxLength={index === 1 ? 3000 : 4000}
                  className={inputClass + " mt-1"}
                  aria-label={tr(label)}
                />
              </label>
            ),
          )}
          <p className="text-sm text-muted">
            {tr(
              "For a read-only test, leave postconditions empty. For a state-changing test, describe how the initial state is restored or use a disposable fixture.",
            )}
          </p>
          <Button
            type="submit"
            disabled={busy || !workspace.data?.requirements.length}
          >
            {tr("Save designed test case")}
          </Button>
        </form>
      )}
      {error && (
        <p role="alert" className="text-danger">
          {tr(error)}
        </p>
      )}
    </Card>
  )
}

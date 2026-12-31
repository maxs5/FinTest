import { LanguageSwitch, useTranslation } from "../../i18n/Language"
import { Button, Card, PageHeader, Badge } from "../../components/ui"
import { useState } from "react"
import type { User } from "./client"
export function WorkspaceSettings({
  user,
  onSignOut,
}: {
  user: User
  onSignOut: () => void
}) {
  const tr = useTranslation()
  const [health, setHealth] = useState<"idle" | "loading" | "ok" | "error">(
    "idle",
  )
  async function check() {
    setHealth("loading")
    try {
      const responses = await Promise.all([
        fetch("/api/health", { cache: "no-store" }),
        fetch("/api/db-health", { cache: "no-store" }),
      ])
      const statuses = await Promise.all(responses.map((r) => r.json()))
      if (
        responses.every((r) => r.ok) &&
        statuses.every((x) => x.status === "ok")
      )
        setHealth("ok")
      else setHealth("error")
    } catch {
      setHealth("error")
    }
  }
  return (
    <div className="space-y-5">
      <PageHeader
        eyebrow={tr("Personal workspace")}
        title={tr("Settings")}
        description={tr(
          "Your current profile and working preferences. Changes never affect bank or QA data.",
        )}
      />
      <Card className="p-5 space-y-4">
        <h2 className="font-semibold">{tr("Profile")}</h2>
        <dl className="grid gap-3 sm:grid-cols-2">
          <div>
            <dt className="text-xs text-muted">{tr("Full name")}</dt>
            <dd className="break-words font-semibold">{user.name}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{tr("Practice email")}</dt>
            <dd className="break-all font-mono text-sm">{user.email}</dd>
          </div>
          <div>
            <dt className="text-xs text-muted">{tr("Role")}</dt>
            <dd>
              <Badge>{user.role ?? "LEARNER"}</Badge>
            </dd>
          </div>
        </dl>
      </Card>
      <Card className="p-5">
        <h2 className="font-semibold">{tr("Interface language")}</h2>
        <p className="mt-2 text-sm text-muted">
          {tr(
            "Your choice is saved in this browser and applied to the interface after sign-in or reload.",
          )}
        </p>
        <div className="mt-3">
          <LanguageSwitch />
        </div>
      </Card>
      <Card className="p-5">
        <h2 className="font-semibold">{tr("Environment health")}</h2>
        <p className="mt-2 text-sm text-muted">
          {tr(
            "Run a real API and database health check. No simulated green indicators.",
          )}
        </p>
        <Button
          className="mt-3"
          disabled={health === "loading"}
          onClick={() => void check()}
        >
          {tr("Check connection")}
        </Button>
        {health !== "idle" && (
          <p
            role="status"
            className={
              "mt-2 text-sm " +
              (health === "error" ? "text-danger" : "text-muted")
            }
          >
            {health === "loading"
              ? tr("Checking availability…")
              : health === "ok"
                ? tr("API and database available")
                : tr("Health check failed")}
          </p>
        )}
      </Card>
      <Card className="p-5">
        <Button variant="secondary" onClick={onSignOut}>
          {tr("Sign out")}
        </Button>
      </Card>
    </div>
  )
}

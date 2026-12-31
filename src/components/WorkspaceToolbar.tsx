import { Bell, Search, X } from "lucide-react"
import { useEffect, useRef, useState } from "react"
import { useTranslation } from "../i18n/Language"
import { api, type AccountsPayload } from "../features/lab/client"
import type { PageId } from "./AppShell"
import { Button, IconButton, inputClass } from "./ui"

type SearchEntry = {
  page: PageId
  label: string
  id?: string
  category?: string
}
type QaRow = {
  id: string
  title: string
}
type QaSearch = Record<string, QaRow[]>
type Notice = {
  id: string
  event_id: string
  title: string
  message: string
  created_at: string
}

export function WorkspaceSearch({
  pages,
  onSelect,
}: {
  pages: SearchEntry[]
  onSelect: (page: PageId, itemId?: string) => void
}) {
  const tr = useTranslation()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [records, setRecords] = useState<SearchEntry[]>([])
  const [loading, setLoading] = useState(false)
  const [partial, setPartial] = useState(false)
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault()
        setOpen(true)
      }
      if (e.key === "Escape") setOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => window.removeEventListener("keydown", onKey)
  }, [])
  useEffect(() => {
    if (!open) return
    input.current?.focus()
    let active = true
    const controller = new AbortController()
    setLoading(true)
    setPartial(false)
    setRecords([])
    void Promise.allSettled([
      api<AccountsPayload>("/api/accounts", { signal: controller.signal }),
      api<QaSearch>("/api/qa", { signal: controller.signal }),
    ]).then(([accounts, qa]) => {
      if (!active) return
      const next: SearchEntry[] = []
      if (accounts.status === "fulfilled")
        for (const a of accounts.value.accounts)
          next.push({
            page: "accounts",
            label: a.currency + " · " + a.id,
            id: a.id,
            category: "Accounts",
          })
      const groups = [
        ["requirements", "requirements", "Requirements"],
        ["cases", "test-cases", "Test cases"],
        ["bugs", "bugs", "Bugs"],
        ["runs", "test-runs", "Test runs"],
        ["releases", "releases", "Releases"],
      ] as const
      if (qa.status === "fulfilled")
        for (const [key, page, category] of groups)
          for (const row of qa.value[key] ?? [])
            next.push({ page, label: row.title, id: row.id, category })
      setRecords(next)
      setPartial(accounts.status === "rejected" || qa.status === "rejected")
      setLoading(false)
    })
    return () => {
      active = false
      controller.abort()
    }
  }, [open])
  const normalized = query.trim().toLocaleLowerCase()
  const results = [...pages, ...(normalized ? records : [])]
    .filter(
      (r) =>
        !normalized ||
        (r.id ? r.label : tr(r.label) + " " + r.label)
          .toLocaleLowerCase()
          .includes(normalized) ||
        (r.category && tr(r.category).toLocaleLowerCase().includes(normalized)),
    )
    .slice(0, 20)
  return (
    <div className="min-w-0 flex-1">
      <button
        type="button"
        onClick={() => setOpen((o) => !o)}
        aria-label={tr("Global search")}
        aria-expanded={open}
        className="flex h-10 w-full min-w-0 items-center gap-2 rounded-xl border border-line bg-white px-3 text-sm text-muted hover:bg-panel"
      >
        <Search size={18} />
        <span className="hidden truncate md:inline">
          {tr("Search accounts, tests, bugs…")}
        </span>
        <kbd className="ml-auto hidden shrink-0 rounded border border-line bg-panel px-1.5 text-[10px] lg:inline">
          Ctrl K
        </kbd>
      </button>
      {open && (
        <div
          role="region"
          aria-label={tr("Search results")}
          className="absolute left-3 right-3 top-[4.25rem] z-50 max-w-xl rounded-xl border border-line bg-white p-3 shadow-lg lg:left-8"
        >
          <div className="flex gap-2">
            <input
              ref={input}
              aria-label={tr("Search workspace")}
              className={inputClass + " min-w-0 flex-1"}
              placeholder={tr("Search accounts, tests, bugs…")}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              maxLength={160}
            />
            <IconButton
              label={tr("Close search")}
              onClick={() => setOpen(false)}
            >
              <X size={18} />
            </IconButton>
          </div>
          {loading && (
            <p role="status" className="p-2 text-xs text-muted">
              {tr("Loading search records…")}
            </p>
          )}
          {partial && (
            <p role="alert" className="p-2 text-xs text-danger">
              {tr("Some workspace records could not be loaded.")}
            </p>
          )}
          {results.length === 0 && !loading && (
            <p className="p-2 text-sm text-muted">{tr("No matches.")}</p>
          )}
          <div className="mt-2 max-h-80 overflow-y-auto">
            {results.map((r) => (
              <button
                type="button"
                key={r.page + ":" + r.id}
                className="block w-full break-words rounded-lg px-3 py-2 text-left text-sm hover:bg-canvas"
                onClick={() => {
                  onSelect(r.page, r.id)
                  setOpen(false)
                  setQuery("")
                }}
              >
                <span className="font-semibold">
                  {r.id ? r.label : tr(r.label)}
                </span>
                {r.category && (
                  <span className="block text-xs text-muted">
                    {tr(r.category)}
                  </span>
                )}
              </button>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

export function WorkspaceNotifications({
  onSelect,
}: {
  onSelect: (page: PageId) => void
}) {
  const tr = useTranslation()
  const [open, setOpen] = useState(false)
  const [notices, setNotices] = useState<Notice[]>([])
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState("")
  useEffect(() => {
    if (!open) return
    let active = true
    const controller = new AbortController()
    setLoading(true)
    setError("")
    void api<{ notifications: Notice[] }>("/api/events", {
      signal: controller.signal,
    })
      .then((data) => {
        if (active) setNotices(data.notifications)
      })
      .catch((e) => {
        if (active) setError(e instanceof Error ? e.message : String(e))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    function onKey(e: KeyboardEvent) {
      if (e.key === "Escape") setOpen(false)
    }
    window.addEventListener("keydown", onKey)
    return () => {
      active = false
      controller.abort()
      window.removeEventListener("keydown", onKey)
    }
  }, [open])
  return (
    <div className="relative">
      <IconButton
        label={tr("Notifications")}
        aria-expanded={open}
        onClick={() => setOpen((o) => !o)}
      >
        <Bell size={18} />
      </IconButton>
      {open && (
        <div
          role="region"
          aria-label={tr("Notifications")}
          className="fixed right-3 top-16 sm:absolute sm:right-0 sm:top-12 z-50 w-[min(20rem,85vw)] rounded-xl border border-line bg-white shadow-lg p-4"
        >
          <div className="flex items-center justify-between">
            <h2 className="font-semibold">{tr("Notifications")}</h2>
            <IconButton
              label={tr("Close notifications")}
              onClick={() => setOpen(false)}
            >
              <X size={16} />
            </IconButton>
          </div>
          {loading ? (
            <p role="status" className="mt-2 text-sm text-muted">
              {tr("Loading notifications…")}
            </p>
          ) : error ? (
            <p role="alert" className="mt-2 text-sm text-danger">
              {tr(error)}
            </p>
          ) : notices.length === 0 ? (
            <p className="mt-2 text-sm text-muted">
              {tr("No notifications delivered.")}
            </p>
          ) : (
            <div className="mt-3 max-h-72 space-y-2 overflow-y-auto">
              {notices.map((n) => (
                <div
                  key={n.id}
                  className="rounded-lg bg-canvas p-2 text-sm break-words"
                >
                  <strong>{n.title}</strong>
                  <p className="text-xs text-muted">{n.message}</p>
                  <p className="text-xs text-muted">
                    {new Date(n.created_at).toLocaleString()}
                  </p>
                </div>
              ))}
            </div>
          )}
          <Button
            variant="secondary"
            className="mt-3 w-full"
            onClick={() => {
              onSelect("events")
              setOpen(false)
            }}
          >
            {tr("Open async events")}
          </Button>
        </div>
      )}
    </div>
  )
}

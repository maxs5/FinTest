import { useTranslation, LanguageContext } from "./i18n/Language"
import {
  Component,
  lazy,
  Suspense,
  useEffect,
  useState,
  type ErrorInfo,
  type ReactNode,
} from "react"
import { AlertTriangle, RefreshCw } from "lucide-react"
import { AppShell, type PageId } from "./components/AppShell"
import { Button, Card } from "./components/ui"
import AuthPage from "./pages/Auth"
import {
  LiveAccounts,
  LiveTransfer,
  LiveTransactions,
  LiveLogs,
} from "./features/lab/BankingPages"
import { LiveApiPlayground } from "./features/lab/ApiPlayground"
import { api, type User } from "./features/lab/client"

import {
  LiveCards,
  LivePayments,
  LiveExchange,
  AgentQA,
} from "./features/lab/PaymentPages"

import { WorkspaceSettings } from "./features/lab/WorkspaceSettings"
import { TraceExplorer } from "./features/lab/TraceExplorer"
import { SqlLab } from "./features/lab/SqlLab"
import { CustomAutomation } from "./features/lab/CustomAutomation"
import { BlindCandidateLab } from "./features/lab/BlindCandidateLab"
import { PracticeLab } from "./features/lab/PracticeLab"
import { EventLab } from "./features/lab/EventLab"
import { TeamAdminPanel } from "./features/lab/TeamAdminPanel"
import { MentorPanel, MentorFeedback } from "./features/lab/MentorPanel"
import { LiveQAWorkspace } from "./features/lab/QaWorkspace"

const SectionPracticeLink = lazy(async () => ({
  default: (await import("./features/lab/SectionPracticePanel"))
    .SectionPracticeLink,
}))

const SectionPracticePanel = lazy(async () => ({
  default: (await import("./features/lab/SectionPracticePanel"))
    .SectionPracticePanel,
}))

const UserGuide = lazy(async () => ({
  default: (await import("./features/lab/UserGuide")).UserGuide,
}))

const GuidedSprint = lazy(async () => ({
  default: (await import("./features/lab/GuidedSprint")).GuidedSprint,
}))

const TestDesignLab = lazy(async () => ({
  default: (await import("./features/lab/TestDesignLab")).TestDesignLab,
}))

const pageIds: PageId[] = [
  "overview",
  "accounts",
  "activity",
  "transfer",
  "cards",
  "payments",
  "exchange",
  "qa-dashboard",
  "requirements",
  "test-cases",
  "test-runs",
  "bugs",
  "releases",
  "api",
  "environments",
  "reports",
  "logs",
  "agent-qa",
  "team-admin",
  "mentor",
  "mentor-feedback",
  "events",
  "practice",
  "candidate",
  "custom-automation",
  "test-design",
  "guided-sprint",
  "user-guide",
  "sql-lab",
  "settings",
  "trace",
]

function isPageId(value: string): value is PageId {
  return pageIds.includes(value as PageId)
}

function pageFromHash(hash: string): PageId {
  const value = hash.replace(/^#\/?/, "").split("?")[0]
  return isPageId(value) ? value : "overview"
}

function usePageNavigation(): [PageId, (
  page: PageId,
  itemId?: string,
) => void] {
  const [page, setPage] = useState<PageId>(() =>
    pageFromHash(window.location.hash),
  )

  useEffect(() => {
    const handleHashChange = () => setPage(pageFromHash(window.location.hash))
    window.addEventListener("hashchange", handleHashChange)

    return () => window.removeEventListener("hashchange", handleHashChange)
  }, [])

  const navigate = (nextPage: PageId, itemId?: string) => {
    window.location.hash =
      `/${nextPage}` + (itemId ? "?item=" + encodeURIComponent(itemId) : "")
  }

  return [page, navigate]
}

function PageLoader() {
  const tr = useTranslation()

  return (
    <div
      className="grid min-h-[60vh] place-items-center"
      role="status"
      aria-live="polite"
      aria-label={tr("Loading page")}
    >
      <div className="text-center">
        <div className="mx-auto size-9 animate-spin rounded-full border-2 border-line border-t-accent-strong" />
        <p className="mt-3 text-sm font-semibold text-muted">
          {tr("Loading workspace…")}
        </p>
      </div>
    </div>
  )
}

type ErrorBoundaryProps = {
  children: ReactNode
}

type ErrorBoundaryState = {
  hasError: boolean
}

class AppErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  static contextType = LanguageContext
  declare context: import("react").ContextType<typeof LanguageContext>
  state: ErrorBoundaryState = { hasError: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error("FinTest application error", error, info)
  }

  render() {
    if (!this.state.hasError) {
      return this.props.children
    }

    return (
      <main className="grid min-h-screen place-items-center bg-canvas p-6">
        <Card className="w-full max-w-lg p-8 text-center">
          <div className="mx-auto grid size-12 place-items-center rounded-2xl bg-danger-soft text-danger">
            <AlertTriangle size={24} />
          </div>
          <h1 className="mt-5 font-display text-2xl font-semibold">
            {this.context.t("Something went wrong")}
          </h1>
          <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-muted">
            {this.context.t(
              "FinTest recovered the application shell. Retry the current view before refreshing the entire page.",
            )}
          </p>
          <Button className="mt-6" onClick={() => window.location.reload()}>
            <RefreshCw size={16} />
            {this.context.t("Reload application")}
          </Button>
        </Card>
      </main>
    )
  }
}

export default function App() {
  const tr = useTranslation()

  const [user, setUser] = useState<User | null>(null)
  const [checking, setChecking] = useState(true)
  const [sessionError, setSessionError] = useState("")
  const [page, setPage] = usePageNavigation()

  useEffect(() => {
    api<User>("/api/auth")
      .then(setUser)
      .catch(() => setUser(null))
      .finally(() => setChecking(false))
  }, [])
  async function signOut() {
    try {
      await api("/api/auth", { method: "DELETE" })
      setUser(null)
      setSessionError("")
    } catch (e) {
      setSessionError(e instanceof Error ? e.message : "Sign out failed")
    }
  }
  if (checking) return <PageLoader />
  if (!user) {
    return (
      <AppErrorBoundary>
        <AuthPage onLogin={setUser} />
      </AppErrorBoundary>
    )
  }

  const pages: Record<PageId, ReactNode> = {
    overview: (
      <LiveAccounts
        overview
        onTransfer={() => setPage("transfer")}
        onSprint={() => setPage("guided-sprint")}
      />
    ),
    accounts: <LiveAccounts onTransfer={() => setPage("transfer")} />,
    activity: <LiveTransactions />,
    transfer: <LiveTransfer />,
    cards: <LiveCards />,
    payments: <LivePayments />,
    exchange: <LiveExchange />,
    "qa-dashboard": <LiveQAWorkspace key="qa-dashboard" kind="qa-dashboard" />,
    requirements: <LiveQAWorkspace key="requirements" kind="requirements" />,
    "test-cases": <LiveQAWorkspace key="test-cases" kind="test-cases" />,
    "test-runs": <LiveQAWorkspace key="test-runs" kind="test-runs" />,
    bugs: <LiveQAWorkspace key="bugs" kind="bugs" />,
    releases: <LiveQAWorkspace key="releases" kind="releases" />,
    api: <LiveApiPlayground />,
    environments: <LiveQAWorkspace key="environments" kind="environments" />,
    reports: <LiveQAWorkspace key="reports" kind="reports" />,
    logs: <LiveLogs />,
    "agent-qa": <AgentQA />,
    events: <EventLab />,
    practice: <PracticeLab onNavigate={setPage} />,
    candidate: <BlindCandidateLab role={user.role} />,
    "custom-automation": <CustomAutomation />,
    "test-design": <TestDesignLab />,
    "guided-sprint": <GuidedSprint userId={user.id} onNavigate={setPage} />,
    "user-guide": <UserGuide onNavigate={setPage} />,
    "sql-lab": <SqlLab />,
    settings: (
      <WorkspaceSettings user={user} onSignOut={() => void signOut()} />
    ),
    trace: <TraceExplorer />,
    "team-admin":
      user.role === "ADMIN" ? (
        <TeamAdminPanel />
      ) : (
        <p role="alert">{tr("Access denied.")}</p>
      ),
    mentor:
      user.role === "MENTOR" ? (
        <MentorPanel />
      ) : (
        <p role="alert">{tr("Access denied.")}</p>
      ),
    "mentor-feedback":
      !user.role || user.role === "LEARNER" ? (
        <MentorFeedback />
      ) : (
        <p role="alert">{tr("Access denied.")}</p>
      ),
  }

  const showPractice =
    page !== "user-guide" &&
    (page !== "team-admin" || user.role === "ADMIN") &&
    (page !== "mentor" || user.role === "MENTOR") &&
    (page !== "mentor-feedback" || !user.role || user.role === "LEARNER")
  return (
    <AppErrorBoundary>
      <AppShell
        active={page}
        onSelect={setPage}
        onSignOut={() => void signOut()}
        userName={user.name}
        role={user.role}
      >
        {sessionError && (
          <p role="alert" className="text-danger">
            {sessionError}
          </p>
        )}
        {showPractice && (
          <Suspense fallback={null}>
            <SectionPracticeLink page={page} />
          </Suspense>
        )}
        <Suspense fallback={<PageLoader />}>{pages[page]}</Suspense>
        {showPractice && (
          <Suspense fallback={null}>
            <SectionPracticePanel page={page} onNavigate={setPage} />
          </Suspense>
        )}
      </AppShell>
    </AppErrorBoundary>
  )
}

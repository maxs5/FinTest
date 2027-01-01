import { useTranslation, LanguageSwitch } from "../i18n/Language"
import {
  Activity,
  BookOpenCheck,
  Boxes,
  Bug,
  CircleGauge,
  Code2,
  CreditCard,
  FileCheck2,
  FlaskConical,
  Globe2,
  Landmark,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  LogOut,
  ReceiptText,
  Rocket,
  Send,
  Settings,
  Server as ServerIcon,
  ShieldCheck,
  TestTube2,
  WalletCards,
  X,
  type LucideIcon,
} from "lucide-react"
import { useState, type ReactNode } from "react"
import { IconButton } from "./ui"
import { WorkspaceSearch, WorkspaceNotifications } from "./WorkspaceToolbar"

export type PageId = "overview" | "accounts" | "activity" | "transfer" | "cards" | "payments" | "exchange" | "qa-dashboard" | "requirements" | "test-cases" | "test-runs" | "bugs" | "releases" | "api" | "environments" | "reports" | "logs" | "agent-qa" | "team-admin" | "mentor" | "mentor-feedback" | "events" | "practice" | "sql-lab" | "settings" | "trace" | "candidate" | "custom-automation" | "test-design" | "guided-sprint" | "user-guide"

type NavItem = {
  id: PageId
  label: string
  icon: LucideIcon
}

const bankNav: NavItem[] = [
  { id: "overview", label: "Overview", icon: CircleGauge },
  { id: "accounts", label: "Accounts", icon: Landmark },
  { id: "activity", label: "Transactions", icon: ReceiptText },
  { id: "transfer", label: "Transfer money", icon: Send },
  { id: "cards", label: "Cards", icon: CreditCard },
  { id: "payments", label: "Payments", icon: WalletCards },
  { id: "exchange", label: "Exchange", icon: Activity },
]

const qaNav: NavItem[] = [
  { id: "user-guide", label: "FinTest user guide", icon: BookOpenCheck },
  { id: "guided-sprint", label: "Guided QA sprint", icon: BookOpenCheck },
  { id: "practice", label: "Practice backlog", icon: BookOpenCheck },
  { id: "candidate", label: "Release candidate lab", icon: FlaskConical },
  { id: "qa-dashboard", label: "QA overview", icon: FlaskConical },
  { id: "requirements", label: "Requirements", icon: BookOpenCheck },
  { id: "test-cases", label: "Test cases", icon: FileCheck2 },
  { id: "test-design", label: "Test design lab", icon: FlaskConical },
  { id: "test-runs", label: "Test runs", icon: TestTube2 },
  { id: "bugs", label: "Bugs", icon: Bug },
  { id: "releases", label: "Releases", icon: Rocket },
  { id: "api", label: "API playground", icon: Code2 },
  { id: "sql-lab", label: "SQL Lab", icon: ServerIcon },
  { id: "agent-qa", label: "Automation & agents", icon: ShieldCheck },
  { id: "custom-automation", label: "Custom automation", icon: TestTube2 },
  { id: "logs", label: "Audit logs", icon: ServerIcon },
  { id: "trace", label: "Request trace", icon: Activity },
  { id: "events", label: "Async events", icon: Activity },
  { id: "environments", label: "Environments", icon: Globe2 },
  { id: "reports", label: "Reports", icon: Boxes },
]

function Brand() {
  const tr = useTranslation()

  return (
    <div className="flex items-center gap-3 px-3">
      <div className="relative grid size-9 place-items-center rounded-xl bg-accent text-sidebar">
        <span className="font-display text-lg font-black">F</span>
        <span className="absolute -right-0.5 -top-0.5 size-2.5 rounded-full border-2 border-sidebar bg-accent" />
      </div>
      <div>
        <p className="font-display text-lg font-bold tracking-tight text-white">
          FinTest
        </p>
        <p className="text-[10px] font-semibold uppercase tracking-widest text-sidebar-muted">
          {tr("QA banking lab")}
        </p>
      </div>
    </div>
  )
}

function NavGroup({
  title,
  items,
  active,
  onSelect,
}: {
  title: string
  items: NavItem[]
  active: PageId
  onSelect: (id: PageId) => void
}) {
  const tr = useTranslation()
  return (
    <div>
      <p className="mb-2 px-3 text-[10px] font-bold uppercase tracking-[0.18em] text-sidebar-muted">
        {title}
      </p>
      <nav className="space-y-1">
        {items.map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            onClick={() => onSelect(id)}
            className={`flex w-full items-center gap-3 rounded-xl px-3 py-2.5 text-left text-sm font-medium transition ${
              active === id
                ? "border border-white/10 bg-white/12 text-white shadow-sm"
                : "border border-transparent text-sidebar-text hover:bg-white/7 hover:text-white"
            }`}
          >
            <Icon size={18} strokeWidth={active === id ? 2.4 : 1.8} />
            <span className="flex-1">{tr(label)}</span>
          </button>
        ))}
      </nav>
    </div>
  )
}

export function AppShell({
  active,
  onSelect,
  onSignOut,
  userName,
  role = "LEARNER",
  children,
}: {
  active: PageId
  onSelect: (id: PageId, itemId?: string) => void
  onSignOut: () => void
  userName: string
  role?: "LEARNER" | "MENTOR" | "ADMIN"
  children: ReactNode
}) {
  const tr = useTranslation()

  const [mobileOpen, setMobileOpen] = useState(false)
  const [collapsed, setCollapsed] = useState(false)
  const teamItems: NavItem[] =
    role === "ADMIN"
      ? [{ id: "team-admin", label: "Team administration", icon: ShieldCheck }]
      : role === "MENTOR"
        ? [{ id: "mentor", label: "Mentor workspace", icon: BookOpenCheck }]
        : [
            {
              id: "mentor-feedback",
              label: "Mentor feedback",
              icon: BookOpenCheck,
            },
          ]
  const settingsItem: NavItem = {
    id: "settings",
    label: "Settings",
    icon: Settings,
  }
  const select = (id: PageId, itemId?: string) => {
    onSelect(id, itemId)
    setMobileOpen(false)
  }

  return (
    <div className="min-h-screen bg-canvas/75 text-ink">
      <aside
        aria-label={tr("Navigation sidebar")}
        className={`fixed inset-y-0 left-0 z-40 flex w-72 flex-col border-r border-white/8 bg-sidebar/90 px-4 py-5 backdrop-blur-2xl transition-transform duration-300 ${
          collapsed
            ? "lg:-translate-x-full lg:invisible"
            : "lg:translate-x-0 lg:visible"
        } ${
          mobileOpen ? "translate-x-0 visible" : "-translate-x-full invisible"
        }`}
      >
        <div className="flex items-center justify-between">
          <Brand />
          <button
            onClick={() => setMobileOpen(false)}
            className="grid size-9 place-items-center rounded-xl text-sidebar-text hover:bg-white/10 lg:hidden"
            aria-label={tr("Close navigation")}
          >
            <X size={20} />
          </button>
        </div>

        <div className="mt-6 rounded-xl border border-white/10 bg-white/5 p-2">
          <div className="flex w-full items-center gap-3 rounded-lg px-2 py-2 text-left text-white">
            <div className="grid size-8 place-items-center rounded-lg bg-accent/20 text-accent">
              <ShieldCheck size={17} />
            </div>
            <div className="min-w-0 flex-1">
              <p className="truncate text-xs font-semibold">FinTest Core</p>
              <p className="text-[10px] text-sidebar-muted">
                {tr("QA training workspace")}
              </p>
            </div>
          </div>
        </div>

        <div className="scrollbar-hide mt-6 flex-1 space-y-6 overflow-y-auto pb-5">
          <NavGroup
            title={tr("Digital bank")}
            items={bankNav}
            active={active}
            onSelect={select}
          />
          <NavGroup
            title={tr("QA workspace")}
            items={qaNav}
            active={active}
            onSelect={select}
          />
          <NavGroup
            title={tr("Team")}
            items={teamItems}
            active={active}
            onSelect={select}
          />
          <NavGroup
            title={tr("Personal workspace")}
            items={[settingsItem]}
            active={active}
            onSelect={select}
          />
        </div>

        <button
          onClick={onSignOut}
          className="mt-auto flex items-center gap-3 rounded-xl border border-white/10 p-2 text-left transition hover:bg-white/5"
        >
          <div className="grid size-9 place-items-center rounded-lg bg-purple-soft font-display text-xs font-bold text-purple">
            {userName.slice(0, 2).toUpperCase()}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-semibold text-white">
              {userName}
            </p>
            <p className="truncate text-[10px] text-sidebar-muted">
              {tr("Sign out")}
            </p>
          </div>
          <LogOut size={16} className="text-sidebar-muted" />
        </button>
      </aside>

      {mobileOpen && (
        <button
          aria-label={tr("Close navigation overlay")}
          className="fixed inset-0 z-30 bg-sidebar/50 backdrop-blur-sm lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <div className={collapsed ? "lg:pl-0" : "lg:pl-72"}>
        <div className="sticky top-0 z-20 flex h-16 items-center gap-3 border-b border-line bg-white/80 px-4 backdrop-blur-2xl md:px-8">
          <button
            onClick={() => setMobileOpen(true)}
            className="grid size-10 place-items-center rounded-xl border border-line bg-panel text-muted lg:hidden"
            aria-label={tr("Open navigation")}
          >
            <Menu size={20} />
          </button>
          <WorkspaceSearch
            pages={[...bankNav, ...qaNav, ...teamItems, settingsItem].map(
              ({ id, label }) => ({ page: id, label }),
            )}
            onSelect={select}
          />
          <div className="ml-auto flex items-center gap-2">
            <LanguageSwitch />
            <button
              type="button"
              onClick={() => select("environments")}
              className="hidden items-center gap-2 rounded-full border border-line bg-panel px-3 py-2 text-xs font-bold text-muted hover:bg-white sm:flex"
            >
              {tr("Training environment")}
            </button>
            <WorkspaceNotifications onSelect={select} />
            <IconButton
              label={tr("Settings")}
              onClick={() => select("settings")}
            >
              <Settings size={18} />
            </IconButton>
            <IconButton
              label={collapsed ? tr("Expand sidebar") : tr("Collapse sidebar")}
              className="hidden lg:grid"
              onClick={() => setCollapsed((c) => !c)}
            >
              {collapsed ? (
                <PanelLeftOpen size={18} />
              ) : (
                <PanelLeftClose size={18} />
              )}
            </IconButton>
          </div>
        </div>
        <main className="mx-auto max-w-screen-2xl px-4 py-7 md:px-8 md:py-9">
          {children}
        </main>
      </div>
    </div>
  )
}

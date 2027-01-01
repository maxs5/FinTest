import { useContext } from "react"
import { BookOpenCheck, ArrowRight } from "lucide-react"
import type { PageId } from "../../components/AppShell"
import { LanguageContext } from "../../i18n/Language"
import { Button, Card } from "../../components/ui"
import { exercises } from "./handbook-exercises"
import { HandbookExercise } from "./HandbookExercise"

const primaryChapter: Partial<Record<PageId, string>> = {
  overview: "start",
  accounts: "transfer",
  activity: "transfer",
  transfer: "transfer",
  cards: "cards",
  payments: "cards",
  exchange: "cards",
  "qa-dashboard": "manual",
  requirements: "manual",
  "test-cases": "manual",
  "test-design": "manual",
  "test-runs": "manual",
  bugs: "candidate",
  releases: "review",
  api: "api",
  environments: "local",
  reports: "review",
  logs: "events",
  "agent-qa": "agents",
  "team-admin": "review",
  mentor: "review",
  "mentor-feedback": "review",
  events: "events",
  practice: "manual",
  candidate: "candidate",
  "custom-automation": "automation",
  "guided-sprint": "manual",
  "sql-lab": "sql",
  settings: "start",
  trace: "events",
}
export function SectionPracticeLink({ page }: { page: PageId }) {
  const { language } = useContext(LanguageContext)
  const count = exercises.filter((item) => item.pages.includes(page)).length
  if (!count) return null
  return (
    <div className="flex justify-end mb-2">
      <Button
        variant="secondary"
        onClick={() =>
          document
            .getElementById("section-practice")
            ?.scrollIntoView({ block: "start", behavior: "smooth" })
        }
      >
        <BookOpenCheck size={16} />
        {language === "ru"
          ? "Как тестировать этот раздел"
          : "How to test this section"}{" "}
        · {count}
      </Button>
    </div>
  )
}
export function SectionPracticePanel({
  page,
  onNavigate,
}: {
  page: PageId
  onNavigate: (page: PageId, itemId?: string) => void
}) {
  const { language } = useContext(LanguageContext)
  const ru = language === "ru"
  const relevant = exercises.filter((exercise) => exercise.pages.includes(page))
  if (!relevant.length) return null
  return (
    <div id="section-practice" className="scroll-mt-24">
      <Card className="mt-6 space-y-3 p-5">
        <div className="flex items-start justify-between gap-3 flex-wrap">
          <div>
            <h2 className="flex items-center gap-2 font-display text-lg font-semibold">
              <BookOpenCheck size={20} />
              {ru ? "Практикум этого раздела" : "Practice in this section"}
            </h2>
            <p className="mt-1 text-sm text-muted">
              {ru
                ? "Подготовка, пошаговые действия, результат и доказательства. Разверни подходящий сценарий; тест не считается выполненным автоматически."
                : "Preparation, step-by-step actions, expected result and evidence. Expand an exercise; it is not automatically completed."}
            </p>
          </div>
          <Button
            variant="secondary"
            onClick={() =>
              onNavigate(
                "user-guide",
                primaryChapter[page] ?? relevant[0].chapter,
              )
            }
          >
            {ru ? "Открыть подробный учебник" : "Open detailed handbook"}
            <ArrowRight size={14} />
          </Button>
        </div>
        <div className="grid gap-2">
          {relevant.map((exercise) => (
            <HandbookExercise
              key={exercise.id}
              exercise={exercise}
              language={language}
              compact
            />
          ))}
        </div>
      </Card>
    </div>
  )
}

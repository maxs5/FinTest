import { useState } from "react"
import { Copy } from "lucide-react"
import { Button } from "../../components/ui"
import type { Language } from "../../i18n/Language"
import { guideText } from "./user-guide-content"
import type { Exercise } from "./handbook-exercises"

export function HandbookExercise({
  exercise,
  language,
  compact = false,
}: {
  exercise: Exercise
  language: Language
  compact?: boolean
}) {
  const [copyState, setCopyState] = useState<"idle" | "copied" | "failed">(
    "idle",
  )
  const [expanded, setExpanded] = useState(false)
  const ru = language === "ru"
  const snippetCode =
    (ru ? exercise.snippet?.codeRu : undefined) ?? exercise.snippet?.code ?? ""
  const tx = (value: readonly [string, string]) => guideText(value, language)
  async function copyCode() {
    if (!exercise.snippet) return
    try {
      await navigator.clipboard.writeText(snippetCode)
      setCopyState("copied")
    } catch {
      setCopyState("failed")
    }
  }
  const body = (
    <div className="space-y-4 pt-2">
      <div className="rounded-xl bg-canvas p-3 text-sm leading-6">
        <p className="mb-1 font-semibold">
          {ru ? "Перед началом" : "Before you start"}
        </p>
        <p>{tx(exercise.preparation)}</p>
      </div>
      <div>
        <h4 className="mb-2 font-semibold text-sm">
          {ru ? "Пошаговые действия" : "Step by step"}
        </h4>
        <ol className="list-decimal pl-5 space-y-3 text-sm leading-6">
          {exercise.actions.map((step, i) => (
            <li key={i} className="break-words">
              {tx(step)}
            </li>
          ))}
        </ol>
      </div>
      {exercise.snippet && (
        <div className="rounded-xl border border-line bg-canvas p-3 min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h4 className="font-semibold text-sm">
              {tx(exercise.snippet.label)}
            </h4>
            <Button variant="secondary" onClick={() => void copyCode()}>
              <Copy size={14} />
              {ru ? "Копировать пример" : "Copy example"}
            </Button>
          </div>
          <pre className="mt-3 overflow-x-auto whitespace-pre-wrap break-words text-xs leading-5">
            <code>{snippetCode}</code>
          </pre>
          {copyState !== "idle" && (
            <p role="status" className="mt-2 text-xs text-muted">
              {copyState === "copied"
                ? ru
                  ? "Скопировано"
                  : "Copied"
                : ru
                  ? "Не получилось скопировать; выдели текст вручную."
                  : "Copy unavailable; select the code manually."}
            </p>
          )}
        </div>
      )}
      <div className="rounded-xl border border-line p-3 text-sm leading-6">
        <h4 className="font-semibold">
          {ru
            ? "Ожидаемый результат по контракту"
            : "Expected result from the contract"}
        </h4>
        <p className="mt-1">{tx(exercise.expected)}</p>
      </div>
      <div className="rounded-xl bg-canvas p-3 text-sm leading-6">
        <h4 className="font-semibold">
          {ru ? "Что сохранить как evidence" : "Evidence to collect"}
        </h4>
        <p className="mt-1">{tx(exercise.evidence)}</p>
      </div>
      {exercise.cleanup && (
        <div className="rounded-xl border border-line p-3 text-sm leading-6">
          <h4 className="font-semibold">
            {ru ? "Постусловие / восстановление" : "Postcondition / cleanup"}
          </h4>
          <p className="mt-1">{tx(exercise.cleanup)}</p>
        </div>
      )}
    </div>
  )
  return compact ? (
    <details
      className="rounded-xl border border-line p-3"
      onToggle={(event) => setExpanded(event.currentTarget.open)}
    >
      <summary className="cursor-pointer font-medium text-sm">
        {tx(exercise.title)}
      </summary>
      {expanded && body}
    </details>
  ) : (
    <section className="rounded-xl border border-line p-4 min-w-0">
      <h3 className="font-display text-lg font-semibold">
        {tx(exercise.title)}
      </h3>
      {body}
    </section>
  )
}
